import type {
  Artisan,
  CraftCategory,
  Product,
  ThreeDConfig,
  ThreeDMaterial,
  ThreeDMotif,
  ThreeDShape,
} from '../types/craftmitra';

export interface ParsedCraftConcept {
  matchedSpecificShape: boolean;
  craftCategory: CraftCategory;
  itemType: string;
  suggestedCraftStyle: string;
  shape: ThreeDShape;
  materialType: ThreeDMaterial;
  materialLabel: string;
  dimensionsText: string;
  estimatedTimelineText: string;
  patternMotif: ThreeDMotif;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  finishRoughness: number;
  colorTags: Array<{ name: string; hex: string }>;
  materialTags: string[];
  estimatedPriceINR: number;
}

export interface ParseCraftConceptOptions {
  product?: Product | null;
  currentConfig?: ThreeDConfig;
  overrideShape?: ThreeDShape | null;
  selectedCategory?: CraftCategory | '';
}

const SHAPE_MATCHERS: Array<{
  shape: ThreeDShape;
  keywords: string[];
  craftCategory: CraftCategory;
  itemType: string;
  suggestedCraftStyle: string;
  defaultMaterial: ThreeDMaterial;
  defaultRoughness: number;
  basePriceINR: number;
}> = [
  {
    shape: 'textile',
    keywords: [
      'carpet',
      'rug',
      'kilim',
      'dhurrie',
      'durrie',
      'tapestry',
      'textile',
      'stole',
      'shawl',
      'runner',
      'fabric',
      'woven',
      'ajrakh',
      'block print',
      'blanket',
      'throw',
    ],
    craftCategory: 'Textiles',
    itemType: 'Handwoven Carpet / Textile / Tapestry',
    suggestedCraftStyle: 'Kutch Ajrakh & Handloom Weave',
    defaultMaterial: 'wood',
    defaultRoughness: 0.82,
    basePriceINR: 3600,
  },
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
    craftCategory: 'Trash into Art',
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
    craftCategory: 'Wood & Brass',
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
      'illustration',
      'drawing',
      'art',
    ],
    craftCategory: 'Paintings & Drawings',
    itemType: 'Framed Painting / Wall Art',
    suggestedCraftStyle: 'Mithila Madhubani & Natural Mineral Pigment',
    defaultMaterial: 'wood',
    defaultRoughness: 0.55,
    basePriceINR: 3200,
  },
  {
    shape: 'lamp',
    keywords: [
      'lamp',
      'lantern',
      'lighting',
      'light',
      'luminaire',
      'shade',
      'sconce',
      'chandelier',
      'diya',
    ],
    craftCategory: 'Trash into Art',
    itemType: 'Warm Ambient Lantern / Lamp',
    suggestedCraftStyle: 'Kochi Upcycled Sea-Glass & Brass',
    defaultMaterial: 'recycled_glass',
    defaultRoughness: 0.18,
    basePriceINR: 3400,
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
      'ganesha',
      'carving',
      'bust',
    ],
    craftCategory: 'Wood & Brass',
    itemType: 'Sculpted Brass / Wood Idol',
    suggestedCraftStyle: 'Bastar Dhokra & Carved Heritage Idol',
    defaultMaterial: 'brass',
    defaultRoughness: 0.26,
    basePriceINR: 4200,
  },
  {
    shape: 'bowl',
    keywords: ['bowl', 'dish', 'platter', 'katori', 'serving'],
    craftCategory: 'Gifts',
    itemType: 'Hand-Turned Bowl / Platter',
    suggestedCraftStyle: 'Channapatna Lacquer & Ceramic Tableware',
    defaultMaterial: 'ceramic',
    defaultRoughness: 0.25,
    basePriceINR: 2100,
  },
  {
    shape: 'plate',
    keywords: ['plate', 'medallion', 'coaster', 'plaque', 'wall disc'],
    craftCategory: 'Trash into Art',
    itemType: 'Artisan Wall Plate / Medallion',
    suggestedCraftStyle: 'Hand-Beaten Copper & Terracotta Inlay',
    defaultMaterial: 'terracotta',
    defaultRoughness: 0.45,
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
    craftCategory: 'Pottery',
    itemType: 'Hand-Thrown Pot / Planter / Vase',
    suggestedCraftStyle: 'Jaipur Quartz Blue Pottery & Glaze',
    defaultMaterial: 'ceramic',
    defaultRoughness: 0.16,
    basePriceINR: 2800,
  },
];

