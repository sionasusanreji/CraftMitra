import type { SupportedLanguage } from '../types/craftmitra';

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  'en',
  'hi',
  'kn',
  'ml',
  'ta',
  'te',
  'bn',
];

export type TargetTranslationLanguage = Exclude<SupportedLanguage, 'en'>;

export const SUPPORTED_TARGET_LANGUAGES: TargetTranslationLanguage[] = [
  'hi',
  'kn',
  'ml',
  'ta',
  'te',
  'bn',
];

export const TARGET_LANGUAGE_SET = new Set<string>(SUPPORTED_TARGET_LANGUAGES);

export const LANGUAGE_METADATA: Record<
  SupportedLanguage,
  { code: SupportedLanguage; englishName: string; nativeName: string; speechLocale: string }
> = {
  en: { code: 'en', englishName: 'English', nativeName: 'English', speechLocale: 'en-IN' },
  hi: { code: 'hi', englishName: 'Hindi', nativeName: 'हिन्दी', speechLocale: 'hi-IN' },
  kn: { code: 'kn', englishName: 'Kannada', nativeName: 'ಕನ್ನಡ', speechLocale: 'kn-IN' },
  ml: { code: 'ml', englishName: 'Malayalam', nativeName: 'മലയാളം', speechLocale: 'ml-IN' },
  ta: { code: 'ta', englishName: 'Tamil', nativeName: 'தமிழ்', speechLocale: 'ta-IN' },
  te: { code: 'te', englishName: 'Telugu', nativeName: 'తెలుగు', speechLocale: 'te-IN' },
  bn: { code: 'bn', englishName: 'Bengali', nativeName: 'বাংলা', speechLocale: 'bn-IN' },
};

export const PRIVATE_CONTENT_ENTITY_TYPES = new Set<string>([
  'custom_design',
  'design_blueprint',
  'custom_request',
  'order',
]);

export type TranslationEntityType =
  | 'product'
  | 'artisan'
  | 'design_blueprint'
  | 'custom_design';

export interface TranslationRecord {
  entityType: string;
  entityId: string;
  fieldName: string;
  sourceLang: string;
  sourceHash: string;
  targetLang: string;
  translatedValue: unknown;
  isTransliterated?: boolean;
  status: 'ready';
  modelName: string;
  updatedAt: string;
}

export interface TranslateEntityInput {
  entityType: string;
  entityId: string;
  sourceLang?: string;
  fields: Record<string, unknown>;
}

export interface TranslateContentRequest {
  targetLang: string;
  entities: TranslateEntityInput[];
}

export interface TranslateContentResponse {
  targetLang: TargetTranslationLanguage;
  translations: TranslationRecord[];
  partial?: boolean;
  quotaExhausted?: boolean;
  errors?: string[];
}

export function isSupportedLanguage(code: unknown): code is SupportedLanguage {
  return typeof code === 'string' && SUPPORTED_LANGUAGES.includes(code as SupportedLanguage);
}

export function isTargetTranslationLanguage(code: unknown): code is TargetTranslationLanguage {
  return typeof code === 'string' && TARGET_LANGUAGE_SET.has(code);
}

export function normalizeLanguageTag(raw: unknown): SupportedLanguage {
  if (typeof raw !== 'string') return 'en';
  const base = raw.trim().toLowerCase().split(/[-_]/)[0];
  return isSupportedLanguage(base) ? base : 'en';
}

export function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .filter((k) => record[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(record[k])}`).join(',')}}`;
  }
  return JSON.stringify(String(value));
}

export function computeSourceHash(value: unknown): string {
  const input = typeof value === 'string' ? value : stableStringify(value);
  let h1 = 0x811c9dc5;
  let h2 = 0xdeadbeef;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`;
}

export function buildFieldCacheKey(
  entityType: string,
  entityId: string,
  fieldName: string,
  targetLang: string,
): string {
  return `${entityType}:${entityId}:${fieldName}:${targetLang}`;
}

export function buildEntityLangKey(
  entityType: string,
  entityId: string,
  targetLang: string,
): string {
  return `${entityType}:${entityId}:${targetLang}`;
}
