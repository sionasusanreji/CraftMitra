import type { Request, Response } from 'express';
import { Type, type Schema } from '@google/genai';
import type {
  Artisan,
  ConceptColorSlot,
  DesignBlueprint,
  ThreeDConfig,
} from '../src/types/craftmitra.ts';
import {
  applyDesignRefinementPatch,
  hasDrawableSvgGeometry,
  sanitizeConceptSvg,
  validateDesignBlueprint,
  validateThreeDConfig,
} from '../src/utils/designSpecSchema.ts';
import {
  applySvgColorOverrides,
  extractSvgColorProfile,
  normalizeHex6,
  type SvgColorOverride,
} from '../src/utils/svgRefinement.ts';

export type GeminiModelName = string;

export interface AiModelResult {
  text?: string;
}

export type AiGenerateFn = (params: {
  model: string;
  parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>;
  responseSchema: Schema;
  signal: AbortSignal;
}) => Promise<AiModelResult>;

export interface AiDesignDependencies {
  generateWithModel: AiGenerateFn;
  getConfiguredModel: (
    envVarName: 'GEMINI_SEARCH_MODEL' | 'GEMINI_DESIGN_MODEL' | 'GEMINI_REFINE_MODEL',
    fallbackModel?: string,
  ) => string;
  getArtisans: () => Artisan[];
  timeoutMs?: number;
}

const DEFAULT_DESIGN_MODEL = 'gemini-3.8-flash';
const DEFAULT_REFINE_MODEL = 'gemini-4-hydrogen';
const MAX_PROMPT_LENGTH = 1500;
const MAX_INSTRUCTION_LENGTH = 800;
const MAX_IMAGE_BASE64_LENGTH = 6_500_000;
const DEFAULT_TIMEOUT_MS = 120_000;

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

class InvalidAiResponseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidAiResponseError';
  }
}

export type ClassifiedErrorKind = 'quota' | 'unavailable' | 'timeout' | 'other';

export function classifyGeminiError(err: unknown): {
  kind: ClassifiedErrorKind;
  status: number;
  detail: string;
} {
  if (err instanceof InvalidAiResponseError) {
    return { kind: 'other', status: 502, detail: err.message };
  }

  const rawObj = err && typeof err === 'object' ? (err as Record<string, unknown>) : {};
  const msg = err instanceof Error ? err.message : String(err ?? 'Unknown AI error');
  const lower = msg.toLowerCase();

  let embeddedCode: number | undefined;
  let embeddedStatus = '';
  let embeddedMessage = msg;

  try {
    const parsed = JSON.parse(msg) as {
      error?: { code?: number; status?: string; message?: string };
    };
    if (parsed?.error) {
      embeddedCode = parsed.error.code;
      embeddedStatus = String(parsed.error.status || '');
      embeddedMessage = String(parsed.error.message || msg);
    }
  } catch {
    // Non-JSON error message; inspect string & numeric properties below
  }

  const numericStatus =
    typeof rawObj.status === 'number'
      ? rawObj.status
      : typeof rawObj.code === 'number'
        ? rawObj.code
        : embeddedCode;

  if (
    rawObj.name === 'AbortError' ||
    lower.includes('timeout') ||
    lower.includes('aborted')
  ) {
    return { kind: 'timeout', status: 504, detail: embeddedMessage };
  }

  if (
    numericStatus === 429 ||
    embeddedStatus === 'RESOURCE_EXHAUSTED' ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota')
  ) {
    return { kind: 'quota', status: 429, detail: embeddedMessage };
  }

  if (
    numericStatus === 503 ||
    embeddedStatus === 'UNAVAILABLE' ||
    lower.includes('"code":503') ||
    lower.includes('service is currently unavailable')
  ) {
    return { kind: 'unavailable', status: 503, detail: embeddedMessage };
  }

  return { kind: 'other', status: 502, detail: embeddedMessage };
}

function resolveVerifiedFallbackModel(primaryModel: string): string | null {
  if (primaryModel === 'gemini-3.8-flash') return 'gemini-4-hydrogen';
  if (primaryModel === 'gemini-4-hydrogen') return 'gemini-3.8-flash';
  return 'gemini-4-hydrogen';
}

async function callWithControlledFallback(
  deps: AiDesignDependencies,
  primaryModel: string,
  parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>,
  responseSchema: Schema,
): Promise<{ text: string; modelUsed: string; usedFallback: boolean }> {
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const invokeModel = async (model: string): Promise<string> => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          const timeoutErr = new Error(`Model request timed out after ${timeoutMs}ms`);
          timeoutErr.name = 'AbortError';
          reject(timeoutErr);
        }, timeoutMs);
      });

      const response = await Promise.race([
        deps.generateWithModel({
          model,
          parts,
          responseSchema,
          signal: controller.signal,
        }),
        timeoutPromise,
      ]);

      const text = (response?.text ?? '').trim();
      if (!text) {
        throw new InvalidAiResponseError('AI model returned an empty response.');
      }
      return text;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  try {
    const text = await invokeModel(primaryModel);
    return { text, modelUsed: primaryModel, usedFallback: false };
  } catch (primaryErr) {
    const classified = classifyGeminiError(primaryErr);

    // Strict rule: NEVER retry or switch models on 429 quota errors
    if (classified.kind === 'quota') {
      throw primaryErr;
    }

    // Controlled fallback ONLY on transient 503 unavailability
    if (classified.kind === 'unavailable') {
      const fallbackModel = resolveVerifiedFallbackModel(primaryModel);
      if (fallbackModel && fallbackModel !== primaryModel) {
        const text = await invokeModel(fallbackModel);
        return { text, modelUsed: fallbackModel, usedFallback: true };
      }
    }

    throw primaryErr;
  }
}

