import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type { Request, Response } from 'express';
import { createTranslateContentHandler } from '../server/aiTranslateHandler.ts';
import { SEED_ARTISANS, SEED_PRODUCTS } from '../src/data/seedData.ts';
import {
  ensureCatalogTranslations,
  getLocalizedArtisan,
  getLocalizedProduct,
  getTranslationQuotaCooldownUntilForTesting,
  resetTranslationServiceStateForTesting,
} from '../src/lib/contentTranslationService.ts';
import type { Artisan, Product } from '../src/types/craftmitra.ts';
import {
  SUPPORTED_TARGET_LANGUAGES,
  computeSourceHash,
  type TargetTranslationLanguage,
} from '../src/utils/translationUtils.ts';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function invokeHandler(
  handler: ReturnType<typeof createTranslateContentHandler>,
  body: unknown,
): Promise<{ status: number; json: any }> {
  return new Promise((resolve) => {
    let statusCode = 200;
    const req = {
      body,
      headers: {},
    } as unknown as Request;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        resolve({ status: statusCode, json: payload });
        return this;
      },
    } as unknown as Response;

    void handler(req, res);
  });
}

function makeNewProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod-mx7amjnu',
    title: 'Handwoven Indigo Block Cotton Stole',
    subtitle: 'Natural Indigo · Ajrakh Resist Print',
    category: 'Textiles',
    artisanId: 'art-custom-1',
    priceINR: 2450,
    stock: 8,
    customizable: true,
    isTrashToArt: false,
    dimensions: '200cm × 55cm',
    weightGrams: 320,
    artworkKey: 'ajrakh-stole',
    leadTimeDays: 7,
    description:
      'Hand-loomed kala cotton stole printed with fermented natural indigo and carved teak blocks.',
    craftDna: {
      materials: ['Organic Kala Cotton', 'Natural Fermented Indigo'],
      techniques: ['16-step Ajrakh resist block printing', 'Mud-paste dabu resist'],
      origin: 'Bhuj, Kutch, Gujarat',
      laborHours: 18,
      artisanSharePercent: 80,
      sustainabilityNote: 'Dyed exclusively with rainwater-harvested botanical indigo.',
      massProducedContrast: [
        {
          craftMitra: 'Zero synthetic azo dyes with rainwater-harvested indigo',
          massProduced: 'Factory polyester scarves with synthetic dyes',
        },
        {
          craftMitra: 'Hand-carved teak blocks stamped by master printers',
          massProduced: 'Automated digital roller prints',
        },
      ],
    },
    threeDConfig: {
      shape: 'textile',
      materialType: 'wood',
      patternMotif: 'jaipuri',
      primaryHex: '#1E3A5F',
      secondaryHex: '#D4A373',
      accentHex: '#F7F2E8',
      heightScale: 1,
      widthScale: 1,
      finishRoughness: 0.78,
    },
    ...overrides,
  };
}

function makeNewArtisan(overrides: Partial<Artisan> = {}): Artisan {
  return {
    id: 'art-custom-1',
    name: 'Kiranbhai Khatri',
    workshopName: 'Indigo Heritage Looms',
    craftTradition: 'Natural Indigo Block Printing',
    city: 'Bhuj',
    state: 'Gujarat',
    lat: 23.242,
    lng: 69.6669,
    yearsExperience: 19,
    bio: 'Master block printer working with organic Kutch cotton and botanical dye vats.',
    galleryType: 'Rural Workshop',
    visitingHours: 'Mon–Sat · 10:00 AM – 6:00 PM',
    specialties: ['Textiles'],
    portraitKey: 'artisan-weaver',
    upcyclesWaste: false,
    verifiedDirect: true,
    ...overrides,
  };
}

function translateTestValue(val: unknown, lang: TargetTranslationLanguage): unknown {
  if (typeof val === 'string') return `[${lang}] ${val}`;
  if (Array.isArray(val)) return val.map((item) => translateTestValue(item, lang));
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = translateTestValue(v, lang);
    }
    return out;
  }
  return val;
}

