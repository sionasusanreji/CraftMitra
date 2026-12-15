import type {
  ComponentSceneSpec,
  ConceptColorSlot,
  CraftCategory,
  DesignBlueprint,
  DesignPreviewMode,
  SurfaceFinishType,
  ThreeDConfig,
  ThreeDMaterial,
  ThreeDMaterialSlot,
  ThreeDMotif,
  ThreeDPartPrimitive,
  ThreeDPartSpec,
  ThreeDShape,
} from '../types/craftmitra';

const VALID_CATEGORIES: ReadonlyArray<CraftCategory> = [
  'Pottery',
  'Paintings & Drawings',
  'Wood & Brass',
  'Textiles',
  'Gifts',
  'Trash into Art',
];

const VALID_SHAPES: ReadonlyArray<ThreeDShape> = [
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
];

const VALID_MATERIALS: ReadonlyArray<ThreeDMaterial> = [
  'ceramic',
  'brass',
  'wood',
  'recycled_glass',
  'terracotta',
];

const VALID_MOTIFS: ReadonlyArray<ThreeDMotif> = [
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
];

const VALID_FINISHES: ReadonlyArray<SurfaceFinishType> = [
  'matte_clay',
  'glazed_ceramic',
  'hammered_brass',
  'raw_handloom',
  'polished_rosewood',
];

const VALID_PRIMITIVES: ReadonlyArray<ThreeDPartPrimitive> = [
  'lathe',
  'cylinder',
  'box',
  'rounded_box',
  'sphere',
  'torus',
  'cone',
  'tube',
];

const VALID_SLOTS: ReadonlyArray<ThreeDMaterialSlot> = [
  'primary',
  'secondary',
  'accent',
  'trim',
  'emissive',
];

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
      return trimmed.toUpperCase();
    }
  }
  return fallback;
}

function validateConceptSlots(raw: unknown): ConceptColorSlot[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const slots: ConceptColorSlot[] = [];
  const seen = new Set<string>();
  for (const item of raw.slice(0, 10)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const slot = typeof obj.slot === 'string' ? obj.slot.trim().slice(0, 40) : '';
    const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 64) : slot;
    const hex = sanitizeHexColor(obj.hex, '');
    if (!slot || !hex || seen.has(slot.toLowerCase())) continue;
    seen.add(slot.toLowerCase());
    slots.push({ slot, label: label || slot, hex });
  }
  return slots.length > 0 ? slots : undefined;
}

function normalizeStringArray(val: unknown, maxItems = 8): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function normalizeCraftCategory(val: unknown): CraftCategory {
  if (typeof val === 'string' && (VALID_CATEGORIES as ReadonlyArray<string>).includes(val)) {
    return val as CraftCategory;
  }
  const lower = typeof val === 'string' ? val.toLowerCase() : '';
  if (lower.includes('pot') || lower.includes('clay') || lower.includes('ceramic')) return 'Pottery';
  if (lower.includes('paint') || lower.includes('draw') || lower.includes('art')) {
    return 'Paintings & Drawings';
  }
  if (lower.includes('textile') || lower.includes('bag') || lower.includes('rug') || lower.includes('weave')) {
    return 'Textiles';
  }
  if (lower.includes('upcycl') || lower.includes('trash') || lower.includes('recycl')) {
    return 'Trash into Art';
  }
  if (lower.includes('wood') || lower.includes('brass') || lower.includes('metal')) {
    return 'Wood & Brass';
  }
  return 'Gifts';
}

/**
 * Sanitizes conceptual SVG markup to a strict vector allowlist,
 * stripping scripts, event handlers, foreignObject, and external references.
 */
