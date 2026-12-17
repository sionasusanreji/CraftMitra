import { Type } from '@google/genai';
import type { Request, Response } from 'express';
import type {
  Artisan,
  CraftCategory,
  DesignBlueprint,
  ThreeDConfig,
  ThreeDMaterial,
  ThreeDMotif,
  ThreeDShape,
} from '../src/types/craftmitra.ts';
import { hasDrawableSvgGeometry, sanitizeConceptSvg } from '../src/utils/designSpecSchema.ts';

export type GeminiModelEnvVar =
  | 'GEMINI_SEARCH_MODEL'
  | 'GEMINI_DESIGN_MODEL'
  | 'GEMINI_REFINE_MODEL'
  | 'GEMINI_TRANSLATE_MODEL';

export interface AiDesignDependencies {
  getConfiguredModel: (envVarName: GeminiModelEnvVar, fallbackModel?: string) => string;
  getArtisans: () => Artisan[];
  timeoutMs: number;
  generateWithModel: (params: {
    model: string;
    parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>;
    responseSchema: Record<string, unknown>;
    signal?: AbortSignal;
  }) => Promise<{ text?: string }>;
}

const VALID_CATEGORIES = new Set<CraftCategory>([
  'Pottery',
  'Paintings & Drawings',
  'Wood & Brass',
  'Textiles',
  'Gifts',
  'Trash into Art',
]);

const VALID_SHAPES = new Set<ThreeDShape>([
  'vase',
  'lamp',
  'bowl',
  'sculpture',
  'plate',
  'tote',
  'organizer',
  'canvas',
  'textile',
  'concept',
]);

const VALID_MATERIALS = new Set<ThreeDMaterial>([
  'ceramic',
  'brass',
  'wood',
  'recycled_glass',
  'terracotta',
]);

