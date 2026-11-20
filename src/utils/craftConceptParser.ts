import type {
  CraftCategory,
  Product,
  ThreeDConfig,
  ThreeDMaterial,
  ThreeDMotif,
  ThreeDShape,
} from '../types/craftmitra';

export interface ParsedCraftConcept {
  matchedSpecificShape: boolean;
  itemType: string;
  suggestedCraftStyle: string;
  shape: ThreeDShape;
  materialType: ThreeDMaterial;
  patternMotif: ThreeDMotif;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  finishRoughness: number;
  colorTags: Array<{ name: string; hex: string }>;
  materialTags: string[];
  estimatedPriceINR: number;
}

const SHAPE_MATCHERS: Array<{
  shape: ThreeDShape;
  keywords: string[];
  itemType: string;
  suggestedCraftStyle: string;
  defaultMaterial: ThreeDMaterial;
  defaultRoughness: number;
  basePriceINR: number;
}> = [
  {
    shape: 'tote',
    keywords: [
      'bag',
      'tote',
      'pouch',
      'sling',
      'handbag',
      'clutch',
      'satchel',
      'backpack',
      'duffle',
      'katran',
      'carryall',
      'purse',
    ],
    itemType: 'Handcrafted Tote / Bag',
    suggestedCraftStyle: 'Kutch Katran Patchwork & Ajrakh Stitch',
    defaultMaterial: 'wood',
    defaultRoughness: 0.78,
    basePriceINR: 1850,
  },
  {
    shape: 'organizer',
    keywords: [
      'desk',
      'organizer',
      'organiser',
      'caddy',
      'pen stand',
      'holder',
      'box',
      'chest',
      'tray',
      'stationery',
      'rack',
      'cabinet',
    ],
    itemType: 'Desk Organizer / Carved Box',
    suggestedCraftStyle: 'Channapatna Lacquer & Carved Teakwood',
    defaultMaterial: 'wood',
    defaultRoughness: 0.42,
    basePriceINR: 2450,
  },
  {
    shape: 'canvas',
    keywords: [
      'painting',
      'canvas',
      'frame',
      'wall art',
      'artwork',
      'scroll',
      'madhubani',
      'pattachitra',
      'portrait',
      'mural',
      'tapestry',
      'wall hanging',
      'illustration',
      'drawing',
      'art',
    ],
    itemType: 'Framed Painting / Canvas Art',
    suggestedCraftStyle: 'Mithila Madhubani & Natural Mineral Pigment',
    defaultMaterial: 'wood',
    defaultRoughness: 0.55,
    basePriceINR: 3200,
  },
  {
    shape: 'lamp',
    keywords: ['lamp', 'lantern', 'luminaire', 'light', 'shade', 'sconce', 'diya'],
    itemType: 'Artisan Luminaire / Lamp',
    suggestedCraftStyle: 'Kochi Upcycled Sea-Glass & Brass',
    defaultMaterial: 'recycled_glass',
    defaultRoughness: 0.18,
    basePriceINR: 3400,
  },
  {
    shape: 'bowl',
    keywords: ['bowl', 'dish', 'platter', 'katori', 'serving'],
    itemType: 'Hand-Turned Bowl / Platter',
    suggestedCraftStyle: 'Hand-Thrown & Lacquer-Turned Tableware',
    defaultMaterial: 'ceramic',
    defaultRoughness: 0.25,
    basePriceINR: 2100,
  },
  {
    shape: 'sculpture',
    keywords: [
      'sculpture',
      'figurine',
      'statue',
      'idol',
      'dhokra',
      'elephant',
      'bull',
      'peacock',
      'deer',
    ],
    itemType: 'Lost-Wax Heritage Sculpture',
    suggestedCraftStyle: 'Bastar Dhokra Tribal Casting',
    defaultMaterial: 'brass',
    defaultRoughness: 0.26,
    basePriceINR: 4200,
  },
  {
    shape: 'plate',
    keywords: ['plate', 'medallion', 'coaster', 'plaque', 'wall disc'],
    itemType: 'Artisan Wall Plate / Medallion',
    suggestedCraftStyle: 'Hand-Painted Decorative Medallion',
    defaultMaterial: 'ceramic',
    defaultRoughness: 0.22,
    basePriceINR: 2250,
  },
  {
    shape: 'vase',
    keywords: [
      'pot',
      'planter',
      'vase',
      'ceramic',
      'pottery',
      'urn',
      'pitcher',
      'surahi',
      'vessel',
      'jar',
      'clay',
    ],
    itemType: 'Hand-Thrown Pot / Planter / Vase',
    suggestedCraftStyle: 'Jaipur Quartz Blue Pottery & Glaze',
    defaultMaterial: 'ceramic',
    defaultRoughness: 0.16,
    basePriceINR: 2800,
  },
];

