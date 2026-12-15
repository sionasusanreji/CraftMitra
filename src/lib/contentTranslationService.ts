import { isSupabaseConfigured, supabase } from './supabase';
import seedBundleRaw from '../i18n/seedCatalogTranslations.json';
import type {
  Artisan,
  CraftDNA,
  DesignBlueprint,
  Product,
  SupportedLanguage,
} from '../types/craftmitra';
import {
  computeContentSourceHash,
  detectNativeScriptLanguage,
  extractTranslatableCraftDna,
  validateTranslatedFieldValue,
  type TranslationFieldInput,
  type TranslationFieldMode,
} from '../utils/translationUtils';

type SeedBundleShape = {
  byHash: Record<string, Record<string, unknown>>;
};

const SEED_BUNDLE = seedBundleRaw as SeedBundleShape;
const PUBLIC_CACHE_STORAGE_KEY = 'craftmitra_public_translations_v1';
const TRANSLATE_API_COOLDOWN_MS = 60_000;

// Runtime cache keyed by `${sourceHash}::${targetLang}` for public catalog/AI display values
const runtimeByHash = new Map<string, unknown>();
const inFlightEntityLang = new Set<string>();
let apiCooldownUntil = 0;
let storageHydrated = false;

function hydrateRuntimeCacheFromStorage(): void {
  if (storageHydrated || typeof window === 'undefined') return;
  storageHydrated = true;
  try {
    const raw = window.localStorage.getItem(PUBLIC_CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      for (const [key, val] of Object.entries(parsed)) {
        runtimeByHash.set(key, val);
      }
    }
  } catch {
    // Ignore corrupt localStorage entries
  }
}

function persistRuntimeCacheToStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    // Keep localStorage compact (max 400 recent runtime translations; seed entries stay in memory JSON)
    const entries = Array.from(runtimeByHash.entries()).slice(-400);
    const obj: Record<string, unknown> = {};
    for (const [k, v] of entries) {
      obj[k] = v;
    }
    window.localStorage.setItem(PUBLIC_CACHE_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

function makeHashLangKey(sourceHash: string, targetLang: SupportedLanguage): string {
  return `${sourceHash}::${targetLang}`;
}

export function lookupCachedFieldTranslation<T>(
  sourceHash: string,
  targetLang: SupportedLanguage,
  originalValue: T,
  mode: TranslationFieldMode,
): T | null {
  if (!sourceHash) return null;
  hydrateRuntimeCacheFromStorage();

  const runtimeHit = runtimeByHash.get(makeHashLangKey(sourceHash, targetLang));
  if (runtimeHit !== undefined && validateTranslatedFieldValue(originalValue, runtimeHit, mode)) {
    return runtimeHit as T;
  }

  if (targetLang !== 'en') {
    const seedHit = SEED_BUNDLE.byHash?.[sourceHash]?.[targetLang];
    if (seedHit !== undefined && validateTranslatedFieldValue(originalValue, seedHit, mode)) {
      return seedHit as T;
    }
  }

  return null;
}

function storeCachedFieldTranslation(
  sourceHash: string,
  targetLang: SupportedLanguage,
  value: unknown,
): void {
  hydrateRuntimeCacheFromStorage();
  runtimeByHash.set(makeHashLangKey(sourceHash, targetLang), value);
  persistRuntimeCacheToStorage();
}

function shouldSkipTranslationForField(
  originalValue: unknown,
  targetLang: SupportedLanguage,
): boolean {
  const detected = detectNativeScriptLanguage(originalValue);
  if (detected === targetLang) return true;
  if (targetLang === 'en' && detected === 'unknown') return true;
  if (typeof originalValue === 'string' && !originalValue.trim()) return true;
  return false;
}

function resolveTextField(
  value: string,
  targetLang: SupportedLanguage,
  mode: 'translate' | 'transliterate',
): string {
  if (!value || !value.trim() || shouldSkipTranslationForField(value, targetLang)) {
    return value;
  }
  const hash = computeContentSourceHash(value);
  return lookupCachedFieldTranslation(hash, targetLang, value, mode) ?? value;
}

/**
 * Returns a display-only localized copy of an Artisan without mutating the
 * canonical source record. Personal & brand names use transliteration only.
 */
export function getLocalizedArtisan(artisan: Artisan, targetLang: SupportedLanguage): Artisan {
  const name = resolveTextField(artisan.name, targetLang, 'transliterate');
  const workshopName = resolveTextField(artisan.workshopName, targetLang, 'transliterate');
  const city = resolveTextField(artisan.city, targetLang, 'transliterate');
  const state = resolveTextField(artisan.state, targetLang, 'transliterate');
  const craftTradition = resolveTextField(artisan.craftTradition, targetLang, 'translate');
  const visitingHours = resolveTextField(artisan.visitingHours, targetLang, 'translate');
  const bio = resolveTextField(artisan.bio, targetLang, 'translate');

  if (
    name === artisan.name &&
    workshopName === artisan.workshopName &&
    city === artisan.city &&
    state === artisan.state &&
    craftTradition === artisan.craftTradition &&
    visitingHours === artisan.visitingHours &&
    bio === artisan.bio
  ) {
    return artisan;
  }

  return {
    ...artisan,
    name,
    workshopName,
    city,
    state,
    craftTradition,
    visitingHours,
    bio,
  };
}

/**
 * Returns a display-only localized copy of a Product without mutating the
 * canonical record. Numeric CraftDNA values and 3D specs remain intact.
 */
export function getLocalizedProduct(product: Product, targetLang: SupportedLanguage): Product {
  const title = resolveTextField(product.title, targetLang, 'translate');
  const subtitle = resolveTextField(product.subtitle, targetLang, 'translate');
  const description = resolveTextField(product.description, targetLang, 'translate');

  let craftDna: CraftDNA = product.craftDna;
  const dnaProjection = extractTranslatableCraftDna(product.craftDna);
  if (!shouldSkipTranslationForField(dnaProjection, targetLang)) {
    const dnaHash = computeContentSourceHash(dnaProjection);
    const cachedDna = lookupCachedFieldTranslation(dnaHash, targetLang, dnaProjection, 'craft_dna');
    if (cachedDna) {
      craftDna = {
        ...product.craftDna,
        materials: cachedDna.materials,
        techniques: cachedDna.techniques,
        origin: cachedDna.origin,
        sustainabilityNote: cachedDna.sustainabilityNote,
        massProducedContrast: cachedDna.massProducedContrast,
      };
    }
  }

  if (
    title === product.title &&
    subtitle === product.subtitle &&
    description === product.description &&
    craftDna === product.craftDna
  ) {
    return product;
  }

  return {
    ...product,
    title,
    subtitle,
    description,
    craftDna,
  };
}

function extractTranslatableBlueprint(blueprint: DesignBlueprint) {
  return {
    title: blueprint.title,
    description: blueprint.description,
    handicraftType: blueprint.handicraftType,
    suggestedMaterial: blueprint.suggestedMaterial,
    finishAndTexture: blueprint.finishAndTexture,
    primaryColorName: blueprint.primaryColorName,
    secondaryColorName: blueprint.secondaryColorName,
    patternsAndDetails: blueprint.patternsAndDetails || [],
    traditionalInfluences: blueprint.traditionalInfluences || [],
    artisanInstructions: blueprint.artisanInstructions,
    previewReason: blueprint.previewReason,
    ...(blueprint.conceptSlots
      ? {
          conceptSlots: blueprint.conceptSlots.map((s) => ({
            slot: s.slot,
            label: s.label,
            hex: s.hex,
          })),
        }
      : {}),
  };
}

/**
 * Returns a display-only localized copy of an AI DesignBlueprint while keeping
 * hex colors, dimensions, category enums, previewMode, and SVG markup canonical.
 */
export function getLocalizedBlueprint(
  blueprint: DesignBlueprint,
  targetLang: SupportedLanguage,
): DesignBlueprint {
  const projection = extractTranslatableBlueprint(blueprint);
  if (shouldSkipTranslationForField(projection, targetLang)) {
    return blueprint;
  }
  const hash = computeContentSourceHash(projection);
  const cached = lookupCachedFieldTranslation(
    hash,
    targetLang,
    projection,
    'design_blueprint',
  );
  if (!cached) return blueprint;

  return {
    ...blueprint,
    title: cached.title || blueprint.title,
    description: cached.description || blueprint.description,
    handicraftType: cached.handicraftType || blueprint.handicraftType,
    suggestedMaterial: cached.suggestedMaterial || blueprint.suggestedMaterial,
    finishAndTexture: cached.finishAndTexture || blueprint.finishAndTexture,
    primaryColorName: cached.primaryColorName || blueprint.primaryColorName,
    secondaryColorName: cached.secondaryColorName || blueprint.secondaryColorName,
    patternsAndDetails:
      Array.isArray(cached.patternsAndDetails) &&
      cached.patternsAndDetails.length === blueprint.patternsAndDetails.length
        ? cached.patternsAndDetails
        : blueprint.patternsAndDetails,
    traditionalInfluences:
      Array.isArray(cached.traditionalInfluences) &&
      cached.traditionalInfluences.length === blueprint.traditionalInfluences.length
        ? cached.traditionalInfluences
        : blueprint.traditionalInfluences,
    artisanInstructions: cached.artisanInstructions || blueprint.artisanInstructions,
    previewReason: cached.previewReason || blueprint.previewReason,
    ...(blueprint.conceptSlots
      ? {
          conceptSlots: blueprint.conceptSlots.map((origSlot, idx) => ({
            ...origSlot,
            label: cached.conceptSlots?.[idx]?.label || origSlot.label,
          })),
        }
      : {}),
  };
}

function buildPendingArtisanFields(artisan: Artisan, targetLang: SupportedLanguage): TranslationFieldInput[] {
  const candidates: Array<{ fieldName: string; value: string; mode: 'translate' | 'transliterate' }> = [
    { fieldName: 'name', value: artisan.name, mode: 'transliterate' },
    { fieldName: 'workshopName', value: artisan.workshopName, mode: 'transliterate' },
    { fieldName: 'city', value: artisan.city, mode: 'transliterate' },
    { fieldName: 'state', value: artisan.state, mode: 'transliterate' },
    { fieldName: 'craftTradition', value: artisan.craftTradition, mode: 'translate' },
    { fieldName: 'visitingHours', value: artisan.visitingHours, mode: 'translate' },
    { fieldName: 'bio', value: artisan.bio, mode: 'translate' },
  ];

  return candidates.filter((c) => {
    if (shouldSkipTranslationForField(c.value, targetLang)) return false;
    const hash = computeContentSourceHash(c.value);
    return lookupCachedFieldTranslation(hash, targetLang, c.value, c.mode) === null;
  });
}

function buildPendingProductFields(product: Product, targetLang: SupportedLanguage): TranslationFieldInput[] {
  const candidates: TranslationFieldInput[] = [];
  for (const fieldName of ['title', 'subtitle', 'description'] as const) {
    const val = product[fieldName];
    if (shouldSkipTranslationForField(val, targetLang)) continue;
    const hash = computeContentSourceHash(val);
    if (lookupCachedFieldTranslation(hash, targetLang, val, 'translate') === null) {
      candidates.push({ fieldName, value: val, mode: 'translate' });
    }
  }
  const dnaProj = extractTranslatableCraftDna(product.craftDna);
  if (!shouldSkipTranslationForField(dnaProj, targetLang)) {
    const dnaHash = computeContentSourceHash(dnaProj);
    if (lookupCachedFieldTranslation(dnaHash, targetLang, dnaProj, 'craft_dna') === null) {
      candidates.push({ fieldName: 'craft_dna', value: dnaProj, mode: 'craft_dna' });
    }
  }
  return candidates;
}

async function warmCacheFromSupabase(
  entityType: 'artisan' | 'product',
  entityIds: string[],
  targetLang: SupportedLanguage,
  fieldHashesByEntityId: Map<string, Map<string, { value: unknown; mode: TranslationFieldMode; hash: string }>>,
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured || entityIds.length === 0) return false;
  try {
    const { data, error } = await supabase
      .from('content_translations')
      .select('entity_id, field_name, source_hash, translated_text, status')
      .eq('entity_type', entityType)
      .eq('target_lang', targetLang)
      .eq('status', 'ready')
      .in('entity_id', entityIds);

    if (error || !data || data.length === 0) return false;
    let updated = false;

    for (const row of data as Array<Record<string, any>>) {
      const entityMap = fieldHashesByEntityId.get(row.entity_id);
      const spec = entityMap?.get(row.field_name);
      if (!spec || spec.hash !== row.source_hash) continue;

      let parsedVal: unknown = row.translated_text;
      if (row.field_name === 'craft_dna') {
        try {
          parsedVal = JSON.parse(row.translated_text);
        } catch {
          continue;
        }
      }
      if (validateTranslatedFieldValue(spec.value, parsedVal, spec.mode)) {
        storeCachedFieldTranslation(spec.hash, targetLang, parsedVal);
        updated = true;
      }
    }
    return updated;
  } catch {
    return false;
  }
}

