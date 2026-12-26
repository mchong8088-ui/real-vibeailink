"use client";
import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X, Play, Pause, Sparkles,
  FileText, Music, Video, Loader2,
  User, Send, Mail, Gauge, Mic, FileAudio
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { VoiceSelector } from './layout/VoiceSelector';
import { VoiceCloner } from './VoiceCloner';

interface VoiceProviderModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: any;
  profile: any;
  initialScript?: string;
  onUpgradePlan?: () => void;
  langKey?: string;
}

interface Voice {
  name: string;
  language: string;
  gender?: string;
  quality?: string;
}

interface SurveyState {
  isOpen: boolean;
  selectedOptions: string[];
  customFeedback: string;
  isSubmitting: boolean;
  submitted: boolean;
}

interface ClonedVoice {
  id: string;
  name: string;
  voiceId: string;
  sampleText: string;
  voiceType: string;
  timestamp: number;
}

const normalizeVoiceName = (value: string) =>
  value.toLowerCase().replace(/[\s()-]/g, '');

const langFromLangKey = (langKey: string): 'Cantonese' | 'Mandarin' | 'English' => {
  if (langKey === 'Traditional Chinese' || langKey === 'Cantonese') return 'Cantonese';
  if (langKey === 'Simplified Chinese' || langKey === 'Mandarin') return 'Mandarin';
  return 'English';
};

