/**
 * Web Speech API wrapper for Vietnamese voice-to-transaction input (0₫, on-device/browser).
 */

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

function getSpeechCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isVoiceSupported(): boolean {
  return getSpeechCtor() !== null;
}

export interface VoiceRecognitionHandlers {
  lang?: string;
  onInterim?: (text: string) => void;
  onFinal?: (text: string) => void;
  onError?: (message: string) => void;
  onEnd?: () => void;
}

export function startVoiceRecognition(handlers: VoiceRecognitionHandlers): { stop: () => void } | null {
  const Ctor = getSpeechCtor();
  if (!Ctor) {
    handlers.onError?.('Trình duyệt / WebView chưa hỗ trợ nhận diện giọng nói.');
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = handlers.lang || 'vi-VN';
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  let finalTranscript = '';

  recognition.onresult = (event: any) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      const text = res[0]?.transcript || '';
      if (res.isFinal) {
        finalTranscript += (finalTranscript ? ' ' : '') + text.trim();
      } else {
        interim += text;
      }
    }
    const combined = `${finalTranscript} ${interim}`.trim();
    if (combined) handlers.onInterim?.(combined);
    if (finalTranscript) handlers.onFinal?.(finalTranscript.trim());
  };

  recognition.onerror = (event: any) => {
    const code = event?.error || 'unknown';
    const msgMap: Record<string, string> = {
      'not-allowed': 'Chưa cấp quyền micro. Hãy cho phép quyền micro cho LTMsav.',
      'no-speech': 'Không nghe thấy giọng nói, hãy thử lại.',
      'audio-capture': 'Không tìm thấy micro trên thiết bị.',
      network: 'Cần kết nối mạng để nhận diện giọng nói.',
      aborted: '',
    };
    const msg = code in msgMap ? msgMap[code] : `Lỗi nhận diện giọng nói (${code}).`;
    if (msg) handlers.onError?.(msg);
  };

  recognition.onend = () => {
    handlers.onEnd?.();
  };

  try {
    recognition.start();
  } catch {
    handlers.onError?.('Không thể khởi động micro lúc này.');
    return null;
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        /* ignore */
      }
    },
  };
}