export function sanitizeConceptSvg(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !trimmed.toLowerCase().includes('<svg')) return undefined;
  if (trimmed.length > 48000) return undefined;

  const stripped = trimmed
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<(title|desc|metadata|text|tspan|filter|clipPath|mask)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<(title|desc|metadata|text|tspan|filter|clipPath|mask)\b[^>]*\/?>/gi, '')
    .replace(/<(iframe|object|embed|link|meta|image|use)[^>]*>/gi, '')
    .replace(/\s(?:filter|clip-path|mask)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|xlink:href)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');

  const allowedTagPattern =
    /<\/?(?:svg|g|path|circle|ellipse|rect|polygon|polyline|line|defs|linearGradient|radialGradient|stop)\b[^>]*>/gi;
  const matchOpen = stripped.match(/<svg\b[^>]*>[\s\S]*<\/svg>/i);
  if (!matchOpen) return undefined;

  // Verify no disallowed HTML/XML tags remain inside the matched <svg>
  const allTags = matchOpen[0].match(/<\/?[a-zA-Z0-9:-]+(?:\s[^>]*)?>/g) || [];
  const allowedTags = matchOpen[0].match(allowedTagPattern) || [];
  if (allTags.length !== allowedTags.length) {
    return undefined;
  }

  // Normalize root <svg> so responsive CSS scales by viewBox without pixel clipping
  return matchOpen[0].replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
    const widthMatch = attrs.match(/\bwidth\s*=\s*["']\s*([0-9.]+)(?:px)?\s*["']/i);
    const heightMatch = attrs.match(/\bheight\s*=\s*["']\s*([0-9.]+)(?:px)?\s*["']/i);
    const hasViewBox = /\bviewBox\s*=/i.test(attrs);
    const hasPreserve = /\bpreserveAspectRatio\s*=/i.test(attrs);

    let cleanedAttrs = attrs
      .replace(/\s+\bwidth\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\s+\bheight\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');

    if (!hasViewBox) {
      const vbW = widthMatch ? Number(widthMatch[1]) || 320 : 320;
      const vbH = heightMatch ? Number(heightMatch[1]) || 240 : 240;
      cleanedAttrs += ` viewBox="0 0 ${vbW} ${vbH}"`;
    }
    if (!hasPreserve) {
      cleanedAttrs += ' preserveAspectRatio="xMidYMid meet"';
    }
    return `<svg${cleanedAttrs}>`;
  });
}

/**
 * Verifies a sanitized conceptual SVG actually contains drawable artwork
 * rather than an empty <svg> shell or a lone background rectangle.
 */
export function hasDrawableSvgGeometry(svg: unknown): svg is string {
  if (typeof svg !== 'string') return false;
  const trimmed = svg.trim();
  if (!trimmed.startsWith('<svg') || !trimmed.toLowerCase().endsWith('</svg>')) {
    return false;
  }
  const drawableElements =
    trimmed.match(/<(path|circle|ellipse|rect|polygon|polyline|line)\b[^>]*>/gi) || [];
  if (drawableElements.length === 0) return false;
  const nonRectElements = drawableElements.filter((tag) => !/^<rect\b/i.test(tag));
  return nonRectElements.length >= 1 || drawableElements.length >= 2;
}

export function validateComponentSceneSpec(raw: unknown): ComponentSceneSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.parts) || obj.parts.length === 0) return undefined;

  const sanitizedParts: ThreeDPartSpec[] = [];
  for (let i = 0; i < Math.min(obj.parts.length, 24); i += 1) {
    const p = obj.parts[i];
    if (!p || typeof p !== 'object') continue;
    const partObj = p as Record<string, unknown>;

    const primitive = (VALID_PRIMITIVES as ReadonlyArray<string>).includes(String(partObj.primitive))
      ? (partObj.primitive as ThreeDPartPrimitive)
      : 'box';
    const materialSlot = (VALID_SLOTS as ReadonlyArray<string>).includes(String(partObj.materialSlot))
      ? (partObj.materialSlot as ThreeDMaterialSlot)
      : 'primary';

    const rawPos = Array.isArray(partObj.position) ? partObj.position : [0, 0, 0];
    const position: [number, number, number] = [
      clampNum(rawPos[0], -3, 3, 0),
      clampNum(rawPos[1], -0.5, 4, 0),
      clampNum(rawPos[2], -3, 3, 0),
    ];

    const rawRot = Array.isArray(partObj.rotation) ? partObj.rotation : undefined;
    const rotation: [number, number, number] | undefined = rawRot
      ? [
          clampNum(rawRot[0], -Math.PI * 2, Math.PI * 2, 0),
          clampNum(rawRot[1], -Math.PI * 2, Math.PI * 2, 0),
          clampNum(rawRot[2], -Math.PI * 2, Math.PI * 2, 0),
        ]
      : undefined;

    const rawScale = Array.isArray(partObj.scale) ? partObj.scale : undefined;
    const scale: [number, number, number] | undefined = rawScale
      ? [
          clampNum(rawScale[0], 0.1, 4, 1),
          clampNum(rawScale[1], 0.1, 4, 1),
          clampNum(rawScale[2], 0.1, 4, 1),
        ]
      : undefined;

    const dimensions = Array.isArray(partObj.dimensions)
      ? partObj.dimensions.slice(0, 4).map((d) => clampNum(d, 0.02, 4, 0.5))
      : undefined;

    const profilePoints = Array.isArray(partObj.profilePoints)
      ? partObj.profilePoints
          .slice(0, 18)
          .filter((pt): pt is [unknown, unknown] => Array.isArray(pt) && pt.length >= 2)
          .map(
            (pt): [number, number] => [
              clampNum(pt[0], 0.01, 2, 0.4),
              clampNum(pt[1], 0, 3.2, 0.5),
            ],
          )
      : undefined;

    const curvePoints = Array.isArray(partObj.curvePoints)
      ? partObj.curvePoints
          .slice(0, 12)
          .filter((pt): pt is [unknown, unknown, unknown] => Array.isArray(pt) && pt.length >= 3)
          .map(
            (pt): [number, number, number] => [
              clampNum(pt[0], -2.5, 2.5, 0),
              clampNum(pt[1], -0.2, 3.5, 0),
              clampNum(pt[2], -2.5, 2.5, 0),
            ],
          )
      : undefined;

    if (primitive === 'lathe' && (!profilePoints || profilePoints.length < 2)) continue;
    if (primitive === 'tube' && (!curvePoints || curvePoints.length < 2)) continue;

    sanitizedParts.push({
      id: typeof partObj.id === 'string' && partObj.id.trim() ? partObj.id.trim().slice(0, 48) : `part-${i + 1}`,
      label: typeof partObj.label === 'string' && partObj.label.trim() ? partObj.label.trim().slice(0, 64) : `Component ${i + 1}`,
      primitive,
      position,
      ...(rotation ? { rotation } : {}),
      ...(scale ? { scale } : {}),
      ...(dimensions && dimensions.length > 0 ? { dimensions } : {}),
      ...(profilePoints ? { profilePoints } : {}),
      ...(curvePoints ? { curvePoints } : {}),
      materialSlot,
      applyMotif: typeof partObj.applyMotif === 'boolean' ? partObj.applyMotif : materialSlot === 'primary',
      ...(partObj.repeatRingCount !== undefined
        ? {
            repeatRingCount: Math.round(clampNum(partObj.repeatRingCount, 1, 16, 1)),
            repeatRadius: clampNum(partObj.repeatRadius, 0.05, 2.2, 0.5),
          }
        : {}),
    });
  }

  if (sanitizedParts.length === 0) return undefined;

  return {
    parts: sanitizedParts,
    unitScale: clampNum(obj.unitScale, 0.4, 2, 1),
  };
}