const COLOR_MATCHERS: Array<{
  keywords: string[];
  name: string;
  hex: string;
  role: 'primary' | 'secondary' | 'accent';
}> = [
  { keywords: ['indigo', 'cobalt', 'navy', 'blue'], name: 'Indigo Cobalt', hex: '#1E3A5F', role: 'primary' },
  { keywords: ['teal', 'turquoise', 'aqua', 'sea'], name: 'Sea Teal', hex: '#2F8F9D', role: 'primary' },
  { keywords: ['olive', 'sage', 'emerald', 'forest', 'green'], name: 'Natural Olive', hex: '#5E5C3E', role: 'primary' },
  { keywords: ['terracotta', 'rust', 'burnt orange', 'sienna', 'clay'], name: 'Terracotta', hex: '#8B5E3C', role: 'secondary' },
  { keywords: ['crimson', 'red', 'maroon', 'sindoor', 'vermilion'], name: 'Madder Crimson', hex: '#9E3B33', role: 'secondary' },
  { keywords: ['brass', 'gold', 'mustard', 'ochre', 'yellow', 'turmeric'], name: 'Antique Brass', hex: '#B68932', role: 'accent' },
  { keywords: ['ivory', 'cream', 'white', 'off-white', 'sand', 'beige'], name: 'Warm Ivory', hex: '#F7F2E8', role: 'primary' },
  { keywords: ['charcoal', 'black', 'ebony', 'slate'], name: 'Charcoal Ink', hex: '#3E342B', role: 'secondary' },
];

const MATERIAL_MATCHERS: Array<{
  keywords: string[];
  label: string;
  materialType: ThreeDMaterial;
  roughness: number;
}> = [
  { keywords: ['cotton', 'linen', 'fabric', 'textile', 'katran', 'canvas', 'jute', 'khadi', 'silk', 'woven'], label: 'Handwoven Cotton & Textile', materialType: 'wood', roughness: 0.8 },
  { keywords: ['wood', 'teak', 'mango wood', 'bamboo', 'cane', 'lacquer', 'hardwood', 'walnut'], label: 'Seasoned Hardwood & Lacquer', materialType: 'wood', roughness: 0.44 },
  { keywords: ['brass', 'copper', 'bronze', 'metal', 'dhokra'], label: 'Bell Metal & Brass', materialType: 'brass', roughness: 0.24 },
  { keywords: ['glass', 'sea-glass', 'bottle', 'stained glass'], label: 'Reclaimed Sea-Glass', materialType: 'recycled_glass', roughness: 0.18 },
  { keywords: ['terracotta', 'earthen', 'raw clay'], label: 'Natural Terracotta Clay', materialType: 'terracotta', roughness: 0.72 },
  { keywords: ['ceramic', 'porcelain', 'quartz', 'glazed'], label: 'Quartz-Glazed Ceramic', materialType: 'ceramic', roughness: 0.16 },
];

