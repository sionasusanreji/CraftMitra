import fs from 'fs';
import path from 'path';
import { Type } from '@google/genai';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Request, Response } from 'express';
import {
  buildFieldCacheKey,
  computeSourceHash,
  isTargetTranslationLanguage,
  LANGUAGE_METADATA,
  PRIVATE_CONTENT_ENTITY_TYPES,
  type TargetTranslationLanguage,
  type TranslateEntityInput,
  type TranslationRecord,
} from '../src/utils/translationUtils.ts';
import type { GeminiModelEnvVar } from './aiDesignHandlers.ts';

export interface AiTranslateDependencies {
  getConfiguredModel: (envVarName: GeminiModelEnvVar, fallbackModel?: string) => string;
  timeoutMs: number;
  publicCacheFilePath: string;
  generateWithModel: (params: {
    model: string;
    parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>;
    responseSchema: Record<string, unknown>;
    signal?: AbortSignal;
  }) => Promise<{ text?: string }>;
  verifyPrivateEntityAccess?: (params: {
    entityType: string;
    entityId: string;
    authToken?: string;
  }) => Promise<boolean>;
  readFromDatabase?: (params: {
    entityType: string;
    entityId: string;
    targetLang: TargetTranslationLanguage;
    authToken?: string;
  }) => Promise<TranslationRecord[]>;
  writeToDatabase?: (records: TranslationRecord[]) => Promise<void>;
}

interface PendingFieldItem {
  entityType: string;
  entityId: string;
  fieldName: string;
  sourceLang: string;
  sourceHash: string;
  sourceValue: unknown;
}

function readPublicCache(filePath: string): Record<string, TranslationRecord> {
  try {
    if (!fs.existsSync(filePath)) return {};
    const raw = fs.readFileSync(filePath, 'utf-8');
    if (!raw.trim()) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, TranslationRecord>;
  } catch {
    return {};
  }
}

function writePublicCache(filePath: string, records: TranslationRecord[]): void {
  if (records.length === 0) return;
  let tmpPath: string | null = null;
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const current = readPublicCache(filePath);
    for (const record of records) {
      if (PRIVATE_CONTENT_ENTITY_TYPES.has(record.entityType)) continue;
      const cacheKey = buildFieldCacheKey(
        record.entityType,
        record.entityId,
        record.fieldName,
        record.targetLang,
      );
      current[cacheKey] = record;
    }
    tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(current, null, 2), 'utf-8');
    fs.renameSync(tmpPath, filePath);
    tmpPath = null;
  } catch {
    // Non-fatal cache write failure
  } finally {
    if (tmpPath) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore temp cleanup failure
      }
    }
  }
}

function getErrorStatusCode(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const record = err as Record<string, unknown>;
  if (typeof record.status === 'number') return record.status;
  if (typeof record.code === 'number') return record.code;
  if (record.error && typeof record.error === 'object') {
    const nested = record.error as Record<string, unknown>;
    if (typeof nested.code === 'number') return nested.code;
    if (typeof nested.status === 'number') return nested.status;
  }
  return undefined;
}

function isQuotaExhaustedError(err: unknown): boolean {
  const status = getErrorStatusCode(err);
  if (status === 429) return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err ?? '').toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('too many requests') ||
    msg.includes('rate limit') ||
    msg.includes('rate_limit')
  );
}

function isTransientModelError(err: unknown): boolean {
  if (isQuotaExhaustedError(err)) return false;
  const status = getErrorStatusCode(err);
  if (status === 503 || status === 404 || status === 502 || status === 504) return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err ?? '').toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('404') ||
    msg.includes('502') ||
    msg.includes('504') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('not found') ||
    msg.includes('model_not_found')
  );
}