function extractLangFromPrompt(promptText: string): TargetTranslationLanguage {
  const m = /ISO code "([a-z]{2})"/.exec(promptText);
  return (m?.[1] as TargetTranslationLanguage) || 'hi';
}

function buildMockModelResponse(promptText: string): string {
  const lang = extractLangFromPrompt(promptText);
  const marker = 'Input JSON:\n';
  const idx = promptText.indexOf(marker);
  const inputs = JSON.parse(promptText.slice(idx + marker.length)) as Array<{
    key: string;
    fieldName: string;
    sourceValue: unknown;
  }>;
  return JSON.stringify({
    items: inputs.map((item) => {
      const translated = translateTestValue(item.sourceValue, lang);
      return {
        key: item.key,
        translatedJson:
          typeof translated === 'string' ? translated : JSON.stringify(translated),
        isTransliterated: item.fieldName === 'name' || item.fieldName === 'city',
      };
    }),
  });
}

describe('Dynamic marketplace content translation pipeline', () => {
  let tmpDir: string;
  let cacheFilePath: string;
  let originalFetch: typeof globalThis.fetch;
  let originalWindow: typeof globalThis.window;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craftmitra-translate-test-'));
    cacheFilePath = path.join(tmpDir, 'translations.json');
    originalFetch = globalThis.fetch;
    originalWindow = globalThis.window;
    (globalThis as any).window = {
      localStorage: createMemoryStorage(),
    };
    resetTranslationServiceStateForTesting({ clearLocalStorage: true });
  });

  afterEach(() => {
    resetTranslationServiceStateForTesting({ clearLocalStorage: true });
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      globalThis.window = originalWindow;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('translates new product prod-mx7amjnu and new artisan across all 6 target languages and preserves canonical English', async () => {
    const prod = makeNewProduct();
    const artisan = makeNewArtisan();
    const snapshot = structuredClone(prod);
    let modelCalls = 0;

    const handler = createTranslateContentHandler({
      getConfiguredModel: () => 'gemini-4-hydrogen',
      timeoutMs: 10_000,
      publicCacheFilePath: cacheFilePath,
      generateWithModel: async ({ parts }) => {
        modelCalls += 1;
        const prompt = (parts[0] as { text: string }).text;
        return { text: buildMockModelResponse(prompt) };
      },
    });

    const requestedLangs: string[] = [];
    globalThis.fetch = (async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      requestedLangs.push(body.targetLang);
      const { status, json } = await invokeHandler(handler, body);
      return new Response(JSON.stringify(json), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    for (const lang of SUPPORTED_TARGET_LANGUAGES) {
      let updated = 0;
      await ensureCatalogTranslations({
        lang,
        artisans: [artisan],
        products: [prod],
        onUpdated: () => {
          updated += 1;
        },
      });
      assert.ok(updated > 0, `expected onUpdated for ${lang}`);

      const localizedProd = getLocalizedProduct(prod, lang);
      assert.equal(localizedProd.id, 'prod-mx7amjnu');
      assert.equal(localizedProd.priceINR, 2450);
      assert.equal(localizedProd.stock, 8);
      assert.equal(localizedProd.title, `[${lang}] ${prod.title}`);
      assert.equal(localizedProd.subtitle, `[${lang}] ${prod.subtitle}`);
      assert.equal(localizedProd.description, `[${lang}] ${prod.description}`);
      assert.deepEqual(
        localizedProd.craftDna.materials,
        prod.craftDna.materials.map((m) => `[${lang}] ${m}`),
      );
      assert.deepEqual(
        localizedProd.craftDna.techniques,
        prod.craftDna.techniques.map((t) => `[${lang}] ${t}`),
      );
      assert.equal(localizedProd.craftDna.origin, `[${lang}] ${prod.craftDna.origin}`);
      assert.equal(
        localizedProd.craftDna.sustainabilityNote,
        `[${lang}] ${prod.craftDna.sustainabilityNote}`,
      );
      assert.deepEqual(
        localizedProd.craftDna.massProducedContrast,
        prod.craftDna.massProducedContrast.map((c) => ({
          craftMitra: `[${lang}] ${c.craftMitra}`,
          massProduced: `[${lang}] ${c.massProduced}`,
        })),
      );

      const localizedArtisan = getLocalizedArtisan(artisan, lang);
      assert.equal(localizedArtisan.name, `[${lang}] ${artisan.name}`);
      assert.equal(localizedArtisan.workshopName, `[${lang}] ${artisan.workshopName}`);
      assert.equal(localizedArtisan.craftTradition, `[${lang}] ${artisan.craftTradition}`);
      assert.equal(localizedArtisan.city, `[${lang}] ${artisan.city}`);
      assert.equal(localizedArtisan.state, `[${lang}] ${artisan.state}`);
      assert.equal(localizedArtisan.bio, `[${lang}] ${artisan.bio}`);
      assert.equal(localizedArtisan.visitingHours, `[${lang}] ${artisan.visitingHours}`);
    }

    assert.deepEqual(requestedLangs, SUPPORTED_TARGET_LANGUAGES);
    assert.equal(modelCalls, SUPPORTED_TARGET_LANGUAGES.length);
    // Canonical English object must remain completely untouched
    assert.deepEqual(prod, snapshot);
    assert.equal(getLocalizedProduct(prod, 'en').title, snapshot.title);

    // Verify public file cache persisted all 6 languages
    const cachedFile = JSON.parse(fs.readFileSync(cacheFilePath, 'utf-8')) as Record<string, unknown>;
    for (const lang of SUPPORTED_TARGET_LANGUAGES) {
      assert.ok(cachedFile[`product:prod-mx7amjnu:title:${lang}`]);
      assert.ok(cachedFile[`product:prod-mx7amjnu:craft_dna:${lang}`]);
      assert.ok(cachedFile[`artisan:art-custom-1:name:${lang}`]);
    }
  });

  it('reuses server file cache, localStorage overlay (even past 600 entries), and valid seed catalog translations without redundant model calls', async () => {
    const prod = makeNewProduct();
    let modelCalls = 0;
    let fetchCalls = 0;

    const handler = createTranslateContentHandler({
      getConfiguredModel: () => 'gemini-4-hydrogen',
      timeoutMs: 10_000,
      publicCacheFilePath: cacheFilePath,
      generateWithModel: async ({ parts }) => {
        modelCalls += 1;
        return { text: buildMockModelResponse((parts[0] as { text: string }).text) };
      },
    });

    globalThis.fetch = (async (_url, init) => {
      fetchCalls += 1;
      const body = JSON.parse(String(init?.body ?? '{}'));
      const { status, json } = await invokeHandler(handler, body);
      return new Response(JSON.stringify(json), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    // Pre-populate >600 unrelated entries in localStorage to verify old 600-entry FIFO truncation is fixed
    const largeOverlay: Record<string, { sourceHash: string; translatedValue: string }> = {};
    for (let i = 0; i < 650; i += 1) {
      largeOverlay[`product:legacy-${i}:title:hi`] = {
        sourceHash: 'deadbeef12345678',
        translatedValue: `Legacy ${i}`,
      };
    }
    window.localStorage.setItem('craftmitra_translation_overlay_v1', JSON.stringify(largeOverlay));
    resetTranslationServiceStateForTesting({ clearLocalStorage: false });

    // Seeded products/artisans reuse bundled seedCatalogTranslations without hitting /api/ai/translate
    await ensureCatalogTranslations({
      lang: 'kn',
      artisans: [SEED_ARTISANS[0]],
      products: [SEED_PRODUCTS[0], prod],
      onUpdated: () => {},
    });

    // Only prod-mx7amjnu should trigger model call; SEED_PRODUCTS[0] & SEED_ARTISANS[0] hit seed
    assert.equal(fetchCalls, 1);
    assert.equal(modelCalls, 1);
    assert.equal(getLocalizedProduct(prod, 'kn').title, `[kn] ${prod.title}`);

    // Simulate page reload (clear in-memory cache, keep localStorage): prod-mx7amjnu MUST survive beyond 600 entries!
    resetTranslationServiceStateForTesting({ clearLocalStorage: false });
    await ensureCatalogTranslations({
      lang: 'kn',
      artisans: [SEED_ARTISANS[0]],
      products: [SEED_PRODUCTS[0], prod],
      onUpdated: () => {},
    });
    assert.equal(fetchCalls, 1, 'expected zero extra network calls from localStorage LRU cache');
    assert.equal(getLocalizedProduct(prod, 'kn').title, `[kn] ${prod.title}`);

    // Simulate brand-new browser (clear localStorage too): server file cache MUST satisfy request with zero model calls!
    resetTranslationServiceStateForTesting({ clearLocalStorage: true });
    await ensureCatalogTranslations({
      lang: 'kn',
      artisans: [],
      products: [prod],
      onUpdated: () => {},
    });
    assert.equal(fetchCalls, 2);
    assert.equal(modelCalls, 1, 'expected server file cache hit without calling Gemini model');
    assert.equal(getLocalizedProduct(prod, 'kn').title, `[kn] ${prod.title}`);
  });

  it('invalidates stale translations when prod-mx7amjnu or a seeded product source text changes, and never caches failed craft_dna decodes as English', async () => {
    const prod = makeNewProduct();
    let modelCalls = 0;
    let returnInvalidDnaOnce = false;

    const handler = createTranslateContentHandler({
      getConfiguredModel: () => 'gemini-4-hydrogen',
      timeoutMs: 10_000,
      publicCacheFilePath: cacheFilePath,
      generateWithModel: async ({ parts }) => {
        modelCalls += 1;
        const prompt = (parts[0] as { text: string }).text;
        if (returnInvalidDnaOnce) {
          returnInvalidDnaOnce = false;
          const marker = 'Input JSON:\n';
          const inputs = JSON.parse(prompt.slice(prompt.indexOf(marker) + marker.length)) as Array<{
            key: string;
            fieldName: string;
            sourceValue: unknown;
          }>;
          return {
            text: JSON.stringify({
              items: inputs.map((item) => ({
                key: item.key,
                translatedJson:
                  item.fieldName === 'craft_dna'
                    ? 'NOT_VALID_JSON'
                    : `[bn] ${String(item.sourceValue)}`,
              })),
            }),
          };
        }
        return { text: buildMockModelResponse(prompt) };
      },
    });

    globalThis.fetch = (async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      const { status, json } = await invokeHandler(handler, body);
      return new Response(JSON.stringify(json), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    // 1. First translate into Bengali with malformed craft_dna JSON: must NOT cache English craft_dna!
    returnInvalidDnaOnce = true;
    await ensureCatalogTranslations({
      lang: 'bn',
      artisans: [],
      products: [prod],
      onUpdated: () => {},
    });
    const cacheAfterBadDna = JSON.parse(fs.readFileSync(cacheFilePath, 'utf-8')) as Record<
      string,
      unknown
    >;
    assert.ok(cacheAfterBadDna['product:prod-mx7amjnu:title:bn']);
    assert.equal(
      cacheAfterBadDna['product:prod-mx7amjnu:craft_dna:bn'],
      undefined,
      'invalid craft_dna JSON must not poison file cache with English source',
    );

    // 2. Now translate Hindi cleanly and then mutate prod.title & craftDna -> stale cache invalidated
    await ensureCatalogTranslations({
      lang: 'hi',
      artisans: [],
      products: [prod],
      onUpdated: () => {},
    });
    assert.equal(getLocalizedProduct(prod, 'hi').title, `[hi] ${prod.title}`);

    const updatedProd = makeNewProduct({
      title: 'Updated Handwoven Indigo Cotton Stole v2',
      craftDna: {
        ...prod.craftDna,
        origin: 'Dhamadka, Kutch, Gujarat',
      },
    });

    // Before translation finishes, stale title/craft_dna for old sourceHash must NOT be served
    const preSyncLocalized = getLocalizedProduct(updatedProd, 'hi');
    assert.equal(preSyncLocalized.title, 'Updated Handwoven Indigo Cotton Stole v2');
    assert.equal(preSyncLocalized.craftDna.origin, 'Dhamadka, Kutch, Gujarat');

    const callsBeforeUpdate = modelCalls;
    await ensureCatalogTranslations({
      lang: 'hi',
      artisans: [],
      products: [updatedProd],
      onUpdated: () => {},
    });
    assert.equal(modelCalls, callsBeforeUpdate + 1);
    const postSyncLocalized = getLocalizedProduct(updatedProd, 'hi');
    assert.equal(postSyncLocalized.title, '[hi] Updated Handwoven Indigo Cotton Stole v2');
    assert.equal(postSyncLocalized.craftDna.origin, '[hi] Dhamadka, Kutch, Gujarat');
    // Unchanged field keeps cached sourceHash match cleanly
    assert.equal(postSyncLocalized.subtitle, `[hi] ${prod.subtitle}`);

    // 3. Edited seeded product must invalidate stale seedCatalogTranslations entry and re-translate
    const editedSeedProd: Product = {
      ...SEED_PRODUCTS[0],
      title: 'Edited Jaipur Blue Pottery Vase',
    };
    const callsBeforeSeedEdit = modelCalls;
    await ensureCatalogTranslations({
      lang: 'kn',
      artisans: [],
      products: [editedSeedProd],
      onUpdated: () => {},
    });
    assert.equal(modelCalls, callsBeforeSeedEdit + 1);
    assert.equal(
      getLocalizedProduct(editedSeedProd, 'kn').title,
      '[kn] Edited Jaipur Blue Pottery Vase',
    );
  });

  it('processes multi-chunk translations sequentially without parallel bursts', async () => {
    const products = Array.from({ length: 7 }, (_, i) =>
      makeNewProduct({ id: `prod-batch-${i}`, title: `Craft Item ${i}` }),
    );
    let activeFetches = 0;
    let maxConcurrent = 0;

    const handler = createTranslateContentHandler({
      getConfiguredModel: () => 'gemini-4-hydrogen',
      timeoutMs: 10_000,
      publicCacheFilePath: cacheFilePath,
      generateWithModel: async ({ parts }) => {
        await new Promise((r) => setTimeout(r, 15));
        return { text: buildMockModelResponse((parts[0] as { text: string }).text) };
      },
    });

    globalThis.fetch = (async (_url, init) => {
      activeFetches += 1;
      maxConcurrent = Math.max(maxConcurrent, activeFetches);
      try {
        const body = JSON.parse(String(init?.body ?? '{}'));
        const { status, json } = await invokeHandler(handler, body);
        return new Response(JSON.stringify(json), {
          status,
          headers: { 'Content-Type': 'application/json' },
        });
      } finally {
        activeFetches -= 1;
      }
    }) as typeof fetch;

    await ensureCatalogTranslations({
      lang: 'ta',
      artisans: [],
      products,
      onUpdated: () => {},
    });

    assert.equal(maxConcurrent, 1, 'chunks must run sequentially to avoid 429 burst');
    for (const p of products) {
      assert.equal(getLocalizedProduct(p, 'ta').title, `[ta] ${p.title}`);
    }
  });

  it('stops immediately on 429 quota exhaustion without switching models, retrying batches, or hammering follow-up requests', async () => {
    const modelsAttempted: string[] = [];
    const prod = makeNewProduct();
    const extraProducts = Array.from({ length: 4 }, (_, i) =>
      makeNewProduct({ id: `prod-extra-${i}`, title: `Extra ${i}` }),
    );

    const handler = createTranslateContentHandler({
      getConfiguredModel: () => 'gemini-4-hydrogen',
      timeoutMs: 10_000,
      publicCacheFilePath: cacheFilePath,
      generateWithModel: async ({ model }) => {
        modelsAttempted.push(model);
        const err = new Error('429 RESOURCE_EXHAUSTED: quota exceeded');
        (err as any).status = 429;
        throw err;
      },
    });

    // Server unit check: 15 pending fields (> BATCH_SIZE=12), 429 on first call -> MUST call only 1 model once!
    const { status, json } = await invokeHandler(handler, {
      targetLang: 'kn',
      entities: [
        {
          entityType: 'product',
          entityId: prod.id,
          fields: {
            title: prod.title,
            subtitle: prod.subtitle,
            description: prod.description,
            craft_dna: prod.craftDna,
          },
        },
        ...extraProducts.map((p) => ({
          entityType: 'product',
          entityId: p.id,
          fields: {
            title: p.title,
            subtitle: p.subtitle,
            description: p.description,
          },
        })),
      ],
    });
    assert.equal(status, 429);
    assert.equal(json.quotaExhausted, true);
    assert.deepEqual(modelsAttempted, ['gemini-4-hydrogen']);

    // Client integration check: pre-cached Hindi survives, 429 on Kannada stops remaining chunks & enters cooldown
    let httpCalls = 0;
    const seedHiRecord = {
      entityType: 'product',
      entityId: prod.id,
      fieldName: 'title',
      sourceLang: 'en',
      sourceHash: computeSourceHash(prod.title),
      targetLang: 'hi',
      translatedValue: '[hi] Handwoven Indigo Block Cotton Stole',
      status: 'ready' as const,
      modelName: 'gemini-4-hydrogen',
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(
      'craftmitra_translation_overlay_v1',
      JSON.stringify({
        [`product:${prod.id}:title:hi`]: {
          sourceHash: seedHiRecord.sourceHash,
          translatedValue: seedHiRecord.translatedValue,
        },
      }),
    );
    resetTranslationServiceStateForTesting({ clearLocalStorage: false });

    globalThis.fetch = (async (_url, init) => {
      httpCalls += 1;
      const body = JSON.parse(String(init?.body ?? '{}'));
      const res = await invokeHandler(handler, body);
      return new Response(JSON.stringify(res.json), {
        status: res.status,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    await ensureCatalogTranslations({
      lang: 'kn',
      artisans: [],
      products: [prod, ...extraProducts],
      onUpdated: () => {},
    });

    assert.equal(httpCalls, 1, 'client must abort remaining chunks on 429');
    assert.ok(getTranslationQuotaCooldownUntilForTesting() > Date.now());

    // Subsequent language switch during quota cooldown must NOT hammer the API
    await ensureCatalogTranslations({
      lang: 'bn',
      artisans: [],
      products: [prod, ...extraProducts],
      onUpdated: () => {},
    });
    assert.equal(httpCalls, 1, 'client must respect quota cooldown without repeated retries');

    // Canonical English fallback + existing Hindi cache remain intact
    assert.equal(getLocalizedProduct(prod, 'kn').title, prod.title);
    assert.equal(getLocalizedProduct(prod, 'hi').title, '[hi] Handwoven Indigo Block Cotton Stole');
  });

  it('handles offline/network errors gracefully without crashing or corrupting canonical English data', async () => {
    const prod = makeNewProduct();
    const extra = makeNewProduct({ id: 'prod-extra-offline', title: 'Offline Item' });
    let fetchCalls = 0;

    globalThis.fetch = (async () => {
      fetchCalls += 1;
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;

    await ensureCatalogTranslations({
      lang: 'te',
      artisans: [],
      products: [prod, extra, makeNewProduct({ id: 'p3' }), makeNewProduct({ id: 'p4' })],
      onUpdated: () => {},
    });

    // Aborts remaining chunks cleanly on network error instead of firing multiple failing requests
    assert.equal(fetchCalls, 1);
    const localized = getLocalizedProduct(prod, 'te');
    assert.equal(localized.id, 'prod-mx7amjnu');
    assert.equal(localized.priceINR, 2450);
    assert.equal(localized.title, prod.title);
  });
});