async function requestEntityTranslationFromServer(params: {
  entityType: 'artisan' | 'product';
  entityId: string;
  targetLang: SupportedLanguage;
  fields: TranslationFieldInput[];
}): Promise<boolean> {
  if (Date.now() < apiCooldownUntil || params.fields.length === 0) return false;
  const inflightKey = `${params.entityType}::${params.entityId}::${params.targetLang}`;
  if (inFlightEntityLang.has(inflightKey)) return false;

  inFlightEntityLang.add(inflightKey);
  try {
    const res = await fetch('/api/ai/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entityType: params.entityType,
        entityId: params.entityId,
        targetLang: params.targetLang,
        fields: params.fields,
      }),
    });
    if (!res.ok) {
      if (res.status === 429) {
        apiCooldownUntil = Date.now() + TRANSLATE_API_COOLDOWN_MS;
      }
      return false;
    }
    const data = (await res.json()) as {
      code?: string;
      fields?: Array<{
        fieldName: string;
        sourceHash: string;
        translatedValue: unknown;
        status: string;
        usedFallback: boolean;
      }>;
    };

    if (data.code === 'QUOTA_EXHAUSTED' || data.code === 'RATE_LIMITED') {
      apiCooldownUntil = Date.now() + TRANSLATE_API_COOLDOWN_MS;
    }

    let anyUpdated = false;
    const origByField = new Map(params.fields.map((f) => [f.fieldName, f]));
    for (const fieldRes of data.fields || []) {
      const origField = origByField.get(fieldRes.fieldName);
      if (
        origField &&
        fieldRes.status === 'ready' &&
        !fieldRes.usedFallback &&
        validateTranslatedFieldValue(
          origField.value,
          fieldRes.translatedValue,
          origField.mode || 'translate',
        )
      ) {
        storeCachedFieldTranslation(
          fieldRes.sourceHash || computeContentSourceHash(origField.value),
          params.targetLang,
          fieldRes.translatedValue,
        );
        anyUpdated = true;
      }
    }
    return anyUpdated;
  } catch {
    return false;
  } finally {
    inFlightEntityLang.delete(inflightKey);
  }
}

