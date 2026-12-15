import type { TFunction } from 'i18next';
import { computeDesignConfigKey } from './designConfigKey';
import { normalizeMultilingualCraftQuery } from './multilingualQueryNormalizer';
import type {
  Artisan,
  CraftCategory,
  Product,
  SavedCustomDesign,
  StudioCraftId,
  StudioSizeId,
  SurfaceFinishType,
  ThreeDMotif,
} from '../types/craftmitra';

export interface ParsedCraftQuery {
  rawQuery: string;
  normalizedQuery?: string;
  maxPrice: number | null;
  minPrice: number | null;
  requiresCustomizable: boolean;
  requiresUpcycled: boolean;
  wantsGift: boolean;
  detectedCategories: CraftCategory[];
  detectedCitiesOrRegions: string[];
  keywords: string[];
  criteriaLabels: string[];
}

export interface ProductSearchEvaluation {
  exactMatches: Product[];
  fallbackMatches: Product[];
  isZeroMatchFallback: boolean;
  matchTagsByProductId: Record<string, string>;
  parsed: ParsedCraftQuery;
}

const STOP_WORDS = new Set([
  'show',
  'me',
  'find',
  'search',
  'for',
  'a',
  'an',
  'the',
  'with',
  'without',
  'and',
  'or',
  'in',
  'on',
  'at',
  'of',
  'to',
  'from',
  'by',
  'under',
  'below',
  'above',
  'over',
  'less',
  'more',
  'than',
  'within',
  'upto',
  'up',
  'between',
  'max',
  'maximum',
  'min',
  'minimum',
  'rs',
  'inr',
  'rupee',
  'rupees',
  'price',
  'priced',
  'cost',
  'around',
  'something',
  'anything',
  'some',
  'any',
  'please',
  'want',
  'need',
  'looking',
  'look',
  'buy',
  'get',
  'craft',
  'crafts',
  'handicraft',
  'handicrafts',
  'handmade',
  'handcrafted',
  'artisan',
  'artisans',
  'indian',
  'india',
  'made',
  'piece',
  'pieces',
  'item',
  'items',
  'product',
  'products',
  'style',
  'styled',
  'good',
  'best',
  'nice',
  'unique',
  'authentic',
  'traditional',
  'gift',
  'gifts',
  'present',
  'presents',
  'friend',
  'friends',
  'home',
  'decor',
  'decoration',
]);

interface ConceptGroup {
  label: string;
  triggers: string[];
  matchTokens: string[];
  category?: CraftCategory;
  isUpcycled?: boolean;
  isCustomizable?: boolean;
}