const VALID_MOTIFS = new Set<ThreeDMotif>([
  'none',
  'warli',
  'madhubani',
  'jaipuri',
  'paisley',
  'kalamkari',
  'gond',
  'ikat',
  'mandala',
  'temple',
  'floral',
  'geometric',
  'tribal',
  'wave',
]);

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function normalizeHex(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

function classifyAiError(err: unknown): { status: number; code: string; retryable: boolean; message: string } {
  const message = err instanceof Error ? err.message : 'AI design generation failed.';
  const lower = message.toLowerCase();
  if (lower.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return { status: 429, code: 'QUOTA_EXHAUSTED', retryable: false, message };
  }
  if (lower.includes('abort') || lower.includes('timeout')) {
    return { status: 504, code: 'AI_TIMEOUT', retryable: true, message: 'AI request timed out. Please retry.' };
  }
  if (lower.includes('gemini_api_key')) {
    return { status: 503, code: 'AI_UNAVAILABLE', retryable: false, message };
  }
  return { status: 500, code: 'AI_FAILED', retryable: true, message };
}

function normalizeDesignPayload(
  raw: any,
  fallbackPrompt: string,
  artisans: Artisan[],
): {
  blueprint: DesignBlueprint;
  threeDConfig: ThreeDConfig;
  estimatedPriceINR: number;
  leadTimeDays: number;
  recommendedArtisanId: string;
} {
  const rawBp = raw?.blueprint ?? {};
  const raw3d = raw?.threeDConfig ?? {};

  const craftCategory: CraftCategory = VALID_CATEGORIES.has(rawBp.craftCategory)
    ? rawBp.craftCategory
    : 'Pottery';

  const shape: ThreeDShape = VALID_SHAPES.has(raw3d.shape) ? raw3d.shape : 'vase';
  const materialType: ThreeDMaterial = VALID_MATERIALS.has(raw3d.materialType)
    ? raw3d.materialType
    : 'ceramic';
  const patternMotif: ThreeDMotif = VALID_MOTIFS.has(raw3d.patternMotif)
    ? raw3d.patternMotif
    : 'floral';

  const primaryHex = normalizeHex(raw3d.primaryHex || rawBp.primaryHex, '#C85A32');
  const secondaryHex = normalizeHex(raw3d.secondaryHex || rawBp.secondaryHex, '#264653');
  const accentHex = normalizeHex(raw3d.accentHex || rawBp.accentHex, '#D4A017');

  const sanitizedSvg = sanitizeConceptSvg(rawBp.conceptSvg);
  const previewMode =
    rawBp.previewMode === 'concept_visual' && hasDrawableSvgGeometry(sanitizedSvg)
      ? 'concept_visual'
      : 'editable_3d';

  const blueprint: DesignBlueprint = {
    title: String(rawBp.title || 'Bespoke Handcrafted Creation').trim(),
    description: String(
      rawBp.description || 'Custom Indian handcrafted piece designed in CraftMitra Studio.',
    ).trim(),
    handicraftType: String(rawBp.handicraftType || craftCategory).trim(),
    craftCategory,
    suggestedMaterial: String(rawBp.suggestedMaterial || materialType).trim(),
    finishAndTexture: String(rawBp.finishAndTexture || 'Artisan hand-finished patina').trim(),
    dimensionsText: String(rawBp.dimensionsText || '24 cm H × 16 cm Ø').trim(),
    primaryColorName: String(rawBp.primaryColorName || 'Terracotta').trim(),
    secondaryColorName: String(rawBp.secondaryColorName || 'Indigo').trim(),
    primaryHex,
    secondaryHex,
    accentHex,
    patternsAndDetails: Array.isArray(rawBp.patternsAndDetails)
      ? rawBp.patternsAndDetails.map((s: unknown) => String(s)).filter(Boolean)
      : ['Traditional Motif Band'],
    traditionalInfluences: Array.isArray(rawBp.traditionalInfluences)
      ? rawBp.traditionalInfluences.map((s: unknown) => String(s)).filter(Boolean)
      : ['Regional Indian Craftsmanship'],
    artisanInstructions: String(
      rawBp.artisanInstructions || `Craft ${fallbackPrompt} with traditional hand-finishing.`,
    ).trim(),
    previewMode,
    previewReason: String(
      rawBp.previewReason ||
        (previewMode === 'concept_visual'
          ? 'Rendered as a bespoke artisanal concept illustration.'
          : 'Interactive 3D form tailored to your specifications.'),
    ).trim(),
    ...(previewMode === 'concept_visual' ? { conceptSvg: sanitizedSvg } : {}),
    originalPrompt: String(rawBp.originalPrompt || fallbackPrompt).trim(),
  };

  const threeDConfig: ThreeDConfig = {
    shape,
    materialType,
    patternMotif,
    primaryHex,
    secondaryHex,
    accentHex,
    heightScale: clamp(Number(raw3d.heightScale) || 1, 0.7, 1.4),
    widthScale: clamp(Number(raw3d.widthScale) || 1, 0.7, 1.4),
    finishRoughness: clamp(Number(raw3d.finishRoughness) || 0.35, 0.1, 0.9),
    ...(raw3d.finishMetalness !== undefined
      ? { finishMetalness: clamp(Number(raw3d.finishMetalness) || 0, 0, 1) }
      : {}),
    ...(raw3d.patternDensity !== undefined
      ? { patternDensity: clamp(Number(raw3d.patternDensity) || 1, 0.5, 2) }
      : {}),
    ...(raw3d.lampGlowEnabled !== undefined
      ? { lampGlowEnabled: Boolean(raw3d.lampGlowEnabled) }
      : {}),
    previewMode,
    ...(raw3d.assemblySpec && Array.isArray(raw3d.assemblySpec.parts)
      ? { assemblySpec: raw3d.assemblySpec }
      : {}),
    designBlueprint: blueprint,
  };

  const validArtisanIds = new Set(artisans.map((a) => a.id));
  const recommendedArtisanId = validArtisanIds.has(raw?.recommendedArtisanId)
    ? String(raw.recommendedArtisanId)
    : (artisans.find((a) => a.specialties.includes(craftCategory))?.id ??
        artisans[0]?.id ??
        'art-jaipur-pottery');

  return {
    blueprint,
    threeDConfig,
    estimatedPriceINR: clamp(Math.round(Number(raw?.estimatedPriceINR) || 3200), 600, 35000),
    leadTimeDays: clamp(Math.round(Number(raw?.leadTimeDays) || 10), 3, 45),
    recommendedArtisanId,
  };
}

const DESIGN_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: Type.OBJECT,
  properties: {
    assistantSummary: { type: Type.STRING },
    changedFields: { type: Type.ARRAY, items: { type: Type.STRING } },
    estimatedPriceINR: { type: Type.NUMBER },
    leadTimeDays: { type: Type.NUMBER },
    recommendedArtisanId: { type: Type.STRING },
    blueprint: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        description: { type: Type.STRING },
        handicraftType: { type: Type.STRING },
        craftCategory: { type: Type.STRING },
        suggestedMaterial: { type: Type.STRING },
        finishAndTexture: { type: Type.STRING },
        dimensionsText: { type: Type.STRING },
        primaryColorName: { type: Type.STRING },
        secondaryColorName: { type: Type.STRING },
        primaryHex: { type: Type.STRING },
        secondaryHex: { type: Type.STRING },
        accentHex: { type: Type.STRING },
        patternsAndDetails: { type: Type.ARRAY, items: { type: Type.STRING } },
        traditionalInfluences: { type: Type.ARRAY, items: { type: Type.STRING } },
        artisanInstructions: { type: Type.STRING },
        previewMode: { type: Type.STRING },
        previewReason: { type: Type.STRING },
        conceptSvg: { type: Type.STRING },
      },
      required: [
        'title',
        'description',
        'handicraftType',
        'craftCategory',
        'suggestedMaterial',
        'finishAndTexture',
        'dimensionsText',
        'primaryColorName',
        'secondaryColorName',
        'primaryHex',
        'secondaryHex',
        'accentHex',
        'patternsAndDetails',
        'traditionalInfluences',
        'artisanInstructions',
        'previewMode',
        'previewReason',
      ],
    },
    threeDConfig: {
      type: Type.OBJECT,
      properties: {
        shape: { type: Type.STRING },
        materialType: { type: Type.STRING },
        patternMotif: { type: Type.STRING },
        primaryHex: { type: Type.STRING },
        secondaryHex: { type: Type.STRING },
        accentHex: { type: Type.STRING },
        heightScale: { type: Type.NUMBER },
        widthScale: { type: Type.NUMBER },
        finishRoughness: { type: Type.NUMBER },
        finishMetalness: { type: Type.NUMBER },
        patternDensity: { type: Type.NUMBER },
        lampGlowEnabled: { type: Type.BOOLEAN },
      },
      required: [
        'shape',
        'materialType',
        'patternMotif',
        'primaryHex',
        'secondaryHex',
        'accentHex',
        'heightScale',
        'widthScale',
        'finishRoughness',
      ],
    },
  },
  required: ['blueprint', 'threeDConfig', 'estimatedPriceINR'],
};

