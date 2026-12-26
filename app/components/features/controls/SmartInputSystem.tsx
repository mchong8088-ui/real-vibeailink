"use client";
import React, { useState, useRef, useEffect } from 'react';

interface SmartInputSystemProps {
  langKey: string;
  onAnalyze: (ticker: string, attachments?: any[], useAI?: boolean) => void;
  onPlusClick: () => void;
  systemInfo: any;
  analysisText?: string;
  voiceLanguage?: string;
  placeholder?: string;
}

const CANTONESE_VOICES = ['aasing (enhanced)', 'aasing', 'sinji', 'danny'];
const MANDARIN_VOICES = ['tingting', 'ting-ting', 'han (enhanced)', 'lili (enhanced)', 'tiantian (enhanced)'];
const TAIWANESE_VOICES = ['meijia', 'mei-jia', 'meijia (premium)'];

const normalizeVoiceName = (value: string) =>
  value.toLowerCase().replace(/[\s()-]/g, '');

const resolveVoiceCategory = (
  voiceValue: string,
  fallbackLangKey: string
): 'Cantonese' | 'Mandarin' | 'Taiwanese' | 'English' => {
  const lower = voiceValue.toLowerCase().trim();
  const normalized = normalizeVoiceName(voiceValue);

  if (
    lower === 'cantonese' ||
    lower === 'zh-hk' ||
    lower === 'yue' ||
    CANTONESE_VOICES.some(v => normalized.includes(normalizeVoiceName(v)))
  ) {
    return 'Cantonese';
  }

  if (
    lower === 'taiwanese' ||
    lower === 'zh-tw' ||
    TAIWANESE_VOICES.some(v => normalized.includes(normalizeVoiceName(v)))
  ) {
    return 'Taiwanese';
  }

  if (
    lower === 'mandarin' ||
    lower === 'zh-cn' ||
    MANDARIN_VOICES.some(v => normalized.includes(normalizeVoiceName(v)))
  ) {
    return 'Mandarin';
  }

  if (lower === 'english' || lower.startsWith('en')) {
    return 'English';
  }

  if (fallbackLangKey === 'Cantonese' || fallbackLangKey === 'Traditional Chinese') {
    return 'Cantonese';
  }
  if (fallbackLangKey === '简体中文' || fallbackLangKey === 'Simplified Chinese') {
    return 'Mandarin';
  }

  return 'English';
};