const CONCEPT_GROUPS: ConceptGroup[] = [
  {
    label: 'Pottery',
    triggers: ['pottery', 'pot', 'pots', 'urn', 'urns', 'vase', 'vases', 'ceramic', 'ceramics', 'quartz'],
    matchTokens: ['pottery', 'pot', 'urn', 'vase', 'ceramic', 'quartz', 'pitcher'],
    category: 'Pottery',
  },
  {
    label: 'Brass',
    triggers: ['brass', 'bell metal', 'dhokra', 'bronze'],
    matchTokens: ['brass', 'bell metal', 'dhokra', 'foundry'],
    category: 'Wood & Brass',
  },
  {
    label: 'Wood',
    triggers: ['wood', 'wooden', 'teak', 'rosewood', 'ivory-wood', 'lacquer', 'lacquerware', 'lathe', 'carved'],
    matchTokens: ['wood', 'wooden', 'teak', 'ivory', 'lacquer', 'lac', 'shellac', 'lathe', 'driftwood'],
    category: 'Wood & Brass',
  },
  {
    label: 'Copper',
    triggers: ['copper'],
    matchTokens: ['copper'],
  },
  {
    label: 'Terracotta',
    triggers: ['terracotta', 'clay', 'earthen', 'earthenware'],
    matchTokens: ['terracotta', 'clay', 'pottery'],
  },
  {
    label: 'Textiles',
    triggers: ['textile', 'textiles', 'rug', 'rugs', 'stole', 'stoles', 'shawl', 'scarf', 'fabric', 'cotton', 'silk', 'tussar', 'handloom', 'weave', 'woven', 'ajrakh', 'block print', 'kantha', 'ikat'],
    matchTokens: ['textiles', 'textile', 'stole', 'shawl', 'rug', 'ajrakh', 'kantha', 'ikat', 'katran', 'handloom', 'fabric'],
    category: 'Textiles',
  },
  {
    label: 'Paintings',
    triggers: ['painting', 'paintings', 'drawing', 'drawings', 'scroll', 'scrolls', 'canvas', 'pattachitra', 'madhubani', 'mithila', 'kohbar', 'wall art', 'portrait'],
    matchTokens: ['paintings', 'painting', 'drawing', 'scroll', 'pattachitra', 'madhubani', 'mithila', 'kohbar', 'canvas', 'tussar'],
    category: 'Paintings & Drawings',
  },
  {
    label: 'Trash into Art',
    triggers: ['trash into art', 'trash-to-art', 'trash', 'upcycled', 'upcycle', 'recycled', 'recycle', 'reclaimed', 'salvaged', 'waste', 'circular', 'zero-waste', 'katran', 'sea-glass', 'seaglass'],
    matchTokens: ['upcycled', 'reclaimed', 'recycled', 'salvaged', 'waste', 'katran', 'sea-glass', 'scrap', 'trash'],
    category: 'Trash into Art',
    isUpcycled: true,
  },
  {
    label: 'Customizable',
    triggers: ['customizable', 'customisable', 'custom', 'bespoke', 'personalized', 'personalize', 'monogram'],
    matchTokens: ['customizable'],
    isCustomizable: true,
  },
  {
    label: 'Lamp',
    triggers: ['lamp', 'lamps', 'luminaire', 'luminaires', 'lantern', 'lighting', 'light', 'pendant', 'chandelier'],
    matchTokens: ['lamp', 'luminaire', 'pendant', 'lighting', 'lantern'],
  },
  {
    label: 'Bag / Tote',
    triggers: ['bag', 'bags', 'tote', 'totes', 'carryall', 'pouch'],
    matchTokens: ['bag', 'tote', 'carryall'],
  },
  {
    label: 'Bowl',
    triggers: ['bowl', 'bowls', 'serving'],
    matchTokens: ['bowl', 'bowls', 'serving'],
  },
  {
    label: 'Sculpture',
    triggers: ['sculpture', 'sculptures', 'statue', 'statues', 'figurine', 'bull', 'nandi', 'idol'],
    matchTokens: ['sculpture', 'nandi', 'bull', 'tribal', 'cast'],
  },
  {
    label: 'Wall Medallion',
    triggers: ['medallion', 'plate', 'plaque', 'wall hanging', 'wall'],
    matchTokens: ['medallion', 'wall', 'plate'],
  },
  {
    label: 'Cobalt / Blue',
    triggers: ['cobalt', 'blue', 'turquoise', 'aqua'],
    matchTokens: ['cobalt', 'blue', 'turquoise', 'indigo', 'sea-glass'],
  },
  {
    label: 'Indigo',
    triggers: ['indigo', 'navy'],
    matchTokens: ['indigo', 'blue', 'ajrakh'],
  },
  {
    label: 'Saffron / Gold',
    triggers: ['saffron', 'gold', 'golden', 'turmeric', 'yellow', 'ochre', 'amber'],
    matchTokens: ['saffron', 'turmeric', 'gold', 'brass', 'amber'],
  },
  {
    label: 'Crimson / Red',
    triggers: ['crimson', 'red', 'vermilion', 'sindoor', 'maroon', 'terracotta'],
    matchTokens: ['crimson', 'vermilion', 'madder', 'terracotta', 'red'],
  },
  {
    label: 'Floral / Lotus',
    triggers: ['floral', 'flower', 'lotus', 'botanical', 'vine', 'forest', 'nature', 'peacock', 'bird'],
    matchTokens: ['floral', 'lotus', 'forest', 'peacock', 'grove', 'birds'],
  },
  {
    label: 'Geometric / Star',
    triggers: ['geometric', 'star', 'starlight', 'sunburst', 'tribal', 'tribal art'],
    matchTokens: ['geometric', 'star', 'starlight', 'sunburst', 'tribal', 'gond', 'kachni'],
  },
];

const HEX_COLOR_TAGS: Array<{ hex: string; tags: string[] }> = [
  { hex: '#1e3a5f', tags: ['cobalt', 'indigo', 'blue'] },
  { hex: '#1d3557', tags: ['indigo', 'blue', 'navy'] },
  { hex: '#2f8f9d', tags: ['turquoise', 'blue', 'aqua', 'teal'] },
  { hex: '#b68932', tags: ['gold', 'golden', 'amber', 'antique'] },
  { hex: '#e0b85b', tags: ['gold', 'yellow', 'amber'] },
  { hex: '#c67d24', tags: ['saffron', 'amber', 'gold', 'turmeric'] },
  { hex: '#a63a2b', tags: ['crimson', 'red', 'vermilion'] },
  { hex: '#9e3b2e', tags: ['crimson', 'madder', 'red'] },
  { hex: '#a44a3f', tags: ['rust', 'crimson', 'red'] },
  { hex: '#c85a32', tags: ['saffron', 'vermilion', 'red'] },
  { hex: '#b87333', tags: ['amber', 'ochre', 'rust'] },
  { hex: '#b8860b', tags: ['gold', 'turmeric', 'ochre'] },
  { hex: '#e9c46a', tags: ['gold', 'amber', 'yellow'] },
  { hex: '#f7f5ee', tags: ['ivory', 'white', 'cream'] },
  { hex: '#faf3e3', tags: ['ivory', 'cream', 'white'] },
];

const KNOWN_HUB_LABELS: Record<string, string> = {
  jaipur: 'Jaipur',
  sanganer: 'Sanganer',
  rajasthan: 'Rajasthan',
  kondagaon: 'Kondagaon',
  bastar: 'Bastar',
  chhattisgarh: 'Chhattisgarh',
  bhuj: 'Bhuj',
  kutch: 'Kutch',
  ajrakhpur: 'Ajrakhpur',
  gujarat: 'Gujarat',
  channapatna: 'Channapatna',
  ramanagara: 'Ramanagara',
  karnataka: 'Karnataka',
  puri: 'Puri',
  raghurajpur: 'Raghurajpur',
  odisha: 'Odisha',
  kochi: 'Kochi',
  kerala: 'Kerala',
  madhubani: 'Madhubani',
  mithila: 'Mithila',
  ranti: 'Ranti',
  bihar: 'Bihar',
};