/**
 * Lazily ensures public catalog translations are populated for non-seeded
 * artisans/products (seeded items resolve synchronously from seedCatalogTranslations.json).
 */
export async function ensureCatalogTranslations(params: {
  lang: SupportedLanguage;
  artisans: Artisan[];
  products: Product[];
  onUpdated: () => void;
}): Promise<void> {
  const { lang, artisans, products, onUpdated } = params;

  const missingArtisans: Array<{ artisan: Artisan; fields: TranslationFieldInput[] }> = [];
  const artisanHashes = new Map<string, Map<string, { value: unknown; mode: TranslationFieldMode; hash: string }>>();
  for (const a of artisans) {
    const fields = buildPendingArtisanFields(a, lang);
    if (fields.length > 0) {
      missingArtisans.push({ artisan: a, fields });
      const fm = new Map<string, { value: unknown; mode: TranslationFieldMode; hash: string }>();
      for (const f of fields) {
        fm.set(f.fieldName, {
          value: f.value,
          mode: f.mode || 'translate',
          hash: computeContentSourceHash(f.value),
        });
      }
      artisanHashes.set(a.id, fm);
    }
  }

  const missingProducts: Array<{ product: Product; fields: TranslationFieldInput[] }> = [];
  const productHashes = new Map<string, Map<string, { value: unknown; mode: TranslationFieldMode; hash: string }>>();
  for (const p of products) {
    const fields = buildPendingProductFields(p, lang);
    if (fields.length > 0) {
      missingProducts.push({ product: p, fields });
      const fm = new Map<string, { value: unknown; mode: TranslationFieldMode; hash: string }>();
      for (const f of fields) {
        fm.set(f.fieldName, {
          value: f.value,
          mode: f.mode || 'translate',
          hash: computeContentSourceHash(f.value),
        });
      }
      productHashes.set(p.id, fm);
    }
  }

  if (missingArtisans.length === 0 && missingProducts.length === 0) return;

  // Step 1: Check Supabase read-only translation table before hitting Gemini
  let dbWarmed = false;
  if (missingArtisans.length > 0) {
    const hit = await warmCacheFromSupabase(
      'artisan',
      missingArtisans.map((m) => m.artisan.id),
      lang,
      artisanHashes,
    );
    if (hit) dbWarmed = true;
  }
  if (missingProducts.length > 0) {
    const hit = await warmCacheFromSupabase(
      'product',
      missingProducts.map((m) => m.product.id),
      lang,
      productHashes,
    );
    if (hit) dbWarmed = true;
  }
  if (dbWarmed) onUpdated();

  // Step 2: Lazily request remaining uncached entities via Express (throttled & quota-safe)
  const stillMissingArtisans = missingArtisans
    .map((m) => ({
      artisan: m.artisan,
      fields: buildPendingArtisanFields(m.artisan, lang),
    }))
    .filter((m) => m.fields.length > 0);

  const stillMissingProducts = missingProducts
    .map((m) => ({
      product: m.product,
      fields: buildPendingProductFields(m.product, lang),
    }))
    .filter((m) => m.fields.length > 0);

  let serverUpdated = false;
  for (const item of stillMissingArtisans) {
    if (Date.now() < apiCooldownUntil) break;
    const ok = await requestEntityTranslationFromServer({
      entityType: 'artisan',
      entityId: item.artisan.id,
      targetLang: lang,
      fields: item.fields,
    });
    if (ok) serverUpdated = true;
  }

  for (const item of stillMissingProducts) {
    if (Date.now() < apiCooldownUntil) break;
    const ok = await requestEntityTranslationFromServer({
      entityType: 'product',
      entityId: item.product.id,
      targetLang: lang,
      fields: item.fields,
    });
    if (ok) serverUpdated = true;
  }

  if (serverUpdated) {
    onUpdated();
  }
}

