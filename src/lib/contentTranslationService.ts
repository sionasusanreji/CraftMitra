import type {
  Artisan,
  CraftDNA,
  DesignBlueprint,
  Product,
  SupportedLanguage,
} from '../types/craftmitra';
import {
  buildEntityLangKey,
  buildFieldCacheKey,
  computeSourceHash,
  isTargetTranslationLanguage,
  type TargetTranslationLanguage,
  type TranslateContentResponse,
  type TranslateEntityInput,
  type TranslationRecord,
} from '../utils/translationUtils';
import { SEED_ARTISANS, SEED_PRODUCTS } from '../data/seedData';
import seedCatalogTranslationsRaw from '../i18n/seedCatalogTranslations.json';
import { supabase } from './supabase';

interface CachedFieldEntry {
  sourceHash: string;
  translatedValue: unknown;
}

interface SeedProductLangEntry {
  title?: string;
  subtitle?: string;
  description?: string;
  craftDna?: Partial<
    Pick<
      CraftDNA,
      'materials' | 'techniques' | 'origin' | 'sustainabilityNote' | 'massProducedContrast'
    >
  >;
}

interface SeedArtisanLangEntry {
  name?: string;
  workshopName?: string;
  craftTradition?: string;
  city?: string;
  state?: string;
  bio?: string;
  visitingHours?: string;
}

interface SeedCatalogTranslationsShape {
  products?: Record<string, Record<string, SeedProductLangEntry>>;
  artisans?: Record<string, Record<string, SeedArtisanLangEntry>>;
}

interface TranslateBatchOutcome {
  translations: TranslationRecord[];
  partial: boolean;
  quotaExhausted: boolean;
  networkError: boolean;
  errors: string[];
}

const seedCatalogTranslations = seedCatalogTranslationsRaw as SeedCatalogTranslationsShape;

const SEED_PRODUCT_BY_ID = new Map<string, Product>(SEED_PRODUCTS.map((p) => [p.id, p]));
const SEED_ARTISAN_BY_ID = new Map<string, Artisan>(SEED_ARTISANS.map((a) => [a.id, a]));

const LOCAL_CACHE_STORAGE_KEY = 'craftmitra_translation_overlay_v1';
const RETRY_COOLDOWN_MS = 12_000;
const QUOTA_COOLDOWN_MS = 60_000;
const ENTITIES_PER_BATCH = 3;
const MAX_PERSISTED_CACHE_ENTRIES = 2400;

const memoryCache = new Map<string, CachedFieldEntry>();
const inFlightEntityLang = new Map<string, Promise<void>>();
const failedCooldowns = new Map<string, number>();
let quotaCooldownUntil = 0;
let hydratedLocalStorage = false;

export function resetTranslationServiceStateForTesting(options?: {
  clearLocalStorage?: boolean;
}): void {
  memoryCache.clear();
  inFlightEntityLang.clear();
  failedCooldowns.clear();
  quotaCooldownUntil = 0;
  hydratedLocalStorage = false;
  if (options?.clearLocalStorage && typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(LOCAL_CACHE_STORAGE_KEY);
    } catch {
      // Ignore storage cleanup error
    }
  }
}

export function getTranslationQuotaCooldownUntilForTesting(): number {
  return quotaCooldownUntil;
}