function parseAmountToken(rawNumber: string, suffix?: string): number {
  const numeric = parseFloat(rawNumber.replace(/,/g, ''));
  if (!Number.isFinite(numeric)) return 0;
  if (suffix && suffix.toLowerCase() === 'k') {
    return Math.round(numeric * 1000);
  }
  return Math.round(numeric);
}

function singularizeWord(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.endsWith('es') && !word.endsWith('ses')) return word.slice(0, -1);
  if (word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

function formatINRCompact(val: number): string {
  return `₹${val.toLocaleString('en-IN')}`;
}

export function parseNaturalCraftQuery(
  rawQuery: string,
  artisans: Artisan[],
): ParsedCraftQuery {
  const trimmed = rawQuery.trim();
  const normalizedQuery = normalizeMultilingualCraftQuery(trimmed);
  let working = normalizedQuery.toLowerCase();

  let maxPrice: number | null = null;
  let minPrice: number | null = null;

  // 1. Parse range expressions ("between 1500 and 3500", "1500 to 3500", "1500 - 3500")
  working = working.replace(
    /\b(?:between\s+)?(?:rs\.?|inr|₹)?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k)?\s*(?:and|to|-|–)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k)?\b/gi,
    (_m, n1: string, k1: string, n2: string, k2: string) => {
      const low = parseAmountToken(n1, k1);
      const high = parseAmountToken(n2, k2);
      if (low > 0 && high >= low) {
        minPrice = minPrice === null ? low : Math.max(minPrice, low);
        maxPrice = maxPrice === null ? high : Math.min(maxPrice, high);
      }
      return ' ';
    },
  );

  // 2. Parse max price expressions ("under 1500", "below ₹2000", "less than 3000", "upto 2k")
  working = working.replace(
    /\b(?:under|below|less\s+than|within|up\s*to|upto|max(?:imum)?|cheaper\s+than|budget(?:\s+of)?)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k)?\s*(?:rs\.?|inr|\/-)?/gi,
    (_m, num: string, k: string) => {
      const val = parseAmountToken(num, k);
      if (val > 0) {
        maxPrice = maxPrice === null ? val : Math.min(maxPrice, val);
      }
      return ' ';
    },
  );

  working = working.replace(
    /(?:<=|<)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k)?/gi,
    (_m, num: string, k: string) => {
      const val = parseAmountToken(num, k);
      if (val > 0) {
        maxPrice = maxPrice === null ? val : Math.min(maxPrice, val);
      }
      return ' ';
    },
  );

  // 3. Parse min price expressions ("above 2000", "over ₹3000", "more than 2500")
  working = working.replace(
    /\b(?:above|over|more\s+than|min(?:imum)?|at\s+least|starting\s+(?:at|from))\s*(?:rs\.?|inr|₹)?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k)?\s*(?:rs\.?|inr|\/-)?/gi,
    (_m, num: string, k: string) => {
      const val = parseAmountToken(num, k);
      if (val > 0) {
        minPrice = minPrice === null ? val : Math.max(minPrice, val);
      }
      return ' ';
    },
  );

  working = working.replace(
    /(?:>=|>)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k)?/gi,
    (_m, num: string, k: string) => {
      const val = parseAmountToken(num, k);
      if (val > 0) {
        minPrice = minPrice === null ? val : Math.max(minPrice, val);
      }
      return ' ';
    },
  );

  // 4. Detect gift intent before stripping filler words
  const wantsGift = /\b(gifts?|presents?|hamper|souvenir)\b/i.test(normalizedQuery);

  // 5. Detect attributes & concept groups on the remaining query
  const lowerClean = working.replace(/[₹,?!.;:()]/g, ' ').replace(/\s+/g, ' ').trim();
  const rawTokens = lowerClean
    .split(/\s+/)
    .map((t) => t.replace(/^[-']+|[-']+$/g, ''))
    .filter(Boolean);

  const keywords: string[] = [];
  for (const token of rawTokens) {
    if (STOP_WORDS.has(token)) continue;
    if (/^\d+$/.test(token)) continue;
    if (!keywords.includes(token)) {
      keywords.push(token);
    }
  }

  const requiresCustomizable = /\b(customizable|customisable|custom|bespoke|personalized|personalize|monogram)\b/i.test(
    normalizedQuery,
  );
  const requiresUpcycled = /\b(trash\s+into\s+art|trash-to-art|upcycled|upcycle|reclaimed|recycled|recycle|salvaged|waste|circular|zero-waste|zero\s+waste)\b/i.test(
    normalizedQuery,
  );

  const detectedCategories: CraftCategory[] = [];
  for (const group of CONCEPT_GROUPS) {
    if (!group.category) continue;
    const hit = group.triggers.some((trig) =>
      trig.includes(' ')
        ? lowerClean.includes(trig)
        : rawTokens.some((tok) => tok === trig || singularizeWord(tok) === singularizeWord(trig)),
    );
    if (hit && !detectedCategories.includes(group.category)) {
      detectedCategories.push(group.category);
    }
  }

  // Detect cities, states, or artisan names
  const detectedCitiesOrRegions: string[] = [];
  for (const [hubKey, hubLabel] of Object.entries(KNOWN_HUB_LABELS)) {
    if (
      rawTokens.includes(hubKey) ||
      lowerClean.includes(hubKey)
    ) {
      if (!detectedCitiesOrRegions.includes(hubLabel)) {
        detectedCitiesOrRegions.push(hubLabel);
      }
    }
  }
  for (const artisan of artisans) {
    const cityLower = artisan.city.toLowerCase();
    const stateLower = artisan.state.toLowerCase();
    const nameTokens = artisan.name.toLowerCase().split(/\s+/);
    if (rawTokens.includes(cityLower) && !detectedCitiesOrRegions.includes(artisan.city)) {
      detectedCitiesOrRegions.push(artisan.city);
    }
    if (rawTokens.includes(stateLower) && !detectedCitiesOrRegions.includes(artisan.state)) {
      detectedCitiesOrRegions.push(artisan.state);
    }
    for (const nt of nameTokens) {
      if (nt.length > 2 && rawTokens.includes(nt) && !detectedCitiesOrRegions.includes(artisan.name)) {
        detectedCitiesOrRegions.push(artisan.name);
      }
    }
  }

  // Build readable criteria labels for banner
  const criteriaLabels: string[] = [];
  for (const group of CONCEPT_GROUPS) {
    const matched = group.triggers.some((trig) =>
      trig.includes(' ')
        ? lowerClean.includes(trig)
        : rawTokens.some((tok) => tok === trig || singularizeWord(tok) === singularizeWord(trig)),
    );
    if (matched && !criteriaLabels.includes(group.label)) {
      criteriaLabels.push(group.label);
    }
  }
  for (const loc of detectedCitiesOrRegions) {
    if (!criteriaLabels.includes(loc)) criteriaLabels.push(loc);
  }
  if (wantsGift && !criteriaLabels.includes('Gift')) {
    criteriaLabels.push('Gift');
  }
  if (maxPrice !== null) {
    criteriaLabels.push(`Under ${formatINRCompact(maxPrice)}`);
  }
  if (minPrice !== null) {
    criteriaLabels.push(`Over ${formatINRCompact(minPrice)}`);
  }

  return {
    rawQuery: trimmed,
    normalizedQuery,
    maxPrice,
    minPrice,
    requiresCustomizable,
    requiresUpcycled,
    wantsGift,
    detectedCategories,
    detectedCitiesOrRegions,
    keywords,
    criteriaLabels,
  };
}