function sendClassifiedErrorResponse(res: Response, err: unknown, fallbackMessage: string): void {
  const classified = classifyGeminiError(err);

  if (classified.kind === 'quota') {
    res.status(429).json({
      error:
        'Free-tier AI quota is currently exhausted. Please wait before generating another AI design, or customize specifications manually.',
      code: 'QUOTA_EXHAUSTED',
      retryable: false,
    });
    return;
  }

  if (classified.kind === 'unavailable') {
    res.status(503).json({
      error:
        'The AI design service is temporarily unavailable even after fallback. Your current design was preserved — please retry shortly.',
      code: 'SERVICE_UNAVAILABLE',
      retryable: true,
    });
    return;
  }

  if (classified.kind === 'timeout') {
    res.status(504).json({
      error:
        'AI generation timed out before finishing. Your current design was preserved — please try again.',
      code: 'REQUEST_TIMEOUT',
      retryable: true,
    });
    return;
  }

  if (err instanceof InvalidAiResponseError) {
    res.status(502).json({
      error:
        err.message ||
        'The AI returned an incomplete specification. Your existing design was preserved — please retry.',
      code: 'INVALID_AI_RESPONSE',
      retryable: true,
    });
    return;
  }

  res.status(classified.status || 502).json({
    error: fallbackMessage,
    code: 'AI_REQUEST_FAILED',
    retryable: true,
  });
}

const THREE_D_PART_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    id: { type: Type.STRING },
    label: { type: Type.STRING },
    primitive: { type: Type.STRING },
    position: { type: Type.ARRAY, items: { type: Type.NUMBER } },
    rotation: { type: Type.ARRAY, items: { type: Type.NUMBER } },
    scale: { type: Type.ARRAY, items: { type: Type.NUMBER } },
    dimensions: { type: Type.ARRAY, items: { type: Type.NUMBER } },
    materialSlot: { type: Type.STRING },
    applyMotif: { type: Type.BOOLEAN },
    repeatRingCount: { type: Type.NUMBER },
    repeatRadius: { type: Type.NUMBER },
  },
  required: ['id', 'label', 'primitive', 'position', 'materialSlot'],
};

const INTERPRET_RESPONSE_SCHEMA: Schema = {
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
    conceptSlots: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          slot: { type: Type.STRING },
          label: { type: Type.STRING },
          hex: { type: Type.STRING },
        },
        required: ['slot', 'label', 'hex'],
      },
    },
    requestedColors: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          target: { type: Type.STRING },
          colorName: { type: Type.STRING },
          hex: { type: Type.STRING },
        },
        required: ['target', 'colorName', 'hex'],
      },
    },
    estimatedPriceINR: { type: Type.NUMBER },
    leadTimeDays: { type: Type.NUMBER },
    recommendedArtisanId: { type: Type.STRING },
    threeDConfig: {
      type: Type.OBJECT,
      properties: {
        shape: { type: Type.STRING },
        materialType: { type: Type.STRING },
        patternMotif: { type: Type.STRING },
        surfaceFinish: { type: Type.STRING },
        primaryHex: { type: Type.STRING },
        secondaryHex: { type: Type.STRING },
        accentHex: { type: Type.STRING },
        heightScale: { type: Type.NUMBER },
        widthScale: { type: Type.NUMBER },
        finishRoughness: { type: Type.NUMBER },
        finishMetalness: { type: Type.NUMBER },
        patternDensity: { type: Type.NUMBER },
        lampGlowEnabled: { type: Type.BOOLEAN },
        previewMode: { type: Type.STRING },
        assemblySpec: {
          type: Type.OBJECT,
          properties: {
            unitScale: { type: Type.NUMBER },
            parts: { type: Type.ARRAY, items: THREE_D_PART_SCHEMA },
          },
          required: ['parts'],
        },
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
    'conceptSvg',
    'estimatedPriceINR',
    'leadTimeDays',
    'threeDConfig',
  ],
};

const REFINE_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    assistantSummary: { type: Type.STRING },
    estimatedPriceINR: { type: Type.NUMBER },
    svgColorOverrides: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          targetSlot: { type: Type.STRING },
          fromHex: { type: Type.STRING },
          toHex: { type: Type.STRING },
          updatedLabel: { type: Type.STRING },
        },
        required: ['toHex'],
      },
    },
    nextState: {
      type: Type.OBJECT,
      properties: {
        shape: { type: Type.STRING },
        materialType: { type: Type.STRING },
        surfaceFinish: { type: Type.STRING },
        patternMotif: { type: Type.STRING },
        primaryColorName: { type: Type.STRING },
        secondaryColorName: { type: Type.STRING },
        primaryHex: { type: Type.STRING },
        secondaryHex: { type: Type.STRING },
        accentHex: { type: Type.STRING },
        dimensionsText: { type: Type.STRING },
        heightScale: { type: Type.NUMBER },
        widthScale: { type: Type.NUMBER },
        finishRoughness: { type: Type.NUMBER },
        finishMetalness: { type: Type.NUMBER },
        patternDensity: { type: Type.NUMBER },
        lampGlowEnabled: { type: Type.BOOLEAN },
        previewMode: { type: Type.STRING },
      },
      required: [
        'shape',
        'materialType',
        'surfaceFinish',
        'patternMotif',
        'primaryColorName',
        'secondaryColorName',
        'primaryHex',
        'secondaryHex',
        'accentHex',
        'dimensionsText',
        'heightScale',
        'widthScale',
        'finishRoughness',
        'patternDensity',
        'previewMode',
      ],
    },
    blueprintUpdates: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        description: { type: Type.STRING },
        handicraftType: { type: Type.STRING },
        craftCategory: { type: Type.STRING },
        suggestedMaterial: { type: Type.STRING },
        finishAndTexture: { type: Type.STRING },
        patternsAndDetails: { type: Type.ARRAY, items: { type: Type.STRING } },
        traditionalInfluences: { type: Type.ARRAY, items: { type: Type.STRING } },
        artisanInstructions: { type: Type.STRING },
        previewReason: { type: Type.STRING },
        conceptSvg: { type: Type.STRING },
      },
    },
  },
  required: ['assistantSummary', 'nextState'],
};

function logStudioTiming(event: string, data: Record<string, unknown>, isError = false): void {
  if (process.env.NODE_ENV === 'production') return;
  const payload = JSON.stringify(data);
  if (isError) {
    console.warn(`[CraftMitra AI][${event}] ${payload}`);
  } else {
    console.info(`[CraftMitra AI][${event}] ${payload}`);
  }
}

