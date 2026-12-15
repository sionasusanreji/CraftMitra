import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { Request, Response } from 'express';
import {
  createTranslateContentHandler,
  verifySupabasePrivateAccess,
  type CachedTranslationRecord,
  type SupabaseAccessClientLike,
} from './aiTranslateHandler.ts';
import { CRAFT_TERMINOLOGY_GLOSSARY } from './craftGlossary.ts';
import {
  computeContentSourceHash,
  detectNativeScriptLanguage,
  validateTranslatedFieldValue,
} from '../src/utils/translationUtils.ts';

function createMockRes() {
  let statusCode = 200;
  let body: unknown = null;
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(data: unknown) {
      body = data;
      return res;
    },
  };
  return {
    res: res as unknown as Response,
    getStatus: () => statusCode,
    getBody: () => body as Record<string, any>,
  };
}

function createMockReq(
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
): Request {
  return {
    body,
    headers,
    ip: '127.0.0.1',
  } as unknown as Request;
}

test('detectNativeScriptLanguage identifies all 6 Indic scripts and treats ASCII as unknown', () => {
  assert.equal(detectNativeScriptLanguage('यह मिट्टी का बर्तन है'), 'hi');
  assert.equal(detectNativeScriptLanguage('ಇದು ಜೈಪುರದ ನೀಲಿ ಪಾಟರಿ'), 'kn');
  assert.equal(detectNativeScriptLanguage('ഇത് കൈത്തറി വസ്ത്രമാണ്'), 'ml');
  assert.equal(detectNativeScriptLanguage('இது பித்தளை சிலை'), 'ta');
  assert.equal(detectNativeScriptLanguage('ఇది టెర్రాకోటా కుండ'), 'te');
  assert.equal(detectNativeScriptLanguage('এটি পোড়ামাটির শিল্পকর্ম'), 'bn');

  // Adjustment #5: ASCII text must NOT be assumed English without an explicit hint
  assert.equal(detectNativeScriptLanguage('Handcrafted Blue Pottery Urn'), 'unknown');
  assert.equal(detectNativeScriptLanguage('Mitti ka sundar bartan'), 'unknown');
  assert.equal(detectNativeScriptLanguage('24 cm x 16 cm'), 'unknown');
  assert.equal(detectNativeScriptLanguage('Handcrafted Blue Pottery Urn', 'en'), 'en');
});

test('craft glossary defines uniform translations across all 7 languages', () => {
  const langs = ['en', 'hi', 'kn', 'ml', 'ta', 'te', 'bn'] as const;
  assert.ok(CRAFT_TERMINOLOGY_GLOSSARY.length >= 10);
  for (const entry of CRAFT_TERMINOLOGY_GLOSSARY) {
    for (const lang of langs) {
      assert.ok(
        typeof entry.terms[lang] === 'string' && entry.terms[lang].trim().length > 0,
        `Missing glossary term for ${entry.key}.${lang}`,
      );
    }
  }
});

test('computeContentSourceHash is deterministic and invalidates when content edits', () => {
  const dnaA = {
    materials: ['Crushed Quartz Stone'],
    techniques: ['Hand-thrown'],
    origin: 'Jaipur',
  };
  const dnaReorderedKeys = {
    origin: 'Jaipur',
    techniques: ['Hand-thrown'],
    materials: ['Crushed Quartz Stone'],
  };
  const dnaModified = {
    materials: ['Crushed Quartz Stone', 'Cobalt Oxide'],
    techniques: ['Hand-thrown'],
    origin: 'Jaipur',
  };

  assert.equal(computeContentSourceHash(dnaA), computeContentSourceHash(dnaReorderedKeys));
  assert.notEqual(computeContentSourceHash(dnaA), computeContentSourceHash(dnaModified));
  assert.match(computeContentSourceHash(dnaA), /^[0-9a-f]{64}$/);
});

