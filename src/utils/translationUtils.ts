import type { SupportedLanguage } from '../types/craftmitra';

export type ContentEntityType =
  | 'artisan'
  | 'product'
  | 'order'
  | 'order_item'
  | 'custom_request'
  | 'saved_design'
  | 'review';

export type SourceLanguageCode = SupportedLanguage | 'unknown';
export type TranslationStatus = 'pending' | 'ready' | 'failed' | 'stale';
export type TranslationFieldMode = 'translate' | 'transliterate' | 'craft_dna' | 'design_blueprint';

export const PUBLIC_CONTENT_ENTITY_TYPES: ReadonlySet<ContentEntityType> = new Set([
  'artisan',
  'product',
  'review',
]);

export const PRIVATE_CONTENT_ENTITY_TYPES: ReadonlySet<ContentEntityType> = new Set([
  'order',
  'order_item',
  'custom_request',
  'saved_design',
]);

export const SUPPORTED_CONTENT_LANGUAGES: ReadonlySet<SupportedLanguage> = new Set([
  'en',
  'hi',
  'kn',
  'ml',
  'ta',
  'te',
  'bn',
]);

export interface TranslationFieldInput {
  fieldName: string;
  value: unknown;
  mode?: TranslationFieldMode;
  sourceLangHint?: SourceLanguageCode;
}

export interface TranslationFieldResult {
  fieldName: string;
  sourceLang: SourceLanguageCode;
  sourceHash: string;
  translatedValue: unknown;
  isTransliterated: boolean;
  status: TranslationStatus;
  fromCache: boolean;
  usedFallback: boolean;
  modelName?: string;
}

const SCRIPT_RANGES: Array<{ lang: SupportedLanguage; regex: RegExp }> = [
  { lang: 'hi', regex: /[\u0900-\u097F]/g },
  { lang: 'bn', regex: /[\u0980-\u09FF]/g },
  { lang: 'ta', regex: /[\u0B80-\u0BFF]/g },
  { lang: 'te', regex: /[\u0C00-\u0C7F]/g },
  { lang: 'kn', regex: /[\u0C80-\u0CFF]/g },
  { lang: 'ml', regex: /[\u0D00-\u0D7F]/g },
];

/**
 * Detects native Indic scripts using Unicode block ranges.
 * IMPORTANT: Never assumes Latin/ASCII text is automatically English, because
 * Romanized Indic strings or numeric/code tokens also use ASCII characters.
 * Returns `'unknown'` unless a native script clearly dominates or a trusted
 * explicit `sourceLangHint` was supplied.
 */
export function detectNativeScriptLanguage(
  value: unknown,
  explicitHint?: SourceLanguageCode,
): SourceLanguageCode {
  if (explicitHint && explicitHint !== 'unknown' && SUPPORTED_CONTENT_LANGUAGES.has(explicitHint)) {
    return explicitHint;
  }

  const text = extractPlainTextForDetection(value);
  if (!text) return 'unknown';

  let topLang: SupportedLanguage | null = null;
  let topCount = 0;

  for (const entry of SCRIPT_RANGES) {
    const matches = text.match(entry.regex);
    const count = matches ? matches.length : 0;
    if (count > topCount) {
      topCount = count;
      topLang = entry.lang;
    }
  }

  if (topLang && topCount >= 2) {
    return topLang;
  }

  return 'unknown';
}

function extractPlainTextForDetection(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) {
    return value.map(extractPlainTextForDetection).filter(Boolean).join(' ');
  }
  if (value && typeof value === 'object') {
    return Object.values(value as Record<string, unknown>)
      .map(extractPlainTextForDetection)
      .filter(Boolean)
      .join(' ');
  }
  return '';
}

/**
 * Canonical serialization ensuring identical structured values (e.g., Craft DNA
 * objects with the same fields) yield identical hashes across server and client.
 */
export function canonicalSerializeSource(value: unknown): string {
  if (typeof value === 'string') {
    return value.trim();
  }
  if (value === null || value === undefined) {
    return '';
  }
  if (Array.isArray(value)) {
    return JSON.stringify(value.map((item) => normalizeJsonForHash(item)));
  }
  if (typeof value === 'object') {
    return JSON.stringify(normalizeJsonForHash(value));
  }
  return String(value);
}

function normalizeJsonForHash(node: unknown): unknown {
  if (typeof node === 'string') return node.trim();
  if (Array.isArray(node)) return node.map(normalizeJsonForHash);
  if (node && typeof node === 'object') {
    const record = node as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      if (record[key] !== undefined) {
        sorted[key] = normalizeJsonForHash(record[key]);
      }
    }
    return sorted;
  }
  return node;
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/**
 * Pure TypeScript synchronous SHA-256 hex digest (FIPS 180-4) using UTF-8 bytes
 * so server and browser compute identical 64-char source hashes without async WebCrypto.
 */