export const SmartInputSystem: React.FC<SmartInputSystemProps> = ({
  langKey,
  onAnalyze,
  onPlusClick,
  systemInfo,
  analysisText,
  voiceLanguage = 'English',
  placeholder,
}) => {
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [attachments, setAttachments] = useState<any[]>([]);
  const [useAIEnhancement, setUseAIEnhancement] = useState(false);
  const [recognition, setRecognition] = useState<any>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const [voicesReady, setVoicesReady] = useState(false);

  const isCantoneseUi = langKey === 'Cantonese' || langKey === 'Traditional Chinese';
  const isSimplifiedUi = langKey === '简体中文' || langKey === 'Simplified Chinese';

  // Helper: Wait for system/browser voices to load
  const waitForVoices = (): Promise<SpeechSynthesisVoice[]> => {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve([]);
        return;
      }
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        setVoicesReady(true);
        resolve(voices);
        return;
      }

      let settled = false;
      const finish = (loaded: SpeechSynthesisVoice[]) => {
        if (settled) return;
        settled = true;
        if (loaded.length > 0) setVoicesReady(true);
        resolve(loaded);
      };

      const prevHandler = window.speechSynthesis.onvoiceschanged;
      window.speechSynthesis.onvoiceschanged = (ev) => {
        if (typeof prevHandler === 'function') prevHandler.call(window.speechSynthesis, ev);
        finish(window.speechSynthesis.getVoices());
      };

      setTimeout(() => {
        finish(window.speechSynthesis.getVoices());
      }, 1000);
    });
  };

  // Get intro message based on resolved voice category
  const getIntroMessage = (category: 'Cantonese' | 'Mandarin' | 'Taiwanese' | 'English'): string => {
    if (category === 'Cantonese') {
      return "你好，我哋係米高和杜麗莎，你嘅財務和市場分析員，好高興為你報告。";
    }
    if (category === 'Mandarin') {
      return "你好，我们是米高和杜丽莎，你的财务和市场分析师，很高兴为你报告。";
    }
    if (category === 'Taiwanese') {
      return "你好，我們是米高和杜麗莎，你的財務和市場分析員，很高興為你報告。";
    }
    return "Hello, this is Michael and Teresa, your Finance and Market Analysts, here to give you the report.";
  };

  // Listen for source selections from SourceMenu
  useEffect(() => {
    const handleSourceSelect = (event: CustomEvent) => {
      const { sourceType, sourceData } = event.detail;
      console.log(`📎 Source selected: ${sourceType}`, sourceData);

      setAttachments(prev => [...prev, {
        type: sourceType,
        data: sourceData,
        timestamp: Date.now()
      }]);

      if (sourceType === 'url') {
        const msg = isCantoneseUi ? `已添加連結: ${sourceData.substring(0, 50)}...` :
                    isSimplifiedUi ? `已添加链接: ${sourceData.substring(0, 50)}...` :
                    `Added link: ${sourceData.substring(0, 50)}...`;
        alert(msg);
      } else if (sourceType === 'file' || sourceType === 'photo') {
        const msg = isCantoneseUi ? `已添加文件: ${sourceData.name}` :
                    isSimplifiedUi ? `已添加文件: ${sourceData.name}` :
                    `Added file: ${sourceData.name}`;
        alert(msg);
      }
    };

    window.addEventListener('source-select', handleSourceSelect as EventListener);
    return () => {
      window.removeEventListener('source-select', handleSourceSelect as EventListener);
    };
  }, [isCantoneseUi, isSimplifiedUi]);

  // Prepare text for TTS (cleans up markdown, emojis, formats numbers)
  const prepareTextForTTS = (text: string, category: 'Cantonese' | 'Mandarin' | 'Taiwanese' | 'English'): string => {
    let result = text;

    // Remove emojis
    result = result.replace(/[\u{1F600}-\u{1F6FF}]/gu, '');
    result = result.replace(/[\u{1F300}-\u{1F5FF}]/gu, '');
    result = result.replace(/[⭐]/g, '');
    result = result.replace(/📈/g, '');
    result = result.replace(/📉/g, '');
    result = result.replace(/📊/g, '');
    result = result.replace(/⚠️/g, '');
    result = result.replace(/✅/g, '');
    result = result.replace(/📋/g, '');
    result = result.replace(/🔗/g, '');
    result = result.replace(/📤/g, '');
    result = result.replace(/▶/g, '');
    result = result.replace(/▼/g, '');

    // Remove markdown
    result = result.replace(/\*\*/g, '');
    result = result.replace(/###/g, '');
    result = result.replace(/##/g, '');
    result = result.replace(/\*/g, '');
    result = result.replace(/•/g, '');

    // Replace line breaks with spaces
    result = result.replace(/\n/g, ' ');

    // Replace colons with natural pauses
    result = result.replace(/:/g, ' ');
    result = result.replace(/：/g, ' ');

    // Handle dashes
    result = result.replace(/(\d+\.?\d*)\s+-\s+([\u4e00-\u9fa5])/g, '$1 $2');
    result = result.replace(/(\d+\.?\d*)\s*-\s*(\d+\.?\d*)/g, '$1至$2');
    result = result.replace(/\s*-\s*/g, ' ');

    if (category === 'Cantonese' || category === 'Taiwanese') {
      result = result.replace(/信心評分: (\d+)% 五顆星 \(非常高\)/g, '信心評分 $1 個巴仙，非常高，五星級');
      result = result.replace(/信心評分: (\d+)% 四顆星 \(高\)/g, '信心評分 $1 個巴仙，高，四星級');
      result = result.replace(/信心評分: (\d+)% 三顆星 \(中等\)/g, '信心評分 $1 個巴仙，中等，三星級');
      result = result.replace(/信心評分: (\d+)% 兩顆星 \(低\)/g, '信心評分 $1 個巴仙，低，兩星級');
      result = result.replace(/信心評分: (\d+)% 一顆星 \(極低\)/g, '信心評分 $1 個巴仙，極低，一星級');
      result = result.replace(/HK\$/g, '港幣');
      result = result.replace(/NT\$/g, '新台幣');
      result = result.replace(/\$/g, '美元');
      result = result.replace(/(\d+)%/g, '$1 個巴仙');
      result = result.replace(/-(\d+\.\d+)%/g, '負 $1 個巴仙');
    } else if (category === 'Mandarin') {
      result = result.replace(/信心评分: (\d+)% 五颗星 \(非常高\)/g, '信心评分 $1 百分之，非常高，五星级');
      result = result.replace(/信心评分: (\d+)% 四颗星 \(高\)/g, '信心评分 $1 百分之，高，四星级');
      result = result.replace(/信心评分: (\d+)% 三颗星 \(中等\)/g, '信心评分 $1 百分之，中等，三星级');
      result = result.replace(/信心评分: (\d+)% 两颗星 \(低\)/g, '信心评分 $1 百分之，低，两星级');
      result = result.replace(/信心评分: (\d+)% 一颗星 \(极低\)/g, '信心评分 $1 百分之，极低，一星级');
      result = result.replace(/HK\$/g, '港币');
      result = result.replace(/NT\$/g, '新台币');
      result = result.replace(/\$/g, '美元');
      result = result.replace(/(\d+)%/g, '$1 百分之');
      result = result.replace(/-(\d+\.\d+)%/g, '负 $1 百分之');
    } else {
      result = result.replace(/Confidence Score: (\d+)% ⭐⭐⭐⭐⭐ \(Very High\)/g, 'Confidence score $1 percent, very high, five stars');
      result = result.replace(/Confidence Score: (\d+)% ⭐⭐⭐⭐ \(High\)/g, 'Confidence score $1 percent, high, four stars');
      result = result.replace(/Confidence Score: (\d+)% ⭐⭐⭐ \(Medium\)/g, 'Confidence score $1 percent, medium, three stars');
      result = result.replace(/Confidence Score: (\d+)% ⭐⭐ \(Low\)/g, 'Confidence score $1 percent, low, two stars');
      result = result.replace(/Confidence Score: (\d+)% ⭐ \(Very Low\)/g, 'Confidence score $1 percent, very low, one star');
      result = result.replace(/HK\$/g, 'Hong Kong dollars');
      result = result.replace(/NT\$/g, 'New Taiwan dollars');
      result = result.replace(/\$/g, 'US dollars');
      result = result.replace(/(\d+)%/g, '$1 percent');
      result = result.replace(/-(\d+\.\d+)%/g, 'minus $1 percent');
    }

    result = result.replace(/\s+/g, ' ').trim();
    return result;
  };

  // Initialize voices on component mount
  useEffect(() => {
    waitForVoices();
  }, []);

  // Auto-speak when analysis data arrives (with intro + report)
  useEffect(() => {
    let cancelled = false;

    const speakAnalysis = async () => {
      if (!analysisText || !isSpeaking || isPaused) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

      window.speechSynthesis.cancel();

      const voices = await waitForVoices();
      if (cancelled) return;

      const rawVoicePref =
        voiceLanguage ||
        (typeof localStorage !== 'undefined' ? localStorage.getItem('preferredVoice') : null) ||
        'English';

      const category = resolveVoiceCategory(rawVoicePref, langKey);
      const normalizedPref = normalizeVoiceName(rawVoicePref);

      const intro = getIntroMessage(category);
      const cleanedReport = prepareTextForTTS(analysisText, category);
      const fullText = `${intro} ${cleanedReport}`.slice(0, 1500);

      const utterance = new SpeechSynthesisUtterance(fullText);

      // 1. Exact/partial match against the user's chosen voice name (e.g., "Aasing (Enhanced)", "Sinji")
      let selectedVoice: SpeechSynthesisVoice | undefined = voices.find(
        v => normalizeVoiceName(v.name) === normalizedPref || normalizeVoiceName(v.name).includes(normalizedPref)
      );

      // 2. Category fallback if exact voice name isn't present in this browser
      if (!selectedVoice) {
        if (category === 'Cantonese') {
          utterance.lang = 'zh-HK';
          selectedVoice =
            voices.find(v => /aasing|sinji|danny/i.test(v.name)) ||
            voices.find(v => /zh-hk|yue/i.test(v.lang)) ||
            voices.find(v => v.lang.toLowerCase().includes('hk'));
        } else if (category === 'Taiwanese') {
          utterance.lang = 'zh-TW';
          selectedVoice =
            voices.find(v => /meijia|mei-jia/i.test(v.name)) ||
            voices.find(v => /zh-tw/i.test(v.lang)) ||
            voices.find(v => /zh-hk|yue/i.test(v.lang));
        } else if (category === 'Mandarin') {
          utterance.lang = 'zh-CN';
          selectedVoice =
            voices.find(v => /tingting|ting-ting|han|lili|tiantian/i.test(v.name)) ||
            voices.find(v => /zh-cn/i.test(v.lang)) ||
            voices.find(v => v.lang.toLowerCase().startsWith('zh'));
        } else {
          utterance.lang = 'en-US';
          selectedVoice =
            voices.find(v => /samantha|alex|daniel/i.test(v.name)) ||
            voices.find(v => v.lang.toLowerCase().startsWith('en'));
        }
      } else {
        utterance.lang =
          category === 'Cantonese' ? 'zh-HK' :
          category === 'Taiwanese' ? 'zh-TW' :
          category === 'Mandarin' ? 'zh-CN' : 'en-US';
      }

      if (selectedVoice) {
        utterance.voice = selectedVoice;
        utterance.lang = selectedVoice.lang || utterance.lang;
        console.log(`🎤 Using voice: ${selectedVoice.name} (${selectedVoice.lang})`);
      } else {
        console.log(`⚠️ No voice found for ${rawVoicePref} (${category}), using lang=${utterance.lang}`);
      }

      utterance.rate = 0.85;
      utterance.pitch = 1.0;
      utterance.volume = 1;

      utterance.onend = () => {
        utteranceRef.current = null;
      };

      utterance.onerror = (e) => {
        if (e.error !== 'interrupted' && e.error !== 'canceled') {
          console.error('Speech error details:', { error: e.error, message: e });
        }
        utteranceRef.current = null;
      };

      utteranceRef.current = utterance;
      window.speechSynthesis.cancel();
      setTimeout(() => {
        if (!cancelled) {
          window.speechSynthesis.speak(utterance);
        }
      }, 50);
    };

    speakAnalysis();

    return () => {
      cancelled = true;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      utteranceRef.current = null;
    };
  }, [analysisText, isSpeaking, isPaused, voiceLanguage, langKey]);

  const handleMicToggle = () => {
    if (recognition && !isListening) {
      recognition.start();
      setIsListening(true);
    } else if (isListening) {
      recognition?.stop();
      setIsListening(false);
    }
  };

  const handleSpeakerToggle = () => {
    if (isSpeaking && !isPaused) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setIsPaused(false);
    } else {
      setIsSpeaking(true);
      setIsPaused(false);
    }
  };

  const handlePauseToggle = () => {
    if (!analysisText) return;
    if (!isPaused) {
      window.speechSynthesis.cancel();
      setIsPaused(true);
      setIsSpeaking(false);
    } else {
      setIsPaused(false);
      setIsSpeaking(true);
    }
  };

  const handleSubmit = async () => {
    if (!inputValue.trim() || isLoading) return;

    setIsLoading(true);

    try {
      let userContent = null;
      if (attachments.length > 0) {
        const urlAttachment = attachments.find(a => a.type === 'url');
        if (urlAttachment) {
          userContent = urlAttachment.data;
        } else {
          const fileAttachment = attachments.find(a => a.type === 'file' || a.type === 'photo');
          if (fileAttachment && fileAttachment.data.content) {
            userContent = `[File uploaded: ${fileAttachment.data.name}]`;
          }
        }
      }

      await onAnalyze(
        inputValue.trim(),
        userContent ? [{ content: userContent, type: attachments[0]?.type }] : [],
        useAIEnhancement
      );

      setAttachments([]);
      setInputValue('');
    } finally {
      setTimeout(() => setIsLoading(false), 500);
    }
  };

  const getPlaceholder = () => {
    if (placeholder) return placeholder;
    if (isCantoneseUi) return '輸入股票代號 e.g.: 0700.hk, 2330.tw, TSLA';
    if (isSimplifiedUi) return '输入股票代码 e.g.: 0700.hk, 2330.tw, TSLA';
    return 'Enter stock symbol e.g.: 0700.hk, 2330.tw, TSLA';
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognitionInstance = new SpeechRecognition();
        recognitionInstance.continuous = false;
        recognitionInstance.interimResults = false;
        recognitionInstance.lang = isCantoneseUi ? 'zh-HK' : isSimplifiedUi ? 'zh-CN' : 'en-US';

        recognitionInstance.onresult = (event: any) => {
          setInputValue(event.results[0][0].transcript);
          setIsListening(false);
        };

        recognitionInstance.onerror = () => setIsListening(false);
        recognitionInstance.onend = () => setIsListening(false);
        setRecognition(recognitionInstance);
      }
    }
  }, [isCantoneseUi, isSimplifiedUi]);

  const renderButton = (
    isActive: boolean,
    onClick: () => void,
    icon: React.ReactElement,
    activeColor: string,
    inactiveColor: string
  ) => {
    return (
      <button
        onClick={onClick}
        style={{
          flex: 1,
          padding: '10px',
          borderRadius: '10px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: isActive ? activeColor : inactiveColor,
          color: 'white',
          border: 'none',
          cursor: 'pointer',
          position: 'relative',
        }}
      >
        {icon}
        {!isActive && (
          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              width: '2px',
              height: '24px',
              backgroundColor: 'white',
              transform: 'translate(-50%, -50%) rotate(45deg)',
            }}
          />
        )}
      </button>
    );
  };

  const attachmentCount = attachments.length;

  return (
    <div style={{ width: '100%' }}>
      {/* AI Enhancement Toggle */}
      <div
        style={{
          marginBottom: '8px',
          padding: '6px 12px',
          backgroundColor: useAIEnhancement ? '#FEF3C7' : '#F3F4F6',
          borderRadius: '8px',
          fontSize: '11px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            cursor: 'pointer',
            flex: 1,
          }}
        >
          <input
            type="checkbox"
            checked={useAIEnhancement}
            onChange={(e) => setUseAIEnhancement(e.target.checked)}
            style={{ width: '16px', height: '16px', cursor: 'pointer' }}
          />
          <span style={{ fontSize: '11px', fontWeight: '500', color: '#374151' }}>
            {isCantoneseUi ? '🤖 AI增強分析' : isSimplifiedUi ? '🤖 AI增强分析' : '🤖 AI Enhancement'}
          </span>
          <span style={{ fontSize: '9px', color: '#6B7280' }}>
            {isCantoneseUi ? '(網關選項)' : isSimplifiedUi ? '(网关选项)' : '(Gateway option)'}
          </span>
        </label>
        {useAIEnhancement && (
          <div
            style={{
              fontSize: '9px',
              color: '#D97706',
              backgroundColor: '#FEF3C7',
              padding: '2px 6px',
              borderRadius: '4px',
            }}
          >
            {isCantoneseUi ? '啟用中' : isSimplifiedUi ? '启用中' : 'Active'}
          </div>
        )}
      </div>

      {/* Attachments indicator */}
      {attachmentCount > 0 && (
        <div
          style={{
            marginBottom: '8px',
            padding: '6px 12px',
            backgroundColor: '#EFF6FF',
            borderRadius: '8px',
            fontSize: '11px',
            color: '#2563EB',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <span>📎</span>
          <span>
            {attachmentCount}{' '}
            {isCantoneseUi
              ? '個附件待分析'
              : isSimplifiedUi
              ? '个附件待分析'
              : 'attachment(s) ready for analysis'}
          </span>
          <button
            onClick={() => setAttachments([])}
            style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: '#EF4444', fontSize: '12px' }}
          >
            ✕
          </button>
        </div>
      )}

      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '10px' }}>
        <button
          onClick={onPlusClick}
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '12px',
            backgroundColor: '#EF4444',
            color: 'white',
            border: 'none',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '20px',
            fontWeight: 'bold',
            flexShrink: 0,
          }}
        >
          +
        </button>
        <input
          type="text"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder={getPlaceholder()}
          onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
          style={{
            flex: 1,
            padding: '10px 14px',
            fontSize: '14px',
            color: '#1F2937',
            backgroundColor: '#F3F4F6',
            borderRadius: '24px',
            border: '1px solid #E5E7EB',
            outline: 'none',
            minWidth: 0,
          }}
        />
        <button
          onClick={handleSubmit}
          disabled={!inputValue.trim() || isLoading}
          style={{
            padding: '10px 20px',
            borderRadius: '24px',
            backgroundColor:
              inputValue.trim() && !isLoading
                ? useAIEnhancement
                  ? '#F59E0B'
                  : '#22C55E'
                : '#D1D5DB',
            color: 'white',
            border: 'none',
            cursor: inputValue.trim() && !isLoading ? 'pointer' : 'not-allowed',
            fontWeight: '500',
            fontSize: '14px',
            transition: 'background-color 0.2s',
          }}
        >
          {isLoading ? (useAIEnhancement ? '🤖 分析中...' : '分析中...') : useAIEnhancement ? '✨ AI分析' : '發送'}
        </button>
      </div>

      <div style={{ display: 'flex', gap: '8px', justifyContent: 'space-between' }}>
        {renderButton(
          isListening,
          handleMicToggle,
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <path d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
          </svg>,
          '#3B82F6',
          '#EF4444'
        )}

        {renderButton(
          isSpeaking,
          handleSpeakerToggle,
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <path d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
          </svg>,
          '#EF4444',
          '#9CA3AF'
        )}

        {renderButton(
          isPaused,
          handlePauseToggle,
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <path d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>,
          '#EF4444',
          '#9CA3AF'
        )}
      </div>
    </div>
  );
};