test('validateTranslatedFieldValue rejects empty strings and mismatched Craft DNA array lengths', () => {
  assert.equal(validateTranslatedFieldValue('Terracotta Urn', '   ', 'translate'), false);
  assert.equal(validateTranslatedFieldValue('Raghavendra', 'राघवेंद्र', 'transliterate'), true);

  const origDna = {
    materials: ['Quartz', 'Glass Frit'],
    techniques: ['Hand-painted'],
    origin: 'Jaipur',
    sustainabilityNote: 'Eco safe',
    massProducedContrast: [{ craftMitra: 'Handcrafted', massProduced: 'Machine' }],
  };
  assert.equal(
    validateTranslatedFieldValue(
      origDna,
      {
        materials: ['ಕ್ವಾರ್ಟ್ಜ್'], // wrong length (1 instead of 2)
        techniques: ['ಕೈ-ಚಿತ್ರಿಸಿದ'],
        origin: 'ಜೈಪುರ',
        sustainabilityNote: 'ಪರಿಸರ ಸ್ನೇಹಿ',
        massProducedContrast: [{ craftMitra: 'ಕೈಯಿಂದ', massProduced: 'ಯಂತ್ರ' }],
      },
      'craft_dna',
    ),
    false,
  );
  assert.equal(
    validateTranslatedFieldValue(
      origDna,
      {
        materials: ['ಕ್ವಾರ್ಟ್ಜ್', 'ಗಾಜು'],
        techniques: ['ಕೈ-ಚಿತ್ರಿಸಿದ'],
        origin: 'ಜೈಪುರ',
        sustainabilityNote: 'ಪರಿಸರ ಸ್ನೇಹಿ',
        massProducedContrast: [{ craftMitra: 'ಕೈಯಿಂದ', massProduced: 'ಯಂತ್ರ' }],
      },
      'craft_dna',
    ),
    true,
  );
});

