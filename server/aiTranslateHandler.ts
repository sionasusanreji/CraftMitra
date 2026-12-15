import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import { Type, type Schema } from '@google/genai';
import type { SupportedLanguage } from '../src/types/craftmitra.ts';
import {
  computeContentSourceHash,
  detectNativeScriptLanguage,
  PRIVATE_CONTENT_ENTITY_TYPES,
  PUBLIC_CONTENT_ENTITY_TYPES,
  SUPPORTED_CONTENT_LANGUAGES,
  validateTranslatedFieldValue,
  type ContentEntityType,
  type SourceLanguageCode,
  type TranslationFieldInput,
  type TranslationFieldMode,
  type TranslationFieldResult,
} from '../src/utils/translationUtils.ts';
import {
  buildGlossaryInstructions,
  LANGUAGE_DISPLAY_NAMES,
} from './craftGlossary.ts';
import { classifyGeminiError, type AiGenerateFn } from './aiDesignHandlers.ts';

export interface CachedTranslationRecord {
  entityType: ContentEntityType;
  entityId: string;
  fieldName: string;
  sourceLang: SourceLanguageCode;
  sourceHash: string;
  targetLang: SupportedLanguage;
  translatedValue: unknown;
  isTransliterated: boolean;
  status: 'ready';
  modelName: string;
  updatedAt: string;
}

export interface PrivateAccessVerificationResult {
  allowed: boolean;
  userScopeKey?: string;
  reason?: string;
}

export interface AiTranslateDependencies {
  generateWithModel: AiGenerateFn;
  getConfiguredModel: (
    envVarName:
      | 'GEMINI_SEARCH_MODEL'
      | 'GEMINI_DESIGN_MODEL'
      | 'GEMINI_REFINE_MODEL'
      | 'GEMINI_TRANSLATE_MODEL',
    fallbackModel?: string,
  ) => string;
  timeoutMs?: number;
  publicCacheFilePath?: string | null;
  maxMemoryCacheEntries?: number;
  rateLimitMaxRequests?: number;
  rateLimitWindowMs?: number;
  quotaCooldownMs?: number;
  readFromDatabase?: (params: {
    entityType: ContentEntityType;
    entityId: string;
    targetLang: SupportedLanguage;
    authToken?: string;
  }) => Promise<CachedTranslationRecord[]>;
  writeToDatabase?: (records: CachedTranslationRecord[]) => Promise<void>;
  verifyPrivateEntityAccess?: (params: {
    entityType: ContentEntityType;
    entityId: string;
    authToken?: string;
  }) => Promise<PrivateAccessVerificationResult>;
}

const DEFAULT_TRANSLATE_MODEL = 'gemini-3.8-flash';
const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_FIELDS_PER_REQUEST = 12;
const MAX_TOTAL_PAYLOAD_CHARS = 12_000;
const DEFAULT_MAX_MEMORY_CACHE_ENTRIES = 600;
const DEFAULT_RATE_LIMIT_MAX_REQUESTS = 30;
const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;
const DEFAULT_QUOTA_COOLDOWN_MS = 60_000;

const ALLOWED_MODES = new Set<TranslationFieldMode>([
  'translate',
  'transliterate',
  'craft_dna',
  'design_blueprint',
]);

function getClientIpKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'local';
}

function getBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    return token || undefined;
  }
  return undefined;
}

function resolveFallbackModel(primaryModel: string): string | null {
  if (primaryModel === 'gemini-3.8-flash') return 'gemini-4-hydrogen';
  if (primaryModel === 'gemini-4-hydrogen') return 'gemini-3.8-flash';
  return 'gemini-4-hydrogen';
}

function loadPublicDiskCache(
  filePath: string | null | undefined,
): Map<string, CachedTranslationRecord> {
  const cache = new Map<string, CachedTranslationRecord>();
  if (!filePath) return cache;
  try {
    if (!fs.existsSync(filePath)) return cache;
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, CachedTranslationRecord>;
    if (!parsed || typeof parsed !== 'object') return cache;
    for (const [k, rec] of Object.entries(parsed)) {
      if (
        rec &&
        PUBLIC_CONTENT_ENTITY_TYPES.has(rec.entityType) &&
        typeof rec.sourceHash === 'string' &&
        rec.status === 'ready'
      ) {
        cache.set(k, rec);
      }
    }
  } catch {
    // Corrupt disk cache safely ignored; rebuilt lazily on demand.
  }
  return cache;
}