interface IndexedProduct {
  product: Product;
  artisan?: Artisan;
  titleLower: string;
  subtitleLower: string;
  categoryLower: string;
  materialsLower: string;
  techniquesLower: string;
  originLower: string;
  artisanLower: string;
  descriptionLower: string;
  tagsLower: string;
  fullText: string;
}

function buildProductSearchIndex(product: Product, artisans: Artisan[]): IndexedProduct {
  const artisan = artisans.find((a) => a.id === product.artisanId);

  const colorTags: string[] = [];
  for (const hex of [
    product.threeDConfig.primaryHex,
    product.threeDConfig.secondaryHex,
    product.threeDConfig.accentHex,
  ]) {
    const found = HEX_COLOR_TAGS.find((entry) => entry.hex === hex.toLowerCase());
    if (found) colorTags.push(...found.tags);
  }

  const shapeTags: Record<string, string[]> = {
    vase: ['vase', 'pot', 'urn', 'vessel', 'pottery'],
    lamp: ['lamp', 'luminaire', 'lantern', 'lighting', 'light', 'pendant'],
    textile: ['textile', 'rug', 'stole', 'shawl', 'fabric', 'weave', 'woven'],
    tote: ['tote', 'bag', 'carryall', 'pouch'],
    bowl: ['bowl', 'serving'],
    sculpture: ['sculpture', 'statue', 'figurine'],
    plate: ['plate', 'medallion', 'wall', 'plaque'],
    canvas: ['canvas', 'painting', 'drawing', 'scroll', 'wall art'],
  };

  const shape = product.threeDConfig.shape;
  const includeThreeDMaterial =
    shape !== 'textile' && shape !== 'tote' && shape !== 'canvas';

  const extraTags = [
    ...(shapeTags[shape] ?? []),
    includeThreeDMaterial ? product.threeDConfig.materialType.replace('_', ' ') : '',
    product.threeDConfig.patternMotif,
    ...colorTags,
    product.customizable ? 'customizable custom bespoke personalized' : '',
    product.isTrashToArt || product.category === 'Trash into Art'
      ? 'trash into art upcycled recycled reclaimed circular waste'
      : '',
    product.category === 'Gifts' ? 'gift hamper present' : '',
  ]
    .join(' ')
    .toLowerCase();

  const titleLower = product.title.toLowerCase();
  const subtitleLower = product.subtitle.toLowerCase();
  const categoryLower = product.category.toLowerCase();
  const materialsLower = product.craftDna.materials.join(' ').toLowerCase();
  const techniquesLower = product.craftDna.techniques
    .join(' ')
    .toLowerCase()
    .replace(/\bwood[-\s]+kiln\b/g, 'kiln');
  const originLower = product.craftDna.origin.toLowerCase();
  const artisanLower = artisan
    ? `${artisan.name} ${artisan.city} ${artisan.state}`.toLowerCase()
    : '';
  const descriptionLower = `${product.description} ${product.craftDna.sustainabilityNote}`
    .toLowerCase()
    .replace(/\bwood[-\s]+kiln\b/g, 'kiln');

  const fullText = `${titleLower} ${subtitleLower} ${categoryLower} ${materialsLower} ${techniquesLower} ${originLower} ${artisanLower} ${descriptionLower} ${extraTags}`;

  return {
    product,
    artisan,
    titleLower,
    subtitleLower,
    categoryLower,
    materialsLower,
    techniquesLower,
    originLower,
    artisanLower,
    descriptionLower,
    tagsLower: extraTags,
    fullText,
  };
}