export function createInterpretDesignHandler(deps: AiDesignDependencies) {
  return async (req: Request, res: Response): Promise<void> => {
    const { prompt, preferredCategory, materialPreference } = (req.body ?? {}) as {
      prompt?: string;
      preferredCategory?: string;
      materialPreference?: string;
    };

    if (!prompt || prompt.trim().length < 3) {
      res.status(400).json({
        error: 'Please describe your craft idea in at least a few words.',
        code: 'INVALID_INPUT',
        retryable: false,
      });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), deps.timeoutMs);

    try {
      const artisans = deps.getArtisans();
      const artisanSummary = artisans.map((a) => ({
        id: a.id,
        name: a.name,
        craftTradition: a.craftTradition,
        city: a.city,
        specialties: a.specialties,
      }));

      const model = deps.getConfiguredModel('GEMINI_DESIGN_MODEL', 'gemini-4-hydrogen');
      const systemPrompt = `You are CraftMitra's Master Indian Handicraft Design Director.
Interpret the buyer's prompt into an authentic artisanal design blueprint and 3D parameters.

Buyer Prompt: "${prompt.trim()}"
Preferred Category: "${preferredCategory || 'Auto-detect'}"
Material Preference: "${materialPreference || 'Artisan recommendation'}"
Available Artisans: ${JSON.stringify(artisanSummary)}

Rules:
- craftCategory must be one of: "Pottery", "Paintings & Drawings", "Wood & Brass", "Textiles", "Gifts", "Trash into Art"
- threeDConfig.shape must be one of: "vase", "lamp", "bowl", "sculpture", "plate", "tote", "organizer", "canvas", "textile", "concept"
- threeDConfig.materialType must be one of: "ceramic", "brass", "wood", "recycled_glass", "terracotta"
- threeDConfig.patternMotif must be one of: "none", "warli", "madhubani", "jaipuri", "paisley", "kalamkari", "gond", "ikat", "mandala", "temple", "floral", "geometric", "tribal", "wave"
- primaryHex, secondaryHex, accentHex must be valid 6-digit hex colors (e.g. "#1E3A5F")
- previewMode should be "editable_3d" for vessels, lamps, sculptures, totes, rugs, bowls, plates, or "concept_visual" ONLY when an illustrated SVG concept is requested (include valid clean inline <svg viewBox="0 0 400 320">...</svg> in conceptSvg if previewMode is "concept_visual").`;

      const result = await deps.generateWithModel({
        model,
        parts: [{ text: systemPrompt }],
        responseSchema: DESIGN_RESPONSE_SCHEMA,
        signal: controller.signal,
      });

      const parsed = JSON.parse((result.text ?? '{}').trim());
      const normalized = normalizeDesignPayload(parsed, prompt.trim(), artisans);
      res.json(normalized);
    } catch (err) {
      const info = classifyAiError(err);
      res.status(info.status).json({
        error: info.message,
        code: info.code,
        retryable: info.retryable,
      });
    } finally {
      clearTimeout(timer);
    }
  };
}

