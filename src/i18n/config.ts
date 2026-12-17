import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { SupportedLanguage } from '../types/craftmitra';
import { isSupportedLanguage } from '../utils/translationUtils';
import en from './locales/en.json';
import hi from './locales/hi.json';
import kn from './locales/kn.json';
import ml from './locales/ml.json';
import ta from './locales/ta.json';
import te from './locales/te.json';
import bn from './locales/bn.json';

const GUEST_LANGUAGE_STORAGE_KEY = 'craftmitra_lang_guest';
const USER_LANGUAGE_STORAGE_PREFIX = 'craftmitra_lang_user_';

export function normalizeLanguageCode(raw?: string | null): SupportedLanguage | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase().split(/[-_]/)[0];
  return isSupportedLanguage(cleaned) ? cleaned : null;
}

export function readGuestSavedLanguage(): SupportedLanguage {
  try {
    if (typeof window === 'undefined') return 'en';
    const stored = window.localStorage.getItem(GUEST_LANGUAGE_STORAGE_KEY);
    return normalizeLanguageCode(stored) ?? 'en';
  } catch {
    return 'en';
  }
}

export function readExplicitUserSavedLanguage(userId: string): SupportedLanguage | null {
  try {
    if (typeof window === 'undefined' || !userId) return null;
    const stored = window.localStorage.getItem(`${USER_LANGUAGE_STORAGE_PREFIX}${userId}`);
    return normalizeLanguageCode(stored);
  } catch {
    return null;
  }
}

export function persistLanguagePreference(lang: SupportedLanguage, userId?: string | null): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(GUEST_LANGUAGE_STORAGE_KEY, lang);
    if (userId) {
      window.localStorage.setItem(`${USER_LANGUAGE_STORAGE_PREFIX}${userId}`, lang);
    }
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

const initialLng = readGuestSavedLanguage();

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      hi: { translation: hi },
      kn: { translation: kn },
      ml: { translation: ml },
      ta: { translation: ta },
      te: { translation: te },
      bn: { translation: bn },
    },
    lng: initialLng,
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
  });
}

export default i18n;