const CATEGORY_TO_SHAPE: Record<CraftCategory, ThreeDShape> = {
  Pottery: 'vase',
  'Paintings & Drawings': 'canvas',
  'Wood & Brass': 'sculpture',
  Textiles: 'textile',
  Gifts: 'bowl',
  'Trash into Art': 'lamp',
};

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
  { keywords: ['wool', 'cotton', 'linen', 'fabric', 'textile', 'katran', 'canvas', 'jute', 'khadi', 'silk', 'woven', 'rug', 'carpet'], label: 'Handwoven Cotton & Natural Dye', materialType: 'wood', roughness: 0.82 },
  { keywords: ['wood', 'teak', 'rosewood', 'mango wood', 'bamboo', 'cane', 'lacquer', 'hardwood', 'walnut'], label: 'Seasoned Hardwood & Lacquer', materialType: 'wood', roughness: 0.44 },
  { keywords: ['brass', 'copper', 'bronze', 'metal', 'dhokra'], label: 'Lost-Wax Bell Metal Brass', materialType: 'brass', roughness: 0.24 },
  { keywords: ['glass', 'sea-glass', 'bottle', 'stained glass'], label: 'Reclaimed Sea-Glass & Copper', materialType: 'recycled_glass', roughness: 0.18 },
  { keywords: ['terracotta', 'earthen', 'raw clay'], label: 'Natural Terracotta Clay', materialType: 'terracotta', roughness: 0.72 },
  { keywords: ['ceramic', 'porcelain', 'quartz', 'glazed'], label: 'Quartz-Glazed Ceramic', materialType: 'ceramic', roughness: 0.16 },
];

export function computeCraftDimensions(
  shape: ThreeDShape,
  heightScale = 1,
  widthScale = 1,
): string {
  switch (shape) {
    case 'textile':
      return `${Math.round(150 * widthScale)} × ${Math.round(90 * heightScale)} cm Woven`;
    case 'canvas':
      return `${Math.round(45 * widthScale)} × ${Math.round(35 * heightScale)} cm Framed`;
    case 'sculpture':
      return `${Math.round(26 * heightScale)} × ${Math.round(16 * widthScale)} × ${Math.round(14 * widthScale)} cm`;
    case 'tote':
      return `${Math.round(36 * heightScale)} × ${Math.round(32 * widthScale)} × 12 cm`;
    case 'organizer':
      return `${Math.round(28 * widthScale)} × ${Math.round(16 * heightScale)} × 14 cm`;
    case 'lamp':
      return `${Math.round(28 * heightScale)} cm H × ${Math.round(18 * widthScale)} cm Ø`;
    case 'bowl':
      return `${Math.round(11 * heightScale)} cm H × ${Math.round(22 * widthScale)} cm Ø`;
    case 'plate':
      return `${Math.round(30 * widthScale)} cm Ø Wall Piece`;
    case 'vase':
      return `${Math.round(24 * heightScale)} cm H × ${Math.round(16 * widthScale)} cm Ø`;
    case 'concept':
    default:
      return `${Math.round(24 * heightScale)} × ${Math.round(20 * widthScale)} cm`;
  }
}

export function getMaterialLabel(materialType: ThreeDMaterial, shape: ThreeDShape): string {
  if (shape === 'textile') return 'Handwoven Cotton & Natural Dye';
  if (shape === 'tote') return 'Upcycled Ajrakh Cotton Textile';
  switch (materialType) {
    case 'ceramic':
      return 'Quartz-Glazed Ceramic';
    case 'brass':
      return 'Lost-Wax Bell Metal Brass';
    case 'recycled_glass':
      return 'Reclaimed Sea-Glass & Brass';
    case 'terracotta':
      return 'Natural Terracotta Clay';
    case 'wood':
    default:
      return 'Seasoned Hardwood & Lacquer';
  }
}