function hydrateLocalCacheOnce(): void {
  if (hydratedLocalStorage) return;
  hydratedLocalStorage = true;
  try {
    if (typeof window === 'undefined') return;
    const raw = window.localStorage.getItem(LOCAL_CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CachedFieldEntry>;
    if (!parsed || typeof parsed !== 'object') return;
    for (const [key, entry] of Object.entries(parsed)) {
      if (entry && typeof entry.sourceHash === 'string' && entry.translatedValue !== undefined) {
        memoryCache.set(key, entry);
      }
    }
  } catch {
    // Ignore malformed local cache
  }
}

function persistLocalCache(): void {
  try {
    if (typeof window === 'undefined') return;
    const entries = Array.from(memoryCache.entries());
    const bounded =
      entries.length > MAX_PERSISTED_CACHE_ENTRIES
        ? entries.slice(entries.length - MAX_PERSISTED_CACHE_ENTRIES)
        : entries;

    const toObject = (slice: Array<[string, CachedFieldEntry]>): Record<string, CachedFieldEntry> => {
      const obj: Record<string, CachedFieldEntry> = {};
      for (const [key, entry] of slice) {
        obj[key] = entry;
      }
      return obj;
    };

    try {
      window.localStorage.setItem(LOCAL_CACHE_STORAGE_KEY, JSON.stringify(toObject(bounded)));
    } catch {
      // Retry once with half as many most-recent entries if storage quota is tight
      if (bounded.length > 1) {
        const half = bounded.slice(Math.floor(bounded.length / 2));
        window.localStorage.setItem(LOCAL_CACHE_STORAGE_KEY, JSON.stringify(toObject(half)));
      }
    }
  } catch {
    // Ignore storage quota issues
  }
}

function getCachedValue<T>(
  entityType: string,
  entityId: string,
  fieldName: string,
  targetLang: TargetTranslationLanguage,
  sourceValue: unknown,
): T | null {
  hydrateLocalCacheOnce();
  const key = buildFieldCacheKey(entityType, entityId, fieldName, targetLang);
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (entry.sourceHash !== computeSourceHash(sourceValue)) {
    memoryCache.delete(key);
    return null;
  }
  // Refresh LRU order so active translations remain in persisted cache
  memoryCache.delete(key);
  memoryCache.set(key, entry);
  return entry.translatedValue as T;
}

function setCachedRecord(record: TranslationRecord): void {
  hydrateLocalCacheOnce();
  const key = buildFieldCacheKey(
    record.entityType,
    record.entityId,
    record.fieldName,
    record.targetLang,
  );
  memoryCache.delete(key);
  memoryCache.set(key, {
    sourceHash: record.sourceHash,
    translatedValue: record.translatedValue,
  });
}

function buildProductCraftDnaTranslatable(product: Product) {
  return {
    materials: product.craftDna.materials,
    techniques: product.craftDna.techniques,
    origin: product.craftDna.origin,
    sustainabilityNote: product.craftDna.sustainabilityNote,
    massProducedContrast: product.craftDna.massProducedContrast,
  };
}

function isSeedProductFieldValid(
  product: Product,
  field: 'title' | 'subtitle' | 'description' | 'craftDna',
): boolean {
  const base = SEED_PRODUCT_BY_ID.get(product.id);
  if (!base) return false;
  if (field === 'craftDna') {
    return (
      computeSourceHash(buildProductCraftDnaTranslatable(product)) ===
      computeSourceHash(buildProductCraftDnaTranslatable(base))
    );
  }
  return computeSourceHash(product[field]) === computeSourceHash(base[field]);
}

function isSeedArtisanFieldValid(
  artisan: Artisan,
  field:
    | 'name'
    | 'workshopName'
    | 'craftTradition'
    | 'city'
    | 'state'
    | 'bio'
    | 'visitingHours',
): boolean {
  const base = SEED_ARTISAN_BY_ID.get(artisan.id);
  if (!base) return false;
  return computeSourceHash(artisan[field]) === computeSourceHash(base[field]);
}

function getValidSeedProductEntry(
  product: Product,
  lang: TargetTranslationLanguage,
): SeedProductLangEntry | undefined {
  const entry = seedCatalogTranslations.products?.[product.id]?.[lang];
  if (!entry) return undefined;
  return {
    title: entry.title && isSeedProductFieldValid(product, 'title') ? entry.title : undefined,
    subtitle:
      entry.subtitle && isSeedProductFieldValid(product, 'subtitle') ? entry.subtitle : undefined,
    description:
      entry.description && isSeedProductFieldValid(product, 'description')
        ? entry.description
        : undefined,
    craftDna:
      entry.craftDna && isSeedProductFieldValid(product, 'craftDna') ? entry.craftDna : undefined,
  };
}

function getValidSeedArtisanEntry(
  artisan: Artisan,
  lang: TargetTranslationLanguage,
): SeedArtisanLangEntry | undefined {
  const entry = seedCatalogTranslations.artisans?.[artisan.id]?.[lang];
  if (!entry) return undefined;
  return {
    name: entry.name && isSeedArtisanFieldValid(artisan, 'name') ? entry.name : undefined,
    workshopName:
      entry.workshopName && isSeedArtisanFieldValid(artisan, 'workshopName')
        ? entry.workshopName
        : undefined,
    craftTradition:
      entry.craftTradition && isSeedArtisanFieldValid(artisan, 'craftTradition')
        ? entry.craftTradition
        : undefined,
    city: entry.city && isSeedArtisanFieldValid(artisan, 'city') ? entry.city : undefined,
    state: entry.state && isSeedArtisanFieldValid(artisan, 'state') ? entry.state : undefined,
    bio: entry.bio && isSeedArtisanFieldValid(artisan, 'bio') ? entry.bio : undefined,
    visitingHours:
      entry.visitingHours && isSeedArtisanFieldValid(artisan, 'visitingHours')
        ? entry.visitingHours
        : undefined,
  };
}

function buildBlueprintEntityId(blueprint: DesignBlueprint): string {
  return `ai-blueprint-${computeSourceHash({
    title: blueprint.title,
    description: blueprint.description,
    artisanInstructions: blueprint.artisanInstructions,
    originalPrompt: blueprint.originalPrompt,
  })}`;
}

function buildBlueprintTranslatable(blueprint: DesignBlueprint) {
  return {
    title: blueprint.title,
    description: blueprint.description,
    handicraftType: blueprint.handicraftType,
    suggestedMaterial: blueprint.suggestedMaterial,
    finishAndTexture: blueprint.finishAndTexture,
    primaryColorName: blueprint.primaryColorName,
    secondaryColorName: blueprint.secondaryColorName,
    patternsAndDetails: blueprint.patternsAndDetails,
    traditionalInfluences: blueprint.traditionalInfluences,
    artisanInstructions: blueprint.artisanInstructions,
    previewReason: blueprint.previewReason,
  };
}

async function postTranslateBatch(
  targetLang: TargetTranslationLanguage,
  entities: TranslateEntityInput[],
  authToken?: string,
): Promise<TranslateBatchOutcome> {
  if (entities.length === 0) {
    return {
      translations: [],
      partial: false,
      quotaExhausted: false,
      networkError: false,
      errors: [],
    };
  }
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  let res: Response;
  try {
    res = await fetch('/api/ai/translate', {
      method: 'POST',
      headers,
      body: JSON.stringify({ targetLang, entities }),
    });
  } catch (err) {
    return {
      translations: [],
      partial: true,
      quotaExhausted: false,
      networkError: true,
      errors: [err instanceof Error ? err.message : 'Network translation error'],
    };
  }

  let data: (Partial<TranslateContentResponse> & { error?: string }) | null = null;
  try {
    data = (await res.json()) as Partial<TranslateContentResponse> & { error?: string };
  } catch {
    data = null;
  }

  const translations = Array.isArray(data?.translations) ? data.translations : [];
  const errors = Array.isArray(data?.errors)
    ? data.errors
    : typeof data?.error === 'string' && data.error
      ? [data.error]
      : !res.ok
        ? [`Translation HTTP ${res.status}`]
        : [];
  const quotaExhausted =
    res.status === 429 ||
    Boolean(data?.quotaExhausted) ||
    errors.some((e) => {
      const lower = e.toLowerCase();
      return (
        lower.includes('429') ||
        lower.includes('resource_exhausted') ||
        lower.includes('quota')
      );
    });

  return {
    translations,
    partial: Boolean(data?.partial || !res.ok),
    quotaExhausted,
    networkError: false,
    errors,
  };
}

async function getSupabaseAccessToken(): Promise<string | undefined> {
  try {
    if (!supabase) return undefined;
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || undefined;
  } catch {
    return undefined;
  }
}

export async function ensureCatalogTranslations({
  lang,
  artisans,
  products,
  onUpdated,
}: {
  lang: SupportedLanguage;
  artisans: Artisan[];
  products: Product[];
  onUpdated: () => void;
}): Promise<void> {
  if (!isTargetTranslationLanguage(lang)) return;
  hydrateLocalCacheOnce();

  const now = Date.now();
  if (now < quotaCooldownUntil) {
    return;
  }

  const pendingEntities: TranslateEntityInput[] = [];
  const awaitedFlights: Promise<void>[] = [];

  for (const product of products) {
    const entityKey = buildEntityLangKey('product', product.id, lang);
    const existingFlight = inFlightEntityLang.get(entityKey);
    if (existingFlight) {
      awaitedFlights.push(existingFlight);
      continue;
    }

    const lastFailedAt = failedCooldowns.get(entityKey);
    if (lastFailedAt && now - lastFailedAt < RETRY_COOLDOWN_MS) {
      continue;
    }

    const seedEntry = getValidSeedProductEntry(product, lang);
    const missingFields: Record<string, unknown> = {};

    const dnaPayload = buildProductCraftDnaTranslatable(product);
    if (
      !seedEntry?.title &&
      getCachedValue<string>('product', product.id, 'title', lang, product.title) === null
    ) {
      missingFields.title = product.title;
    }
    if (
      !seedEntry?.subtitle &&
      getCachedValue<string>('product', product.id, 'subtitle', lang, product.subtitle) === null
    ) {
      missingFields.subtitle = product.subtitle;
    }
    if (
      !seedEntry?.description &&
      getCachedValue<string>('product', product.id, 'description', lang, product.description) ===
        null
    ) {
      missingFields.description = product.description;
    }
    if (
      !seedEntry?.craftDna &&
      getCachedValue('product', product.id, 'craft_dna', lang, dnaPayload) === null
    ) {
      missingFields.craft_dna = dnaPayload;
    }

    if (Object.keys(missingFields).length > 0) {
      pendingEntities.push({
        entityType: 'product',
        entityId: product.id,
        sourceLang: 'en',
        fields: missingFields,
      });
    }
  }

  for (const artisan of artisans) {
    const entityKey = buildEntityLangKey('artisan', artisan.id, lang);
    const existingFlight = inFlightEntityLang.get(entityKey);
    if (existingFlight) {
      awaitedFlights.push(existingFlight);
      continue;
    }

    const lastFailedAt = failedCooldowns.get(entityKey);
    if (lastFailedAt && now - lastFailedAt < RETRY_COOLDOWN_MS) {
      continue;
    }

    const seedEntry = getValidSeedArtisanEntry(artisan, lang);
    const missingFields: Record<string, unknown> = {};

    if (
      !seedEntry?.name &&
      getCachedValue<string>('artisan', artisan.id, 'name', lang, artisan.name) === null
    ) {
      missingFields.name = artisan.name;
    }
    if (
      !seedEntry?.workshopName &&
      getCachedValue<string>(
        'artisan',
        artisan.id,
        'workshop_name',
        lang,
        artisan.workshopName,
      ) === null
    ) {
      missingFields.workshop_name = artisan.workshopName;
    }
    if (
      !seedEntry?.craftTradition &&
      getCachedValue<string>(
        'artisan',
        artisan.id,
        'craft_tradition',
        lang,
        artisan.craftTradition,
      ) === null
    ) {
      missingFields.craft_tradition = artisan.craftTradition;
    }
    if (
      !seedEntry?.city &&
      getCachedValue<string>('artisan', artisan.id, 'city', lang, artisan.city) === null
    ) {
      missingFields.city = artisan.city;
    }
    if (
      !seedEntry?.state &&
      getCachedValue<string>('artisan', artisan.id, 'state', lang, artisan.state) === null
    ) {
      missingFields.state = artisan.state;
    }
    if (
      !seedEntry?.bio &&
      getCachedValue<string>('artisan', artisan.id, 'bio', lang, artisan.bio) === null
    ) {
      missingFields.bio = artisan.bio;
    }
    if (
      !seedEntry?.visitingHours &&
      getCachedValue<string>(
        'artisan',
        artisan.id,
        'visiting_hours',
        lang,
        artisan.visitingHours,
      ) === null
    ) {
      missingFields.visiting_hours = artisan.visitingHours;
    }

    if (Object.keys(missingFields).length > 0) {
      pendingEntities.push({
        entityType: 'artisan',
        entityId: artisan.id,
        sourceLang: 'en',
        fields: missingFields,
      });
    }
  }

  if (pendingEntities.length === 0) {
    if (awaitedFlights.length > 0) {
      await Promise.allSettled(awaitedFlights);
    }
    return;
  }

  const chunks: Array<{
    chunk: TranslateEntityInput[];
    chunkKeys: string[];
    resolve: () => void;
  }> = [];

  for (let i = 0; i < pendingEntities.length; i += ENTITIES_PER_BATCH) {
    const chunk = pendingEntities.slice(i, i + ENTITIES_PER_BATCH);
    const chunkKeys = chunk.map((e) => buildEntityLangKey(e.entityType, e.entityId, lang));
    let resolveFn!: () => void;
    const chunkPromise = new Promise<void>((resolve) => {
      resolveFn = resolve;
    });
    for (const key of chunkKeys) {
      inFlightEntityLang.set(key, chunkPromise);
    }
    chunks.push({ chunk, chunkKeys, resolve: resolveFn });
    awaitedFlights.push(chunkPromise);
  }

  // Process chunks sequentially to avoid bursting Gemini rate limits (429) on large catalogs
  let abortRemaining = false;
  for (let idx = 0; idx < chunks.length; idx += 1) {
    const { chunk, chunkKeys, resolve } = chunks[idx];
    try {
      if (abortRemaining || Date.now() < quotaCooldownUntil) {
        const ts = Date.now();
        for (const key of chunkKeys) failedCooldowns.set(key, ts);
        continue;
      }

      const outcome = await postTranslateBatch(lang, chunk);

      if (outcome.translations.length > 0) {
        const returnedFieldsByEntity = new Map<string, Set<string>>();
        for (const rec of outcome.translations) {
          setCachedRecord(rec);
          const ek = buildEntityLangKey(rec.entityType, rec.entityId, lang);
          let set = returnedFieldsByEntity.get(ek);
          if (!set) {
            set = new Set<string>();
            returnedFieldsByEntity.set(ek, set);
          }
          set.add(rec.fieldName);
        }

        const ts = Date.now();
        for (const entity of chunk) {
          const ek = buildEntityLangKey(entity.entityType, entity.entityId, lang);
          const returnedSet = returnedFieldsByEntity.get(ek);
          const requestedFields = Object.keys(entity.fields);
          const allReturned =
            returnedSet !== undefined && requestedFields.every((f) => returnedSet.has(f));
          if (allReturned) {
            failedCooldowns.delete(ek);
          } else {
            failedCooldowns.set(ek, ts);
          }
        }

        persistLocalCache();
        onUpdated();
      } else {
        const ts = Date.now();
        for (const key of chunkKeys) failedCooldowns.set(key, ts);
      }

      if (outcome.quotaExhausted) {
        quotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
        abortRemaining = true;
      } else if (outcome.networkError) {
        abortRemaining = true;
      }
    } finally {
      for (const key of chunkKeys) {
        inFlightEntityLang.delete(key);
      }
      resolve();
    }
  }

  if (awaitedFlights.length > 0) {
    await Promise.allSettled(awaitedFlights);
  }
}

export function getLocalizedProduct(product: Product, lang: SupportedLanguage): Product {
  if (!isTargetTranslationLanguage(lang)) return product;

  const seedEntry = getValidSeedProductEntry(product, lang);
  const dnaPayload = buildProductCraftDnaTranslatable(product);

  const cachedTitle = getCachedValue<string>('product', product.id, 'title', lang, product.title);
  const cachedSubtitle = getCachedValue<string>(
    'product',
    product.id,
    'subtitle',
    lang,
    product.subtitle,
  );
  const cachedDescription = getCachedValue<string>(
    'product',
    product.id,
    'description',
    lang,
    product.description,
  );
  const cachedDna = getCachedValue<Partial<CraftDNA>>(
    'product',
    product.id,
    'craft_dna',
    lang,
    dnaPayload,
  );

  const nextTitle = cachedTitle || seedEntry?.title || product.title;
  const nextSubtitle = cachedSubtitle || seedEntry?.subtitle || product.subtitle;
  const nextDescription = cachedDescription || seedEntry?.description || product.description;
  const sourceDna = cachedDna || seedEntry?.craftDna;

  if (
    nextTitle === product.title &&
    nextSubtitle === product.subtitle &&
    nextDescription === product.description &&
    !sourceDna
  ) {
    return product;
  }

  return {
    ...product,
    title: nextTitle,
    subtitle: nextSubtitle,
    description: nextDescription,
    craftDna: sourceDna
      ? {
          ...product.craftDna,
          materials:
            Array.isArray(sourceDna.materials) && sourceDna.materials.length > 0
              ? sourceDna.materials
              : product.craftDna.materials,
          techniques:
            Array.isArray(sourceDna.techniques) && sourceDna.techniques.length > 0
              ? sourceDna.techniques
              : product.craftDna.techniques,
          origin:
            typeof sourceDna.origin === 'string' && sourceDna.origin.trim()
              ? sourceDna.origin
              : product.craftDna.origin,
          sustainabilityNote:
            typeof sourceDna.sustainabilityNote === 'string' && sourceDna.sustainabilityNote.trim()
              ? sourceDna.sustainabilityNote
              : product.craftDna.sustainabilityNote,
          massProducedContrast:
            Array.isArray(sourceDna.massProducedContrast) &&
            sourceDna.massProducedContrast.length > 0
              ? sourceDna.massProducedContrast
              : product.craftDna.massProducedContrast,
        }
      : product.craftDna,
  };
}

export function getLocalizedArtisan(artisan: Artisan, lang: SupportedLanguage): Artisan {
  if (!isTargetTranslationLanguage(lang)) return artisan;

  const seedEntry = getValidSeedArtisanEntry(artisan, lang);

  const nextName =
    getCachedValue<string>('artisan', artisan.id, 'name', lang, artisan.name) ||
    seedEntry?.name ||
    artisan.name;
  const nextWorkshopName =
    getCachedValue<string>('artisan', artisan.id, 'workshop_name', lang, artisan.workshopName) ||
    seedEntry?.workshopName ||
    artisan.workshopName;
  const nextCraftTradition =
    getCachedValue<string>(
      'artisan',
      artisan.id,
      'craft_tradition',
      lang,
      artisan.craftTradition,
    ) ||
    seedEntry?.craftTradition ||
    artisan.craftTradition;
  const nextCity =
    getCachedValue<string>('artisan', artisan.id, 'city', lang, artisan.city) ||
    seedEntry?.city ||
    artisan.city;
  const nextState =
    getCachedValue<string>('artisan', artisan.id, 'state', lang, artisan.state) ||
    seedEntry?.state ||
    artisan.state;
  const nextBio =
    getCachedValue<string>('artisan', artisan.id, 'bio', lang, artisan.bio) ||
    seedEntry?.bio ||
    artisan.bio;
  const nextVisitingHours =
    getCachedValue<string>(
      'artisan',
      artisan.id,
      'visiting_hours',
      lang,
      artisan.visitingHours,
    ) ||
    seedEntry?.visitingHours ||
    artisan.visitingHours;

  if (
    nextName === artisan.name &&
    nextWorkshopName === artisan.workshopName &&
    nextCraftTradition === artisan.craftTradition &&
    nextCity === artisan.city &&
    nextState === artisan.state &&
    nextBio === artisan.bio &&
    nextVisitingHours === artisan.visitingHours
  ) {
    return artisan;
  }

  return {
    ...artisan,
    name: nextName,
    workshopName: nextWorkshopName,
    craftTradition: nextCraftTradition,
    city: nextCity,
    state: nextState,
    bio: nextBio,
    visitingHours: nextVisitingHours,
  };
}

export async function ensureBlueprintTranslation({
  blueprint,
  lang,
  onUpdated,
}: {
  blueprint: DesignBlueprint | null;
  lang: SupportedLanguage;
  onUpdated: () => void;
}): Promise<void> {
  if (!blueprint || !isTargetTranslationLanguage(lang)) return;
  hydrateLocalCacheOnce();

  if (Date.now() < quotaCooldownUntil) return;

  const entityId = buildBlueprintEntityId(blueprint);
  const payload = buildBlueprintTranslatable(blueprint);

  if (getCachedValue('design_blueprint', entityId, 'design_blueprint', lang, payload) !== null) {
    return;
  }

  const flightKey = buildEntityLangKey('design_blueprint', entityId, lang);
  const existingFlight = inFlightEntityLang.get(flightKey);
  if (existingFlight) {
    await existingFlight;
    return;
  }

  const lastFailedAt = failedCooldowns.get(flightKey);
  if (lastFailedAt && Date.now() - lastFailedAt < RETRY_COOLDOWN_MS) {
    return;
  }

  const flight = (async () => {
    try {
      const token = await getSupabaseAccessToken();
      const outcome = await postTranslateBatch(
        lang,
        [
          {
            entityType: 'design_blueprint',
            entityId,
            sourceLang: 'en',
            fields: { design_blueprint: payload },
          },
        ],
        token,
      );
      if (outcome.translations.length > 0) {
        for (const rec of outcome.translations) {
          setCachedRecord(rec);
        }
        persistLocalCache();
        failedCooldowns.delete(flightKey);
        onUpdated();
      } else {
        failedCooldowns.set(flightKey, Date.now());
      }
      if (outcome.quotaExhausted) {
        quotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
      }
    } catch {
      failedCooldowns.set(flightKey, Date.now());
    } finally {
      inFlightEntityLang.delete(flightKey);
    }
  })();

  inFlightEntityLang.set(flightKey, flight);
  await flight;
}

export function getLocalizedBlueprint(
  blueprint: DesignBlueprint,
  lang: SupportedLanguage,
): DesignBlueprint {
  if (!isTargetTranslationLanguage(lang)) return blueprint;

  const entityId = buildBlueprintEntityId(blueprint);
  const payload = buildBlueprintTranslatable(blueprint);
  const translated = getCachedValue<Partial<DesignBlueprint>>(
    'design_blueprint',
    entityId,
    'design_blueprint',
    lang,
    payload,
  );
  if (!translated || typeof translated !== 'object') return blueprint;

  return {
    ...blueprint,
    title: typeof translated.title === 'string' && translated.title ? translated.title : blueprint.title,
    description:
      typeof translated.description === 'string' && translated.description
        ? translated.description
        : blueprint.description,
    handicraftType:
      typeof translated.handicraftType === 'string' && translated.handicraftType
        ? translated.handicraftType
        : blueprint.handicraftType,
    suggestedMaterial:
      typeof translated.suggestedMaterial === 'string' && translated.suggestedMaterial
        ? translated.suggestedMaterial
        : blueprint.suggestedMaterial,
    finishAndTexture:
      typeof translated.finishAndTexture === 'string' && translated.finishAndTexture
        ? translated.finishAndTexture
        : blueprint.finishAndTexture,
    primaryColorName:
      typeof translated.primaryColorName === 'string' && translated.primaryColorName
        ? translated.primaryColorName
        : blueprint.primaryColorName,
    secondaryColorName:
      typeof translated.secondaryColorName === 'string' && translated.secondaryColorName
        ? translated.secondaryColorName
        : blueprint.secondaryColorName,
    patternsAndDetails:
      Array.isArray(translated.patternsAndDetails) && translated.patternsAndDetails.length > 0
        ? translated.patternsAndDetails
        : blueprint.patternsAndDetails,
    traditionalInfluences:
      Array.isArray(translated.traditionalInfluences) && translated.traditionalInfluences.length > 0
        ? translated.traditionalInfluences
        : blueprint.traditionalInfluences,
    artisanInstructions:
      typeof translated.artisanInstructions === 'string' && translated.artisanInstructions
        ? translated.artisanInstructions
        : blueprint.artisanInstructions,
    previewReason:
      typeof translated.previewReason === 'string' && translated.previewReason
        ? translated.previewReason
        : blueprint.previewReason,
  };
}