function savePublicDiskCache(
  filePath: string | null | undefined,
  cache: Map<string, CachedTranslationRecord>,
): void {
  if (!filePath) return;
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const publicOnly: Record<string, CachedTranslationRecord> = {};
    for (const [key, rec] of cache.entries()) {
      if (PUBLIC_CONTENT_ENTITY_TYPES.has(rec.entityType) && rec.status === 'ready') {
        publicOnly[key] = rec;
      }
    }
    fs.writeFileSync(filePath, JSON.stringify(publicOnly, null, 2), 'utf-8');
  } catch {
    // Non-fatal; in-memory cache remains active.
  }
}

const TRANSLATION_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    detectedSourceLang: { type: Type.STRING },
    translations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          fieldName: { type: Type.STRING },
          translatedJson: { type: Type.STRING },
        },
        required: ['fieldName', 'translatedJson'],
      },
    },
  },
  required: ['detectedSourceLang', 'translations'],
};

function buildTranslationPrompt(params: {
  entityType: ContentEntityType;
  targetLang: SupportedLanguage;
  fields: Array<{
    fieldName: string;
    value: unknown;
    mode: TranslationFieldMode;
    detectedScript: SourceLanguageCode;
  }>;
}): string {
  const targetLabel = LANGUAGE_DISPLAY_NAMES[params.targetLang];
  const glossaryBlock = buildGlossaryInstructions(params.targetLang);

  const payloadFields = params.fields.map((f) => ({
    fieldName: f.fieldName,
    mode: f.mode,
    detectedScript: f.detectedScript,
    originalJson: JSON.stringify(f.value),
  }));

  return `You are CraftMitra's expert Indian handicraft & artisanal marketplace translator.
Translate the requested marketplace fields accurately into ${targetLabel} (target code: "${params.targetLang}").

MANDATORY RULES:
1. Preserve meaning, cultural craft context, natural phrasing, prices (₹...), numbers, measurements/units, URLs, and IDs. Do NOT fabricate details.
2. For any field with mode="transliterate" (e.g. artisan personal names, studio proper names): perform PHONETIC TRANSLITERATION ONLY into ${targetLabel}'s script so the pronunciation stays faithful. NEVER semantically translate personal names.
3. For mode="craft_dna": originalJson is a JSON object. Return valid JSON in translatedJson with the EXACT SAME keys ("materials", "techniques", "origin", "sustainabilityNote", "massProducedContrast") and EXACT SAME array lengths. Translate only text values, preserving array count and order.
4. For mode="design_blueprint": originalJson is a JSON object. Return valid JSON in translatedJson with the EXACT SAME keys and array lengths ("title", "description", "handicraftType", "suggestedMaterial", "finishAndTexture", "primaryColorName", "secondaryColorName", "patternsAndDetails", "traditionalInfluences", "artisanInstructions", "previewReason", "conceptSlots"). Keep hex codes, numbers, and slot IDs unchanged.
5. For mode="translate": originalJson is a JSON string. Return a JSON-encoded string in translatedJson (e.g. "\\"अनुवादित पाठ\\"").
6. Use the standardized Craft Terminology Glossary for ${targetLabel} wherever those terms appear:
${glossaryBlock}
7. For detectedSourceLang: output one of "en", "hi", "kn", "ml", "ta", "te", "bn", or "unknown". Never assume Romanized Indic text is English unless genuinely English.

Entity Type: ${params.entityType}
Fields to translate:
${JSON.stringify(payloadFields, null, 2)}

Return ONLY valid JSON matching { "detectedSourceLang": string, "translations": [{ "fieldName": string, "translatedJson": string }] }.`;
}