export function parseCraftConceptFromPrompt(
  prompt: string,
  options: ParseCraftConceptOptions = {},
): ParsedCraftConcept {
  const { product, currentConfig, overrideShape, selectedCategory } = options;
  const lower = prompt.toLowerCase();

  // 1. Match craft shape from explicit Form override or prompt keywords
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

  // Fallback to selectedCategory or product's native craft shape (never hardcoded pot!)
  const fallbackShape: ThreeDShape | undefined =
    overrideShape ??
    (selectedCategory ? CATEGORY_TO_SHAPE[selectedCategory] : undefined) ??
    product?.threeDConfig.shape;

  const fallbackEntry = fallbackShape
    ? SHAPE_MATCHERS.find((e) => e.shape === fallbackShape)
    : undefined;

  const resolvedEntry = matchedShapeEntry ?? fallbackEntry;
  const matchedSpecificShape = Boolean(matchedShapeEntry || overrideShape || selectedCategory || product);
  const shape: ThreeDShape = overrideShape ?? resolvedEntry?.shape ?? 'concept';

  const craftCategory: CraftCategory =
    selectedCategory ||
    matchedShapeEntry?.craftCategory ||
    product?.category ||
    resolvedEntry?.craftCategory ||
    'Gifts';

  const itemType = resolvedEntry ? resolvedEntry.itemType : 'Custom Craft Concept';
  const suggestedCraftStyle =
    matchedShapeEntry?.suggestedCraftStyle ??
    product?.subtitle ??
    resolvedEntry?.suggestedCraftStyle ??
    'Bespoke Direct-From-Artisan Craft';

  // 2. Match materials from prompt
  const matchedMaterials = MATERIAL_MATCHERS.filter((m) =>
    m.keywords.some((kw) => lower.includes(kw)),
  );
  const materialType: ThreeDMaterial =
    matchedMaterials[0]?.materialType ??
    matchedShapeEntry?.defaultMaterial ??
    currentConfig?.materialType ??
    product?.threeDConfig.materialType ??
    resolvedEntry?.defaultMaterial ??
    'wood';

  const finishRoughness =
    matchedMaterials[0]?.roughness ??
    matchedShapeEntry?.defaultRoughness ??
    currentConfig?.finishRoughness ??
    product?.threeDConfig.finishRoughness ??
    resolvedEntry?.defaultRoughness ??
    0.45;

  const materialLabel =
    matchedMaterials[0]?.label ?? getMaterialLabel(materialType, shape);
  const materialTags =
    matchedMaterials.length > 0
      ? matchedMaterials.map((m) => m.label)
      : [materialLabel];

  // 3. Match colors from prompt
  const detectedColors = COLOR_MATCHERS.filter((c) =>
    c.keywords.some((kw) => lower.includes(kw)),
  );
  const primaryHex =
    detectedColors.find((c) => c.role === 'primary')?.hex ??
    detectedColors[0]?.hex ??
    product?.threeDConfig.primaryHex ??
    '#F7F2E8';
  const secondaryHex =
    detectedColors.find((c) => c.role === 'secondary')?.hex ??
    detectedColors[1]?.hex ??
    product?.threeDConfig.secondaryHex ??
    '#8B5E3C';
  const accentHex =
    detectedColors.find((c) => c.role === 'accent')?.hex ??
    product?.threeDConfig.accentHex ??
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
    currentConfig?.patternMotif ?? product?.threeDConfig.patternMotif ?? 'floral';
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

  // 5. Compute dynamic dimensions, timeline & custom price estimate in INR
  const hScale = currentConfig?.heightScale ?? product?.threeDConfig.heightScale ?? 1;
  const wScale = currentConfig?.widthScale ?? product?.threeDConfig.widthScale ?? 1;
  const dimensionsText = computeCraftDimensions(shape, hScale, wScale);
  const scaleFactor = (hScale + wScale) / 2;

  const estimatedTimelineText = computeEstimatedTimeline(shape, scaleFactor);

  const CATEGORY_BASE_PRICE: Record<CraftCategory, number> = {
    'Wood & Brass': 3800,
    Textiles: 3450,
    'Paintings & Drawings': 3250,
    Pottery: 2800,
    'Trash into Art': 2900,
    Gifts: 2200,
  };

  const MATERIAL_BASE_PRICE: Record<ThreeDMaterial, number> = {
    brass: 3950,
    recycled_glass: 3150,
    ceramic: 2750,
    terracotta: 2350,
    wood: 2550,
  };

  const complexityKeywords = [
    'intricate',
    'hand-carved',
    'carved',
    'heirloom',
    'silk',
    'tussar',
    'gold',
    'brass',
    'mural',
    'large',
    'oversized',
  ];
  const complexityBonus = complexityKeywords.some((kw) => lower.includes(kw)) ? 350 : 0;

  const basePrice = matchedShapeEntry
    ? matchedShapeEntry.basePriceINR
    : product
      ? Math.round(product.priceINR * 1.12)
      : resolvedEntry?.basePriceINR ??
        (selectedCategory
          ? CATEGORY_BASE_PRICE[selectedCategory]
          : MATERIAL_BASE_PRICE[materialType]);

  const materialAdder =
    materialType === 'brass'
      ? 550
      : materialType === 'recycled_glass'
        ? 300
        : materialType === 'ceramic'
          ? 150
          : 0;

  const estimatedPriceINR =
    Math.round(
      ((basePrice + materialAdder + complexityBonus) * (0.78 + scaleFactor * 0.34)) / 50,
    ) * 50;

  return {
    matchedSpecificShape,
    craftCategory,
    itemType,
    suggestedCraftStyle,
    shape,
    materialType,
    materialLabel,
    dimensionsText,
    estimatedTimelineText,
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

export function computeEstimatedTimeline(
  shape: ThreeDShape,
  scaleFactor = 1,
): string {
  const isLarge = scaleFactor >= 1.15;
  switch (shape) {
    case 'sculpture':
      return isLarge ? '14–18 days lost-wax & carving' : '10–14 days lost-wax & carving';
    case 'textile':
      return isLarge ? '12–16 days natural dye & loom' : '9–12 days natural dye & loom';
    case 'canvas':
      return isLarge ? '10–14 days mineral brushwork' : '7–10 days mineral brushwork';
    case 'lamp':
      return isLarge ? '9–12 days kiln & wire assembly' : '6–9 days kiln & wire assembly';
    case 'vase':
      return isLarge ? '8–11 days throwing & kiln firing' : '5–8 days throwing & kiln firing';
    case 'tote':
      return '4–7 days block print & stitching';
    case 'organizer':
    case 'bowl':
    case 'plate':
      return isLarge ? '7–10 days lathe & lacquer' : '5–7 days lathe & lacquer';
    case 'concept':
    default:
      return isLarge ? '9–13 days bespoke studio work' : '7–10 days bespoke studio work';
  }
}

export function matchArtisanForConcept(
  artisans: Artisan[],
  concept: ParsedCraftConcept,
  prompt: string,
): { artisan: Artisan; matchReason: string } {
  const lower = prompt.toLowerCase();

  let bestArtisan = artisans[0];
  let bestScore = -1;

  for (const art of artisans) {
    let score = 0;

    // 1. Category specialty match
    if (art.specialties.includes(concept.craftCategory)) {
      score += 45;
    }

    // 2. Direct shape & material affinity
    if (concept.shape === 'sculpture') {
      if (art.id === 'art-bastar-dhokra' && concept.materialType !== 'wood') score += 60;
      else if (art.id === 'art-channapatna-wood' && concept.materialType === 'wood') score += 60;
      else if (art.id === 'art-bastar-dhokra') score += 45;
    } else if (concept.shape === 'textile') {
      if (art.id === 'art-kutch-ajrakh') score += 65;
    } else if (concept.shape === 'tote') {
      if (art.id === 'art-kutch-ajrakh') score += 58;
      else if (art.id === 'art-kochi-upcycle' && lower.includes('upcycl')) score += 50;
    } else if (concept.shape === 'lamp' || concept.materialType === 'recycled_glass') {
      if (art.id === 'art-kochi-upcycle') score += 65;
    } else if (concept.shape === 'canvas') {
      if (
        art.id === 'art-puri-pattachitra' &&
        (lower.includes('pattachitra') || lower.includes('scroll') || lower.includes('silk') || lower.includes('puri'))
      ) {
        score += 70;
      } else if (
        art.id === 'art-madhubani-mithila' &&
        (lower.includes('madhubani') || lower.includes('mithila') || lower.includes('lotus') || lower.includes('peacock'))
      ) {
        score += 70;
      } else if (art.id === 'art-madhubani-mithila' || art.id === 'art-puri-pattachitra') {
        score += 55;
      }
    } else if (concept.shape === 'vase' || concept.materialType === 'ceramic') {
      if (art.id === 'art-jaipur-pottery') score += 65;
    } else if (concept.shape === 'organizer' || concept.shape === 'bowl') {
      if (art.id === 'art-channapatna-wood') score += 62;
    } else if (concept.shape === 'plate') {
      if (art.id === 'art-bastar-dhokra') score += 55;
      else if (art.id === 'art-kochi-upcycle') score += 45;
    }

    // 3. Keyword overlap with craftTradition, workshopName, bio
    const profileText = `${art.craftTradition} ${art.workshopName} ${art.bio} ${art.city}`.toLowerCase();
    const tokens = lower
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 4);
    for (const token of tokens) {
      if (profileText.includes(token)) {
        score += 12;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestArtisan = art;
    }
  }

  const matchReason = `Matched for ${concept.craftCategory} · ${bestArtisan.craftTradition}`;
  return { artisan: bestArtisan, matchReason };
}