test('batched translation caches public entities, transliterates names, and invalidates on edit', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-translate-'));
  const cacheFile = path.join(tmpDir, 'public-translations.json');
  let geminiCalls = 0;
  let capturedPrompt = '';

  const handler = createTranslateContentHandler({
    getConfiguredModel: () => 'gemini-3.8-flash',
    publicCacheFilePath: cacheFile,
    generateWithModel: async ({ parts }) => {
      geminiCalls++;
      capturedPrompt = (parts[0] as { text: string }).text;
      if (geminiCalls === 1) {
        return {
          text: JSON.stringify({
            detectedSourceLang: 'en',
            translations: [
              { fieldName: 'name', translatedJson: JSON.stringify('राघवेंद्र कुमावत') },
              {
                fieldName: 'bio',
                translatedJson: JSON.stringify('तीसरी पीढ़ी के कुम्हार।'),
              },
            ],
          }),
        };
      }
      return {
        text: JSON.stringify({
          detectedSourceLang: 'en',
          translations: [
            { fieldName: 'name', translatedJson: JSON.stringify('राघवेंद्र कुमावत') },
            {
              fieldName: 'bio',
              translatedJson: JSON.stringify('चौथी पीढ़ी के अद्यतन कुम्हार।'),
            },
          ],
        }),
      };
    },
  });

  // 1st call generates batched translation
  const r1 = createMockRes();
  await handler(
    createMockReq({
      entityType: 'artisan',
      entityId: 'art-jaipur-pottery',
      targetLang: 'hi',
      fields: [
        { fieldName: 'name', value: 'Raghavendra Kumawat', mode: 'transliterate' },
        { fieldName: 'bio', value: 'Third-generation potter.' },
      ],
    }),
    r1.res,
  );
  assert.equal(r1.getStatus(), 200);
  assert.equal(geminiCalls, 1);
  assert.match(capturedPrompt, /PHONETIC TRANSLITERATION ONLY/);
  assert.equal(r1.getBody().fields[0].translatedValue, 'राघवेंद्र कुमावत');
  assert.equal(r1.getBody().fields[0].isTransliterated, true);
  assert.equal(r1.getBody().fields[1].translatedValue, 'तीसरी पीढ़ी के कुम्हार।');

  // 2nd identical call must hit cache (0 additional Gemini calls)
  const r2 = createMockRes();
  await handler(
    createMockReq({
      entityType: 'artisan',
      entityId: 'art-jaipur-pottery',
      targetLang: 'hi',
      fields: [
        { fieldName: 'name', value: 'Raghavendra Kumawat', mode: 'transliterate' },
        { fieldName: 'bio', value: 'Third-generation potter.' },
      ],
    }),
    r2.res,
  );
  assert.equal(geminiCalls, 1);
  assert.equal(r2.getBody().fromCache, true);
  assert.equal(r2.getBody().fields[1].fromCache, true);

  // Editing bio invalidates only bio hash; unchanged name still hits cache while bio re-translates
  const r3 = createMockRes();
  await handler(
    createMockReq({
      entityType: 'artisan',
      entityId: 'art-jaipur-pottery',
      targetLang: 'hi',
      fields: [
        { fieldName: 'name', value: 'Raghavendra Kumawat', mode: 'transliterate' },
        { fieldName: 'bio', value: 'Fourth-generation updated potter.' },
      ],
    }),
    r3.res,
  );
  assert.equal(geminiCalls, 2);
  assert.equal(r3.getBody().fields[0].fromCache, true);
  assert.equal(r3.getBody().fields[1].translatedValue, 'चौथी पीढ़ी के अद्यतन कुम्हार।');
  assert.ok(fs.existsSync(cacheFile));

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('in-flight deduplication coalesces parallel identical requests into 1 Gemini call', async () => {
  let geminiCalls = 0;
  const handler = createTranslateContentHandler({
    getConfiguredModel: () => 'gemini-3.8-flash',
    publicCacheFilePath: null,
    generateWithModel: async () => {
      geminiCalls++;
      await new Promise((r) => setTimeout(r, 25));
      return {
        text: JSON.stringify({
          detectedSourceLang: 'en',
          translations: [{ fieldName: 'title', translatedJson: JSON.stringify('कोबाल्ट कलश') }],
        }),
      };
    },
  });

  const makeCall = () => {
    const r = createMockRes();
    return handler(
      createMockReq({
        entityType: 'product',
        entityId: 'prod-1',
        targetLang: 'hi',
        fields: [{ fieldName: 'title', value: 'Cobalt Urn' }],
      }),
      r.res,
    ).then(() => r.getBody());
  };

  const results = await Promise.all([makeCall(), makeCall(), makeCall()]);
  assert.equal(geminiCalls, 1);
  for (const resBody of results) {
    assert.equal(resBody.fields[0].translatedValue, 'कोबाल्ट कलश');
  }
});

test('private entities enforce access control and never write to public disk cache', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-private-'));
  const cacheFile = path.join(tmpDir, 'public-translations.json');
  const dbWritten: CachedTranslationRecord[] = [];
  let geminiCalls = 0;

  const handler = createTranslateContentHandler({
    getConfiguredModel: () => 'gemini-3.8-flash',
    publicCacheFilePath: cacheFile,
    verifyPrivateEntityAccess: async ({ authToken }) => {
      if (authToken === 'buyer-token') {
        return { allowed: true, userScopeKey: 'uid:buyer-1' };
      }
      if (authToken === 'stranger-token') {
        return { allowed: false, reason: 'Forbidden private order note.' };
      }
      return { allowed: false, reason: 'Missing authentication.' };
    },
    writeToDatabase: async (recs) => {
      dbWritten.push(...recs);
    },
    generateWithModel: async () => {
      geminiCalls++;
      return {
        text: JSON.stringify({
          detectedSourceLang: 'en',
          translations: [
            { fieldName: 'artisan_note', translatedJson: JSON.stringify('पैकिंग तैयार है') },
          ],
        }),
      };
    },
  });

  // Unauthenticated request rejected with 401
  const rUnauth = createMockRes();
  await handler(
    createMockReq({
      entityType: 'order',
      entityId: 'CM-2026-4812',
      targetLang: 'hi',
      fields: [{ fieldName: 'artisan_note', value: 'Packing ready' }],
    }),
    rUnauth.res,
  );
  assert.equal(rUnauth.getStatus(), 401);
  assert.equal(geminiCalls, 0);

  // Stranger rejected with 403
  const rForbidden = createMockRes();
  await handler(
    createMockReq(
      {
        entityType: 'order',
        entityId: 'CM-2026-4812',
        targetLang: 'hi',
        fields: [{ fieldName: 'artisan_note', value: 'Packing ready' }],
      },
      { authorization: 'Bearer stranger-token' },
    ),
    rForbidden.res,
  );
  assert.equal(rForbidden.getStatus(), 403);
  assert.equal(geminiCalls, 0);

  // Authorized buyer succeeds, DB receives row, public disk cache stays empty/unwritten
  const rAllowed = createMockRes();
  await handler(
    createMockReq(
      {
        entityType: 'order',
        entityId: 'CM-2026-4812',
        targetLang: 'hi',
        fields: [{ fieldName: 'artisan_note', value: 'Packing ready' }],
      },
      { authorization: 'Bearer buyer-token' },
    ),
    rAllowed.res,
  );
  assert.equal(rAllowed.getStatus(), 200);
  assert.equal(geminiCalls, 1);
  assert.equal(rAllowed.getBody().fields[0].translatedValue, 'पैकिंग तैयार है');
  assert.equal(dbWritten.length, 1);
  assert.equal(fs.existsSync(cacheFile), false);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('429 quota error triggers cooldown fallback without hammering Gemini and rate limiting works', async () => {
  let geminiCalls = 0;
  const handler = createTranslateContentHandler({
    getConfiguredModel: () => 'gemini-3.8-flash',
    publicCacheFilePath: null,
    quotaCooldownMs: 60_000,
    generateWithModel: async () => {
      geminiCalls++;
      throw new Error('{"error":{"code":429,"status":"RESOURCE_EXHAUSTED"}}');
    },
  });

  // First call hits 429 and falls back to original string cleanly
  const r1 = createMockRes();
  await handler(
    createMockReq({
      entityType: 'product',
      entityId: 'prod-a',
      targetLang: 'ta',
      fields: [{ fieldName: 'title', value: 'Terracotta Lamp' }],
    }),
    r1.res,
  );
  assert.equal(r1.getStatus(), 200);
  assert.equal(geminiCalls, 1);
  assert.equal(r1.getBody().fallbackUsed, true);
  assert.equal(r1.getBody().code, 'QUOTA_EXHAUSTED');
  assert.equal(r1.getBody().fields[0].translatedValue, 'Terracotta Lamp');

  // Second call during cooldown immediately falls back without calling Gemini again
  const r2 = createMockRes();
  await handler(
    createMockReq({
      entityType: 'product',
      entityId: 'prod-b',
      targetLang: 'ta',
      fields: [{ fieldName: 'title', value: 'Brass Bell' }],
    }),
    r2.res,
  );
  assert.equal(geminiCalls, 1);
  assert.equal(r2.getBody().fallbackUsed, true);
  assert.equal(r2.getBody().code, 'QUOTA_EXHAUSTED');
  assert.equal(r2.getBody().fields[0].translatedValue, 'Brass Bell');
});

test('unauthenticated private requests on same IP never share memory cache or leak to disk cache', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cm-mixed-cache-'));
  const cacheFile = path.join(tmpDir, 'public-only.json');
  let geminiCalls = 0;

  const handler = createTranslateContentHandler({
    getConfiguredModel: () => 'gemini-3.8-flash',
    publicCacheFilePath: cacheFile,
    generateWithModel: async ({ parts }) => {
      geminiCalls++;
      const text = (parts[0] as { text: string }).text;
      if (text.includes('Entity Type: product')) {
        return {
          text: JSON.stringify({
            detectedSourceLang: 'en',
            translations: [{ fieldName: 'title', translatedJson: JSON.stringify('पीतल दीया') }],
          }),
        };
      }
      return {
        text: JSON.stringify({
          detectedSourceLang: 'en',
          translations: [{ fieldName: 'artisan_note', translatedJson: JSON.stringify('निजी नोट') }],
        }),
      };
    },
  });

  // Public product caches to disk
  const rPub = createMockRes();
  await handler(
    createMockReq({
      entityType: 'product',
      entityId: 'prod-pub',
      targetLang: 'hi',
      fields: [{ fieldName: 'title', value: 'Brass Lamp' }],
    }),
    rPub.res,
  );
  assert.equal(rPub.getStatus(), 200);
  assert.equal(geminiCalls, 1);

  // Two unauthenticated private calls on same localhost IP must NEVER read/write shared private memory cache
  const rPriv1 = createMockRes();
  await handler(
    createMockReq({
      entityType: 'order',
      entityId: 'CM-2026-9999',
      targetLang: 'hi',
      fields: [{ fieldName: 'artisan_note', value: 'Private note' }],
    }),
    rPriv1.res,
  );
  assert.equal(rPriv1.getStatus(), 200);
  assert.equal(geminiCalls, 2);

  const rPriv2 = createMockRes();
  await handler(
    createMockReq({
      entityType: 'order',
      entityId: 'CM-2026-9999',
      targetLang: 'hi',
      fields: [{ fieldName: 'artisan_note', value: 'Private note' }],
    }),
    rPriv2.res,
  );
  assert.equal(rPriv2.getStatus(), 200);
  assert.equal(rPriv2.getBody().fromCache, false);
  assert.equal(geminiCalls, 3);

  // Disk cache must contain ONLY the public product, zero private order entries
  const diskData = JSON.parse(fs.readFileSync(cacheFile, 'utf-8')) as Record<string, any>;
  const values = Object.values(diskData);
  assert.equal(values.length, 1);
  assert.equal(values[0].entityType, 'product');

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('verifySupabasePrivateAccess enforces buyer/artisan ownership and order_item numeric ID guard', async () => {
  function createFakeClient(
    authUserId: string | null,
    tables: {
      orders?: Array<{ id: string; buyer_user_id: string }>;
      order_items?: Array<{ id: number; order_id: string; artisan_id: string }>;
      artisans?: Array<{ id: string; owner_user_id: string }>;
      custom_order_requests?: Array<{ id: string; buyer_user_id: string; artisan_id: string }>;
      saved_custom_designs?: Array<{ id: string; user_id: string }>;
    },
  ): SupabaseAccessClientLike {
    return {
      auth: {
        getUser: async () =>
          authUserId
            ? { data: { user: { id: authUserId } }, error: null }
            : { data: { user: null }, error: { message: 'Invalid token' } },
      },
      from: (table: string) => {
        const filters: Array<(row: any) => boolean> = [];
        const builder: any = {
          select: () => builder,
          eq: (col: string, val: any) => {
            filters.push((row) => row[col] === val);
            return builder;
          },
          in: (col: string, vals: any[]) => {
            filters.push((row) => vals.includes(row[col]));
            return builder;
          },
          limit: () => {
            const rows = ((tables as Record<string, any[]>)[table] || []).filter((r) =>
              filters.every((f) => f(r)),
            );
            return Promise.resolve({ data: rows.slice(0, 1), error: null });
          },
          maybeSingle: () => {
            const rows = ((tables as Record<string, any[]>)[table] || []).filter((r) =>
              filters.every((f) => f(r)),
            );
            return Promise.resolve({ data: rows[0] ?? null, error: null });
          },
          then: (resolve: any) => {
            const rows = ((tables as Record<string, any[]>)[table] || []).filter((r) =>
              filters.every((f) => f(r)),
            );
            resolve({ data: rows, error: null });
          },
        };
        return builder;
      },
    };
  }

  const dbFixture = {
    orders: [{ id: 'CM-1', buyer_user_id: 'buyer-1' }],
    order_items: [{ id: 42, order_id: 'CM-1', artisan_id: 'art-1' }],
    artisans: [{ id: 'art-1', owner_user_id: 'artisan-1' }],
    custom_order_requests: [{ id: 'REQ-1', buyer_user_id: 'buyer-1', artisan_id: 'art-1' }],
    saved_custom_designs: [{ id: 'des-1', user_id: 'buyer-1' }],
  };

  // Missing token / invalid user rejected
  const unauth = await verifySupabasePrivateAccess({
    client: createFakeClient('buyer-1', dbFixture),
    entityType: 'order',
    entityId: 'CM-1',
  });
  assert.equal(unauth.allowed, false);

  // Order access: buyer allowed, item artisan allowed, stranger rejected
  assert.equal(
    (
      await verifySupabasePrivateAccess({
        client: createFakeClient('buyer-1', dbFixture),
        entityType: 'order',
        entityId: 'CM-1',
        authToken: 't',
      })
    ).allowed,
    true,
  );
  assert.equal(
    (
      await verifySupabasePrivateAccess({
        client: createFakeClient('artisan-1', dbFixture),
        entityType: 'order',
        entityId: 'CM-1',
        authToken: 't',
      })
    ).allowed,
    true,
  );
  assert.equal(
    (
      await verifySupabasePrivateAccess({
        client: createFakeClient('stranger-9', dbFixture),
        entityType: 'order',
        entityId: 'CM-1',
        authToken: 't',
      })
    ).allowed,
    false,
  );

  // Order item numeric ID guard + ownership
  assert.equal(
    (
      await verifySupabasePrivateAccess({
        client: createFakeClient('buyer-1', dbFixture),
        entityType: 'order_item',
        entityId: 'not-a-number',
        authToken: 't',
      })
    ).allowed,
    false,
  );
  assert.equal(
    (
      await verifySupabasePrivateAccess({
        client: createFakeClient('artisan-1', dbFixture),
        entityType: 'order_item',
        entityId: '42',
        authToken: 't',
      })
    ).allowed,
    true,
  );
  assert.equal(
    (
      await verifySupabasePrivateAccess({
        client: createFakeClient('stranger-9', dbFixture),
        entityType: 'order_item',
        entityId: '42',
        authToken: 't',
      })
    ).allowed,
    false,
  );

  // Custom request & saved design ownership
  assert.equal(
    (
      await verifySupabasePrivateAccess({
        client: createFakeClient('artisan-1', dbFixture),
        entityType: 'custom_request',
        entityId: 'REQ-1',
        authToken: 't',
      })
    ).allowed,
    true,
  );
  assert.equal(
    (
      await verifySupabasePrivateAccess({
        client: createFakeClient('artisan-1', dbFixture),
        entityType: 'saved_design',
        entityId: 'des-1',
        authToken: 't',
      })
    ).allowed,
    false,
  );
});