export function validateThreeDConfig(raw: unknown, fallback?: Partial<ThreeDConfig>): ThreeDConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const shape = (VALID_SHAPES as ReadonlyArray<string>).includes(String(obj.shape))
    ? (obj.shape as ThreeDShape)
    : fallback?.shape ?? 'concept';
  const materialType = (VALID_MATERIALS as ReadonlyArray<string>).includes(String(obj.materialType))
    ? (obj.materialType as ThreeDMaterial)
    : fallback?.materialType ?? 'ceramic';
  const patternMotif = (VALID_MOTIFS as ReadonlyArray<string>).includes(String(obj.patternMotif))
    ? (obj.patternMotif as ThreeDMotif)
    : fallback?.patternMotif ?? 'floral';
  const surfaceFinish = (VALID_FINISHES as ReadonlyArray<string>).includes(String(obj.surfaceFinish))
    ? (obj.surfaceFinish as SurfaceFinishType)
    : fallback?.surfaceFinish;

  const assemblySpec = validateComponentSceneSpec(obj.assemblySpec) ?? fallback?.assemblySpec;
  const previewMode: DesignPreviewMode =
    obj.previewMode === 'concept_visual' || (!assemblySpec && shape === 'concept')
      ? 'concept_visual'
      : 'editable_3d';

  return {
    shape,
    materialType,
    patternMotif,
    primaryHex: sanitizeHexColor(obj.primaryHex, fallback?.primaryHex ?? '#FAF6F0'),
    secondaryHex: sanitizeHexColor(obj.secondaryHex, fallback?.secondaryHex ?? '#8B5E3C'),
    accentHex: sanitizeHexColor(obj.accentHex, fallback?.accentHex ?? '#B8860B'),
    heightScale: clampNum(obj.heightScale, 0.65, 1.6, fallback?.heightScale ?? 1),
    widthScale: clampNum(obj.widthScale, 0.65, 1.6, fallback?.widthScale ?? 1),
    finishRoughness: clampNum(obj.finishRoughness, 0.08, 0.95, fallback?.finishRoughness ?? 0.4),
    ...(obj.finishMetalness !== undefined
      ? { finishMetalness: clampNum(obj.finishMetalness, 0, 1, 0.06) }
      : fallback?.finishMetalness !== undefined
        ? { finishMetalness: fallback.finishMetalness }
        : {}),
    ...(obj.patternDensity !== undefined
      ? { patternDensity: clampNum(obj.patternDensity, 0.5, 2.5, 1.1) }
      : fallback?.patternDensity !== undefined
        ? { patternDensity: fallback.patternDensity }
        : {}),
    ...(surfaceFinish ? { surfaceFinish } : {}),
    ...(typeof obj.lampGlowEnabled === 'boolean'
      ? { lampGlowEnabled: obj.lampGlowEnabled }
      : typeof fallback?.lampGlowEnabled === 'boolean'
        ? { lampGlowEnabled: fallback.lampGlowEnabled }
        : {}),
    previewMode,
    ...(assemblySpec ? { assemblySpec } : {}),
  };
}