/**
 * Lazily translates an AI Studio DesignBlueprint display payload while preserving
 * the canonical English/source blueprint cleanly.
 */
export async function ensureBlueprintTranslation(params: {
  blueprint: DesignBlueprint | null;
  lang: SupportedLanguage;
  onUpdated: () => void;
}): Promise<void> {
  const { blueprint, lang, onUpdated } = params;
  if (!blueprint) return;
  const projection = extractTranslatableBlueprint(blueprint);
  if (shouldSkipTranslationForField(projection, lang)) return;

  const hash = computeContentSourceHash(projection);
  if (lookupCachedFieldTranslation(hash, lang, projection, 'design_blueprint') !== null) {
    return;
  }
  if (Date.now() < apiCooldownUntil) return;

  const entityId = `ai-blueprint-${hash.slice(0, 24)}`;
  const inflightKey = `blueprint::${entityId}::${lang}`;
  if (inFlightEntityLang.has(inflightKey)) return;

  inFlightEntityLang.add(inflightKey);
  try {
    const res = await fetch('/api/ai/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entityType: 'product',
        entityId,
        targetLang: lang,
        fields: [
          {
            fieldName: 'design_blueprint',
            value: projection,
            mode: 'design_blueprint',
          },
        ],
      }),
    });
    if (!res.ok) {
      if (res.status === 429) {
        apiCooldownUntil = Date.now() + TRANSLATE_API_COOLDOWN_MS;
      }
      return;
    }
    const data = (await res.json()) as {
      code?: string;
      fields?: Array<{
        translatedValue: unknown;
        status: string;
        usedFallback: boolean;
      }>;
    };
    if (data.code === 'QUOTA_EXHAUSTED' || data.code === 'RATE_LIMITED') {
      apiCooldownUntil = Date.now() + TRANSLATE_API_COOLDOWN_MS;
    }
    const first = data.fields?.[0];
    if (
      first &&
      first.status === 'ready' &&
      !first.usedFallback &&
      validateTranslatedFieldValue(projection, first.translatedValue, 'design_blueprint')
    ) {
      storeCachedFieldTranslation(hash, lang, first.translatedValue);
      onUpdated();
    }
  } catch {
    // Graceful fallback to original blueprint
  } finally {
    inFlightEntityLang.delete(inflightKey);
  }
}