export function parseCraftConceptFromPrompt(
  prompt: string,
  product: Product,
  currentConfig?: ThreeDConfig,
  overrideShape?: ThreeDShape | null,
): ParsedCraftConcept {
  const lower = prompt.toLowerCase();

  // 1. Match craft shape from prompt keywords (or explicit manual form selection)
  let matchedShapeEntry: (typeof SHAPE_MATCHERS)[number] | undefined;
  if (overrideShape) {
    matchedShapeEntry = SHAPE_MATCHERS.find((entry) => entry.shape === overrideShape);
  } else {
    for (const entry of SHAPE_MATCHERS) {
      if (
        entry.keywords.some((kw) => {
          const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return new RegExp(`\\b${escaped}s?\\b`, 'i').test(lower);
        })
      ) {
        matchedShapeEntry = entry;
        break;
      }
    }
  }

  // Fallback category hint only if user hasn't typed a custom non-matching prompt
  const categoryStyleMap: Record<CraftCategory, string> = {
    Pottery: 'Jaipur Quartz Blue Pottery',
    'Paintings & Drawings': 'Mithila Madhubani & Pattachitra',
    'Wood & Brass': 'Bastar Dhokra & Channapatna Wood',
    Textiles: 'Kutch Ajrakh & Handloom Craft',
    Gifts: 'Curated Artisan Studio Keepsake',
    'Trash into Art': 'Circular Upcycled Indian Craft',
  };

  const matchedSpecificShape = Boolean(matchedShapeEntry);
  const shape: ThreeDShape = overrideShape ?? (matchedShapeEntry ? matchedShapeEntry.shape : 'concept');
  const itemType = matchedShapeEntry
    ? matchedShapeEntry.itemType
    : 'Custom Craft Concept';
  const suggestedCraftStyle = matchedShapeEntry
    ? matchedShapeEntry.suggestedCraftStyle
    : `${categoryStyleMap[product.category]} · Bespoke Brief`;

  // 2. Match materials from prompt
  const matchedMaterials = MATERIAL_MATCHERS.filter((m) =>
    m.keywords.some((kw) => lower.includes(kw)),
  );
  const materialType: ThreeDMaterial =
    matchedMaterials[0]?.materialType ??
    matchedShapeEntry?.defaultMaterial ??
    currentConfig?.materialType ??
    product.threeDConfig.materialType;
  const finishRoughness =
    matchedMaterials[0]?.roughness ??
    matchedShapeEntry?.defaultRoughness ??
    currentConfig?.finishRoughness ??
    product.threeDConfig.finishRoughness;
  const materialTags =
    matchedMaterials.length > 0
      ? matchedMaterials.map((m) => m.label)
      : [
          materialType === 'ceramic'
            ? 'Quartz Ceramic'
            : materialType === 'brass'
              ? 'Lost-Wax Brass'
              : materialType === 'recycled_glass'
                ? 'Reclaimed Glass'
                : materialType === 'terracotta'
                  ? 'Earthen Terracotta'
                  : shape === 'tote'
                    ? 'Upcycled Cotton Textile'
                    : 'Artisan Hardwood',
        ];

  // 3. Match colors from prompt
  const detectedColors = COLOR_MATCHERS.filter((c) =>
    c.keywords.some((kw) => lower.includes(kw)),
  );
  const primaryHex =
    detectedColors.find((c) => c.role === 'primary')?.hex ??
    detectedColors[0]?.hex ??
    '#F7F2E8';
  const secondaryHex =
    detectedColors.find((c) => c.role === 'secondary')?.hex ??
    detectedColors[1]?.hex ??
    '#8B5E3C';
  const accentHex =
    detectedColors.find((c) => c.role === 'accent')?.hex ??
    '#A3A17A';

  const colorTags =
    detectedColors.length > 0
      ? detectedColors.slice(0, 3).map((c) => ({ name: c.name, hex: c.hex }))
      : [
          { name: 'Warm Ivory', hex: primaryHex },
          { name: 'Terracotta', hex: secondaryHex },
          { name: 'Olive Trim', hex: accentHex },
        ];

  // 4. Match motif
  let patternMotif: ThreeDMotif =
    currentConfig?.patternMotif ?? product.threeDConfig.patternMotif;
  if (lower.includes('wave') || lower.includes('coastal') || lower.includes('ocean')) {
    patternMotif = 'wave';
  } else if (lower.includes('tribal') || lower.includes('dhokra') || lower.includes('warli')) {
    patternMotif = 'tribal';
  } else if (
    lower.includes('geometric') ||
    lower.includes('star') ||
    lower.includes('ajrakh') ||
    lower.includes('check') ||
    lower.includes('grid')
  ) {
    patternMotif = 'geometric';
  } else if (
    lower.includes('floral') ||
    lower.includes('lotus') ||
    lower.includes('flower') ||
    lower.includes('vine')
  ) {
    patternMotif = 'floral';
  }

  // 5. Estimate custom price in INR
  const scaleFactor =
    ((currentConfig?.heightScale ?? 1) + (currentConfig?.widthScale ?? 1)) / 2;
  const basePrice = matchedShapeEntry
    ? matchedShapeEntry.basePriceINR
    : Math.round(product.priceINR * 1.12);
  const materialAdder =
    materialType === 'brass' ? 450 : materialType === 'recycled_glass' ? 250 : 0;
  const estimatedPriceINR =
    Math.round(((basePrice + materialAdder) * (0.85 + scaleFactor * 0.25)) / 50) * 50;

  return {
    matchedSpecificShape,
    itemType,
    suggestedCraftStyle,
    shape,
    materialType,
    patternMotif,
    primaryHex,
    secondaryHex,
    accentHex,
    finishRoughness,
    colorTags,
    materialTags,
    estimatedPriceINR,
  };
}