export function validateDesignBlueprint(
  raw: unknown,
  originalPrompt: string,
  fallbackConfig?: ThreeDConfig,
): DesignBlueprint {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const primaryHex = sanitizeHexColor(obj.primaryHex, fallbackConfig?.primaryHex ?? '#FAF6F0');
  const secondaryHex = sanitizeHexColor(obj.secondaryHex, fallbackConfig?.secondaryHex ?? '#8B5E3C');
  const accentHex = sanitizeHexColor(obj.accentHex, fallbackConfig?.accentHex ?? '#B8860B');
  const previewMode: DesignPreviewMode =
    obj.previewMode === 'concept_visual' || fallbackConfig?.previewMode === 'concept_visual'
      ? 'concept_visual'
      : 'editable_3d';

  const conceptSvg = sanitizeConceptSvg(obj.conceptSvg);
  const conceptSlots = validateConceptSlots(obj.conceptSlots);

  return {
    title:
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim().slice(0, 100)
        : 'Custom Indian Handicraft Concept',
    description:
      typeof obj.description === 'string' && obj.description.trim()
        ? obj.description.trim().slice(0, 600)
        : originalPrompt.trim().slice(0, 600),
    handicraftType:
      typeof obj.handicraftType === 'string' && obj.handicraftType.trim()
        ? obj.handicraftType.trim().slice(0, 80)
        : 'Bespoke Handmade Craft',
    craftCategory: normalizeCraftCategory(obj.craftCategory),
    suggestedMaterial:
      typeof obj.suggestedMaterial === 'string' && obj.suggestedMaterial.trim()
        ? obj.suggestedMaterial.trim().slice(0, 120)
        : 'Natural Regional Craft Materials',
    finishAndTexture:
      typeof obj.finishAndTexture === 'string' && obj.finishAndTexture.trim()
        ? obj.finishAndTexture.trim().slice(0, 240)
        : 'Artisan Handcrafted Finish',
    dimensionsText:
      typeof obj.dimensionsText === 'string' && obj.dimensionsText.trim()
        ? obj.dimensionsText.trim().slice(0, 100)
        : '26 cm H × 18 cm W',
    primaryColorName:
      typeof obj.primaryColorName === 'string' && obj.primaryColorName.trim()
        ? obj.primaryColorName.trim().slice(0, 48)
        : primaryHex,
    secondaryColorName:
      typeof obj.secondaryColorName === 'string' && obj.secondaryColorName.trim()
        ? obj.secondaryColorName.trim().slice(0, 48)
        : secondaryHex,
    primaryHex,
    secondaryHex,
    accentHex,
    patternsAndDetails: normalizeStringArray(obj.patternsAndDetails, 8),
    traditionalInfluences: normalizeStringArray(obj.traditionalInfluences, 6),
    artisanInstructions:
      typeof obj.artisanInstructions === 'string' && obj.artisanInstructions.trim()
        ? obj.artisanInstructions.trim().slice(0, 1400)
        : originalPrompt.trim().slice(0, 1400),
    previewMode,
    previewReason:
      typeof obj.previewReason === 'string' && obj.previewReason.trim()
        ? obj.previewReason.trim().slice(0, 240)
        : previewMode === 'concept_visual'
          ? 'Organic or intricate handcrafted geometry is represented as a conceptual illustration and detailed specification blueprint.'
          : 'Parametric components assembled for interactive 3D inspection.',
    ...(conceptSvg ? { conceptSvg } : {}),
    ...(conceptSlots ? { conceptSlots } : {}),
    originalPrompt:
      typeof obj.originalPrompt === 'string' && obj.originalPrompt.trim()
        ? obj.originalPrompt
        : originalPrompt,
  };
}