export function sha256Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  const hiBits = Math.floor(bitLen / 0x100000000);
  const loBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, hiBits, false);
  view.setUint32(paddedLen - 4, loBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

export function computeContentSourceHash(value: unknown): string {
  return sha256Hex(canonicalSerializeSource(value));
}

export function extractTranslatableCraftDna(craftDna: {
  materials: string[];
  techniques: string[];
  origin: string;
  sustainabilityNote: string;
  massProducedContrast: { craftMitra: string; massProduced: string }[];
}) {
  return {
    materials: craftDna.materials || [],
    techniques: craftDna.techniques || [],
    origin: craftDna.origin || '',
    sustainabilityNote: craftDna.sustainabilityNote || '',
    massProducedContrast: (craftDna.massProducedContrast || []).map((row) => ({
      craftMitra: row.craftMitra || '',
      massProduced: row.massProduced || '',
    })),
  };
}

export function validateTranslatedFieldValue(
  originalValue: unknown,
  candidateValue: unknown,
  mode: TranslationFieldMode,
): boolean {
  if (candidateValue === null || candidateValue === undefined) {
    return false;
  }

  if (mode === 'translate' || mode === 'transliterate') {
    if (typeof originalValue !== 'string' || typeof candidateValue !== 'string') {
      return false;
    }
    return candidateValue.trim().length > 0;
  }

  if (mode === 'craft_dna') {
    if (!originalValue || typeof originalValue !== 'object') return false;
    if (!candidateValue || typeof candidateValue !== 'object') return false;
    const orig = originalValue as Record<string, unknown>;
    const cand = candidateValue as Record<string, unknown>;

    if (Array.isArray(orig.materials)) {
      if (!Array.isArray(cand.materials) || cand.materials.length !== orig.materials.length) {
        return false;
      }
      if (cand.materials.some((m) => typeof m !== 'string' || !m.trim())) return false;
    }
    if (Array.isArray(orig.techniques)) {
      if (!Array.isArray(cand.techniques) || cand.techniques.length !== orig.techniques.length) {
        return false;
      }
      if (cand.techniques.some((t) => typeof t !== 'string' || !t.trim())) return false;
    }
    if (typeof orig.origin === 'string' && orig.origin.trim()) {
      if (typeof cand.origin !== 'string' || !cand.origin.trim()) return false;
    }
    if (typeof orig.sustainabilityNote === 'string' && orig.sustainabilityNote.trim()) {
      if (typeof cand.sustainabilityNote !== 'string' || !cand.sustainabilityNote.trim()) {
        return false;
      }
    }
    if (Array.isArray(orig.massProducedContrast)) {
      if (
        !Array.isArray(cand.massProducedContrast) ||
        cand.massProducedContrast.length !== orig.massProducedContrast.length
      ) {
        return false;
      }
      for (const row of cand.massProducedContrast) {
        if (
          !row ||
          typeof row !== 'object' ||
          typeof (row as Record<string, unknown>).craftMitra !== 'string' ||
          !(row as Record<string, unknown>).craftMitra ||
          typeof (row as Record<string, unknown>).massProduced !== 'string' ||
          !(row as Record<string, unknown>).massProduced
        ) {
          return false;
        }
      }
    }
    return true;
  }

  if (mode === 'design_blueprint') {
    if (!originalValue || typeof originalValue !== 'object') return false;
    if (!candidateValue || typeof candidateValue !== 'object') return false;
    const orig = originalValue as Record<string, unknown>;
    const cand = candidateValue as Record<string, unknown>;

    const requiredTextKeys = ['title', 'description', 'artisanInstructions'];
    for (const k of requiredTextKeys) {
      if (typeof orig[k] === 'string' && orig[k]) {
        if (typeof cand[k] !== 'string' || !String(cand[k]).trim()) return false;
      }
    }
    if (Array.isArray(orig.patternsAndDetails)) {
      if (
        !Array.isArray(cand.patternsAndDetails) ||
        cand.patternsAndDetails.length !== orig.patternsAndDetails.length
      ) {
        return false;
      }
    }
    if (Array.isArray(orig.traditionalInfluences)) {
      if (
        !Array.isArray(cand.traditionalInfluences) ||
        cand.traditionalInfluences.length !== orig.traditionalInfluences.length
      ) {
        return false;
      }
    }
    return true;
  }

  return false;
}