export async function verifySupabasePrivateAccess(params: {
  client: SupabaseClient | null;
  entityType: string;
  entityId: string;
  authToken?: string;
}): Promise<boolean> {
  const { client, entityType, entityId, authToken } = params;
  if (!PRIVATE_CONTENT_ENTITY_TYPES.has(entityType)) return true;
  if (!authToken || !client) return false;

  try {
    const {
      data: { user },
      error: authErr,
    } = await client.auth.getUser(authToken);
    if (authErr || !user) return false;

    if (entityType === 'design_blueprint' || entityType === 'custom_design') {
      if (entityId.startsWith('ai-blueprint-')) return true;
      const { data } = await client
        .from('saved_custom_designs')
        .select('id')
        .eq('id', entityId)
        .eq('user_id', user.id)
        .maybeSingle();
      if (data) return true;

      const { data: reqData } = await client
        .from('custom_order_requests')
        .select('id')
        .eq('id', entityId)
        .maybeSingle();
      return Boolean(reqData);
    }

    if (entityType === 'order') {
      const { data } = await client
        .from('orders')
        .select('id')
        .eq('id', entityId)
        .maybeSingle();
      return Boolean(data);
    }

    return true;
  } catch {
    return false;
  }
}

const TRANSLATION_BATCH_SCHEMA: Record<string, unknown> = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          key: { type: Type.STRING },
          translatedJson: { type: Type.STRING },
          isTransliterated: { type: Type.BOOLEAN },
        },
        required: ['key', 'translatedJson'],
      },
    },
  },
  required: ['items'],
};

type DecodeResult = { ok: true; value: unknown } | { ok: false };

function decodeTranslatedValue(rawJsonOrText: string, sourceValue: unknown): DecodeResult {
  const trimmed = rawJsonOrText.trim();
  if (!trimmed) {
    return { ok: false };
  }

  if (typeof sourceValue === 'string') {
    if (
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      trimmed === 'null'
    ) {
      try {
        const parsed = JSON.parse(trimmed);
        if (typeof parsed === 'string') {
          return parsed.trim() ? { ok: true, value: parsed } : { ok: false };
        }
        if (parsed === null) {
          return { ok: false };
        }
      } catch {
        // Fall through to raw trimmed string
      }
    }
    return { ok: true, value: trimmed };
  }

  let parsedObj: unknown = null;
  try {
    parsedObj = JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        parsedObj = JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return { ok: false };
      }
    } else {
      return { ok: false };
    }
  }

  if (!parsedObj || typeof parsedObj !== 'object' || Array.isArray(parsedObj)) {
    return { ok: false };
  }

  if (sourceValue && typeof sourceValue === 'object' && !Array.isArray(sourceValue)) {
    const sourceKeys = Object.keys(sourceValue as Record<string, unknown>);
    if (sourceKeys.length > 0) {
      const parsedKeys = Object.keys(parsedObj as Record<string, unknown>);
      const hasAnyExpectedKey = sourceKeys.some((k) => parsedKeys.includes(k));
      if (!hasAnyExpectedKey) {
        return { ok: false };
      }
    }
  }

  return { ok: true, value: parsedObj };
}

function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return undefined;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() || undefined;
}