export interface DesignRefinementDelta {
  blueprintPatch?: Partial<DesignBlueprint>;
  threeDConfigPatch?: Partial<ThreeDConfig>;
}

/**
 * Merges only explicitly modified fields from an AI refinement patch onto
 * the current design blueprint and 3D config, preserving all unchanged fields.
 */
export function applyDesignRefinementPatch(
  currentBlueprint: DesignBlueprint,
  currentConfig: ThreeDConfig,
  delta: DesignRefinementDelta,
): { blueprint: DesignBlueprint; threeDConfig: ThreeDConfig } {
  const rawBpPatch = delta.blueprintPatch && typeof delta.blueprintPatch === 'object'
    ? delta.blueprintPatch
    : {};
  const cfgPatch = delta.threeDConfigPatch && typeof delta.threeDConfigPatch === 'object'
    ? delta.threeDConfigPatch
    : {};

  // Strip null, undefined, empty strings, placeholder ellipses, and empty arrays
  // so partial LLM patches never accidentally clear existing untouched design attributes.
  const isPlaceholderString = (s: string) => {
    const t = s.trim();
    return !t || t === '...' || t === 'null' || t === 'undefined';
  };

  const bpPatchEntries = Object.entries(rawBpPatch).filter(([, v]) => {
    if (v === undefined || v === null) return false;
    if (typeof v === 'string' && isPlaceholderString(v)) return false;
    if (Array.isArray(v) && v.length === 0) return false;
    return true;
  });
  const bpPatch = Object.fromEntries(bpPatchEntries) as Partial<DesignBlueprint>;

  const cfgPatchEntries = Object.entries(cfgPatch).filter(([, v]) => {
    if (v === undefined || v === null) return false;
    if (typeof v === 'string' && isPlaceholderString(v)) return false;
    return true;
  });
  const cleanCfgPatch = Object.fromEntries(cfgPatchEntries) as Partial<ThreeDConfig>;

  const shapeChanged =
    cleanCfgPatch.shape !== undefined && cleanCfgPatch.shape !== currentConfig.shape;
  const switchedToConcept =
    cleanCfgPatch.previewMode === 'concept_visual' || bpPatch.previewMode === 'concept_visual';

  const mergedConfigRaw: Record<string, unknown> = {
    ...currentConfig,
    ...cleanCfgPatch,
  };
  let effectiveFallback: ThreeDConfig = currentConfig;
  if ((shapeChanged || switchedToConcept) && cleanCfgPatch.assemblySpec === undefined) {
    delete mergedConfigRaw.assemblySpec;
    effectiveFallback = { ...currentConfig, assemblySpec: undefined };
  }

  if (bpPatch.primaryHex !== undefined && cleanCfgPatch.primaryHex === undefined) {
    mergedConfigRaw.primaryHex = bpPatch.primaryHex;
  }
  if (bpPatch.secondaryHex !== undefined && cleanCfgPatch.secondaryHex === undefined) {
    mergedConfigRaw.secondaryHex = bpPatch.secondaryHex;
  }
  if (bpPatch.accentHex !== undefined && cleanCfgPatch.accentHex === undefined) {
    mergedConfigRaw.accentHex = bpPatch.accentHex;
  }
  if (bpPatch.previewMode !== undefined && cleanCfgPatch.previewMode === undefined) {
    mergedConfigRaw.previewMode = bpPatch.previewMode;
  }

  const nextConfig = validateThreeDConfig(mergedConfigRaw, effectiveFallback);

  const mergedBlueprintRaw: Record<string, unknown> = {
    ...currentBlueprint,
    ...bpPatch,
    originalPrompt: currentBlueprint.originalPrompt,
    primaryHex: nextConfig.primaryHex,
    secondaryHex: nextConfig.secondaryHex,
    accentHex: nextConfig.accentHex,
    previewMode: nextConfig.previewMode,
  };

  const nextBlueprint = validateDesignBlueprint(
    mergedBlueprintRaw,
    currentBlueprint.originalPrompt,
    nextConfig,
  );

  return {
    blueprint: nextBlueprint,
    threeDConfig: nextConfig,
  };
}
