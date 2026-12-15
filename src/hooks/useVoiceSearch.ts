import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SupportedLanguage } from '../types/craftmitra';

export const SPEECH_LOCALE_BY_LANGUAGE: Record<SupportedLanguage, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  bn: 'bn-IN',
};

export function getSpeechRecognitionLocale(lang: SupportedLanguage): string {
  return SPEECH_LOCALE_BY_LANGUAGE[lang] ?? 'en-IN';
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
  message?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isVoiceRecognitionSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

export function extractTranscriptFromResults(results: SpeechRecognitionResultListLike): string {
  const parts: string[] = [];
  for (let i = 0; i < results.length; i += 1) {
    const item = results[i]?.[0]?.transcript?.trim();
    if (item) parts.push(item);
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

interface UseVoiceSearchOptions {
  language: SupportedLanguage;
  onTranscript: (text: string) => void;
}

export interface UseVoiceSearchResult {
  isSupported: boolean;
  isListening: boolean;
  speechLocale: string;
  error: string | null;
  clearError: () => void;
  startListening: () => void;
  stopListening: () => void;
  toggleListening: () => void;
}

export function useVoiceSearch({
  language,
  onTranscript,
}: UseVoiceSearchOptions): UseVoiceSearchResult {
  const { t } = useTranslation();
  const speechLocale = getSpeechRecognitionLocale(language);
  const [isSupported] = useState<boolean>(() => isVoiceRecognitionSupported());
  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const manualStopRef = useRef(false);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  const cleanupRecognition = useCallback((abortActive: boolean) => {
    const active = recognitionRef.current;
    if (!active) return;
    active.onstart = null;
    active.onresult = null;
    active.onerror = null;
    active.onend = null;
    if (abortActive) {
      try {
        active.abort();
      } catch {
        // Ignore abort errors on cleanup
      }
    }
    recognitionRef.current = null;
  }, []);

  const stopListening = useCallback(() => {
    manualStopRef.current = true;
    const active = recognitionRef.current;
    setIsListening(false);
    if (!active) return;
    try {
      active.stop();
    } catch {
      cleanupRecognition(true);
    }
  }, [cleanupRecognition]);

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      setError(t('search.voiceUnsupported'));
      return;
    }

    cleanupRecognition(true);
    manualStopRef.current = false;
    setError(null);

    try {
      const recognition = new Ctor();
      recognition.lang = speechLocale;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setError(null);
      };

      recognition.onresult = (event) => {
        const transcript = extractTranscriptFromResults(event.results);
        if (transcript) {
          onTranscriptRef.current(transcript);
        }
      };

      recognition.onerror = (event) => {
        const code = event?.error || 'unknown';
        if (code === 'aborted' && manualStopRef.current) {
          return;
        }
        setIsListening(false);
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setError(t('search.voicePermissionDenied'));
        } else if (code === 'no-speech') {
          setError(t('search.voiceNoSpeech'));
        } else if (code === 'audio-capture') {
          setError(t('search.voiceNoMicrophone'));
        } else if (code === 'network') {
          setError(t('search.voiceNetworkError'));
        } else if (code !== 'aborted') {
          setError(t('search.voiceGenericError'));
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        cleanupRecognition(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      cleanupRecognition(false);
      setError(t('search.voiceGenericError'));
    }
  }, [cleanupRecognition, speechLocale, t]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  // Ensure changing the selected UI language stops any previous-locale session cleanly
  useEffect(() => {
    if (recognitionRef.current) {
      manualStopRef.current = true;
      setIsListening(false);
      cleanupRecognition(true);
    }
    setError(null);
  }, [speechLocale, cleanupRecognition]);

  useEffect(() => {
    return () => {
      manualStopRef.current = true;
      cleanupRecognition(true);
    };
  }, [cleanupRecognition]);

  return {
    isSupported,
    isListening,
    speechLocale,
    error,
    clearError: () => setError(null),
    startListening,
    stopListening,
    toggleListening,
  };
}