export function createTranslateContentHandler(deps: AiTranslateDependencies) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = (req.body ?? {}) as {
      targetLang?: string;
      entities?: TranslateEntityInput[];
    };

    const rawLang = typeof body.targetLang === 'string' ? body.targetLang.trim().toLowerCase() : '';
    if (!isTargetTranslationLanguage(rawLang)) {
      res.status(400).json({
        error: `Unsupported target language "${body.targetLang}". Expected one of: hi, kn, ml, ta, te, bn.`,
      });
      return;
    }

    const targetLang: TargetTranslationLanguage = rawLang;
    const entities = Array.isArray(body.entities) ? body.entities : [];
    if (entities.length === 0) {
      res.json({ targetLang, translations: [] });
      return;
    }

    const authToken = extractBearerToken(req);
    const fileCache = readPublicCache(deps.publicCacheFilePath);

    const readyTranslations: TranslationRecord[] = [];
    const pendingItems: PendingFieldItem[] = [];

    for (const entity of entities) {
      if (!entity || !entity.entityType || !entity.entityId || !entity.fields) continue;
      const entityType = String(entity.entityType);
      const entityId = String(entity.entityId);
      const sourceLang = String(entity.sourceLang || 'en');

      if (PRIVATE_CONTENT_ENTITY_TYPES.has(entityType)) {
        if (deps.verifyPrivateEntityAccess) {
          const allowed = await deps.verifyPrivateEntityAccess({
            entityType,
            entityId,
            authToken,
          });
          if (!allowed) {
            continue;
          }
        }
      }

      const dbRecordsByField = new Map<string, TranslationRecord>();
      if (deps.readFromDatabase) {
        try {
          const dbRecords = await deps.readFromDatabase({
            entityType,
            entityId,
            targetLang,
            authToken,
          });
          for (const rec of dbRecords) {
            dbRecordsByField.set(rec.fieldName, rec);
          }
        } catch {
          // Non-fatal DB read fallback
        }
      }

      for (const [fieldName, sourceValue] of Object.entries(entity.fields)) {
        if (sourceValue === undefined || sourceValue === null || sourceValue === '') continue;
        const sourceHash = computeSourceHash(sourceValue);
        const cacheKey = buildFieldCacheKey(entityType, entityId, fieldName, targetLang);

        // 1. Check DB cache first (matching sourceHash and targetLang)
        const dbMatch = dbRecordsByField.get(fieldName);
        if (
          dbMatch &&
          dbMatch.targetLang === targetLang &&
          dbMatch.sourceHash === sourceHash &&
          dbMatch.translatedValue !== undefined
        ) {
          readyTranslations.push(dbMatch);
          continue;
        }

        // 2. Check file cache for public entities (matching sourceHash and targetLang)
        if (!PRIVATE_CONTENT_ENTITY_TYPES.has(entityType)) {
          const fileMatch = fileCache[cacheKey];
          if (
            fileMatch &&
            fileMatch.targetLang === targetLang &&
            fileMatch.sourceHash === sourceHash &&
            fileMatch.translatedValue !== undefined
          ) {
            readyTranslations.push(fileMatch);
            continue;
          }
        }

        pendingItems.push({
          entityType,
          entityId,
          fieldName,
          sourceLang,
          sourceHash,
          sourceValue,
        });
      }
    }

    if (pendingItems.length === 0) {
      res.json({ targetLang, translations: readyTranslations });
      return;
    }

    const langMeta = LANGUAGE_METADATA[targetLang];
    const model = deps.getConfiguredModel('GEMINI_TRANSLATE_MODEL', 'gemini-3.1-flash-lite');
    const newlyGenerated: TranslationRecord[] = [];
    const errors: string[] = [];
    let quotaExhausted = false;

    // Process in modest batches so long Indic scripts (kn/ml/ta/te/bn) never hit output token limits
    const BATCH_SIZE = 12;
    for (let i = 0; i < pendingItems.length; i += BATCH_SIZE) {
      const batch = pendingItems.slice(i, i + BATCH_SIZE);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), deps.timeoutMs);

      try {
        const keyedInputs = batch.map((item, idx) => ({
          key: `${idx}:${item.entityType}:${item.entityId}:${item.fieldName}`,
          fieldName: item.fieldName,
          sourceValue: item.sourceValue,
        }));

        const prompt = `You are a professional Indian handicraft marketplace translator.
Translate ALL entries below from English into ${langMeta.englishName} (${langMeta.nativeName}, ISO code "${targetLang}") in natural, idiomatic ${langMeta.englishName} script (${langMeta.nativeName}).

Strict Rules:
1. EVERY value MUST be translated into ${langMeta.englishName} (${langMeta.nativeName}) — NEVER leave sentences in English and NEVER output Hindi/Devanagari unless targetLang is "hi".
2. For person/artisan names, workshop names, and Indian city/state names, transliterate them accurately into ${langMeta.englishName} script and set "isTransliterated": true.
3. For string inputs, set "translatedJson" to the translated string itself (or JSON-encoded string).
4. For object inputs (such as craft_dna or design_blueprint), preserve the exact JSON object keys and array lengths, translating every string value inside into ${langMeta.englishName}, and serialize the resulting JSON object into "translatedJson".
5. Keep measurements/numbers/currency symbols readable and accurate; never modify IDs or omit any key.
6. Return one entry in "items" for EVERY input "key".

Input JSON:
${JSON.stringify(keyedInputs)}`;

        const candidateModels = Array.from(
          new Set([
            model,
            'gemini-3.6-flash',
            'gemini-3.5-flash',
            'gemini-3.1-flash-lite',
          ]),
        );

        let result: { text?: string } | null = null;
        let usedModel = model;
        let lastBatchErr: unknown = null;
        for (const candidateModel of candidateModels) {
          try {
            result = await deps.generateWithModel({
              model: candidateModel,
              parts: [{ text: prompt }],
              responseSchema: TRANSLATION_BATCH_SCHEMA,
              signal: controller.signal,
            });
            usedModel = candidateModel;
            if (result?.text) break;
          } catch (err) {
            lastBatchErr = err;
            if (isQuotaExhaustedError(err)) {
              quotaExhausted = true;
              throw err;
            }
            if (!isTransientModelError(err)) {
              throw err;
            }
          }
        }
        if (!result || !result.text) {
          throw lastBatchErr instanceof Error
            ? lastBatchErr
            : new Error('Translation model request failed.');
        }

        const parsed = JSON.parse(result.text.trim()) as {
          items?: Array<{ key?: string; translatedJson?: string; isTransliterated?: boolean }>;
        };

        const byKey = new Map<
          string,
          { translatedJson: string; isTransliterated?: boolean }
        >();
        const byUnindexedKey = new Map<
          string,
          { translatedJson: string; isTransliterated?: boolean } | null
        >();
        for (const outItem of parsed.items ?? []) {
          if (outItem?.key && typeof outItem.translatedJson === 'string') {
            const entry = {
              translatedJson: outItem.translatedJson,
              isTransliterated: Boolean(outItem.isTransliterated),
            };
            byKey.set(outItem.key, entry);
            const strippedKey = outItem.key.replace(/^\d+:/, '');
            if (byUnindexedKey.has(strippedKey)) {
              byUnindexedKey.set(strippedKey, null);
            } else {
              byUnindexedKey.set(strippedKey, entry);
            }
          }
        }

        const nowIso = new Date().toISOString();
        let batchIncomplete = false;
        batch.forEach((pending, idx) => {
          const compositeKey = `${idx}:${pending.entityType}:${pending.entityId}:${pending.fieldName}`;
          const unindexedKey = `${pending.entityType}:${pending.entityId}:${pending.fieldName}`;
          const matched = byKey.get(compositeKey) ?? byUnindexedKey.get(unindexedKey) ?? undefined;
          if (!matched) {
            batchIncomplete = true;
            return;
          }

          const decoded = decodeTranslatedValue(matched.translatedJson, pending.sourceValue);
          if (!decoded.ok) {
            batchIncomplete = true;
            return;
          }

          const record: TranslationRecord = {
            entityType: pending.entityType,
            entityId: pending.entityId,
            fieldName: pending.fieldName,
            sourceLang: pending.sourceLang,
            sourceHash: pending.sourceHash,
            targetLang,
            translatedValue: decoded.value,
            isTransliterated: Boolean(matched.isTransliterated),
            status: 'ready',
            modelName: usedModel,
            updatedAt: nowIso,
          };
          readyTranslations.push(record);
          newlyGenerated.push(record);
        });

        if (batchIncomplete) {
          errors.push('Incomplete or invalid translation batch output.');
        }
      } catch (err) {
        if (isQuotaExhaustedError(err)) {
          quotaExhausted = true;
        }
        const msg = err instanceof Error ? err.message : 'Translation batch failed.';
        errors.push(msg);
        if (quotaExhausted) {
          break;
        }
      } finally {
        clearTimeout(timer);
      }
    }

    if (newlyGenerated.length > 0) {
      const publicRecords = newlyGenerated.filter(
        (r) => !PRIVATE_CONTENT_ENTITY_TYPES.has(r.entityType),
      );
      if (publicRecords.length > 0) {
        writePublicCache(deps.publicCacheFilePath, publicRecords);
      }
      if (deps.writeToDatabase) {
        try {
          await deps.writeToDatabase(newlyGenerated);
        } catch {
          // Non-fatal DB cache write failure
        }
      }
    }

    if (quotaExhausted) {
      res.status(429).json({
        error: errors[0] || 'Translation API quota exhausted (429).',
        quotaExhausted: true,
        targetLang,
        translations: readyTranslations,
        ...(readyTranslations.length > 0 ? { partial: true } : {}),
        errors,
      });
      return;
    }

    if (readyTranslations.length === 0 && errors.length > 0) {
      const firstErr = errors[0];
      res.status(500).json({
        error: firstErr,
        targetLang,
        translations: [],
      });
      return;
    }

    res.json({
      targetLang,
      translations: readyTranslations,
      ...(errors.length > 0 ? { partial: true, errors } : {}),
    });
  };
}