function inferMaterialSyncFromFinish(finish: string): {
  materialType: string;
  finishRoughness: number;
  finishMetalness: number;
} | null {
  switch (finish) {
    case 'matte_clay':
      return { materialType: 'terracotta', finishRoughness: 0.88, finishMetalness: 0.02 };
    case 'glazed_ceramic':
      return { materialType: 'ceramic', finishRoughness: 0.14, finishMetalness: 0.06 };
    case 'hammered_brass':
      return { materialType: 'brass', finishRoughness: 0.28, finishMetalness: 0.88 };
    case 'raw_handloom':
      return { materialType: 'wood', finishRoughness: 0.85, finishMetalness: 0.0 };
    case 'polished_rosewood':
      return { materialType: 'wood', finishRoughness: 0.22, finishMetalness: 0.08 };
    default:
      return null;
  }
}

function inferFinishSyncFromMaterial(materialType: string): {
  surfaceFinish: string;
  finishRoughness: number;
  finishMetalness: number;
} | null {
  switch (materialType) {
    case 'terracotta':
      return { surfaceFinish: 'matte_clay', finishRoughness: 0.85, finishMetalness: 0.02 };
    case 'ceramic':
    case 'recycled_glass':
      return { surfaceFinish: 'glazed_ceramic', finishRoughness: 0.18, finishMetalness: 0.06 };
    case 'brass':
      return { surfaceFinish: 'hammered_brass', finishRoughness: 0.28, finishMetalness: 0.88 };
    case 'wood':
      return { surfaceFinish: 'polished_rosewood', finishRoughness: 0.35, finishMetalness: 0.04 };
    default:
      return null;
  }
}

function computeChangedFieldNames(
  prevBlueprint: DesignBlueprint,
  prevConfig: ThreeDConfig,
  nextBlueprint: DesignBlueprint,
  nextConfig: ThreeDConfig,
): string[] {
  const changed = new Set<string>();
  const bpKeys: Array<keyof DesignBlueprint> = [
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
    'conceptSvg',
    'conceptSlots',
  ];
  for (const key of bpKeys) {
    if (JSON.stringify(prevBlueprint[key]) !== JSON.stringify(nextBlueprint[key])) {
      changed.add(String(key));
    }
  }
  const cfgKeys: Array<keyof ThreeDConfig> = [
    'shape',
    'materialType',
    'patternMotif',
    'surfaceFinish',
    'heightScale',
    'widthScale',
    'finishRoughness',
    'finishMetalness',
    'patternDensity',
    'lampGlowEnabled',
    'assemblySpec',
  ];
  for (const key of cfgKeys) {
    if (JSON.stringify(prevConfig[key]) !== JSON.stringify(nextConfig[key])) {
      changed.add(String(key));
    }
  }
  return Array.from(changed);
}

/**
 * POST /api/ai/design/interpret
 * Interprets natural language (plus optional template/material hints or reference image)
 * into a validated DesignBlueprint + ThreeDConfig (editable 3D or conceptual illustration).
 */