export function createTranslateContentHandler(deps: AiTranslateDependencies) {
  const maxEntries = deps.maxMemoryCacheEntries ?? DEFAULT_MAX_MEMORY_CACHE_ENTRIES;
  const rateLimitMax = deps.rateLimitMaxRequests ?? DEFAULT_RATE_LIMIT_MAX_REQUESTS;
  const rateLimitWindowMs = deps.rateLimitWindowMs ?? DEFAULT_RATE_LIMIT_WINDOW_MS;
  const quotaCooldownMs = deps.quotaCooldownMs ?? DEFAULT_QUOTA_COOLDOWN_MS;

  const publicCache = loadPublicDiskCache(deps.publicCacheFilePath);
  const privateCache = new Map<string, CachedTranslationRecord>();
  const inFlightBatches = new Map<
    string,
    Promise<{
      fields: TranslationFieldResult[];
      fromCache: boolean;
      fallbackUsed: boolean;
      code?: string;
    }>
  >();
  const rateLimitBuckets = new Map<string, number[]>();
  let quotaCooldownUntil = 0;

  function setBoundedCache(
    map: Map<string, CachedTranslationRecord>,
    key: string,
    record: CachedTranslationRecord,
  ) {
    if (map.has(key)) {
      map.delete(key);
    } else if (map.size >= maxEntries) {
      const oldestKey = map.keys().next().value;
      if (oldestKey) map.delete(oldestKey);
    }
    map.set(key, record);
  }

  function makeCacheKey(
    scopePrefix: string,
    entityType: ContentEntityType,
    entityId: string,
    fieldName: string,
    targetLang: SupportedLanguage,
  ): string {
    return `${scopePrefix}::${entityType}::${entityId}::${fieldName}::${targetLang}`;
  }

  function checkAndRecordRateLimit(ipKey: string): boolean {
    const now = Date.now();
    const prev = (rateLimitBuckets.get(ipKey) ?? []).filter(
      (ts) => now - ts < rateLimitWindowMs,
    );
    if (prev.length >= rateLimitMax) {
      rateLimitBuckets.set(ipKey, prev);
      return false;
    }
    prev.push(now);
    rateLimitBuckets.set(ipKey, prev);
    return true;
  }

  return async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      entityType?: unknown;
      entityId?: unknown;
      targetLang?: unknown;
      fields?: unknown;
    };

    const entityType =
      typeof body.entityType === 'string'
        ? (body.entityType.trim() as ContentEntityType)
        : null;
    const entityId = typeof body.entityId === 'string' ? body.entityId.trim() : '';
    const targetLang =
      typeof body.targetLang === 'string'
        ? (body.targetLang.trim().toLowerCase() as SupportedLanguage)
        : null;

    if (
      !entityType ||
      (!PUBLIC_CONTENT_ENTITY_TYPES.has(entityType) &&
        !PRIVATE_CONTENT_ENTITY_TYPES.has(entityType))
    ) {
      res.status(400).json({ error: 'Invalid or unsupported entityType.' });
      return;
    }

    if (!entityId || entityId.length > 128) {
      res.status(400).json({ error: 'Valid entityId (1–128 chars) is required.' });
      return;
    }

    if (!targetLang || !SUPPORTED_CONTENT_LANGUAGES.has(targetLang)) {
      res.status(400).json({ error: 'Unsupported targetLang.' });
      return;
    }

    if (!Array.isArray(body.fields) || body.fields.length === 0) {
      res.status(400).json({ error: 'At least one field to translate is required.' });
      return;
    }
    if (body.fields.length > MAX_FIELDS_PER_REQUEST) {
      res.status(400).json({
        error: `Too many fields in one request (max ${MAX_FIELDS_PER_REQUEST}).`,
      });
      return;
    }

    const normalizedFields: Array<{
      fieldName: string;
      value: unknown;
      mode: TranslationFieldMode;
      sourceLangHint?: SourceLanguageCode;
      sourceHash: string;
      detectedScript: SourceLanguageCode;
    }> = [];

    let totalChars = 0;
    const seenFieldNames = new Set<string>();
    for (const rawField of body.fields as TranslationFieldInput[]) {
      if (!rawField || typeof rawField !== 'object') {
        res.status(400).json({ error: 'Each field entry must be an object.' });
        return;
      }
      const fieldName =
        typeof rawField.fieldName === 'string' ? rawField.fieldName.trim() : '';
      if (!fieldName || fieldName.length > 80) {
        res.status(400).json({ error: 'Valid fieldName (1–80 chars) is required.' });
        return;
      }
      if (seenFieldNames.has(fieldName)) {
        res.status(400).json({ error: `Duplicate fieldName "${fieldName}" in request.` });
        return;
      }
      seenFieldNames.add(fieldName);

      const mode: TranslationFieldMode =
        rawField.mode && ALLOWED_MODES.has(rawField.mode) ? rawField.mode : 'translate';
      const serializedLen = JSON.stringify(rawField.value ?? '').length;
      totalChars += serializedLen;
      if (totalChars > MAX_TOTAL_PAYLOAD_CHARS) {
        res.status(413).json({
          error: `Translation payload exceeds ${MAX_TOTAL_PAYLOAD_CHARS} characters.`,
        });
        return;
      }

      const hint =
        typeof rawField.sourceLangHint === 'string' &&
        (rawField.sourceLangHint === 'unknown' ||
          SUPPORTED_CONTENT_LANGUAGES.has(rawField.sourceLangHint))
          ? rawField.sourceLangHint
          : undefined;

      normalizedFields.push({
        fieldName,
        value: rawField.value,
        mode,
        sourceLangHint: hint,
        sourceHash: computeContentSourceHash(rawField.value),
        detectedScript: detectNativeScriptLanguage(rawField.value, hint),
      });
    }

    const isPrivate = !PUBLIC_CONTENT_ENTITY_TYPES.has(entityType);
    const authToken = getBearerToken(req);

    // Enforce strict access and cache isolation on private entities.
    // Private entries never use a shared IP cache key; unverified/unauthenticated
    // private sessions bypass server-side memory caching altogether.
    let cacheScope = 'public';
    let allowServerMemoryCache = true;
    if (isPrivate) {
      if (deps.verifyPrivateEntityAccess) {
        const access = await deps.verifyPrivateEntityAccess({
          entityType,
          entityId,
          authToken,
        });
        if (!access.allowed) {
          res.status(authToken ? 403 : 401).json({
            error: access.reason || 'Unauthorized access to private record translation.',
          });
          return;
        }
        if (access.userScopeKey?.trim()) {
          cacheScope = access.userScopeKey.trim();
        } else if (authToken) {
          cacheScope = `tok:${computeContentSourceHash(authToken).slice(0, 16)}`;
        } else {
          cacheScope = `ephemeral:${Date.now()}:${Math.random().toString(36).slice(2)}`;
          allowServerMemoryCache = false;
        }
      } else if (authToken) {
        cacheScope = `tok:${computeContentSourceHash(authToken).slice(0, 16)}`;
      } else {
        cacheScope = `ephemeral:${Date.now()}:${Math.random().toString(36).slice(2)}`;
        allowServerMemoryCache = false;
      }
    }

    const targetMap = isPrivate ? privateCache : publicCache;
    const batchSignature = computeContentSourceHash(
      normalizedFields.map((f) => ({
        fieldName: f.fieldName,
        sourceHash: f.sourceHash,
        mode: f.mode,
      })),
    );
    const inFlightKey = `${cacheScope}::${entityType}::${entityId}::${targetLang}::${batchSignature}`;

    const existingPromise = inFlightBatches.get(inFlightKey);
    if (existingPromise) {
      const coalesced = await existingPromise;
      res.json({
        entityType,
        entityId,
        targetLang,
        ...coalesced,
      });
      return;
    }

    const executeBatch = async (): Promise<{
      fields: TranslationFieldResult[];
      fromCache: boolean;
      fallbackUsed: boolean;
      code?: string;
    }> => {
      // Optional DB cache warm-up if memory cache missed
      const uncachedInMem = normalizedFields.filter((f) => {
        if (isPrivate && !allowServerMemoryCache) return true;
        const key = makeCacheKey(cacheScope, entityType, entityId, f.fieldName, targetLang);
        const hit = targetMap.get(key);
        return !(hit && hit.sourceHash === f.sourceHash && hit.status === 'ready');
      });

      if (uncachedInMem.length > 0 && deps.readFromDatabase) {
        try {
          const dbRows = await deps.readFromDatabase({
            entityType,
            entityId,
            targetLang,
            authToken,
          });
          for (const row of dbRows) {
            if (
              row.entityType === entityType &&
              row.entityId === entityId &&
              (!isPrivate || allowServerMemoryCache)
            ) {
              const key = makeCacheKey(
                cacheScope,
                row.entityType,
                row.entityId,
                row.fieldName,
                row.targetLang,
              );
              setBoundedCache(targetMap, key, row);
            }
          }
        } catch {
          // Graceful degradation: continue with local cache / Gemini fallback
        }
      }

      const resolvedByField = new Map<string, TranslationFieldResult>();
      const pendingGemini: typeof normalizedFields = [];

      for (const f of normalizedFields) {
        const key = makeCacheKey(cacheScope, entityType, entityId, f.fieldName, targetLang);
        const memHit =
          !isPrivate || allowServerMemoryCache ? targetMap.get(key) : undefined;

        if (memHit && memHit.sourceHash === f.sourceHash && memHit.status === 'ready') {
          resolvedByField.set(f.fieldName, {
            fieldName: f.fieldName,
            sourceLang: memHit.sourceLang,
            sourceHash: f.sourceHash,
            translatedValue: memHit.translatedValue,
            isTransliterated: memHit.isTransliterated,
            status: 'ready',
            fromCache: true,
            usedFallback: false,
            modelName: memHit.modelName,
          });
          continue;
        }

        // Skip live API calls when source already matches target language script,
        // or when viewing ASCII-only text in English before Stage 3 Romanized detection.
        const isEmptyText =
          typeof f.value === 'string' ? f.value.trim().length === 0 : f.value == null;
        const alreadyInTarget =
          f.detectedScript === targetLang ||
          (targetLang === 'en' && f.detectedScript === 'unknown');

        if (isEmptyText || alreadyInTarget) {
          resolvedByField.set(f.fieldName, {
            fieldName: f.fieldName,
            sourceLang: f.detectedScript,
            sourceHash: f.sourceHash,
            translatedValue: f.value,
            isTransliterated: false,
            status: 'ready',
            fromCache: false,
            usedFallback: false,
          });
          continue;
        }

        pendingGemini.push(f);
      }

      if (pendingGemini.length === 0) {
        return {
          fields: normalizedFields.map((f) => resolvedByField.get(f.fieldName)!),
          fromCache: resolvedByField.size > 0 && Array.from(resolvedByField.values()).every((v) => v.fromCache),
          fallbackUsed: false,
        };
      }

      // Enforce quota circuit breaker & per-IP rate limits before calling Gemini
      const now = Date.now();
      if (now < quotaCooldownUntil) {
        for (const f of pendingGemini) {
          resolvedByField.set(f.fieldName, {
            fieldName: f.fieldName,
            sourceLang: f.detectedScript,
            sourceHash: f.sourceHash,
            translatedValue: f.value,
            isTransliterated: false,
            status: 'failed',
            fromCache: false,
            usedFallback: true,
          });
        }
        return {
          fields: normalizedFields.map((f) => resolvedByField.get(f.fieldName)!),
          fromCache: false,
          fallbackUsed: true,
          code: 'QUOTA_EXHAUSTED',
        };
      }

      if (!checkAndRecordRateLimit(getClientIpKey(req))) {
        for (const f of pendingGemini) {
          resolvedByField.set(f.fieldName, {
            fieldName: f.fieldName,
            sourceLang: f.detectedScript,
            sourceHash: f.sourceHash,
            translatedValue: f.value,
            isTransliterated: false,
            status: 'failed',
            fromCache: false,
            usedFallback: true,
          });
        }
        return {
          fields: normalizedFields.map((f) => resolvedByField.get(f.fieldName)!),
          fromCache: false,
          fallbackUsed: true,
          code: 'RATE_LIMITED',
        };
      }

      const primaryModel = deps.getConfiguredModel(
        'GEMINI_TRANSLATE_MODEL',
        DEFAULT_TRANSLATE_MODEL,
      );
      const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
      const promptText = buildTranslationPrompt({
        entityType,
        targetLang,
        fields: pendingGemini,
      });

      const callModel = async (model: string): Promise<string> => {
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout> | null = null;
        try {
          const timeoutPromise = new Promise<never>((_resolve, reject) => {
            timer = setTimeout(() => {
              controller.abort();
              const err = new Error(`Translation request timed out after ${timeoutMs}ms`);
              err.name = 'AbortError';
              reject(err);
            }, timeoutMs);
          });

          const result = await Promise.race([
            deps.generateWithModel({
              model,
              parts: [{ text: promptText }],
              responseSchema: TRANSLATION_RESPONSE_SCHEMA,
              signal: controller.signal,
            }),
            timeoutPromise,
          ]);
          return (result?.text ?? '').trim();
        } finally {
          if (timer) clearTimeout(timer);
        }
      };

      let rawResponseText = '';
      let modelUsed = primaryModel;
      let failureCode: string | undefined;

      try {
        rawResponseText = await callModel(primaryModel);
      } catch (err) {
        const classified = classifyGeminiError(err);
        if (classified.kind === 'quota') {
          quotaCooldownUntil = Date.now() + quotaCooldownMs;
          failureCode = 'QUOTA_EXHAUSTED';
        } else if (classified.kind === 'unavailable') {
          const fallbackModel = resolveFallbackModel(primaryModel);
          if (fallbackModel && fallbackModel !== primaryModel) {
            try {
              rawResponseText = await callModel(fallbackModel);
              modelUsed = fallbackModel;
            } catch (fallbackErr) {
              const fbClass = classifyGeminiError(fallbackErr);
              failureCode = fbClass.kind === 'quota' ? 'QUOTA_EXHAUSTED' : 'SERVICE_UNAVAILABLE';
              if (fbClass.kind === 'quota') {
                quotaCooldownUntil = Date.now() + quotaCooldownMs;
              }
            }
          } else {
            failureCode = 'SERVICE_UNAVAILABLE';
          }
        } else if (classified.kind === 'timeout') {
          failureCode = 'TIMEOUT';
        } else {
          failureCode = 'TRANSLATION_ERROR';
        }
      }

      const newlyCachedRecords: CachedTranslationRecord[] = [];
      let detectedSourceOverall: SourceLanguageCode = 'unknown';

      if (rawResponseText) {
        try {
          const parsed = JSON.parse(rawResponseText) as {
            detectedSourceLang?: unknown;
            translations?: Array<{ fieldName?: unknown; translatedJson?: unknown }>;
          };

          if (
            typeof parsed.detectedSourceLang === 'string' &&
            (parsed.detectedSourceLang === 'unknown' ||
              SUPPORTED_CONTENT_LANGUAGES.has(parsed.detectedSourceLang as SupportedLanguage))
          ) {
            detectedSourceOverall = parsed.detectedSourceLang as SourceLanguageCode;
          }

          const byName = new Map<string, string>();
          if (Array.isArray(parsed.translations)) {
            for (const item of parsed.translations) {
              if (
                item &&
                typeof item.fieldName === 'string' &&
                typeof item.translatedJson === 'string'
              ) {
                byName.set(item.fieldName.trim(), item.translatedJson);
              }
            }
          }

          for (const f of pendingGemini) {
            const rawJsonVal = byName.get(f.fieldName);
            let candidate: unknown = undefined;
            if (rawJsonVal !== undefined) {
              try {
                candidate = JSON.parse(rawJsonVal);
              } catch {
                if (f.mode === 'translate' || f.mode === 'transliterate') {
                  candidate = rawJsonVal;
                }
              }
            }

            if (validateTranslatedFieldValue(f.value, candidate, f.mode)) {
              const resolvedSource =
                f.detectedScript !== 'unknown' ? f.detectedScript : detectedSourceOverall;
              const rec: CachedTranslationRecord = {
                entityType,
                entityId,
                fieldName: f.fieldName,
                sourceLang: resolvedSource,
                sourceHash: f.sourceHash,
                targetLang,
                translatedValue: candidate,
                isTransliterated: f.mode === 'transliterate',
                status: 'ready',
                modelName: modelUsed,
                updatedAt: new Date().toISOString(),
              };

              if (!isPrivate || allowServerMemoryCache) {
                const key = makeCacheKey(cacheScope, entityType, entityId, f.fieldName, targetLang);
                setBoundedCache(targetMap, key, rec);
              }
              newlyCachedRecords.push(rec);

              resolvedByField.set(f.fieldName, {
                fieldName: f.fieldName,
                sourceLang: resolvedSource,
                sourceHash: f.sourceHash,
                translatedValue: candidate,
                isTransliterated: rec.isTransliterated,
                status: 'ready',
                fromCache: false,
                usedFallback: false,
                modelName: modelUsed,
              });
            } else {
              resolvedByField.set(f.fieldName, {
                fieldName: f.fieldName,
                sourceLang: f.detectedScript,
                sourceHash: f.sourceHash,
                translatedValue: f.value,
                isTransliterated: false,
                status: 'failed',
                fromCache: false,
                usedFallback: true,
              });
            }
          }
        } catch {
          failureCode = failureCode || 'INVALID_AI_RESPONSE';
        }
      }

      // Ensure every pending field resolves cleanly (graceful fallback on error)
      for (const f of pendingGemini) {
        if (!resolvedByField.has(f.fieldName)) {
          resolvedByField.set(f.fieldName, {
            fieldName: f.fieldName,
            sourceLang: f.detectedScript,
            sourceHash: f.sourceHash,
            translatedValue: f.value,
            isTransliterated: false,
            status: 'failed',
            fromCache: false,
            usedFallback: true,
          });
        }
      }

      if (newlyCachedRecords.length > 0) {
        // Persist public catalog records to optional shared disk cache ONLY (never private records)
        if (!isPrivate) {
          savePublicDiskCache(deps.publicCacheFilePath, publicCache);
        }
        if (deps.writeToDatabase) {
          try {
            await deps.writeToDatabase(newlyCachedRecords);
          } catch {
            // Do not break response if DB persistence is not yet migrated or fails transiently.
          }
        }
      }

      const finalFields = normalizedFields.map((f) => resolvedByField.get(f.fieldName)!);
      const anyFallback = finalFields.some((f) => f.usedFallback);
      return {
        fields: finalFields,
        fromCache: false,
        fallbackUsed: anyFallback,
        ...(failureCode ? { code: failureCode } : {}),
      };
    };

    const batchPromise = executeBatch().finally(() => {
      inFlightBatches.delete(inFlightKey);
    });
    inFlightBatches.set(inFlightKey, batchPromise);

    const payload = await batchPromise;
    res.json({
      entityType,
      entityId,
      targetLang,
      ...payload,
    });
  };
}