function containsToken(haystack: string, token: string): boolean {
  if (!token) return false;
  const normalized = token.trim().toLowerCase();
  if (!normalized) return false;
  if (normalized.includes(' ')) {
    return haystack.includes(normalized);
  }
  const stem = singularizeWord(normalized);
  const words = haystack.split(/[^a-z0-9]+/).filter(Boolean);
  return words.some((w) => {
    if (w === normalized || w === stem) return true;
    const wStem = singularizeWord(w);
    if (wStem === stem || wStem === normalized) return true;
    if (stem.length >= 4 && w.startsWith(stem)) {
      const rest = w.slice(stem.length);
      return /^(s|es|ed|d|ing|er|ers|ly)$/.test(rest);
    }
    return false;
  });
}

function titleCaseLabel(s: string): string {
  return s
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

export function evaluateNaturalCraftSearch(
  rawQuery: string,
  products: Product[],
  artisans: Artisan[],
): ProductSearchEvaluation {
  const parsed = parseNaturalCraftQuery(rawQuery, artisans);

  if (!parsed.rawQuery) {
    return {
      exactMatches: products,
      fallbackMatches: [],
      isZeroMatchFallback: false,
      matchTagsByProductId: {},
      parsed,
    };
  }

  const indexed = products.map((p) => buildProductSearchIndex(p, artisans));

  // Identify active concept groups from query
  const lowerQuery = (parsed.normalizedQuery || parsed.rawQuery).toLowerCase();
  const activeConcepts = CONCEPT_GROUPS.filter((group) =>
    group.triggers.some((trig) =>
      trig.includes(' ')
        ? lowerQuery.includes(trig)
        : parsed.keywords.some(
            (kw) => kw === trig || singularizeWord(kw) === singularizeWord(trig),
          ),
    ),
  );

  // Identify leftover raw tokens not already covered by a concept group or city/region
  const coveredTriggers = new Set<string>();
  for (const cg of activeConcepts) {
    for (const trig of cg.triggers) {
      coveredTriggers.add(singularizeWord(trig));
    }
  }
  const uncoveredKeywords = parsed.keywords.filter((kw) => {
    const stem = singularizeWord(kw);
    if (coveredTriggers.has(kw) || coveredTriggers.has(stem)) return false;
    if (
      parsed.detectedCitiesOrRegions.some(
        (loc) => loc.toLowerCase().includes(kw) || kw.includes(loc.toLowerCase()),
      )
    ) {
      return false;
    }
    return true;
  });

  // Total distinct query facets (concept groups + cities + leftover keywords)
  const totalContentFacets =
    activeConcepts.length +
    parsed.detectedCitiesOrRegions.length +
    uncoveredKeywords.length;

  interface ScoredCandidate {
    product: Product;
    score: number;
    matchedLabels: string[];
    matchedFacetCount: number;
    priceOk: boolean;
    attributeOk: boolean;
    cityOk: boolean;
  }

  const candidates: ScoredCandidate[] = indexed.map((entry) => {
    let score = 0;
    const matchedLabels: string[] = [];
    let matchedFacetCount = 0;

    const { product } = entry;

    const addLabel = (lbl: string) => {
      if (!matchedLabels.includes(lbl)) {
        matchedLabels.push(lbl);
      }
    };

    // Price check
    const underOk = parsed.maxPrice === null || product.priceINR <= parsed.maxPrice;
    const overOk = parsed.minPrice === null || product.priceINR >= parsed.minPrice;
    const priceOk = underOk && overOk;

    if (parsed.maxPrice !== null && underOk) {
      score += 18;
      addLabel(`Under ${formatINRCompact(parsed.maxPrice)}`);
    }
    if (parsed.minPrice !== null && overOk) {
      score += 14;
      addLabel(`Over ${formatINRCompact(parsed.minPrice)}`);
    }

    // Attribute check
    const customOk = !parsed.requiresCustomizable || product.customizable;
    const upcycledOk =
      !parsed.requiresUpcycled ||
      product.isTrashToArt ||
      product.category === 'Trash into Art';
    const attributeOk = customOk && upcycledOk;

    // Concept groups scoring
    for (const cg of activeConcepts) {
      let groupMatched = false;
      let groupScore = 0;

      if (cg.category && product.category === cg.category) {
        groupMatched = true;
        groupScore += 30;
      }
      if (cg.isUpcycled && (product.isTrashToArt || product.category === 'Trash into Art')) {
        groupMatched = true;
        groupScore += 32;
      }
      if (cg.isCustomizable && product.customizable) {
        groupMatched = true;
        groupScore += 28;
      }

      for (const tok of cg.matchTokens) {
        if (containsToken(entry.titleLower, tok)) {
          groupMatched = true;
          groupScore += 32;
          break;
        }
        if (containsToken(entry.materialsLower, tok)) {
          groupMatched = true;
          groupScore += 24;
          break;
        }
        if (containsToken(entry.subtitleLower, tok) || containsToken(entry.tagsLower, tok)) {
          groupMatched = true;
          groupScore += 20;
          break;
        }
        if (
          containsToken(entry.descriptionLower, tok) ||
          containsToken(entry.techniquesLower, tok) ||
          containsToken(entry.artisanLower, tok)
        ) {
          groupMatched = true;
          groupScore += 15;
          break;
        }
      }

      if (groupMatched) {
        score += groupScore;
        matchedFacetCount += 1;
        addLabel(cg.label);
      }
    }

    // City / region / artisan matching
    let matchedCities = 0;
    for (const loc of parsed.detectedCitiesOrRegions) {
      const locLower = loc.toLowerCase();
      if (
        entry.originLower.includes(locLower) ||
        entry.artisanLower.includes(locLower) ||
        entry.titleLower.includes(locLower)
      ) {
        matchedCities += 1;
        matchedFacetCount += 1;
        score += 34;
        addLabel(loc);
      }
    }
    const cityOk =
      parsed.detectedCitiesOrRegions.length === 0 || matchedCities > 0;

    // Uncovered direct keyword matching
    for (const kw of uncoveredKeywords) {
      let kwHit = false;
      if (containsToken(entry.titleLower, kw)) {
        kwHit = true;
        score += 35;
      } else if (containsToken(entry.subtitleLower, kw)) {
        kwHit = true;
        score += 24;
      } else if (containsToken(entry.materialsLower, kw)) {
        kwHit = true;
        score += 22;
      } else if (containsToken(entry.artisanLower, kw) || containsToken(entry.originLower, kw)) {
        kwHit = true;
        score += 22;
      } else if (
        containsToken(entry.descriptionLower, kw) ||
        containsToken(entry.techniquesLower, kw) ||
        containsToken(entry.tagsLower, kw)
      ) {
        kwHit = true;
        score += 14;
      }
      if (kwHit) {
        matchedFacetCount += 1;
        addLabel(titleCaseLabel(kw));
      }
    }

    // Soft gift boost (never acts as hard exclusion when combined with other terms)
    if (parsed.wantsGift) {
      if (product.category === 'Gifts' || entry.fullText.includes('gift')) {
        score += 22;
        addLabel('Gift');
      } else if (totalContentFacets === 0 && product.priceINR <= 3500) {
        score += 10;
        addLabel('Giftable');
      }
    }

    return {
      product,
      score,
      matchedLabels,
      matchedFacetCount,
      priceOk,
      attributeOk,
      cityOk,
    };
  });

  // Exact matches: satisfy price, attributes, city (if specified), and meaningful content facets
  const exactCandidates = candidates
    .filter((c) => {
      if (!c.priceOk || !c.attributeOk || !c.cityOk) return false;
      if (totalContentFacets === 0) {
        // Pure price query ("under 2000") or pure gift query ("gift")
        if (parsed.wantsGift && parsed.maxPrice === null && parsed.minPrice === null) {
          return c.matchedLabels.includes('Gift') || c.matchedLabels.includes('Giftable');
        }
        return true;
      }
      if (totalContentFacets === 1) {
        return c.matchedFacetCount >= 1;
      }
      // For multi-concept queries (e.g. "cobalt pottery", "brass lamp", "madhubani lotus"),
      // require matching at least 2 facets if >=2 concepts exist, OR matching all concepts if <= 2.
      // Exception: if someone writes descriptive adjectives alongside a strong match, allow >= Math.min(2, totalContentFacets).
      const requiredFacets = Math.min(2, totalContentFacets);
      return c.matchedFacetCount >= requiredFacets;
    })
    .sort((a, b) => {
      if (b.matchedFacetCount !== a.matchedFacetCount) {
        return b.matchedFacetCount - a.matchedFacetCount;
      }
      if (b.score !== a.score) return b.score - a.score;
      return a.product.priceINR - b.product.priceINR;
    });

  const matchTagsByProductId: Record<string, string> = {};

  if (exactCandidates.length > 0) {
    for (const c of exactCandidates) {
      // Put content labels before price labels for clean reading ("Brass • Under ₹2,500")
      const contentLabels = c.matchedLabels.filter(
        (l) => !l.startsWith('Under ') && !l.startsWith('Over '),
      );
      const priceLabels = c.matchedLabels.filter(
        (l) => l.startsWith('Under ') || l.startsWith('Over '),
      );
      const ordered = [...contentLabels, ...priceLabels].slice(0, 3);
      if (ordered.length > 0) {
        matchTagsByProductId[c.product.id] = `Matches: ${ordered.join(' • ')}`;
      }
    }

    return {
      exactMatches: exactCandidates.map((c) => c.product),
      fallbackMatches: [],
      isZeroMatchFallback: false,
      matchTagsByProductId,
      parsed,
    };
  }

  // Zero-Match Fallback: rank closest related crafts so the user never hits an empty dead-end
  const fallbackRanked = [...candidates]
    .sort((a, b) => {
      // Prioritize items that matched at least one content facet, then closeness to maxPrice
      if (b.matchedFacetCount !== a.matchedFacetCount) {
        return b.matchedFacetCount - a.matchedFacetCount;
      }
      if (b.score !== a.score) return b.score - a.score;
      if (parsed.maxPrice !== null) {
        const diffA = Math.abs(a.product.priceINR - parsed.maxPrice);
        const diffB = Math.abs(b.product.priceINR - parsed.maxPrice);
        if (diffA !== diffB) return diffA - diffB;
      }
      return a.product.priceINR - b.product.priceINR;
    })
    .slice(0, 6);

  for (const c of fallbackRanked) {
    const contentLabels = c.matchedLabels.filter(
      (l) => !l.startsWith('Under ') && !l.startsWith('Over '),
    );
    if (contentLabels.length > 0) {
      matchTagsByProductId[c.product.id] = `Related: ${contentLabels.slice(0, 2).join(' • ')}`;
    } else if (parsed.maxPrice !== null) {
      matchTagsByProductId[c.product.id] = `Closest Price: ${formatINRCompact(c.product.priceINR)}`;
    } else {
      matchTagsByProductId[c.product.id] = `Suggested: ${c.product.category}`;
    }
  }

  return {
    exactMatches: [],
    fallbackMatches: fallbackRanked.map((c) => c.product),
    isZeroMatchFallback: true,
    matchTagsByProductId,
    parsed,
  };
}

export function buildStudioDesignFromSearchQuery(rawQuery: string): SavedCustomDesign {
  const q = rawQuery.trim();
  const lower = normalizeMultilingualCraftQuery(q).toLowerCase();

  let craftType: StudioCraftId = 'vase';
  let craftLabel = 'Pot / Vase';
  let category: CraftCategory = 'Pottery';
  let customDimensions = '26 cm H × 17 cm Ø';

  if (/\b(lamp|luminaire|lantern|light|lighting|pendant|chandelier)\b/.test(lower)) {
    craftType = 'lamp';
    craftLabel = 'Table Lamp';
    category = 'Trash into Art';
    customDimensions = '36 cm H × 22 cm Ø';
  } else if (/\b(rug|textile|stole|shawl|carpet|tapestry|weave|woven|ajrakh)\b/.test(lower)) {
    craftType = 'textile';
    craftLabel = 'Woven Rug';
    category = 'Textiles';
    customDimensions = '165 × 105 cm Handwoven';
  } else if (/\b(bag|tote|carryall|pouch)\b/.test(lower)) {
    craftType = 'tote';
    craftLabel = 'Artisan Tote Bag';
    category = 'Trash into Art';
    customDimensions = '38 × 33 × 12 cm';
  } else if (/\b(brass|sculpture|statue|idol|bull|nandi|dhokra|wood|wooden|carved|medallion)\b/.test(lower)) {
    craftType = 'sculpture';
    craftLabel = 'Brass / Wood Sculpture';
    category = 'Wood & Brass';
    customDimensions = '26 cm H × 18 cm W';
  }

  let finish: SurfaceFinishType = 'glazed_ceramic';
  let finishLabel = 'Glazed Ceramic';
  if (/\b(brass|copper|metal|bronze|dhokra|gold)\b/.test(lower)) {
    finish = 'hammered_brass';
    finishLabel = 'Hammered Brass';
  } else if (/\b(wood|wooden|rosewood|teak|lacquer|channapatna)\b/.test(lower)) {
    finish = 'polished_rosewood';
    finishLabel = 'Polished Rosewood';
  } else if (/\b(clay|terracotta|earthen|matte)\b/.test(lower)) {
    finish = 'matte_clay';
    finishLabel = 'Matte Clay';
  } else if (/\b(cotton|handloom|linen|jute|rug|tote|bag|stole|textile|velvet|silk)\b/.test(lower) || craftType === 'textile' || craftType === 'tote') {
    finish = 'raw_handloom';
    finishLabel = 'Raw Handloom Weave';
  }

  let primaryColor = '#C85A32';
  let accentColor = '#B8860B';
  if (/\b(indigo|navy)\b/.test(lower)) {
    primaryColor = '#264653';
    accentColor = '#FAF6F0';
  } else if (/\b(cobalt|turquoise|blue|aqua)\b/.test(lower)) {
    primaryColor = '#219EBC';
    accentColor = '#264653';
  } else if (/\b(crimson|red|vermilion|sindoor|maroon)\b/.test(lower)) {
    primaryColor = '#9E2A2B';
    accentColor = '#B8860B';
  } else if (/\b(emerald|green|peacock|teal)\b/.test(lower)) {
    primaryColor = '#2A6F68';
    accentColor = '#D4A017';
  } else if (/\b(gold|golden|brass|mustard|saffron|yellow)\b/.test(lower)) {
    primaryColor = '#B8860B';
    accentColor = '#9E2A2B';
  } else if (/\b(copper|bronze)\b/.test(lower)) {
    primaryColor = '#B87333';
    accentColor = '#FAF6F0';
  } else if (/\b(plum|purple|violet)\b/.test(lower)) {
    primaryColor = '#5E2D4F';
    accentColor = '#D4A017';
  } else if (/\b(ivory|white|cream)\b/.test(lower)) {
    primaryColor = '#FAF6F0';
    accentColor = '#264653';
  } else if (/\b(black|charcoal|slate)\b/.test(lower)) {
    primaryColor = '#36393B';
    accentColor = '#D4A017';
  }

  let motif: ThreeDMotif = 'jaipuri';
  let motifLabel = 'Jaipuri Block Print';
  if (/\b(warli|tribal)\b/.test(lower)) {
    motif = 'warli';
    motifLabel = 'Warli Tribal';
  } else if (/\b(madhubani|mithila|floral|flower|lotus)\b/.test(lower)) {
    motif = 'madhubani';
    motifLabel = 'Madhubani Floral';
  } else if (/\b(paisley|kairi)\b/.test(lower)) {
    motif = 'paisley';
    motifLabel = 'Paisley (Kairi)';
  } else if (/\b(kalamkari|vine)\b/.test(lower)) {
    motif = 'kalamkari';
    motifLabel = 'Kalamkari Vine';
  } else if (/\b(gond)\b/.test(lower)) {
    motif = 'gond';
    motifLabel = 'Gond Dots & Lines';
  } else if (/\b(ikat)\b/.test(lower)) {
    motif = 'ikat';
    motifLabel = 'Ikat Weave';
  } else if (/\b(mandala|sunburst)\b/.test(lower)) {
    motif = 'mandala';
    motifLabel = 'Mandala Medallion';
  } else if (/\b(temple)\b/.test(lower)) {
    motif = 'temple';
    motifLabel = 'Temple Border';
  } else if (/\b(solid|minimal|minimalist|plain)\b/.test(lower)) {
    motif = 'none';
    motifLabel = 'None (Solid)';
  }

  const size: StudioSizeId = /\b(large|big|tall|grand|oversized)\b/.test(lower)
    ? 'Large'
    : /\b(small|compact|mini|petite)\b/.test(lower)
      ? 'Small'
      : 'Medium';

  const productionBrief = q
    ? `Custom "${q}" concept (${customDimensions}) in ${finishLabel} finish with ${motifLabel} detailing.`
    : `Custom ${craftLabel} (${customDimensions}) in ${finishLabel} finish.`;

  const configKey = computeDesignConfigKey({
    craftType,
    primaryColor,
    accentColor,
    finish,
    motif,
    patternDensity: 1.1,
    size,
    customDimensions,
    productionBrief,
  });

  return {
    id: `search-seed-${Date.now().toString(36)}`,
    configKey,
    title: q ? `Custom ${q}` : `Custom ${craftLabel}`,
    craftType,
    craftLabel,
    category,
    primaryColor,
    accentColor,
    finish,
    finishLabel,
    motif,
    motifLabel,
    patternDensity: 1.1,
    size,
    customDimensions,
    productionBrief,
    estimatedPriceINR: 2850,
    lampGlowEnabled: craftType === 'lamp',
    savedAt: new Date().toISOString(),
  };
}

export function localizeSearchCriteriaLabel(label: string, t: TFunction): string {
  if (label.startsWith('Under ')) {
    return t('home.underPrice', { price: label.slice('Under '.length) });
  }
  if (label.startsWith('Over ')) {
    return t('home.overPrice', { price: label.slice('Over '.length) });
  }
  if (label === 'Paintings & Drawings') {
    return t('common.categories.Paintings');
  }
  return t(`home.conceptLabels.${label}`, {
    defaultValue: t(`common.categories.${label}`, { defaultValue: label }),
  });
}

export function localizeSearchMatchTag(tag: string, t: TFunction): string {
  if (tag.startsWith('Matches: ')) {
    const items = tag
      .slice('Matches: '.length)
      .split(' • ')
      .map((item) => localizeSearchCriteriaLabel(item, t))
      .join(' • ');
    return t('home.matchesTag', { items });
  }
  if (tag.startsWith('Related: ')) {
    const items = tag
      .slice('Related: '.length)
      .split(' • ')
      .map((item) => localizeSearchCriteriaLabel(item, t))
      .join(' • ');
    return t('home.relatedTag', { items });
  }
  if (tag.startsWith('Closest Price: ')) {
    return t('home.closestPriceTag', {
      price: tag.slice('Closest Price: '.length),
    });
  }
  if (tag.startsWith('Suggested: ')) {
    const cat = tag.slice('Suggested: '.length);
    return t('home.suggestedTag', {
      category: localizeSearchCriteriaLabel(cat, t),
    });
  }
  return tag;
}