export function createInterpretDesignHandler(deps: AiDesignDependencies) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
        prompt?: unknown;
        preferredCategory?: unknown;
        materialPreference?: unknown;
        startingTemplate?: unknown;
        imageBase64?: unknown;
        imageMimeType?: unknown;
      };

      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
      const imageMimeType = typeof body.imageMimeType === 'string' ? body.imageMimeType.trim() : '';

      if (!prompt && !imageBase64) {
        res.status(400).json({
          error: 'Please describe the handicraft you want to create.',
          code: 'INVALID_INPUT',
        });
        return;
      }

      if (prompt && prompt.length < 3) {
        res.status(400).json({
          error: 'Please enter a slightly longer design description (at least 3 characters).',
          code: 'INVALID_INPUT',
        });
        return;
      }

      if (prompt.length > MAX_PROMPT_LENGTH) {
        res.status(400).json({
          error: `Design description must be ${MAX_PROMPT_LENGTH} characters or fewer.`,
          code: 'INPUT_TOO_LONG',
        });
        return;
      }

      if (imageBase64) {
        if (imageBase64.length > MAX_IMAGE_BASE64_LENGTH) {
          res.status(400).json({
            error: 'Reference image is too large (max ~4.5 MB).',
            code: 'IMAGE_TOO_LARGE',
          });
          return;
        }
        if (!ALLOWED_IMAGE_MIMES.has(imageMimeType)) {
          res.status(400).json({
            error: 'Unsupported image format. Please use PNG, JPEG, or WebP.',
            code: 'INVALID_IMAGE_TYPE',
          });
          return;
        }
      }

      const preferredCategory =
        typeof body.preferredCategory === 'string' ? body.preferredCategory.trim().slice(0, 60) : '';
      const materialPreference =
        typeof body.materialPreference === 'string' ? body.materialPreference.trim().slice(0, 120) : '';
      const startingTemplate =
        typeof body.startingTemplate === 'string' ? body.startingTemplate.trim().slice(0, 40) : '';

      const artisans = deps.getArtisans();
      const artisanSummary = artisans.slice(0, 20).map((a) => ({
        id: a.id,
        name: a.name,
        craftTradition: a.craftTradition,
        city: a.city,
        specialties: a.specialties,
      }));

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (imageBase64 && imageMimeType) {
        parts.push({
          inlineData: { mimeType: imageMimeType, data: imageBase64 },
        });
      }

      const effectivePrompt =
        prompt || 'Design a bespoke traditional Indian handicraft inspired by the attached reference image.';

      parts.push({
        text: `You are CraftMitra's Master Indian Handicraft Design Architect.
Convert the buyer's free-form description into a structured handicraft blueprint AND decide honestly whether it can be rendered as an interactive parametric 3D model or should be presented as a conceptual craft illustration.

Buyer Description: "${effectivePrompt}"
Preferred Category Hint: "${preferredCategory || 'Auto-detect'}"
Material Preference: "${materialPreference || 'Best regional craft match'}"
Optional Starting Template Hint: "${startingTemplate || 'None (natural-language design)'}"

Registered Artisans (choose best ID if relevant):
${JSON.stringify(artisanSummary)}

CRITICAL PREVIEW, COLOUR & GEOMETRY RULES:
1. "previewMode" MUST be either "editable_3d" or "concept_visual".
2. MANDATORY COLOUR FIDELITY (STRICT):
   - First extract EVERY colour the buyer explicitly mentions into "requestedColors" (target: "body" | "motif" | "trim" | "background" | "detail", colorName, hex).
   - Never substitute stereotypical colours when the buyer specifies an explicit colour (e.g., "blue sunflowers" MUST have blue hex on motif/accentHex — NEVER yellow; "green peacock" or "black terracotta" MUST honour exact requested colours).
   - Exact slot roles in CraftMitra's renderer:
     * threeDConfig.primaryHex (and top-level primaryHex / primaryColorName) = main craft body / base / background surface colour.
     * threeDConfig.accentHex (and top-level accentHex) = PRIMARY pattern / motif / floral / carving / embroidery artwork colour rendered on the craft AND trim! Any explicitly requested pattern or floral colour MUST go into accentHex!
     * threeDConfig.secondaryHex (and top-level secondaryHex / secondaryColorName) = supporting foot/trim contrast (if the buyer specified only body + motif colours, set secondaryHex to the requested motif colour or a close darker/lighter shade in that same hue family, and set secondaryColorName to the requested motif colour name — NEVER introduce an unrelated yellow/orange contrast colour!).
3. Use "editable_3d" ONLY when the design's main form is accurately representable by either:
   - a built-in shape ("vase", "lamp", "bowl", "plate", "tote", "organizer", "canvas", "textile", "sculpture"), OR
   - a compositional assemblySpec of clean 3D primitives ("cylinder", "box", "rounded_box", "sphere", "torus", "cone") representing real parts (e.g., lamp stand + shade + finial, tiered brass diyas/urns, carved tray/organizer, wall frame, pot/planter).
   - Never pick "vase" for bags, textiles, trays, idols, or wildlife!
4. Use "concept_visual" (and set threeDConfig.shape = "concept", omit assemblySpec) for organic, figurative, feathery, floral-relief, or complex sculptural forms that primitive shapes would misrepresent (for example: peacock wall hangings, hand-carved animals/idols, intricate filigree jewellery, detailed narrative relief panels).
   - Keep "previewReason" to 1 concise sentence explaining why a conceptual illustration is used.
   - CRITICAL FOR "concept_visual": You MUST generate a complete, valid, multi-layered vector illustration in "conceptSvg" (NEVER leave "conceptSvg" empty, NEVER return explanatory prose inside "conceptSvg"). When "previewMode" is "editable_3d", set "conceptSvg" to "".
   - Aesthetic for "conceptSvg": refined studio product-design illustration suitable for a premium handmade-products marketplace (similar to luxury craft atelier lookbooks and architectural relief plates).
     * Strictly avoid childish cartoon aesthetics, clip-art/emoji styling, exaggerated proportions, flat unshaded silhouettes, or heavy black "#000000" marker outlines. Use soft tonal shading edges (stroke-width 0.4–1.1) or gradient contrast instead of thick dark outlines.
     * Use <defs> with subtle <linearGradient> and <radialGradient> stops to render authentic directional lighting, rim highlights, soft tonal shadows, bevels, and recessed carving depth directly with layered shapes.
     * Tailor material texture & ornamentation specifically to the requested handicraft: e.g., curved wood-grain filaments & chisel-relief shadows for wood carvings; metallic sheen & repoussé patina for brass/metalwork; woven borders for textiles; wheel-turn glaze speculars or fine clay stipples for ceramics.
     * Canvas & safety: <svg viewBox="0 0 320 240">...</svg>, keep all geometry balanced and padded comfortably within x: 20..300 and y: 20..220 (no clipping). Use ~12–28 well-crafted layered vector elements (~2.5 KB–5 KB total) with ONLY <svg>, <g>, <path>, <circle>, <ellipse>, <rect>, <polygon>, <polyline>, <line>, <defs>, <linearGradient>, <radialGradient>, <stop>. NEVER use <filter>, <clipPath>, <mask>, <pattern>, <text>, <title>, <desc>, <image>, <use>, or <script>.
     * Semantic region tagging: organize SVG shapes into clean <g id="..." data-slot="..."> groups (e.g. background, body, feathers/motif, detail) whose colours/gradient stops match the exact entries in "conceptSlots" so conversational recolouring works cleanly.
5. Valid enums:
   - craftCategory: "Pottery" | "Paintings & Drawings" | "Wood & Brass" | "Textiles" | "Gifts" | "Trash into Art"
   - threeDConfig.materialType: "ceramic" | "brass" | "wood" | "recycled_glass" | "terracotta"
   - threeDConfig.patternMotif: "none" | "warli" | "madhubani" | "jaipuri" | "paisley" | "kalamkari" | "gond" | "ikat" | "mandala" | "temple" | "floral" | "geometric" | "tribal" | "wave"
   - threeDConfig.surfaceFinish: "matte_clay" | "glazed_ceramic" | "hammered_brass" | "raw_handloom" | "polished_rosewood"
   - threeDConfig.assemblySpec.parts[].materialSlot: "primary" | "secondary" | "accent" | "trim" | "emissive"
   - primaryHex, secondaryHex, accentHex: valid 6-digit hex codes like "#1E3A5F".
   - Keep finishAndTexture <= 220 characters and artisanInstructions thorough yet concise (<= 1100 characters).`,
      });

      const startedAt = Date.now();
      const primaryModel = deps.getConfiguredModel('GEMINI_DESIGN_MODEL', DEFAULT_DESIGN_MODEL);
      const { text, modelUsed, usedFallback } = await callWithControlledFallback(
        deps,
        primaryModel,
        parts,
        INTERPRET_RESPONSE_SCHEMA,
      );

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        throw new InvalidAiResponseError('AI returned malformed JSON.');
      }

      if (
        !parsed ||
        typeof parsed !== 'object' ||
        typeof parsed.title !== 'string' ||
        !parsed.title.trim() ||
        !parsed.threeDConfig ||
        typeof parsed.threeDConfig !== 'object'
      ) {
        throw new InvalidAiResponseError('AI returned an incomplete design structure.');
      }

      const rawConfig: Record<string, unknown> = {
        ...(parsed.threeDConfig as Record<string, unknown>),
        ...(parsed.previewMode && !(parsed.threeDConfig as Record<string, unknown>).previewMode
          ? { previewMode: parsed.previewMode }
          : {}),
      };

      // Generic colour fidelity guard: verify extracted requestedColors map properly to
      // primaryHex (body/base) and accentHex (motif/pattern artwork) without overwriting distinct trims.
      const requestedColors = Array.isArray(parsed.requestedColors)
        ? (parsed.requestedColors as Array<{ target?: unknown; colorName?: unknown; hex?: unknown }>)
        : [];
      const validRequested = requestedColors
        .map((c) => ({
          target: typeof c?.target === 'string' ? c.target.toLowerCase().trim() : '',
          colorName: typeof c?.colorName === 'string' ? c.colorName.trim() : '',
          hex: typeof c?.hex === 'string' ? normalizeHex6(c.hex) : null,
        }))
        .filter((c): c is { target: string; colorName: string; hex: string } => Boolean(c.hex));

      const bodyColor = validRequested.find((c) =>
        /(body|base|clay|wood|vessel|fabric|surface|background)/.test(c.target),
      );
      const motifColor = validRequested.find((c) =>
        /(motif|pattern|floral|flower|sunflower|design|artwork|print|embroid|carv|feather|border|petal)/.test(
          c.target,
        ),
      );

      if (bodyColor) {
        const curPrimary = normalizeHex6(String(rawConfig.primaryHex || ''));
        if (!curPrimary || curPrimary !== bodyColor.hex) {
          rawConfig.primaryHex = bodyColor.hex;
          parsed.primaryHex = bodyColor.hex;
        }
        if (bodyColor.colorName) {
          parsed.primaryColorName = parsed.primaryColorName || bodyColor.colorName;
        }
      }

      if (motifColor) {
        const curAccent = normalizeHex6(String(rawConfig.accentHex || ''));
        const curSecondary = normalizeHex6(String(rawConfig.secondaryHex || ''));
        if (curAccent !== motifColor.hex) {
          rawConfig.accentHex = motifColor.hex;
          parsed.accentHex = motifColor.hex;
          // If no third contrast colour was requested and AI put motif colour in secondaryHex or yellow fallback,
          // keep secondaryHex aligned with motifColor rather than leaving a distracting clash
          if (validRequested.length <= 2 || !curSecondary) {
            rawConfig.secondaryHex = motifColor.hex;
            parsed.secondaryHex = motifColor.hex;
          }
          if (motifColor.colorName) {
            parsed.secondaryColorName = motifColor.colorName;
          }
        }
      }

      const threeDConfig = validateThreeDConfig(rawConfig);
      let blueprint = validateDesignBlueprint(parsed, effectivePrompt, threeDConfig);

      if (blueprint.previewMode === 'concept_visual' && !hasDrawableSvgGeometry(blueprint.conceptSvg)) {
        throw new InvalidAiResponseError(
          'Could not generate the conceptual SVG illustration artwork. Your existing design was preserved — please retry.',
        );
      }

      // Populate conceptSlots automatically from SVG regions if previewMode is concept_visual and slots omitted
      if (blueprint.previewMode === 'concept_visual' && blueprint.conceptSvg && !blueprint.conceptSlots) {
        const svgProfile = extractSvgColorProfile(blueprint.conceptSvg);
        if (svgProfile.regions.length > 0) {
          blueprint = {
            ...blueprint,
            conceptSlots: svgProfile.regions
              .filter((r) => r.colors.length > 0)
              .map((r) => ({ slot: r.slot, label: r.label, hex: r.colors[0] })),
          };
        }
      }

      const syncedThreeDConfig: ThreeDConfig = {
        ...threeDConfig,
        previewMode: blueprint.previewMode,
        designBlueprint: blueprint,
      };

      const rawPrice = Number(parsed.estimatedPriceINR);
      const estimatedPriceINR = Number.isFinite(rawPrice)
        ? Math.min(150000, Math.max(500, Math.round(rawPrice / 50) * 50))
        : 3200;

      const rawLead = Number(parsed.leadTimeDays);
      const leadTimeDays = Number.isFinite(rawLead)
        ? Math.min(60, Math.max(3, Math.round(rawLead)))
        : 10;

      const matchedArtisan = artisans.find((a) => a.id === parsed.recommendedArtisanId);

      logStudioTiming('interpret', {
        modelUsed,
        usedFallback,
        durationMs: Date.now() - startedAt,
        previewMode: blueprint.previewMode,
        shape: syncedThreeDConfig.shape,
        hasAssemblyParts: Boolean(syncedThreeDConfig.assemblySpec?.parts?.length),
      });

      res.json({
        blueprint,
        threeDConfig: syncedThreeDConfig,
        estimatedPriceINR,
        leadTimeDays,
        recommendedArtisanId: matchedArtisan?.id,
        modelUsed,
        usedFallback,
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      logStudioTiming('interpret_error', { kind: classified.kind, status: classified.status }, true);
      sendClassifiedErrorResponse(
        res,
        err,
        'Unable to interpret your craft description right now.',
      );
    }
  };
}

