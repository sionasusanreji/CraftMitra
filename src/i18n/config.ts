import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { SupportedLanguage } from '../types/craftmitra';
import en from './locales/en.json';
import hi from './locales/hi.json';
import kn from './locales/kn.json';
import ml from './locales/ml.json';
import ta from './locales/ta.json';
import te from './locales/te.json';
import bn from './locales/bn.json';

export interface LanguageOption {
  code: SupportedLanguage;
  nativeLabel: string;
  englishLabel: string;
  shortCode: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', nativeLabel: 'English', englishLabel: 'English', shortCode: 'EN' },
  { code: 'hi', nativeLabel: 'हिन्दी', englishLabel: 'Hindi', shortCode: 'HI' },
  { code: 'kn', nativeLabel: 'ಕನ್ನಡ', englishLabel: 'Kannada', shortCode: 'KN' },
  { code: 'ml', nativeLabel: 'മലയാളം', englishLabel: 'Malayalam', shortCode: 'ML' },
  { code: 'ta', nativeLabel: 'தமிழ்', englishLabel: 'Tamil', shortCode: 'TA' },
  { code: 'te', nativeLabel: 'తెలుగు', englishLabel: 'Telugu', shortCode: 'TE' },
  { code: 'bn', nativeLabel: 'বাংলা', englishLabel: 'Bengali', shortCode: 'BN' },
];

const ACTIVE_LANG_STORAGE_KEY = 'craftmitra_lang';
const GUEST_LANG_STORAGE_KEY = 'craftmitra_lang_guest';
const VALID_LANGUAGE_CODES = new Set<SupportedLanguage>(
  SUPPORTED_LANGUAGES.map((l) => l.code),
);

export function normalizeLanguageCode(raw: unknown): SupportedLanguage | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase().split(/[-_]/)[0] as SupportedLanguage;
  return VALID_LANGUAGE_CODES.has(normalized) ? normalized : null;
}

export function getUserLangStorageKey(userId: string): string {
  return `craftmitra_lang_user_${userId.trim()}`;
}

export function readSavedLanguage(userId?: string | null): SupportedLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    if (userId) {
      const userStored = normalizeLanguageCode(
        window.localStorage.getItem(getUserLangStorageKey(userId)),
      );
      if (userStored) return userStored;
    }
    const activeStored = normalizeLanguageCode(
      window.localStorage.getItem(ACTIVE_LANG_STORAGE_KEY),
    );
    if (activeStored) return activeStored;
    const guestStored = normalizeLanguageCode(
      window.localStorage.getItem(GUEST_LANG_STORAGE_KEY),
    );
    return guestStored ?? 'en';
  } catch {
    return 'en';
  }
}

export function readExplicitUserSavedLanguage(userId: string): SupportedLanguage | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    return normalizeLanguageCode(
      window.localStorage.getItem(getUserLangStorageKey(userId)),
    );
  } catch {
    return null;
  }
}

export function readGuestSavedLanguage(): SupportedLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    return (
      normalizeLanguageCode(window.localStorage.getItem(GUEST_LANG_STORAGE_KEY)) ?? 'en'
    );
  } catch {
    return 'en';
  }
}

export function persistLanguagePreference(
  lang: SupportedLanguage,
  userId?: string | null,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_LANG_STORAGE_KEY, lang);
    if (userId) {
      window.localStorage.setItem(getUserLangStorageKey(userId), lang);
    } else {
      window.localStorage.setItem(GUEST_LANG_STORAGE_KEY, lang);
    }
  } catch {
    // Ignore private-browsing or quota storage failures
  }
}

export const i18nResources = {
  en: { translation: en },
  hi: { translation: hi },
  kn: { translation: kn },
  ml: { translation: ml },
  ta: { translation: ta },
  te: { translation: te },
  bn: { translation: bn },
} as const;

const initialLanguage = readSavedLanguage(null);

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources: i18nResources,
    lng: initialLanguage,
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
    returnNull: false,
    returnEmptyString: false,
  });
}

if (typeof document !== 'undefined') {
  document.documentElement.lang = i18n.language || initialLanguage;
  i18n.on('languageChanged', (lng) => {
    document.documentElement.lang = normalizeLanguageCode(lng) ?? 'en';
  });
}

export default i18n;