export interface SupabaseAccessClientLike {
  auth: {
    getUser: (jwt?: string) => Promise<{
      data: { user: { id: string } | null };
      error: { message: string } | null;
    }>;
  };
  from: (table: string) => any;
}

/**
 * Verifies authenticated buyer/artisan participant ownership for private entity
 * translations before allowing Gemini translation or DB reads/writes.
 */
export async function verifySupabasePrivateAccess(params: {
  client: SupabaseAccessClientLike | null;
  entityType: ContentEntityType;
  entityId: string;
  authToken?: string;
}): Promise<PrivateAccessVerificationResult> {
  const { client, entityType, entityId, authToken } = params;
  if (!authToken) {
    return {
      allowed: false,
      reason: 'Authentication required to translate private records.',
    };
  }
  if (!client) {
    return { allowed: false, reason: 'Supabase client unavailable.' };
  }

  const { data: authData, error: authErr } = await client.auth.getUser(authToken);
  const userId = authData?.user?.id;
  if (authErr || !userId) {
    return { allowed: false, reason: 'Invalid or expired session token.' };
  }

  if (entityType === 'order') {
    const { data: orderRow, error: orderErr } = await client
      .from('orders')
      .select('id, buyer_user_id')
      .eq('id', entityId)
      .maybeSingle();

    if (orderErr || !orderRow) {
      return { allowed: false, reason: 'You do not have access to this order.' };
    }
    if (orderRow.buyer_user_id === userId) {
      return { allowed: true, userScopeKey: `uid:${userId}` };
    }
    const { data: itemRows } = await client
      .from('order_items')
      .select('artisan_id')
      .eq('order_id', entityId);

    const artisanIds = Array.isArray(itemRows)
      ? itemRows.map((i: any) => i.artisan_id).filter(Boolean)
      : [];
    if (artisanIds.length > 0) {
      const { data: ownedArtisan } = await client
        .from('artisans')
        .select('id')
        .in('id', artisanIds)
        .eq('owner_user_id', userId)
        .limit(1);
      if (Array.isArray(ownedArtisan) && ownedArtisan.length > 0) {
        return { allowed: true, userScopeKey: `uid:${userId}` };
      }
    }
    return { allowed: false, reason: 'You do not have access to this order.' };
  }

  if (entityType === 'order_item') {
    if (!/^\d+$/.test(entityId)) {
      return { allowed: false, reason: 'Invalid order item identifier.' };
    }
    const numericId = Number(entityId);
    const { data: itemRow, error: itemErr } = await client
      .from('order_items')
      .select('id, order_id, artisan_id')
      .eq('id', numericId)
      .maybeSingle();

    if (itemErr || !itemRow) {
      return { allowed: false, reason: 'You do not have access to this order item.' };
    }
    if (itemRow.order_id) {
      const { data: orderRow } = await client
        .from('orders')
        .select('buyer_user_id')
        .eq('id', itemRow.order_id)
        .maybeSingle();
      if (orderRow?.buyer_user_id === userId) {
        return { allowed: true, userScopeKey: `uid:${userId}` };
      }
    }
    if (itemRow.artisan_id) {
      const { data: artisanRow } = await client
        .from('artisans')
        .select('owner_user_id')
        .eq('id', itemRow.artisan_id)
        .maybeSingle();
      if (artisanRow?.owner_user_id === userId) {
        return { allowed: true, userScopeKey: `uid:${userId}` };
      }
    }
    return { allowed: false, reason: 'You do not have access to this order item.' };
  }

  if (entityType === 'custom_request') {
    const { data: reqRow, error: reqErr } = await client
      .from('custom_order_requests')
      .select('id, buyer_user_id, artisan_id')
      .eq('id', entityId)
      .maybeSingle();

    if (reqErr || !reqRow) {
      return { allowed: false, reason: 'You do not have access to this custom request.' };
    }
    if (reqRow.buyer_user_id === userId) {
      return { allowed: true, userScopeKey: `uid:${userId}` };
    }
    if (reqRow.artisan_id) {
      const { data: artisanRow } = await client
        .from('artisans')
        .select('owner_user_id')
        .eq('id', reqRow.artisan_id)
        .maybeSingle();
      if (artisanRow?.owner_user_id === userId) {
        return { allowed: true, userScopeKey: `uid:${userId}` };
      }
    }
    return { allowed: false, reason: 'You do not have access to this custom request.' };
  }

  if (entityType === 'saved_design') {
    const { data: designRow, error: designErr } = await client
      .from('saved_custom_designs')
      .select('id, user_id')
      .eq('id', entityId)
      .eq('user_id', userId)
      .maybeSingle();

    if (designErr || !designRow) {
      return { allowed: false, reason: 'You do not have access to this saved design.' };
    }
    return { allowed: true, userScopeKey: `uid:${userId}` };
  }

  return { allowed: false, reason: 'Unsupported private entity type.' };
}