export const VoiceProviderModal: React.FC<VoiceProviderModalProps> = ({
  isOpen,
  onClose,
  user: propUser,
  profile,
  initialScript = '',
  onUpgradePlan,
  langKey = 'English',
}) => {
  const [script, setScript] = useState(initialScript);
  const [language, setLanguage] = useState<'Cantonese' | 'Mandarin' | 'English'>(() => langFromLangKey(langKey));
  const [targetLanguage, setTargetLanguage] = useState<string>('None');
  const [voiceType, setVoiceType] = useState<'local' | 'gateway'>('local');
  const [speed, setSpeed] = useState<number>(1.0);

  const [downloadFormat, setDownloadFormat] = useState<'wav' | 'mp3'>('wav');

  const [enableScenePause, setEnableScenePause] = useState<boolean>(false);
  const [scenePause, setScenePause] = useState<number>(2);

  const [availableVoices, setAvailableVoices] = useState<Voice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState<string>('Aasing (Enhanced)');
  const [isLoadingVoices, setIsLoadingVoices] = useState(false);

  const [showVoiceCloner, setShowVoiceCloner] = useState(false);
  const [clonedVoices, setClonedVoices] = useState<ClonedVoice[]>([]);
  const [selectedClonedVoice, setSelectedClonedVoice] = useState<string | null>(null);

  const [uploadedAudioFile, setUploadedAudioFile] = useState<File | null>(null);
  const [uploadedAudioUrl, setUploadedAudioUrl] = useState<string | null>(null);
  const [isAudioUploaded, setIsAudioUploaded] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [generatedMp3Base64, setGeneratedMp3Base64] = useState<string | null>(null);
  const [generatedSrt, setGeneratedSrt] = useState<string | null>(null);
  const [generatedChapters, setGeneratedChapters] = useState<string | null>(null);
  const [generatedSegments, setGeneratedSegments] = useState<any[] | null>(null);
  const [audioDuration, setAudioDuration] = useState<number>(0);

  const [survey, setSurvey] = useState<SurveyState>({
    isOpen: false,
    selectedOptions: [],
    customFeedback: '',
    isSubmitting: false,
    submitted: false
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const uploadedAudioUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);

  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const [availableWebVoices, setAvailableWebVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedWebVoice, setSelectedWebVoice] = useState<SpeechSynthesisVoice | null>(null);

  const surveyOptions = [
    { id: 'youtube_intro', label: 'Create YouTube intro/outro videos' },
    { id: 'talking_avatar', label: 'Create a talking avatar of myself' },
    { id: 'voice_clone', label: 'Clone my own voice' },
    { id: 'video_tutorials', label: 'Create video tutorials without filming' },
    { id: 'marketing_videos', label: 'Generate marketing videos quickly' },
    { id: 'education', label: 'Educational content with animated talking head' },
    { id: 'personalized', label: 'Personalized video messages' },
    { id: 'other', label: 'Other (please specify)' },
  ];

  // ============================================
  // CHECK: Web vs Local vs Mobile
  // ============================================
  const isWeb = typeof window !== 'undefined' &&
    (window.location.hostname.includes('vercel.app') ||
     window.location.hostname.includes('vibeailink.com'));

  const isMobileDevice = typeof window !== 'undefined' &&
    (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || window.innerWidth < 768);

  const isWebSpeechAvailable = typeof window !== 'undefined' && 'speechSynthesis' in window;

  // Keep ref in sync for unmount cleanup
  useEffect(() => {
    uploadedAudioUrlRef.current = uploadedAudioUrl;
  }, [uploadedAudioUrl]);

  // Sync script and language when modal opens
  useEffect(() => {
    if (isOpen) {
      if (initialScript) setScript(initialScript);
      setLanguage(langFromLangKey(langKey));
      const savedVoice = typeof localStorage !== 'undefined' ? localStorage.getItem('preferredVoice') : null;
      if (savedVoice) {
        setSelectedVoice(savedVoice);
      }
    }
  }, [isOpen, initialScript, langKey]);

  // ============================================
  // Web Speech API Voice Selection
  // ============================================
  const findBestWebVoice = useCallback(
    (voices: SpeechSynthesisVoice[], voiceName: string, targetLang: 'Cantonese' | 'Mandarin' | 'English'): SpeechSynthesisVoice | null => {
      if (!voices.length) return null;

      // 1. Exact/partial match against user's chosen voice name (e.g., "Aasing (Enhanced)", "Sinji")
      if (voiceName && !voiceName.startsWith('cloned-') && !voiceName.startsWith('Auto-')) {
        const normalizedTarget = normalizeVoiceName(voiceName);
        const exact = voices.find(
          v => normalizeVoiceName(v.name) === normalizedTarget || normalizeVoiceName(v.name).includes(normalizedTarget)
        );
        if (exact) return exact;
      }

      // 2. Match by target language
      if (targetLang === 'Cantonese') {
        return (
          voices.find(v => /aasing|sinji|danny|google 粵語/i.test(v.name)) ||
          voices.find(v => /zh-hk|yue/i.test(v.lang)) ||
          voices.find(v => /zh-hk|cantonese|粵語|hong kong/i.test(`${v.name} ${v.lang}`)) ||
          voices.find(v => /zh-tw/i.test(v.lang)) ||
          voices.find(v => v.lang.startsWith('zh')) ||
          voices[0]
        );
      }

      if (targetLang === 'Mandarin') {
        return (
          voices.find(v => /tingting|ting-ting|han|lili|tiantian/i.test(v.name)) ||
          voices.find(v => /zh-cn/i.test(v.lang)) ||
          voices.find(v => /zh-cn|mandarin|普通话|chinese/i.test(`${v.name} ${v.lang}`)) ||
          voices.find(v => v.lang.startsWith('zh')) ||
          voices[0]
        );
      }

      return (
        voices.find(v => /samantha|alex|daniel|victoria/i.test(v.name)) ||
        voices.find(v => v.lang.startsWith('en')) ||
        voices[0]
      );
    },
    []
  );

  useEffect(() => {
    if (!isWebSpeechAvailable) return;

    const updateVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      setAvailableWebVoices(voices);
      const bestVoice = findBestWebVoice(voices, selectedVoice, language);
      setSelectedWebVoice(bestVoice);
    };

    updateVoices();
    window.speechSynthesis.addEventListener('voiceschanged', updateVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', updateVoices);
    };
  }, [isWebSpeechAvailable, selectedVoice, language, findBestWebVoice]);

  // ============================================
  // Web Speech API Preview
  // ============================================
  const speakWithWebSpeech = (text: string): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (!isWebSpeechAvailable) {
        reject(new Error('Web Speech API not available'));
        return;
      }

      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      utteranceRef.current = utterance;

      const bestVoice =
        findBestWebVoice(
          availableWebVoices.length ? availableWebVoices : window.speechSynthesis.getVoices(),
          selectedVoice,
          language
        ) || selectedWebVoice;

      if (language === 'Cantonese') {
        utterance.lang = 'zh-HK';
      } else if (language === 'Mandarin') {
        utterance.lang = 'zh-CN';
      } else {
        utterance.lang = 'en-US';
      }

      utterance.rate = speed;
      utterance.pitch = 1;
      utterance.volume = 1;

      if (bestVoice) {
        utterance.voice = bestVoice;
        utterance.lang = bestVoice.lang || utterance.lang;
        console.log('🔊 Using Web Speech voice:', bestVoice.name, bestVoice.lang);
      }

      utterance.onstart = () => {
        setIsPlayingAudio(true);
      };

      utterance.onend = () => {
        setIsPlayingAudio(false);
        resolve();
      };

      utterance.onerror = (event) => {
        console.error('🔊 Web Speech error:', event);
        setIsPlayingAudio(false);
        reject(new Error(`Speech error: ${event.error}`));
      };

      window.speechSynthesis.speak(utterance);
    });
  };

  // ============================================
  // VOICE CLONER FUNCTIONS
  // ============================================
  const loadClonedVoices = () => {
    try {
      const saved = localStorage.getItem('clonedVoices');
      if (saved) {
        const voices = JSON.parse(saved);
        setClonedVoices(voices);
      }
    } catch (error) {
      console.error('Failed to load cloned voices:', error);
    }
  };

  const saveClonedVoices = (voices: ClonedVoice[]) => {
    try {
      localStorage.setItem('clonedVoices', JSON.stringify(voices));
    } catch (error) {
      console.error('Failed to save cloned voices:', error);
    }
  };

  const handleVoiceCloned = (voiceData: any) => {
    const newVoice: ClonedVoice = {
      id: `cloned-${Date.now()}`,
      name: voiceData.name || `Cloned Voice ${clonedVoices.length + 1}`,
      voiceId: voiceData.voiceId || 'default',
      sampleText: voiceData.sampleText || 'Hello',
      voiceType: voiceData.voiceType || 'web-speech-api',
      timestamp: Date.now()
    };

    const updated = [...clonedVoices, newVoice];
    setClonedVoices(updated);
    saveClonedVoices(updated);
    setSelectedClonedVoice(newVoice.id);
    alert('✅ Voice cloned successfully! You can now use it in the Voice Selector.');
  };

  const deleteClonedVoice = (id: string) => {
    const updated = clonedVoices.filter(v => v.id !== id);
    setClonedVoices(updated);
    saveClonedVoices(updated);
    if (selectedClonedVoice === id) {
      setSelectedClonedVoice(null);
    }
  };

  // ============================================
  // VOICE LIST & LANGUAGE HELPERS
  // ============================================
  const loadAvailableVoices = async () => {
    setIsLoadingVoices(true);
    try {
      const response = await fetch('/api/voices');
      const data = await response.json();

      if (data.success && data.voices) {
        setAvailableVoices(data.voices);
      }
    } catch (error) {
      console.error('Failed to load voices:', error);
    } finally {
      setIsLoadingVoices(false);
    }
  };

  const handleVoiceChange = (voice: string) => {
    if (voice.startsWith('cloned-')) {
      setSelectedClonedVoice(voice);
      setSelectedVoice(voice);
    } else {
      setSelectedClonedVoice(null);
      setSelectedVoice(voice);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('preferredVoice', voice);
      }
      // Keep language dropdown aligned with chosen voice
      if (/aasing|sinji|danny/i.test(voice)) {
        setLanguage('Cantonese');
      } else if (/tingting|ting-ting|han|lili|tiantian/i.test(voice)) {
        setLanguage('Mandarin');
      } else if (/samantha|victoria|alex|fred|nick/i.test(voice)) {
        setLanguage('English');
      }
    }
  };

  const handleLanguageChange = (newLang: 'Cantonese' | 'Mandarin' | 'English') => {
    setLanguage(newLang);
    loadAvailableVoices();
  };

  const containsChinese = (text: string): boolean => {
    return /[\u4e00-\u9fff]/.test(text);
  };

  const isChineseText = (text: string): boolean => {
    const chineseChars = text.match(/[\u4e00-\u9fff]/g) || [];
    const totalChars = text.replace(/\s/g, '').length;
    return totalChars > 0 && (chineseChars.length / totalChars) > 0.3;
  };

  const getLanguageWarning = () => {
    const hasChinese = containsChinese(script);
    const hasEnglish = /[a-zA-Z]/.test(script);
    const isChinese = isChineseText(script);

    if (isChinese && language === 'English') {
      return '⚠️ Warning: You have Chinese text but selected English voice. This will not pronounce correctly. Please select Cantonese or Mandarin.';
    }
    if (hasEnglish && (language === 'Cantonese' || language === 'Mandarin') && !hasChinese) {
      return '⚠️ Warning: You have English text but selected Chinese voice. This may not pronounce correctly.';
    }
    if (hasChinese && hasEnglish && language === 'English') {
      return '⚠️ Warning: Mixed language detected. Please select the primary language for best results.';
    }
    return null;
  };

  const languageCodeMap: Record<string, string> = {
    'Cantonese': 'zh-HK',
    'Mandarin': 'zh-CN',
    'English': 'en-US'
  };

  // ============================================
  // AUDIO FILE UPLOAD FUNCTIONS
  // ============================================
  const handleAudioFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('audio/')) {
      alert('Please upload an audio file (MP3, WAV, M4A, etc.)');
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      alert('File size too large. Maximum 50MB.');
      return;
    }

    setUploadedAudioFile(file);
    setIsAudioUploaded(true);

    const url = URL.createObjectURL(file);
    setUploadedAudioUrl(url);

    const audio = new Audio();
    audio.src = url;
    audio.onloadedmetadata = () => {
      setAudioDuration(audio.duration);
    };
  };

  const clearUploadedAudio = () => {
    if (uploadedAudioUrl) {
      URL.revokeObjectURL(uploadedAudioUrl);
    }
    setUploadedAudioFile(null);
    setUploadedAudioUrl(null);
    setIsAudioUploaded(false);
    setAudioDuration(0);
    if (audioFileInputRef.current) {
      audioFileInputRef.current.value = '';
    }
  };

  // ============================================
  // SURVEY FUNCTIONS
  // ============================================
  const handleSurveySubmit = async () => {
    if (survey.selectedOptions.length === 0 && !survey.customFeedback.trim()) {
      alert('Please select at least one option or provide feedback.');
      return;
    }

    setSurvey(prev => ({ ...prev, isSubmitting: true }));

    try {
      const userEmail = propUser?.email || 'anonymous@user.com';
      const userName = propUser?.user_metadata?.full_name || propUser?.email?.split('@')[0] || 'Anonymous';

      const selectedLabels = surveyOptions
        .filter(opt => survey.selectedOptions.includes(opt.id))
        .map(opt => `• ${opt.label}`)
        .join('\n');

      const emailBody = `
        🎯 Digital Twin Feature Request

        User: ${userName}
        Email: ${userEmail}
        Date: ${new Date().toLocaleString()}

        Selected Features:
        ${selectedLabels || 'None selected'}

        Additional Feedback:
        ${survey.customFeedback || 'None provided'}

        ---
        This survey was submitted from the Voice Provider Studio.
      `;

      const response = await fetch('/api/send-survey', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: 'vibeailink@gmail.com',
          subject: `🎯 Digital Twin Feature Request - ${userName}`,
          body: emailBody,
          userEmail: userEmail,
          userName: userName,
          selectedFeatures: survey.selectedOptions,
          feedback: survey.customFeedback,
        }),
      });

      if (response.ok) {
        setSurvey(prev => ({ ...prev, submitted: true, isSubmitting: false }));
        setTimeout(() => {
          setSurvey(prev => ({ ...prev, isOpen: false, submitted: false, selectedOptions: [], customFeedback: '' }));
        }, 3000);
      } else {
        throw new Error('Failed to send survey');
      }
    } catch (error) {
      console.error('Survey submission error:', error);
      alert('Failed to submit survey. Please try again or email us directly at vibeailink@gmail.com');
      setSurvey(prev => ({ ...prev, isSubmitting: false }));
    }
  };

  // ============================================
  // USE EFFECTS
  // ============================================
  useEffect(() => {
    if (isOpen) {
      loadAvailableVoices();
      loadClonedVoices();
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (audioRef.current?.src) {
        URL.revokeObjectURL(audioRef.current.src);
      }
      if (uploadedAudioUrlRef.current) {
        URL.revokeObjectURL(uploadedAudioUrlRef.current);
      }
      if (isWebSpeechAvailable) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isWebSpeechAvailable]);

  if (!isOpen) return null;

  // ============================================
  // EVENT HANDLERS
  // ============================================
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const fileName = file.name.toLowerCase();
    if (fileName.endsWith('.txt') || fileName.endsWith('.docx')) {
      const text = await file.text();
      setScript(text);
      if (isChineseText(text)) {
        setLanguage('Cantonese');
      }
    }
  };

  const handleAudioPreview = async () => {
    if (uploadedAudioUrl) {
      if (audioRef.current) {
        audioRef.current.src = uploadedAudioUrl;
        audioRef.current.load();
        try {
          await audioRef.current.play();
          setIsPlayingAudio(true);
        } catch (playError) {
          console.error('Play error:', playError);
          setPreviewError('Failed to play uploaded audio.');
        }
      }
      return;
    }

    if (!script.trim()) {
      alert("Please enter some script text first.");
      return;
    }

    if (isWeb || isMobileDevice) {
      setIsPreviewing(true);
      setPreviewError(null);
      try {
        const previewText = script.slice(0, 200);
        await speakWithWebSpeech(previewText);
      } catch (err) {
        console.error('Web Speech preview error:', err);
        setPreviewError('Failed to play audio preview.');
        alert(`Preview failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
      } finally {
        setIsPreviewing(false);
      }
      return;
    }

    if (isChineseText(script) && language === 'English') {
      const confirmSwitch = confirm(
        "You have Chinese text but selected English voice. This will not pronounce correctly. Would you like to switch to Cantonese or Mandarin?"
      );
      if (confirmSwitch) {
        setLanguage('Cantonese');
        await loadAvailableVoices();
      }
    }

    setIsPreviewing(true);
    setPreviewError(null);

    const langCode = languageCodeMap[language] || 'zh-HK';

    try {
      const res = await fetch('/api/youtube/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          script: script.slice(0, 200),
          language,
          langCode,
          speed,
          voiceType,
          selectedVoice,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP ${res.status}: ${res.statusText}`);
      }

      const blob = await res.blob();

      if (!blob || blob.size === 0) {
        throw new Error("Generated audio is empty");
      }

      if (audioRef.current?.src) {
        URL.revokeObjectURL(audioRef.current.src);
      }

      const url = URL.createObjectURL(blob);

      if (audioRef.current) {
        audioRef.current.src = url;
        audioRef.current.load();

        try {
          await audioRef.current.play();
          setIsPlayingAudio(true);
        } catch (playError) {
          console.error('Play error:', playError);
          setPreviewError('Failed to play audio. Click play button manually.');
        }
      }
    } catch (err) {
      console.error('Preview error:', err);
      setPreviewError(err instanceof Error ? err.message : 'Preview failed');
      alert(`Preview failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleGenerate = async () => {
    if (uploadedAudioFile) {
      alert('You have uploaded an audio file. Use the preview to listen, or generate subtitles from the script.');
      return;
    }

    let activeUser = propUser;
    if (!activeUser) {
      const { data: { session } } = await supabase.auth.getSession();
      activeUser = session?.user || null;
    }

    if (!activeUser) {
      alert("Please login first.");
      return;
    }

    if (!script.trim()) {
      alert("Please provide or upload a script.");
      return;
    }

    if (isChineseText(script) && language === 'English') {
      const confirmSwitch = confirm(
        "You have Chinese text but selected English voice. This will not pronounce correctly. Would you like to switch to Cantonese or Mandarin?"
      );
      if (confirmSwitch) {
        setLanguage('Cantonese');
        await loadAvailableVoices();
      }
    }

    setIsLoading(true);

    const langCode = languageCodeMap[language] || 'zh-HK';

    try {
      const voiceRes = await fetch('/api/youtube/voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: activeUser.id,
          script,
          language,
          langCode,
          useGateway: voiceType === 'gateway',
          speed,
          selectedVoice,
          format: downloadFormat,
          scenePause: enableScenePause ? scenePause : 0,
        }),
      });

      const voiceData = await voiceRes.json();

      if (voiceData.success) {
        const cleanAudio = voiceData.audio.replace(/\s/g, '');
        setGeneratedMp3Base64(cleanAudio);

        const actualDuration = voiceData.duration || 0;
        setAudioDuration(actualDuration);

        const subRes = await fetch('/api/youtube/subtitles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            script,
            language,
            langCode,
            targetLanguage: targetLanguage !== 'None' ? targetLanguage : undefined,
            totalDuration: actualDuration,
          }),
        });

        const subData = await subRes.json();

        if (subData.success) {
          setGeneratedSrt(subData.srt);
          setGeneratedChapters(subData.youtubeChapters);
          setGeneratedSegments(subData.segments || []);
        } else {
          console.warn('Subtitle generation warning:', subData.error);
        }
      } else {
        alert(voiceData.error || "Voice generation failed.");
        setIsLoading(false);
        return;
      }
    } catch (err) {
      console.error('Generation failed:', err);
      alert('Generation failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const downloadFile = (content: string, filename: string, type: string) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadAudio = () => {
    if (!generatedMp3Base64) {
      alert('No audio data available. Please generate audio first.');
      return;
    }

    const timestamp = Date.now();
    const extension = downloadFormat === 'mp3' ? 'mp3' : 'wav';
    const mimeType = downloadFormat === 'mp3' ? 'audio/mpeg' : 'audio/wav';
    const filename = `vibeailink_voice_${timestamp}.${extension}`;

    try {
      const cleanBase64 = generatedMp3Base64.replace(/\s/g, '');
      const dataUrl = `data:${mimeType};base64,${cleanBase64}`;

      fetch(dataUrl)
        .then(response => response.blob())
        .then(blob => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 5000);
        })
        .catch(error => {
          console.error('Download error:', error);
          alert('Failed to download audio. Please try again.');
        });
    } catch (error) {
      console.error('Download error:', error);
      alert('Failed to download audio. Please try again.');
    }
  };

  const downloadScript = () => {
    const timestamp = Date.now();
    const filename = `vibeailink_script_${timestamp}.txt`;
    downloadFile(script, filename, 'text/plain');
  };

  const downloadSubtitles = () => {
    const timestamp = Date.now();
    const filename = `vibeailink_subtitle_${timestamp}.srt`;
    downloadFile(generatedSrt || '', filename, 'text/plain');
  };

  const charCount = script.length;
  const baseCredits = charCount < 500 ? 2 : (charCount > 2000 ? 10 : 5);
  const estimatedCredits = voiceType === 'gateway' ? baseCredits * 2 : baseCredits;

  const formatDurationDisplay = (seconds: number): string => {
    if (!seconds || seconds === 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // ============================================
  // RENDER
  // ============================================
  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
      padding: '16px',
      overflow: 'hidden'
    }}>
      <div style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '16px',
        width: '100%',
        maxWidth: '640px',
        maxHeight: '90vh',
        display: 'flex',
        flexDirection: 'column',
        padding: '16px',
        paddingBottom: '16px',
        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
        border: '1px solid #E5E7EB',
        position: 'relative',
        overflow: 'hidden'
      }}>
        {/* Header */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '10px',
          flexShrink: 0,
          paddingBottom: '10px',
          borderBottom: '1px solid #E5E7EB'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles color="#8B5CF6" size={18} />
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '600', color: '#111827' }}>
              Voice Provider
            </h3>
          </div>
          <button
            onClick={onClose}
            style={{
              background: '#F3F4F6',
              border: 'none',
              cursor: 'pointer',
              color: '#374151',
              padding: '6px 10px',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minWidth: '36px',
              minHeight: '36px',
              fontSize: '16px',
              fontWeight: 'bold',
              flexShrink: 0
            }}
          >
            ✕
          </button>
        </div>

        {/* Scrollable Content Area */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          paddingRight: '4px',
          WebkitOverflowScrolling: 'touch'
        }}>
          {/* Script Area */}
          <div style={{ marginBottom: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <label style={{ fontSize: '11px', fontWeight: '500', color: '#374151' }}>Script Content</label>
              <div style={{ display: 'flex', gap: '4px' }}>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '3px', background: '#F3F4F6',
                    border: 'none', padding: '2px 6px', borderRadius: '4px', cursor: 'pointer',
                    fontSize: '9px', color: '#4B5563'
                  }}
                >
                  <FileText size={10} /> Import
                </button>
                <button
                  onClick={() => audioFileInputRef.current?.click()}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '3px', background: '#F3F4F6',
                    border: 'none', padding: '2px 6px', borderRadius: '4px', cursor: 'pointer',
                    fontSize: '9px', color: '#4B5563'
                  }}
                >
                  <FileAudio size={10} /> Upload Audio
                </button>
              </div>
              <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept=".txt,.docx" style={{ display: 'none' }} />
              <input type="file" ref={audioFileInputRef} onChange={handleAudioFileUpload} accept="audio/*" style={{ display: 'none' }} />
            </div>
            <textarea
              value={script}
              onChange={(e) => setScript(e.target.value)}
              placeholder="Paste your script here..."
              rows={3}
              style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #D1D5DB', fontSize: '11px', fontFamily: 'inherit', resize: 'vertical' }}
            />

            {isAudioUploaded && uploadedAudioFile && (
              <div style={{
                marginTop: '4px',
                padding: '4px 8px',
                backgroundColor: '#ECFDF5',
                borderRadius: '6px',
                border: '1px solid #86EFAC',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Music size={12} color="#10B981" />
                  <span style={{ fontSize: '10px', color: '#065F46' }}>
                    {uploadedAudioFile.name} ({(uploadedAudioFile.size / 1024 / 1024).toFixed(1)} MB)
                    {audioDuration > 0 && ` • ${formatDurationDisplay(audioDuration)}`}
                  </span>
                </div>
                <button
                  onClick={clearUploadedAudio}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#EF4444',
                    fontSize: '10px',
                    padding: '2px 6px'
                  }}
                >
                  ✕
                </button>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '3px', fontSize: '9px', color: '#6B7280' }}>
              <span>Characters: {charCount}</span>
              <span>Est. Cost: <strong>{estimatedCredits} Credits</strong></span>
            </div>

            {getLanguageWarning() && (
              <div style={{
                marginTop: '4px',
                padding: '4px 8px',
                backgroundColor: '#FEF3C7',
                border: '1px solid #F59E0B',
                borderRadius: '4px',
                fontSize: '10px',
                color: '#92400E'
              }}>
                {getLanguageWarning()}
              </div>
            )}
          </div>

          {/* Controls */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
            <div>
              <label style={{ fontSize: '10px', fontWeight: '500', color: '#374151', display: 'block', marginBottom: '2px' }}>Voice Language</label>
              <select
                value={language}
                onChange={(e: any) => handleLanguageChange(e.target.value)}
                style={{ width: '100%', padding: '4px 6px', borderRadius: '4px', border: '1px solid #D1D5DB', fontSize: '10px' }}
              >
                <option value="Cantonese">Cantonese</option>
                <option value="Mandarin">Mandarin</option>
                <option value="English">English</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '10px', fontWeight: '500', color: '#374151', display: 'block', marginBottom: '2px' }}>Subtitle Translation</label>
              <select
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
                style={{ width: '100%', padding: '4px 6px', borderRadius: '4px', border: '1px solid #D1D5DB', fontSize: '10px' }}
              >
                <option value="None">None</option>
                <option value="English">English</option>
                <option value="Traditional Chinese">Traditional</option>
                <option value="Simplified Chinese">Simplified</option>
              </select>
            </div>
          </div>

          {/* Voice Engine and Voice Selector */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
            <div>
              <label style={{ fontSize: '10px', fontWeight: '500', color: '#374151', display: 'block', marginBottom: '2px' }}>Voice Engine</label>
              <select
                value={voiceType}
                onChange={(e: any) => setVoiceType(e.target.value)}
                style={{ width: '100%', padding: '4px 6px', borderRadius: '4px', border: '1px solid #D1D5DB', fontSize: '10px' }}
              >
                <option value="local">Local</option>
                <option value="gateway">Gateway</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '10px', fontWeight: '500', color: '#374151', display: 'block', marginBottom: '2px' }}>
                Select Voice {isLoadingVoices && <Loader2 size={10} className="animate-spin" />}
              </label>
              <div style={{ width: '100%' }}>
                <VoiceSelector
                  currentVoice={selectedVoice}
                  onVoiceChange={handleVoiceChange}
                  mode="voice"
                />
              </div>
            </div>
          </div>

          {/* Voice Cloner Button */}
          <button
            onClick={() => setShowVoiceCloner(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              width: '100%',
              padding: '6px',
              borderRadius: '6px',
              border: '1px solid #9333EA',
              backgroundColor: '#F5F3FF',
              color: '#7C3AED',
              cursor: 'pointer',
              fontSize: '10px',
              fontWeight: '500',
              marginBottom: '8px',
              transition: 'all 0.2s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#EDE9FE';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#F5F3FF';
            }}
          >
            <Mic size={14} /> 🎤 Clone Voice {clonedVoices.length > 0 && `(${clonedVoices.length})`}
          </button>

          {/* Cloned Voices List */}
          {clonedVoices.length > 0 && (
            <div style={{
              marginBottom: '8px',
              padding: '6px 8px',
              backgroundColor: '#F9FAFB',
              borderRadius: '6px',
              border: '1px solid #E5E7EB'
            }}>
              <div style={{ fontSize: '9px', fontWeight: '600', color: '#6B7280', marginBottom: '4px' }}>
                🎤 Cloned Voices
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                {clonedVoices.map((voice) => (
                  <div
                    key={voice.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      backgroundColor: selectedClonedVoice === voice.id ? '#EDE9FE' : 'white',
                      border: selectedClonedVoice === voice.id ? '1px solid #9333EA' : '1px solid #E5E7EB',
                      fontSize: '9px'
                    }}
                  >
                    <button
                      onClick={() => handleVoiceChange(voice.id)}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        color: selectedClonedVoice === voice.id ? '#7C3AED' : '#374151',
                        padding: '2px 4px',
                        fontSize: '9px',
                        fontWeight: selectedClonedVoice === voice.id ? '600' : '400'
                      }}
                    >
                      {voice.name}
                    </button>
                    <button
                      onClick={() => deleteClonedVoice(voice.id)}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        color: '#EF4444',
                        padding: '2px 4px',
                        fontSize: '10px'
                      }}
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Speed Control */}
          <div style={{ marginBottom: '8px' }}>
            <label style={{
              fontSize: '10px',
              fontWeight: '500',
              color: '#374151',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              marginBottom: '2px'
            }}>
              <Gauge size={12} />
              Speed: <span style={{ fontWeight: 'bold', color: '#2563EB' }}>{speed.toFixed(1)}x</span>
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '8px', color: '#6B7280' }}>🐢</span>
              <input
                type="range"
                min="0.5"
                max="1.5"
                step="0.05"
                value={speed}
                onChange={(e) => setSpeed(parseFloat(e.target.value))}
                style={{
                  flex: 1,
                  height: '3px',
                  borderRadius: '2px',
                  backgroundColor: '#E5E7EB',
                  outline: 'none',
                  WebkitAppearance: 'none'
                }}
              />
              <span style={{ fontSize: '8px', color: '#6B7280' }}>🐇</span>
            </div>
          </div>

          {/* Scene Pause */}
          <div style={{ marginBottom: '8px' }}>
            <label style={{
              fontSize: '10px',
              fontWeight: '500',
              color: '#374151',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              marginBottom: '2px'
            }}>
              <span style={{ fontSize: '12px' }}>🎬</span> Scene Pauses
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '9px',
                cursor: 'pointer',
                color: enableScenePause ? '#2563EB' : '#6B7280'
              }}>
                <input
                  type="checkbox"
                  checked={enableScenePause}
                  onChange={(e) => {
                    setEnableScenePause(e.target.checked);
                    if (!e.target.checked) setScenePause(0);
                  }}
                  style={{ cursor: 'pointer' }}
                />
                Enable
              </label>
              {enableScenePause && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flex: 1 }}>
                  <span style={{ fontSize: '8px', color: '#6B7280' }}>⏱️</span>
                  <input
                    type="range"
                    min="0.5"
                    max="5"
                    step="0.5"
                    value={scenePause}
                    onChange={(e) => setScenePause(parseFloat(e.target.value))}
                    style={{
                      flex: 1,
                      height: '3px',
                      borderRadius: '2px',
                      backgroundColor: '#E5E7EB',
                      outline: 'none',
                      WebkitAppearance: 'none'
                    }}
                  />
                  <span style={{ fontSize: '9px', fontWeight: 'bold', color: '#2563EB', minWidth: '22px' }}>
                    {scenePause}s
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Preview Button */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px', padding: '4px 8px', background: '#F9FAFB', borderRadius: '6px' }}>
            <button
              onClick={handleAudioPreview}
              disabled={isPreviewing || (!script.trim() && !uploadedAudioFile)}
              style={{
                display: 'flex', alignItems: 'center', gap: '3px', padding: '4px 10px',
                borderRadius: '12px', border: '1px solid #10B981', background: '#ECFDF5',
                color: '#047857', cursor: 'pointer', fontSize: '10px', fontWeight: '600'
              }}
            >
              {isPreviewing ? <Loader2 size={10} className="animate-spin" /> : (isPlayingAudio ? <Pause size={10} /> : <Play size={10} />)}
              {uploadedAudioFile ? 'Play' : `Preview ${language}`}
            </button>
            <audio
              ref={audioRef}
              onEnded={() => setIsPlayingAudio(false)}
              onError={(e) => {
                console.error('Audio error:', e);
                setPreviewError('Audio playback error');
              }}
              style={{ display: 'none' }}
            />
            {previewError && (
              <span style={{ fontSize: '9px', color: '#EF4444' }}>{previewError}</span>
            )}
            {selectedVoice && !uploadedAudioFile && (
              <span style={{ fontSize: '9px', color: '#6B7280', marginLeft: 'auto' }}>
                {selectedVoice}
              </span>
            )}
          </div>
        </div>

        {/* Bottom Fixed Area */}
        <div style={{
          flexShrink: 0,
          paddingTop: '8px',
          borderTop: '1px solid #E5E7EB',
          marginTop: '4px'
        }}>
          <button
            onClick={handleGenerate}
            disabled={isLoading || isAudioUploaded}
            style={{
              width: '100%', padding: '8px', borderRadius: '8px',
              backgroundColor: isAudioUploaded ? '#9CA3AF' : '#10B981',
              color: 'white', border: 'none',
              fontWeight: '600', fontSize: '12px', cursor: isAudioUploaded ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
              opacity: isAudioUploaded ? 0.6 : 1
            }}
          >
            {isLoading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {isLoading ? 'Generating...' : isAudioUploaded ? 'Audio Uploaded' : `Generate (${estimatedCredits} Credits)`}
          </button>

          {generatedMp3Base64 && (
            <div style={{ marginTop: '8px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '4px' }}>
                <button
                  onClick={downloadScript}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '3px',
                    padding: '4px', borderRadius: '4px', border: '1px solid #D1D5DB',
                    background: '#FFFFFF', fontSize: '9px', cursor: 'pointer'
                  }}
                >
                  <FileText size={10} /> Script
                </button>

                <button
                  onClick={downloadAudio}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '3px',
                    padding: '4px', borderRadius: '4px', border: 'none',
                    background: '#10B981', color: 'white', fontSize: '9px', cursor: 'pointer'
                  }}
                >
                  <Music size={10} /> {downloadFormat.toUpperCase()}
                </button>

                <button
                  onClick={downloadSubtitles}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '3px',
                    padding: '4px', borderRadius: '4px', border: 'none',
                    background: '#3B82F6', color: 'white', fontSize: '9px', cursor: 'pointer'
                  }}
                >
                  <Video size={10} /> Subtitles
                </button>

                <button
                  onClick={() => setSurvey(prev => ({ ...prev, isOpen: true }))}
                  style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '3px',
                    padding: '4px', borderRadius: '4px', border: 'none',
                    background: 'linear-gradient(135deg, #9333EA 0%, #7C3AED 100%)',
                    color: 'white', fontSize: '9px', cursor: 'pointer', fontWeight: '500',
                    position: 'relative'
                  }}
                >
                  <span style={{
                    position: 'absolute', top: '-1px', right: '-1px',
                    background: '#EF4444', color: 'white', fontSize: '5px',
                    fontWeight: 'bold', padding: '1px 3px', borderRadius: '6px'
                  }}>
                    NEW
                  </span>
                  <User size={10} /> Twin
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Voice Cloner Modal */}
      {showVoiceCloner && (
        <VoiceCloner
          isOpen={showVoiceCloner}
          onClose={() => setShowVoiceCloner(false)}
          onVoiceCloned={handleVoiceCloned}
        />
      )}

      {/* Digital Twin Survey Modal */}
      {survey.isOpen && (
        <div
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 9999, padding: '20px', animation: 'fadeIn 0.3s ease'
          }}
          onClick={() => {
            if (!survey.submitted) {
              setSurvey(prev => ({ ...prev, isOpen: false }));
            }
          }}
        >
          <div
            style={{
              backgroundColor: '#FFFFFF', borderRadius: '24px', maxWidth: '500px',
              width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '32px',
              boxShadow: '0 40px 80px -20px rgba(0,0,0,0.4)', position: 'relative',
              animation: 'slideUp 0.3s ease'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {survey.submitted ? (
              <div style={{ textAlign: 'center', padding: '20px 0' }}>
                <div style={{
                  fontSize: '60px', marginBottom: '16px',
                  background: 'linear-gradient(135deg, #9333EA, #7C3AED)',
                  borderRadius: '50%', width: '80px', height: '80px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  margin: '0 auto 20px auto'
                }}>
                  ✅
                </div>
                <h3 style={{ fontSize: '22px', fontWeight: 'bold', color: '#0F172A', margin: '0 0 8px 0' }}>
                  Thank You! 🎉
                </h3>
                <p style={{ fontSize: '14px', color: '#64748B', margin: '0 0 20px 0', lineHeight: '1.6' }}>
                  Your feedback has been sent successfully!<br />
                  We'll keep you updated on the Digital Twin feature development.
                </p>
                <button
                  onClick={() => {
                    setSurvey(prev => ({ ...prev, isOpen: false, submitted: false, selectedOptions: [], customFeedback: '' }));
                  }}
                  style={{
                    background: 'linear-gradient(135deg, #9333EA 0%, #7C3AED 100%)',
                    color: 'white', border: 'none', borderRadius: '12px',
                    padding: '12px 32px', fontSize: '14px', fontWeight: '600', cursor: 'pointer'
                  }}
                >
                  Close
                </button>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <User size={24} color="#9333EA" />
                      <h3 style={{ fontSize: '20px', fontWeight: 'bold', color: '#0F172A', margin: 0 }}>
                        🎯 Digital Twin
                      </h3>
                      <span style={{
                        background: 'linear-gradient(135deg, #9333EA, #7C3AED)',
                        color: 'white', fontSize: '9px', fontWeight: '700',
                        padding: '2px 10px', borderRadius: '100px'
                      }}>
                        COMING SOON
                      </span>
                    </div>
                    <p style={{ fontSize: '13px', color: '#64748B', margin: '4px 0 0 0' }}>
                      Help us build the perfect Digital Twin feature for you!
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      if (!survey.submitted) {
                        setSurvey(prev => ({ ...prev, isOpen: false }));
                      }
                    }}
                    style={{
                      background: '#F1F5F9', border: 'none', borderRadius: '50%',
                      width: '32px', height: '32px', display: 'flex',
                      alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
                    }}
                  >
                    <X size={16} color="#64748B" />
                  </button>
                </div>

                <div style={{
                  background: '#F5F3FF', borderRadius: '12px', padding: '12px 16px',
                  marginBottom: '20px', border: '1px solid #E9D5FF'
                }}>
                  <p style={{ fontSize: '12px', color: '#6B21A8', margin: 0, lineHeight: '1.5' }}>
                    💡 <strong>Imagine:</strong> Upload a photo, and watch it come alive to speak your script.
                    Perfect for YouTube intros, tutorials, and marketing videos!
                  </p>
                </div>

                <div style={{ marginBottom: '20px' }}>
                  <p style={{ fontSize: '13px', fontWeight: '600', color: '#0F172A', margin: '0 0 12px 0' }}>
                    What would you use Digital Twin for? (Select all that apply)
                  </p>
                  <div style={{ display: 'grid', gap: '8px' }}>
                    {surveyOptions.map((option) => (
                      <label
                        key={option.id}
                        style={{
                          display: 'flex', alignItems: 'center', gap: '10px',
                          padding: '10px 14px',
                          backgroundColor: survey.selectedOptions.includes(option.id) ? '#F5F3FF' : '#F8FAFC',
                          borderRadius: '10px', cursor: 'pointer',
                          border: survey.selectedOptions.includes(option.id) ? '2px solid #9333EA' : '1px solid #E2E8F0',
                          transition: 'all 0.2s ease'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={survey.selectedOptions.includes(option.id)}
                          onChange={() =>
                            setSurvey(prev => ({
                              ...prev,
                              selectedOptions: prev.selectedOptions.includes(option.id)
                                ? prev.selectedOptions.filter(id => id !== option.id)
                                : [...prev.selectedOptions, option.id]
                            }))
                          }
                          style={{ display: 'none' }}
                        />
                        <span style={{ fontSize: '16px', color: survey.selectedOptions.includes(option.id) ? '#9333EA' : '#94A3B8' }}>
                          {survey.selectedOptions.includes(option.id) ? '☑️' : '☐'}
                        </span>
                        <span style={{ fontSize: '13px', color: '#1E293B' }}>{option.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div style={{ marginBottom: '20px' }}>
                  <label style={{ fontSize: '13px', fontWeight: '600', color: '#0F172A', display: 'block', marginBottom: '6px' }}>
                    Additional Feedback 💬
                  </label>
                  <textarea
                    value={survey.customFeedback}
                    onChange={(e) => setSurvey(prev => ({ ...prev, customFeedback: e.target.value }))}
                    placeholder="Share your ideas, feature requests, or anything else..."
                    rows={3}
                    style={{
                      width: '100%', padding: '10px 14px', border: '1px solid #E2E8F0',
                      borderRadius: '10px', fontSize: '13px', fontFamily: 'inherit',
                      resize: 'vertical', backgroundColor: '#F8FAFC', transition: 'border 0.2s ease'
                    }}
                    onFocus={(e) => e.target.style.border = '2px solid #9333EA'}
                    onBlur={(e) => e.target.style.border = '1px solid #E2E8F0'}
                  />
                </div>

                <button
                  onClick={handleSurveySubmit}
                  disabled={survey.isSubmitting}
                  style={{
                    width: '100%', padding: '12px',
                    background: survey.isSubmitting ? '#9CA3AF' : 'linear-gradient(135deg, #9333EA 0%, #7C3AED 100%)',
                    color: 'white', border: 'none', borderRadius: '12px',
                    fontSize: '14px', fontWeight: '600',
                    cursor: survey.isSubmitting ? 'not-allowed' : 'pointer',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
                  }}
                >
                  {survey.isSubmitting ? (
                    <>
                      <Loader2 size={18} className="animate-spin" /> Submitting...
                    </>
                  ) : (
                    <>
                      <Send size={18} /> Submit Feedback
                    </>
                  )}
                </button>

                <p style={{
                  fontSize: '10px', color: '#94A3B8', textAlign: 'center',
                  margin: '12px 0 0 0', display: 'flex', alignItems: 'center',
                  justifyContent: 'center', gap: '4px'
                }}>
                  <Mail size={12} /> Your feedback will be sent to vibeailink@gmail.com
                </p>
              </>
            )}
          </div>
        </div>
      )}

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin {
          animation: spin 1s linear infinite;
        }
        input[type="range"] {
          -webkit-appearance: none;
          appearance: none;
        }
        input[type="range"]::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 12px;
          height: 12px;
          border-radius: 50%;
          background: #10B981;
          cursor: pointer;
          border: 2px solid white;
          box-shadow: 0 1px 3px rgba(0,0,0,0.2);
        }
        input[type="range"]::-moz-range-thumb {
          width: 12px;
          height: 12px;
          border-radius: 50%;
          background: #10B981;
          cursor: pointer;
          border: 2px solid white;
          box-shadow: 0 1px 3px rgba(0,0,0,0.2);
        }
      `}</style>
    </div>
  );
};