export function createRefineDesignHandler(deps: AiDesignDependencies) {
  return async (req: Request, res: Response): Promise<void> => {
    const { instruction, currentBlueprint, currentThreeDConfig, history } = (req.body ?? {}) as {
      instruction?: string;
      currentBlueprint?: DesignBlueprint;
      currentThreeDConfig?: ThreeDConfig;
      history?: Array<{ role: string; text: string }>;
    };

    if (!instruction || instruction.trim().length < 2) {
      res.status(400).json({
        error: 'Please enter a specific refinement instruction.',
        code: 'INVALID_INPUT',
        retryable: false,
      });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), deps.timeoutMs);

    try {
      const artisans = deps.getArtisans();
      const model = deps.getConfiguredModel('GEMINI_REFINE_MODEL', 'gemini-4-hydrogen');

      const refinePrompt = `You are CraftMitra's Master Craft Design Director refining an existing craft design.
Apply the buyer's refinement instruction while preserving unaffected attributes.

Refinement Instruction: "${instruction.trim()}"
Current Blueprint: ${JSON.stringify(currentBlueprint ?? {})}
Current 3D Config: ${JSON.stringify(currentThreeDConfig ?? {})}
Recent Conversation: ${JSON.stringify(Array.isArray(history) ? history.slice(-6) : [])}

Return the updated blueprint, updated threeDConfig, concise assistantSummary, changedFields array, and updated estimatedPriceINR.`;

      const result = await deps.generateWithModel({
        model,
        parts: [{ text: refinePrompt }],
        responseSchema: DESIGN_RESPONSE_SCHEMA,
        signal: controller.signal,
      });

      const parsed = JSON.parse((result.text ?? '{}').trim());
      const normalized = normalizeDesignPayload(
        parsed,
        currentBlueprint?.originalPrompt || instruction.trim(),
        artisans,
      );

      res.json({
        assistantSummary: String(parsed?.assistantSummary || 'Updated design specifications.'),
        changedFields: Array.isArray(parsed?.changedFields)
          ? parsed.changedFields.map((s: unknown) => String(s))
          : [],
        ...normalized,
      });
    } catch (err) {
      const info = classifyAiError(err);
      res.status(info.status).json({
        error: info.message,
        code: info.code,
        retryable: info.retryable,
      });
    } finally {
      clearTimeout(timer);
    }
  };
}