/**
 * POST /api/ai/design/refine
 * Applies targeted conversational refinements onto an existing DesignBlueprint + ThreeDConfig
 * using applyDesignRefinementPatch so unrelated colors, materials, and dimensions stay intact.
 */
export function createRefineDesignHandler(deps: AiDesignDependencies) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
        instruction?: unknown;
        currentBlueprint?: unknown;
        currentThreeDConfig?: unknown;
        history?: unknown;
      };

      const instruction = typeof body.instruction === 'string' ? body.instruction.trim() : '';
      if (instruction.length < 2) {
        res.status(400).json({
          error: 'Please enter a refinement instruction (e.g., "make the tail green and gold").',
          code: 'INVALID_INPUT',
        });
        return;
      }
      if (instruction.length > MAX_INSTRUCTION_LENGTH) {
        res.status(400).json({
          error: `Refinement instruction must be ${MAX_INSTRUCTION_LENGTH} characters or fewer.`,
          code: 'INPUT_TOO_LONG',
        });
        return;
      }

      if (
        !body.currentBlueprint ||
        typeof body.currentBlueprint !== 'object' ||
        !body.currentThreeDConfig ||
        typeof body.currentThreeDConfig !== 'object'
      ) {
        res.status(400).json({
          error: 'Existing design blueprint and 3D specification are required for refinement.',
          code: 'MISSING_DESIGN_STATE',
        });
        return;
      }

      const rawCurrentBp = body.currentBlueprint as Record<string, unknown>;
      const originalPrompt =
        typeof rawCurrentBp.originalPrompt === 'string' && rawCurrentBp.originalPrompt.trim()
          ? rawCurrentBp.originalPrompt.trim()
          : typeof rawCurrentBp.description === 'string'
            ? rawCurrentBp.description.trim()
            : instruction;

      const currentConfig = validateThreeDConfig(body.currentThreeDConfig);
      const currentBlueprint = validateDesignBlueprint(rawCurrentBp, originalPrompt, currentConfig);

      const safeHistory = Array.isArray(body.history)
        ? body.history
            .slice(-4)
            .filter((item): item is { role?: unknown; text?: unknown } => Boolean(item && typeof item === 'object'))
            .map((item) => ({
              role: item.role === 'assistant' ? 'assistant' : 'buyer',
              text: typeof item.text === 'string' ? item.text.trim().slice(0, 220) : '',
            }))
            .filter((item) => item.text.length > 0)
        : [];

      const svgProfile =
        currentBlueprint.previewMode === 'concept_visual' && currentBlueprint.conceptSvg
          ? extractSvgColorProfile(currentBlueprint.conceptSvg, currentBlueprint.conceptSlots)
          : null;

      const compactState = {
        title: currentBlueprint.title,
        craftCategory: currentBlueprint.craftCategory,
        handicraftType: currentBlueprint.handicraftType,
        suggestedMaterial: currentBlueprint.suggestedMaterial,
        finishAndTexture: currentBlueprint.finishAndTexture,
        dimensionsText: currentBlueprint.dimensionsText,
        primaryColorName: currentBlueprint.primaryColorName,
        secondaryColorName: currentBlueprint.secondaryColorName,
        patternsAndDetails: currentBlueprint.patternsAndDetails,
        previewMode: currentBlueprint.previewMode,
        shape: currentConfig.shape,
        materialType: currentConfig.materialType,
        surfaceFinish: currentConfig.surfaceFinish,
        patternMotif: currentConfig.patternMotif,
        primaryHex: currentConfig.primaryHex,
        secondaryHex: currentConfig.secondaryHex,
        accentHex: currentConfig.accentHex,
        heightScale: currentConfig.heightScale,
        widthScale: currentConfig.widthScale,
        finishRoughness: currentConfig.finishRoughness,
        patternDensity: currentConfig.patternDensity,
        lampGlowEnabled: currentConfig.lampGlowEnabled,
        ...(svgProfile
          ? {
              svgRegions: svgProfile.regions,
              svgHexColors: svgProfile.allHexColors,
            }
          : {}),
      };

      const parts = [
        {
          text: `You are CraftMitra's Iterative Craft Refinement Assistant.
Apply the buyer's instruction to the CURRENT SPECIFICATION without changing untouched fields.

CURRENT SPECIFICATION:
${JSON.stringify(compactState)}

RECENT HISTORY:
${JSON.stringify(safeHistory)}

INSTRUCTION: "${instruction}"

INSTRUCTIONS FOR OUTPUT:
1. Inside "nextState", copy EVERY field from CURRENT SPECIFICATION verbatim EXCEPT the properties that must change to satisfy the buyer's instruction.
   - Example: if asked for "taller 42 cm", update "dimensionsText" and "heightScale" (e.g. from 1.15 to 1.45), and keep "primaryHex", "secondaryHex", "accentHex", "materialType", "patternMotif", "widthScale" identical to CURRENT SPECIFICATION.
   - Example: if asked for "indigo blue with gold trim", update "primaryHex", "primaryColorName", "accentHex" (and "secondaryHex"/"secondaryColorName" if appropriate), and keep "dimensionsText", "heightScale", "widthScale", "materialType", "shape" identical.
   - Valid shapes: vase | lamp | bowl | plate | tote | organizer | canvas | textile | sculpture | concept.
   - Valid materialType: ceramic | brass | wood | recycled_glass | terracotta.
   - Valid surfaceFinish: matte_clay | glazed_ceramic | hammered_brass | raw_handloom | polished_rosewood.
   - Valid patternMotif: none | warli | madhubani | jaipuri | paisley | kalamkari | gond | ikat | mandala | temple | floral | geometric | tribal | wave.
2. CONCEPTUAL SVG ILLUSTRATIONS (when previewMode is "concept_visual" and svgRegions / svgHexColors are present):
   - When the buyer requests changing colours, stains, finishes, or adding/recolouring accents on specific parts (e.g. "feathers to emerald green", "body to royal blue", "background dark walnut", "antique gold detailing"), DO NOT redraw blueprintUpdates.conceptSvg from scratch!
   - Instead, preserve the exact illustration layout by returning targeted entries in "svgColorOverrides":
     [{ "targetSlot": "<matching slot name from svgRegions, e.g. feathers|body|background|detail>", "fromHex": "<exact current hex from svgRegions or svgHexColors>", "toHex": "<new #RRGGBB>", "updatedLabel": "<optional new region label>" }]
   - Also update nextState.primaryHex / secondaryHex / accentHex & color names if overall palette colours changed.
   - Emit blueprintUpdates.conceptSvg ONLY when the buyer explicitly asks to add new geometric shapes or fundamentally alter composition (in viewBox="0 0 320 240", padded x: 24..296, y: 24..216).
3. Only include keys inside "blueprintUpdates" when text fields (title, description, suggestedMaterial, finishAndTexture, patternsAndDetails, artisanInstructions, conceptSvg) actually need updating.
4. Write a concise 1-2 sentence assistantSummary explaining what changed.`,
        },
      ];

      const startedAt = Date.now();
      const primaryModel = deps.getConfiguredModel('GEMINI_REFINE_MODEL', DEFAULT_REFINE_MODEL);
      const { text, modelUsed, usedFallback } = await callWithControlledFallback(
        deps,
        primaryModel,
        parts,
        REFINE_RESPONSE_SCHEMA,
      );

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        throw new InvalidAiResponseError('AI returned malformed JSON during refinement.');
      }

      if (!parsed || typeof parsed !== 'object' || typeof parsed.assistantSummary !== 'string') {
        throw new InvalidAiResponseError('AI refinement response was incomplete.');
      }

      // Support schema-enforced nextState + blueprintUpdates, flat updates, and legacy split patches
      const nextStateObj =
        parsed.nextState && typeof parsed.nextState === 'object'
          ? (parsed.nextState as Record<string, unknown>)
          : null;
      const bpUpdatesObj =
        parsed.blueprintUpdates && typeof parsed.blueprintUpdates === 'object'
          ? (parsed.blueprintUpdates as Record<string, unknown>)
          : null;
      const updatesObj =
        parsed.updates && typeof parsed.updates === 'object'
          ? (parsed.updates as Record<string, unknown>)
          : null;
      const legacyBpPatch =
        parsed.blueprintPatch && typeof parsed.blueprintPatch === 'object'
          ? (parsed.blueprintPatch as Partial<DesignBlueprint>)
          : {};
      const legacyCfgPatch =
        parsed.threeDConfigPatch && typeof parsed.threeDConfigPatch === 'object'
          ? (parsed.threeDConfigPatch as Partial<ThreeDConfig>)
          : {};

      const bpPatch: Record<string, unknown> = { ...legacyBpPatch, ...(bpUpdatesObj ?? {}) };
      const cfgPatch: Record<string, unknown> = { ...legacyCfgPatch };

      if (nextStateObj) {
        const bpSharedKeys = [
          'dimensionsText',
          'primaryColorName',
          'secondaryColorName',
          'primaryHex',
          'secondaryHex',
          'accentHex',
          'previewMode',
        ];
        const cfgSharedKeys = [
          'shape',
          'materialType',
          'patternMotif',
          'surfaceFinish',
          'primaryHex',
          'secondaryHex',
          'accentHex',
          'heightScale',
          'widthScale',
          'finishRoughness',
          'finishMetalness',
          'patternDensity',
          'lampGlowEnabled',
          'previewMode',
        ];
        for (const k of bpSharedKeys) {
          if (nextStateObj[k] !== undefined && nextStateObj[k] !== null) {
            bpPatch[k] = nextStateObj[k];
          }
        }
        for (const k of cfgSharedKeys) {
          if (nextStateObj[k] !== undefined && nextStateObj[k] !== null) {
            cfgPatch[k] = nextStateObj[k];
          }
        }
      }

      if (updatesObj) {
        const bpKeys = [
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
          'conceptSvg',
        ];
        const cfgKeys = [
          'shape',
          'materialType',
          'patternMotif',
          'surfaceFinish',
          'primaryHex',
          'secondaryHex',
          'accentHex',
          'heightScale',
          'widthScale',
          'finishRoughness',
          'finishMetalness',
          'patternDensity',
          'lampGlowEnabled',
          'previewMode',
        ];
        for (const k of bpKeys) {
          if (updatesObj[k] !== undefined && updatesObj[k] !== null) {
            bpPatch[k] = updatesObj[k];
          }
        }
        for (const k of cfgKeys) {
          if (updatesObj[k] !== undefined && updatesObj[k] !== null) {
            cfgPatch[k] = updatesObj[k];
          }
        }
      }

      if (
        typeof cfgPatch.surfaceFinish === 'string' &&
        cfgPatch.surfaceFinish !== currentConfig.surfaceFinish &&
        (cfgPatch.materialType === undefined || cfgPatch.materialType === currentConfig.materialType)
      ) {
        const synced = inferMaterialSyncFromFinish(cfgPatch.surfaceFinish);
        if (synced) {
          cfgPatch.materialType = synced.materialType;
          if (
            cfgPatch.finishRoughness === undefined ||
            cfgPatch.finishRoughness === currentConfig.finishRoughness
          ) {
            cfgPatch.finishRoughness = synced.finishRoughness;
          }
          if (
            cfgPatch.finishMetalness === undefined ||
            cfgPatch.finishMetalness === currentConfig.finishMetalness
          ) {
            cfgPatch.finishMetalness = synced.finishMetalness;
          }
        }
      } else if (
        typeof cfgPatch.materialType === 'string' &&
        cfgPatch.materialType !== currentConfig.materialType &&
        (cfgPatch.surfaceFinish === undefined || cfgPatch.surfaceFinish === currentConfig.surfaceFinish)
      ) {
        const synced = inferFinishSyncFromMaterial(cfgPatch.materialType);
        if (synced) {
          cfgPatch.surfaceFinish = synced.surfaceFinish;
          if (
            cfgPatch.finishRoughness === undefined ||
            cfgPatch.finishRoughness === currentConfig.finishRoughness
          ) {
            cfgPatch.finishRoughness = synced.finishRoughness;
          }
          if (
            cfgPatch.finishMetalness === undefined ||
            cfgPatch.finishMetalness === currentConfig.finishMetalness
          ) {
            cfgPatch.finishMetalness = synced.finishMetalness;
          }
        }
      }

      // Deterministic SVG colour override & integrity guard for conceptual illustrations
      const rawOverrides = Array.isArray(parsed.svgColorOverrides)
        ? (parsed.svgColorOverrides as Array<Record<string, unknown>>)
        : [];
      const svgOverrides: SvgColorOverride[] = rawOverrides
        .map((ov) => ({
          targetSlot: typeof ov?.targetSlot === 'string' ? ov.targetSlot.trim() : undefined,
          fromHex: typeof ov?.fromHex === 'string' ? ov.fromHex.trim() : undefined,
          toHex: typeof ov?.toHex === 'string' ? normalizeHex6(ov.toHex) ?? '' : '',
          updatedLabel: typeof ov?.updatedLabel === 'string' ? ov.updatedLabel.trim() : undefined,
        }))
        .filter((ov) => Boolean(ov.toHex));

      const hasExplicitReplacementSvg =
        svgOverrides.length === 0 &&
        typeof bpPatch.conceptSvg === 'string' &&
        Boolean(sanitizeConceptSvg(bpPatch.conceptSvg));

      const nextPrimaryHex =
        typeof cfgPatch.primaryHex === 'string' ? normalizeHex6(cfgPatch.primaryHex) : null;
      const nextSecondaryHex =
        typeof cfgPatch.secondaryHex === 'string' ? normalizeHex6(cfgPatch.secondaryHex) : null;
      const nextAccentHex =
        typeof cfgPatch.accentHex === 'string' ? normalizeHex6(cfgPatch.accentHex) : null;

      const paletteHexChanged =
        (nextPrimaryHex && nextPrimaryHex !== currentConfig.primaryHex) ||
        (nextSecondaryHex && nextSecondaryHex !== currentConfig.secondaryHex) ||
        (nextAccentHex && nextAccentHex !== currentConfig.accentHex);

      if (
        currentBlueprint.previewMode === 'concept_visual' &&
        currentBlueprint.conceptSvg &&
        !hasExplicitReplacementSvg
      ) {
        const effectiveOverrides: SvgColorOverride[] = [...svgOverrides];

        // If Gemini changed primary/secondary/accent hexes without emitting svgColorOverrides,
        // derive matching palette hex overrides so the SVG stays synced with the palette.
        if (effectiveOverrides.length === 0 && paletteHexChanged) {
          if (nextPrimaryHex && nextPrimaryHex !== currentConfig.primaryHex) {
            effectiveOverrides.push({
              targetSlot: 'background',
              fromHex: currentConfig.primaryHex,
              toHex: nextPrimaryHex,
            });
          }
          if (nextSecondaryHex && nextSecondaryHex !== currentConfig.secondaryHex) {
            effectiveOverrides.push({
              fromHex: currentConfig.secondaryHex,
              toHex: nextSecondaryHex,
            });
          }
          if (nextAccentHex && nextAccentHex !== currentConfig.accentHex) {
            effectiveOverrides.push({
              targetSlot: 'detail',
              fromHex: currentConfig.accentHex,
              toHex: nextAccentHex,
            });
          }
        }

        if (effectiveOverrides.length > 0) {
          const baseSlots: ConceptColorSlot[] | undefined =
            currentBlueprint.conceptSlots ??
            (svgProfile?.regions.length
              ? svgProfile.regions
                  .filter((r) => r.colors.length > 0)
                  .map((r) => ({ slot: r.slot, label: r.label, hex: r.colors[0] }))
              : undefined);

          const svgResult = applySvgColorOverrides(
            currentBlueprint.conceptSvg,
            effectiveOverrides,
            baseSlots,
          );
          const sanitizedUpdatedSvg = sanitizeConceptSvg(svgResult.svg);

          // Strict requirement: never silently claim a visual SVG colour change succeeded
          // if no SVG elements were actually updated!
          if (!sanitizedUpdatedSvg || svgResult.replacedCount === 0 || sanitizedUpdatedSvg === currentBlueprint.conceptSvg) {
            logStudioTiming(
              'refine_svg_unmatched',
              {
                modelUsed,
                usedFallback,
                durationMs: Date.now() - startedAt,
                overridesAttempted: effectiveOverrides.length,
              },
              true,
            );
            res.status(422).json({
              error:
                'The requested colour change could not be matched cleanly to regions in this conceptual illustration without altering its layout. Please specify the craft region (e.g., background, body, feathers, accents) or generate a fresh concept.',
              code: 'SVG_RECOLOR_NOT_APPLIED',
              retryable: true,
            });
            return;
          }

          bpPatch.conceptSvg = sanitizedUpdatedSvg;
          if (svgResult.slots) {
            bpPatch.conceptSlots = svgResult.slots;
          }
        }
      }

      const applied = applyDesignRefinementPatch(currentBlueprint, currentConfig, {
        blueprintPatch: bpPatch as Partial<DesignBlueprint>,
        threeDConfigPatch: cfgPatch as Partial<ThreeDConfig>,
      });

      const nextThreeDConfig: ThreeDConfig = {
        ...applied.threeDConfig,
        previewMode: applied.blueprint.previewMode,
        designBlueprint: applied.blueprint,
      };

      const changedFields = computeChangedFieldNames(
        currentBlueprint,
        currentConfig,
        applied.blueprint,
        nextThreeDConfig,
      );

      logStudioTiming('refine', {
        modelUsed,
        usedFallback,
        durationMs: Date.now() - startedAt,
        changedFields,
      });

      const rawPrice = Number(parsed.estimatedPriceINR);
      const estimatedPriceINR =
        Number.isFinite(rawPrice) && rawPrice >= 500
          ? Math.min(150000, Math.round(rawPrice / 50) * 50)
          : undefined;

      res.json({
        assistantSummary: parsed.assistantSummary.trim().slice(0, 400),
        blueprint: applied.blueprint,
        threeDConfig: nextThreeDConfig,
        changedFields,
        ...(estimatedPriceINR ? { estimatedPriceINR } : {}),
        modelUsed,
        usedFallback,
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      logStudioTiming('refine_error', { kind: classified.kind, status: classified.status }, true);
      sendClassifiedErrorResponse(
        res,
        err,
        'Unable to refine your design right now. Your current design was preserved.',
      );
    }
  };
}
