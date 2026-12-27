// app/utils/ttsMaster.ts - SINGLE SOURCE OF TRUTH for all TTS

let currentUtterance: SpeechSynthesisUtterance | null = null;
let voicesCache: SpeechSynthesisVoice[] = [];

const normalize = (value: string) => value.toLowerCase().replace(/[\s()-]/g, '');

const CANTONESE_NAMES = ['aasing', 'sinji', 'sin-ji', '善怡', 'danny', 'google 粵語'];
const MANDARIN_NAMES = ['tingting', 'ting-ting', '婷婷', 'han', 'lili', 'tiantian', 'google 普通話'];
const TAIWANESE_NAMES = ['meijia', 'mei-jia', '美佳', 'google 國語'];
const ENGLISH_NAMES = ['samantha', 'alex', 'daniel', 'victoria', 'aaron', 'nick'];

const resolveCategory = (
  voiceOrLang: string,
  fallbackTextLang: string
): 'Cantonese' | 'Mandarin' | 'Taiwanese' | 'English' => {
  const v = (voiceOrLang || '').trim();
  const lower = v.toLowerCase();
  const norm = normalize(v);

  if (
    lower === 'cantonese' ||
    lower === 'zh-hk' ||
    lower === 'yue' ||
    CANTONESE_NAMES.some(n => norm.includes(normalize(n)))
  ) {
    return 'Cantonese';
  }
  if (
    lower === 'taiwanese' ||
    lower === 'zh-tw' ||
    TAIWANESE_NAMES.some(n => norm.includes(normalize(n)))
  ) {
    return 'Taiwanese';
  }
  if (
    lower === 'mandarin' ||
    lower === 'zh-cn' ||
    MANDARIN_NAMES.some(n => norm.includes(normalize(n)))
  ) {
    return 'Mandarin';
  }
  if (lower === 'english' || lower.startsWith('en')) {
    return 'English';
  }

  if (fallbackTextLang === 'Traditional Chinese' || fallbackTextLang === 'Cantonese') return 'Cantonese';
  if (fallbackTextLang === 'Simplified Chinese' || fallbackTextLang === 'Mandarin') return 'Mandarin';
  return 'English';
};

const getIntroMessage = (category: 'Cantonese' | 'Mandarin' | 'Taiwanese' | 'English'): string => {
  switch (category) {
    case 'Cantonese':
      return '你好，我哋係米高和杜麗莎，你嘅財務和市場分析員，好高興為你服務。';
    case 'Mandarin':
      return '你好，我们是米高和杜丽莎，你的财务和市场分析师，很高兴为你服务。';
    case 'Taiwanese':
      return '你好，我們是米高和杜麗莎，你的財務和市場分析員，很高興為你服務。';
    default:
      return 'Hello, this is Michael and Teresa, your Finance and Market Analysts, glad to give you the service.';
  }
};

const isIOS = (): boolean => {
  if (typeof window === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
};

const waitForVoices = (timeoutMs = 1500): Promise<SpeechSynthesisVoice[]> => {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve([]);
      return;
    }

    const immediate = window.speechSynthesis.getVoices();
    if (immediate.length > 0) {
      voicesCache = immediate;
      resolve(immediate);
      return;
    }

    let settled = false;
    const finish = (list: SpeechSynthesisVoice[]) => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener('voiceschanged', onChanged);
      if (list.length > 0) voicesCache = list;
      resolve(list.length > 0 ? list : voicesCache);
    };

    const onChanged = () => {
      const loaded = window.speechSynthesis.getVoices();
      if (loaded.length > 0) finish(loaded);
    };

    window.speechSynthesis.addEventListener('voiceschanged', onChanged);
    setTimeout(() => finish(window.speechSynthesis.getVoices()), timeoutMs);
  });
};

const pickVoice = (
  voices: SpeechSynthesisVoice[],
  voicePreference: string,
  category: 'Cantonese' | 'Mandarin' | 'Taiwanese' | 'English'
): SpeechSynthesisVoice | null => {
  if (!voices.length) return null;

  const prefNorm = normalize(voicePreference || '');
  const isGenericCategory =
    !prefNorm ||
    prefNorm.startsWith('auto') ||
    ['cantonese', 'mandarin', 'taiwanese', 'english'].includes(prefNorm);

  if (!isGenericCategory) {
    const exact = voices.find(v => normalize(v.name) === prefNorm);
    if (exact) return exact;

    const partial = voices.find(v => normalize(v.name).includes(prefNorm));
    if (partial) return partial;
  }

  if (category === 'Cantonese') {
    return (
      voices.find(v => CANTONESE_NAMES.some(n => normalize(v.name).includes(normalize(n)))) ||
      voices.find(v => /zh-hk|yue/i.test(v.lang)) ||
      voices.find(v => /zh-tw/i.test(v.lang)) ||
      null
    );
  }

  if (category === 'Taiwanese') {
    return (
      voices.find(v => TAIWANESE_NAMES.some(n => normalize(v.name).includes(normalize(n)))) ||
      voices.find(v => /zh-tw/i.test(v.lang)) ||
      voices.find(v => /zh-hk|yue/i.test(v.lang)) ||
      null
    );
  }

  if (category === 'Mandarin') {
    return (
      voices.find(v => MANDARIN_NAMES.some(n => normalize(v.name).includes(normalize(n)))) ||
      voices.find(v => /zh-cn/i.test(v.lang)) ||
      null
    );
  }

  // English: NEVER fall back to voices[0] (which can be Cantonese/Chinese)
  return (
    voices.find(v => ENGLISH_NAMES.some(n => normalize(v.name).includes(normalize(n)))) ||
    voices.find(v => /^en[-_]/i.test(v.lang)) ||
    null
  );
};

const cleanTextForTTS = (text: string, textLanguage: string): string => {
  let result = text;

  result = result.replace(/[\u{1F600}-\u{1F6FF}]/gu, '');
  result = result.replace(/[\u{1F300}-\u{1F5FF}]/gu, '');
  result = result.replace(/[⭐📈📉📊⚠️✅📋🔗📤▶▼]/g, '');
  result = result.replace(/\*\*|###|##|\*|•/g, '');
  result = result.replace(/\n/g, ' ');
  result = result.replace(/[:：]/g, ' ');
  result = result.replace(/(\d+\.?\d*)\s*-\s*(\d+\.?\d*)/g, '$1至$2');
  result = result.replace(/\s*-\s*/g, ' ');

  if (textLanguage === 'Traditional Chinese') {
    result = result.replace(/HK\$/g, '港幣');
    result = result.replace(/NT\$/g, '新台幣');
    result = result.replace(/\$/g, '美元');
    result = result.replace(/-(\d+\.\d+)%/g, '負 $1 個巴仙');
    result = result.replace(/(\d+)%/g, '$1 個巴仙');
  } else if (textLanguage === 'Simplified Chinese') {
    result = result.replace(/HK\$/g, '港币');
    result = result.replace(/NT\$/g, '新台币');
    result = result.replace(/\$/g, '美元');
    result = result.replace(/-(\d+\.\d+)%/g, '负 $1 百分之');
    result = result.replace(/(\d+)%/g, '$1 百分之');
  } else {
    result = result.replace(/HK\$/g, 'Hong Kong dollars');
    result = result.replace(/NT\$/g, 'New Taiwan dollars');
    result = result.replace(/\$/g, 'US dollars');
    result = result.replace(/-(\d+\.\d+)%/g, 'minus $1 percent');
    result = result.replace(/(\d+)%/g, '$1 percent');
  }

  return result.replace(/\s+/g, ' ').trim();
};

export async function speak(
  text: string,
  textLanguage: string,
  voiceLanguage: string,
  onEnd?: () => void,
  skipIntro: boolean = false
) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }

  const category = resolveCategory(voiceLanguage, textLanguage);
  const intro = skipIntro ? '' : getIntroMessage(category);
  const cleanedText = cleanTextForTTS(text, textLanguage);
  const fullText = (intro ? `${intro} ${cleanedText}` : cleanedText).slice(0, 1500);

  window.speechSynthesis.cancel();

  const voices = await waitForVoices();
  const selectedVoice = pickVoice(voices, voiceLanguage, category);

  const targetLang =
    category === 'Cantonese' ? 'zh-HK' :
    category === 'Taiwanese' ? 'zh-TW' :
    category === 'Mandarin' ? 'zh-CN' : 'en-US';

  const utterance = new SpeechSynthesisUtterance(fullText);
  utterance.lang = targetLang;
  if (selectedVoice) {
    utterance.voice = selectedVoice;
  }

  console.log(
    `[TTS] pref="${voiceLanguage}" cat=${category} picked="${selectedVoice?.name || 'NONE'}" lang=${utterance.lang} totalVoices=${voices.length}`
  );

  utterance.rate = isIOS() ? 0.92 : 0.85;
  utterance.pitch = 1.0;
  utterance.volume = 1;

  utterance.onend = () => {
    if (currentUtterance === utterance) currentUtterance = null;
    onEnd?.();
  };

  utterance.onerror = (event) => {
    if (event.error !== 'interrupted' && event.error !== 'canceled') {
      console.error('Speech error:', event);
    }
    if (currentUtterance === utterance) currentUtterance = null;
    onEnd?.();
  };

  currentUtterance = utterance;

  setTimeout(() => {
    if (currentUtterance === utterance) {
      window.speechSynthesis.speak(utterance);
    }
  }, isIOS() ? 140 : 60);
}

export function stopSpeech() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    currentUtterance = null;
  }
}

export function initTTS() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    waitForVoices();
  }
}

// Legacy exports
export const speakText = speak;
export const stopSpeaking = stopSpeech;
export const speakWithLanguage = speak;
export const speakWithBrowserSupport = speak;

export const getAvailableVoices = (): SpeechSynthesisVoice[] => {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) voicesCache = voices;
  return voices.length > 0 ? voices : voicesCache;
};

export const logAvailableVoices = () => {
  if (typeof window === 'undefined') return;
  const voices = getAvailableVoices();
  console.log('=== Available Voices ===');
  voices.forEach(v => console.log(`- "${v.name}" (${v.lang})`));
  console.log('=======================');
};
