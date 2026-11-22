import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Box,
  Check,
  CheckCircle2,
  Clock,
  LampFloor,
  Layers,
  Loader2,
  MapPin,
  Navigation,
  Palette,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  UserCheck,
  Wand2,
} from 'lucide-react';
import { Craft3DViewer } from './Craft3DViewer';
import { CraftArtwork } from './CraftArtwork';
import { computeDesignConfigKey } from '../utils/designConfigKey';
import {
  formatDistanceKm,
  getDistanceKm,
  type UserLocation,
} from '../utils/geolocation';
import type {
  Artisan,
  CraftCategory,
  PaymentMethod,
  SavedCustomDesign,
  StudioCraftId,
  StudioSizeId,
  SurfaceFinishType,
  ThreeDConfig,
  ThreeDMaterial,
  ThreeDMotif,
  UserSession,
} from '../types/craftmitra';

interface CustomStudioScratchViewProps {
  artisans: Artisan[];
  userLocation: UserLocation;
  currentUser?: UserSession | null;
  savedDesigns?: SavedCustomDesign[];
  designToLoad?: SavedCustomDesign | null;
  isRequestingGps: boolean;
  geoNotice: string | null;
  onRequestGps: () => void;
  onBackToHome: () => void;
  onRequestAuth?: (
    prompt: string,
    onAuthenticated: (session: UserSession) => void,
  ) => void;
  onSaveDesign?: (
    design: Omit<SavedCustomDesign, 'id' | 'savedAt'>,
    sessionOverride?: UserSession,
  ) => void;
  onDesignLoaded?: () => void;
  onSubmitCustomOrder: (payload: {
    buyerName: string;
    buyerEmail: string;
    buyerPhone: string;
    shippingAddress: string;
    city: string;
    pincode: string;
    artisanId: string;
    title: string;
    category: CraftCategory;
    prompt: string;
    customNotes: string;
    dimensionsText: string;
    estimatedPriceINR: number;
    threeDConfig: ThreeDConfig;
    createOrderNow: boolean;
    paymentMethod: PaymentMethod;
  }) => Promise<{ orderId?: string }>;
  onOpenOrderTracking: () => void;
}

interface BaseCraftTemplate {
  id: StudioCraftId;
  label: string;
  subtitle: string;
  category: CraftCategory;
  defaultPrimaryHex: string;
  defaultAccentHex: string;
  defaultFinish: SurfaceFinishType;
  defaultMotif: ThreeDMotif;
  basePriceINR: number;
  dimensionsBySize: Record<StudioSizeId, string>;
  timelineBySize: Record<StudioSizeId, string>;
}

const BASE_CRAFTS: BaseCraftTemplate[] = [
  {
    id: 'vase',
    label: 'Pot / Vase',
    subtitle: 'Curved LatheGeometry vessel',
    category: 'Pottery',
    defaultPrimaryHex: '#FAF6F0',
    defaultAccentHex: '#264653',
    defaultFinish: 'glazed_ceramic',
    defaultMotif: 'jaipuri',
    basePriceINR: 2400,
    dimensionsBySize: {
      Small: '18 cm H × 13 cm Ø',
      Medium: '26 cm H × 17 cm Ø',
      Large: '34 cm H × 22 cm Ø',
    },
    timelineBySize: {
      Small: '5–7 days wheel & kiln',
      Medium: '7–9 days wheel & kiln',
      Large: '9–12 days wheel & kiln',
    },
  },
  {
    id: 'lamp',
    label: 'Table Lamp',
    subtitle: 'Carved base & glowing shade',
    category: 'Trash into Art',
    defaultPrimaryHex: '#FAF6F0',
    defaultAccentHex: '#B8860B',
    defaultFinish: 'raw_handloom',
    defaultMotif: 'mandala',
    basePriceINR: 3200,
    dimensionsBySize: {
      Small: '26 cm H × 16 cm Ø',
      Medium: '36 cm H × 22 cm Ø',
      Large: '48 cm H × 28 cm Ø',
    },
    timelineBySize: {
      Small: '6–8 days crafting & wiring',
      Medium: '7–10 days crafting & wiring',
      Large: '10–13 days crafting & wiring',
    },
  },
  {
    id: 'textile',
    label: 'Woven Rug',
    subtitle: '3D textured rug & tassels',
    category: 'Textiles',
    defaultPrimaryHex: '#264653',
    defaultAccentHex: '#D4B483',
    defaultFinish: 'raw_handloom',
    defaultMotif: 'ikat',
    basePriceINR: 3900,
    dimensionsBySize: {
      Small: '120 × 75 cm Handwoven',
      Medium: '165 × 105 cm Handwoven',
      Large: '220 × 150 cm Handwoven',
    },
    timelineBySize: {
      Small: '7–10 days dye & loom',
      Medium: '10–13 days dye & loom',
      Large: '13–17 days dye & loom',
    },
  },
  {
    id: 'sculpture',
    label: 'Brass / Wood Sculpture',
    subtitle: 'Pedestal & sculpted centerpiece',
    category: 'Wood & Brass',
    defaultPrimaryHex: '#B8860B',
    defaultAccentHex: '#5C3A21',
    defaultFinish: 'hammered_brass',
    defaultMotif: 'warli',
    basePriceINR: 4100,
    dimensionsBySize: {
      Small: '18 cm H × 13 cm W',
      Medium: '26 cm H × 18 cm W',
      Large: '35 cm H × 24 cm W',
    },
    timelineBySize: {
      Small: '8–11 days casting & patina',
      Medium: '11–14 days casting & patina',
      Large: '14–18 days casting & patina',
    },
  },
  {
    id: 'tote',
    label: 'Artisan Tote Bag',
    subtitle: '3D extruded body & twin handles',
    category: 'Trash into Art',
    defaultPrimaryHex: '#D4B483',
    defaultAccentHex: '#C85A32',
    defaultFinish: 'raw_handloom',
    defaultMotif: 'paisley',
    basePriceINR: 1750,
    dimensionsBySize: {
      Small: '30 × 26 × 10 cm',
      Medium: '38 × 33 × 12 cm',
      Large: '45 × 38 × 15 cm',
    },
    timelineBySize: {
      Small: '4–6 days block print & stitch',
      Medium: '5–7 days block print & stitch',
      Large: '6–9 days block print & stitch',
    },
  },
];

interface ColorPaletteSwatch {
  name: string;
  hex: string;
  bgClass: string;
  isLight?: boolean;
}

const INDIAN_CRAFT_COLORS: ColorPaletteSwatch[] = [
  { name: 'Terracotta', hex: '#C85A32', bgClass: 'bg-[#C85A32]' },
  { name: 'Indigo', hex: '#264653', bgClass: 'bg-[#264653]' },
  { name: 'Mustard Ochre', hex: '#D4A017', bgClass: 'bg-[#D4A017]' },
  { name: 'Crimson Sindoor', hex: '#9E2A2B', bgClass: 'bg-[#9E2A2B]' },
  { name: 'Forest Peacock', hex: '#2A6F68', bgClass: 'bg-[#2A6F68]' },
  { name: 'Ivory Khadi', hex: '#FAF6F0', bgClass: 'bg-[#FAF6F0]', isLight: true },
  { name: 'Charcoal Slate', hex: '#36393B', bgClass: 'bg-[#36393B]' },
  { name: 'Sand Jute', hex: '#D4B483', bgClass: 'bg-[#D4B483]', isLight: true },
  { name: 'Royal Plum', hex: '#5E2D4F', bgClass: 'bg-[#5E2D4F]' },
  { name: 'Turquoise Blue', hex: '#219EBC', bgClass: 'bg-[#219EBC]' },
  { name: 'Antique Gold', hex: '#B8860B', bgClass: 'bg-[#B8860B]' },
  { name: 'Copper', hex: '#B87333', bgClass: 'bg-[#B87333]' },
];

interface SurfaceFinishOption {
  id: SurfaceFinishType;
  label: string;
  materialType: ThreeDMaterial;
  roughness: number;
  metalness: number;
  priceAdderINR: number;
}

const SURFACE_FINISH_OPTIONS: SurfaceFinishOption[] = [
  {
    id: 'matte_clay',
    label: 'Matte Clay',
    materialType: 'terracotta',
    roughness: 0.88,
    metalness: 0.02,
    priceAdderINR: 100,
  },
  {
    id: 'glazed_ceramic',
    label: 'Glazed Ceramic',
    materialType: 'ceramic',
    roughness: 0.14,
    metalness: 0.06,
    priceAdderINR: 250,
  },
  {
    id: 'hammered_brass',
    label: 'Hammered Brass',
    materialType: 'brass',
    roughness: 0.28,
    metalness: 0.88,
    priceAdderINR: 650,
  },
  {
    id: 'raw_handloom',
    label: 'Raw Handloom Weave',
    materialType: 'wood',
    roughness: 0.85,
    metalness: 0.0,
    priceAdderINR: 150,
  },
  {
    id: 'polished_rosewood',
    label: 'Polished Rosewood',
    materialType: 'wood',
    roughness: 0.22,
    metalness: 0.08,
    priceAdderINR: 450,
  },
];

interface MotifOption {
  id: ThreeDMotif;
  label: string;
  priceAdderINR: number;
}

const TRADITIONAL_MOTIFS: MotifOption[] = [
  { id: 'none', label: 'None (Solid)', priceAdderINR: 0 },
  { id: 'warli', label: 'Warli Tribal', priceAdderINR: 200 },
  { id: 'madhubani', label: 'Madhubani Floral', priceAdderINR: 300 },
  { id: 'jaipuri', label: 'Jaipuri Block Print', priceAdderINR: 250 },
  { id: 'paisley', label: 'Paisley (Kairi)', priceAdderINR: 250 },
  { id: 'kalamkari', label: 'Kalamkari Vine', priceAdderINR: 300 },
  { id: 'gond', label: 'Gond Dots & Lines', priceAdderINR: 250 },
  { id: 'ikat', label: 'Ikat Weave', priceAdderINR: 250 },
  { id: 'mandala', label: 'Mandala Medallion', priceAdderINR: 350 },
  { id: 'temple', label: 'Temple Border', priceAdderINR: 250 },
];

const SIZE_OPTIONS: Array<{ id: StudioSizeId; multiplier: number; scale: number }> = [
  { id: 'Small', multiplier: 0.82, scale: 0.84 },
  { id: 'Medium', multiplier: 1.0, scale: 1.0 },
  { id: 'Large', multiplier: 1.28, scale: 1.24 },
];

const AI_STYLE_PRESETS = [
  {
    label: 'Festive Brass & Crimson',
    primaryHex: '#9E2A2B',
    accentHex: '#B8860B',
    finish: 'hammered_brass' as SurfaceFinishType,
    motif: 'madhubani' as ThreeDMotif,
    density: 1.2,
    note: 'Festive Crimson Sindoor & Hammered Antique Brass accents with rich Madhubani lotus detailing.',
  },
  {
    label: 'Earthy Minimalist',
    primaryHex: '#D4B483',
    accentHex: '#5C3A21',
    finish: 'matte_clay' as SurfaceFinishType,
    motif: 'none' as ThreeDMotif,
    density: 1.0,
    note: 'Grounded Sand Jute & Rosewood palette in tactile matte clay with clean unadorned proportions.',
  },
  {
    label: 'Indigo Heritage',
    primaryHex: '#264653',
    accentHex: '#FAF6F0',
    finish: 'raw_handloom' as SurfaceFinishType,
    motif: 'jaipuri' as ThreeDMotif,
    density: 1.3,
    note: 'Deep natural Indigo & Ivory Khadi handloom finish overlaid with classic Jaipuri Block Print geometry.',
  },
  {
    label: 'Peacock Kalamkari',
    primaryHex: '#2A6F68',
    accentHex: '#D4A017',
    finish: 'glazed_ceramic' as SurfaceFinishType,
    motif: 'kalamkari' as ThreeDMotif,
    density: 1.1,
    note: 'Lustrous Forest Peacock & Mustard Ochre accents featuring hand-drawn Kalamkari botanical vines.',
  },
];

function renderCraftIcon(id: StudioCraftId) {
  switch (id) {
    case 'vase':
      return <Palette className="h-5 w-5" />;
    case 'lamp':
      return <LampFloor className="h-5 w-5" />;
    case 'textile':
      return <Layers className="h-5 w-5" />;
    case 'sculpture':
      return <Box className="h-5 w-5" />;
    case 'tote':
      return <ShoppingBag className="h-5 w-5" />;
  }
}

function getColorName(hex: string): string {
  return INDIAN_CRAFT_COLORS.find((c) => c.hex.toLowerCase() === hex.toLowerCase())?.name ?? hex.toUpperCase();
}

function buildProductionBrief(
  craft: BaseCraftTemplate,
  primaryHex: string,
  accentHex: string,
  finishLabel: string,
  motifLabel: string,
  size: StudioSizeId,
): string {
  return `${size} ${craft.label} (${craft.dimensionsBySize[size]}) crafted in ${finishLabel} finish with ${getColorName(primaryHex)} primary body, ${getColorName(accentHex)} accent trim${motifLabel === 'None (Solid)' ? ', solid minimalist surface' : `, and ${motifLabel} artwork`}.`;
}

interface ParsedBrief3DUpdates {
  craftId?: StudioCraftId;
  primaryHex?: string;
  accentHex?: string;
  motif?: ThreeDMotif;
  surfaceFinish?: SurfaceFinishType;
  size?: StudioSizeId;
  dimensionsLabel?: string;
  widthScale?: number;
  heightScale?: number;
  hasExplicitSizeOrDimensions: boolean;
  appliedLabels: string[];
}

const REFERENCE_CM_BY_CRAFT: Record<StudioCraftId, { widthCm: number; heightCm: number }> = {
  vase: { widthCm: 17, heightCm: 26 },
  lamp: { widthCm: 22, heightCm: 36 },
  textile: { widthCm: 165, heightCm: 105 },
  sculpture: { widthCm: 18, heightCm: 26 },
  tote: { widthCm: 33, heightCm: 38 },
};

function convertMeasurementToCm(
  value: number,
  unit: string | undefined,
  craftId: StudioCraftId,
): number {
  const u = (unit ?? '').toLowerCase();
  if (u === 'ft' || u === 'feet') return value * 30.48;
  if (u === 'in' || u === 'inch' || u === 'inches') return value * 2.54;
  if (u === 'm') return value * 100;
  if (u === 'mm') return value / 10;
  if (u === 'cm') return value;
  // Unitless fallback: small rug numbers (e.g. "5x3") are typically feet; small craft numbers are inches
  if (craftId === 'textile' && value <= 15) return value * 30.48;
  if (value <= 20) return value * 2.54;
  return value;
}

function clampStudioScale(scale: number): number {
  return Math.round(Math.min(1.28, Math.max(0.82, scale)) * 100) / 100;
}

function parseBriefTo3DSettings(
  briefText: string,
  currentCraftId: StudioCraftId,
): ParsedBrief3DUpdates {
  const lower = briefText.toLowerCase();
  const updates: ParsedBrief3DUpdates = {
    hasExplicitSizeOrDimensions: false,
    appliedLabels: [],
  };

  // 1. Craft Type detection (order avoids ambiguous collisions like "brass lamp")
  if (/\b(lamp|lamps|lantern|luminaire|lighting|sconce|lampshade)\b/.test(lower)) {
    updates.craftId = 'lamp';
    updates.appliedLabels.push('Table Lamp');
  } else if (/\b(rug|rugs|carpet|carpets|durrie|dhurrie|kilim|tapestry|runner)\b/.test(lower)) {
    updates.craftId = 'textile';
    updates.appliedLabels.push('Woven Rug');
  } else if (/\b(tote|totes|bag|bags|handbag|pouch|satchel|carryall)\b/.test(lower)) {
    updates.craftId = 'tote';
    updates.appliedLabels.push('Artisan Tote Bag');
  } else if (/\b(sculpture|sculptures|statue|idol|figurine|bust|dhokra|totem)\b/.test(lower)) {
    updates.craftId = 'sculpture';
    updates.appliedLabels.push('Brass / Wood Sculpture');
  } else if (/\b(vase|vases|pot|pots|planter|urn|vessel|jar|amphora)\b/.test(lower)) {
    updates.craftId = 'vase';
    updates.appliedLabels.push('Pot / Vase');
  }

  // 2. Color detection (primary + accent, ordered by appearance in text)
  const colorRules: Array<{ regex: RegExp; hex: string; label: string }> = [
    { regex: /\b(terracotta|rust|burnt sienna|clay red)\b/g, hex: '#C85A32', label: 'Terracotta' },
    { regex: /\b(indigo|navy|deep blue)\b/g, hex: '#264653', label: 'Indigo' },
    { regex: /\b(mustard|ochre|yellow|turmeric|haldi)\b/g, hex: '#D4A017', label: 'Mustard Ochre' },
    { regex: /\b(crimson|sindoor|red|maroon|scarlet|vermilion)\b/g, hex: '#9E2A2B', label: 'Crimson Sindoor' },
    { regex: /\b(forest|peacock|green|emerald|teal|olive)\b/g, hex: '#2A6F68', label: 'Forest Peacock' },
    { regex: /\b(ivory|khadi|white|cream|off-white|ecru)\b/g, hex: '#FAF6F0', label: 'Ivory Khadi' },
    { regex: /\b(charcoal|slate|black|ebony|obsidian|grey|gray)\b/g, hex: '#36393B', label: 'Charcoal Slate' },
    { regex: /\b(sand|jute|beige|tan|oatmeal|natural)\b/g, hex: '#D4B483', label: 'Sand Jute' },
    { regex: /\b(plum|purple|violet|magenta|wine)\b/g, hex: '#5E2D4F', label: 'Royal Plum' },
    { regex: /\b(turquoise|aqua|cyan|sky blue|blue)\b/g, hex: '#219EBC', label: 'Turquoise Blue' },
    { regex: /\b(antique gold|gold|golden)\b/g, hex: '#B8860B', label: 'Antique Gold' },
    { regex: /\b(copper|bronze)\b/g, hex: '#B87333', label: 'Copper' },
    { regex: /\b(rosewood|walnut|mahogany|brown)\b/g, hex: '#5C3A21', label: 'Rosewood' },
  ];

  const foundColors: Array<{ index: number; hex: string; label: string; isAccentHint: boolean }> = [];
  for (const rule of colorRules) {
    let match: RegExpExecArray | null;
    while ((match = rule.regex.exec(lower)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      const surrounding = lower.slice(Math.max(0, start - 20), Math.min(lower.length, end + 24));
      const isAccentHint = /\b(accent|trim|border|motif|tassel|detail|handle|rim)\b/.test(surrounding);
      if (!foundColors.some((c) => c.hex === rule.hex)) {
        foundColors.push({ index: start, hex: rule.hex, label: rule.label, isAccentHint });
      }
    }
  }
  foundColors.sort((a, b) => a.index - b.index);

  if (foundColors.length === 1) {
    if (foundColors[0].isAccentHint) {
      updates.accentHex = foundColors[0].hex;
      updates.appliedLabels.push(`${foundColors[0].label} Accent`);
    } else {
      updates.primaryHex = foundColors[0].hex;
      updates.appliedLabels.push(foundColors[0].label);
    }
  } else if (foundColors.length >= 2) {
    const primaryPick = foundColors.find((c) => !c.isAccentHint) ?? foundColors[0];
    const accentPick = foundColors.find((c) => c.hex !== primaryPick.hex && c.isAccentHint)
      ?? foundColors.find((c) => c.hex !== primaryPick.hex)
      ?? foundColors[1];
    updates.primaryHex = primaryPick.hex;
    updates.accentHex = accentPick.hex;
    updates.appliedLabels.push(`${primaryPick.label} / ${accentPick.label}`);
  }

  // 3. Motif detection
  const motifRules: Array<{ regex: RegExp; motif: ThreeDMotif; label: string }> = [
    { regex: /\b(no motif|none|solid|plain|minimalist|unadorned)\b/, motif: 'none', label: 'None (Solid)' },
    { regex: /\bwarli\b/, motif: 'warli', label: 'Warli Tribal' },
    { regex: /\b(madhubani|mithila|floral)\b/, motif: 'madhubani', label: 'Madhubani Floral' },
    { regex: /\b(jaipuri|sanganeri|block print|geometric)\b/, motif: 'jaipuri', label: 'Jaipuri Block Print' },
    { regex: /\b(paisley|kairi)\b/, motif: 'paisley', label: 'Paisley (Kairi)' },
    { regex: /\b(kalamkari|vine)\b/, motif: 'kalamkari', label: 'Kalamkari Vine' },
    { regex: /\bgond\b/, motif: 'gond', label: 'Gond Dots & Lines' },
    { regex: /\bikat\b/, motif: 'ikat', label: 'Ikat Weave' },
    { regex: /\b(mandala|medallion)\b/, motif: 'mandala', label: 'Mandala Medallion' },
    { regex: /\b(temple|gopuram)\b/, motif: 'temple', label: 'Temple Border' },
  ];
  for (const rule of motifRules) {
    if (rule.regex.test(lower)) {
      updates.motif = rule.motif;
      updates.appliedLabels.push(rule.label);
      break;
    }
  }

  // 4. Surface Finish detection
  if (/\b(glossy|glazed|ceramic|porcelain|shiny|lustrous|enamel)\b/.test(lower)) {
    updates.surfaceFinish = 'glazed_ceramic';
    updates.appliedLabels.push('Glazed Ceramic');
  } else if (/\b(matte|unglazed|earthen|matte clay)\b/.test(lower)) {
    updates.surfaceFinish = 'matte_clay';
    updates.appliedLabels.push('Matte Clay');
  } else if (/\b(hammered|brass|metal|metallic|dhokra|cast brass)\b/.test(lower)) {
    updates.surfaceFinish = 'hammered_brass';
    updates.appliedLabels.push('Hammered Brass');
  } else if (/\b(wood|wooden|rosewood|polished|lacquer|teak)\b/.test(lower)) {
    updates.surfaceFinish = 'polished_rosewood';
    updates.appliedLabels.push('Polished Rosewood');
  } else if (/\b(handloom|woven|weave|cotton|khadi|linen|raw)\b/.test(lower)) {
    updates.surfaceFinish = 'raw_handloom';
    updates.appliedLabels.push('Raw Handloom Weave');
  }

  // 5. Numeric Dimensions & Size detection
  const targetCraftId = updates.craftId ?? currentCraftId;
  const refDims = REFERENCE_CM_BY_CRAFT[targetCraftId];

  const multiDimMatch = briefText.match(
    /(\d+(?:\.\d+)?)\s*(?:(ft|feet|in|inch|inches|cm|mm|m)\b)?(?:\s*(?:[hwld]\b|ø|Ø))?\s*(?:x|×|by|\*)\s*(\d+(?:\.\d+)?)(?:\s*(ft|feet|in|inch|inches|cm|mm|m)\b)?(?:\s*(?:x|×|by|\*)\s*(\d+(?:\.\d+)?))?\s*(?:(ft|feet|in|inch|inches|cm|mm|m)\b)?(?:\s*(?:[hwld]\b|ø|Ø))?/i,
  );
  const singleDimMatch = !multiDimMatch
    ? briefText.match(/(\d+(?:\.\d+)?)\s*(cm|mm|in|inch|inches|ft|feet|m)\b/i)
    : null;

  let sizeKeyword: StudioSizeId | undefined;
  if (/\b(small|compact|mini|petite)\b/.test(lower)) {
    sizeKeyword = 'Small';
  } else if (/\b(large|big|tall|grand|oversized|xl)\b/.test(lower)) {
    sizeKeyword = 'Large';
  } else if (/\b(medium|standard|regular)\b/.test(lower)) {
    sizeKeyword = 'Medium';
  }

  if (multiDimMatch) {
    const dim1 = parseFloat(multiDimMatch[1]);
    const dim2 = parseFloat(multiDimMatch[3]);
    const unit = multiDimMatch[6] ?? multiDimMatch[4] ?? multiDimMatch[2];
    const cleanLabel = multiDimMatch[0].replace(/\s+/g, ' ').trim();

    const cm1 = convertMeasurementToCm(dim1, unit, targetCraftId);
    const cm2 = convertMeasurementToCm(dim2, unit, targetCraftId);

    // For flat textiles, first dimension maps to width and second to depth;
    // for vertical crafts (H x W), first maps to height and second to width.
    const rawWidthScale =
      targetCraftId === 'textile' ? cm1 / refDims.widthCm : cm2 / refDims.widthCm;
    const rawHeightScale =
      targetCraftId === 'textile' ? cm2 / refDims.heightCm : cm1 / refDims.heightCm;

    const clampedW = clampStudioScale(rawWidthScale);
    const clampedH = clampStudioScale(rawHeightScale);
    const avgRatio = (rawWidthScale + rawHeightScale) / 2;
    const numericSize: StudioSizeId | null =
      avgRatio < 0.88 ? 'Small' : avgRatio > 1.14 ? 'Large' : null;

    updates.dimensionsLabel = cleanLabel;
    updates.widthScale = clampedW;
    updates.heightScale = clampedH;
    updates.size = numericSize ?? sizeKeyword ?? 'Medium';
    updates.hasExplicitSizeOrDimensions = true;
    updates.appliedLabels.push(cleanLabel);
  } else if (singleDimMatch) {
    const val = parseFloat(singleDimMatch[1]);
    const unit = singleDimMatch[2];
    const cleanLabel = singleDimMatch[0].replace(/\s+/g, ' ').trim();
    const cmVal = convertMeasurementToCm(val, unit, targetCraftId);

    const primaryRef =
      targetCraftId === 'textile' ? refDims.widthCm : refDims.heightCm;
    const rawScale = cmVal / primaryRef;
    const clamped = clampStudioScale(rawScale);
    const numericSize: StudioSizeId | null =
      rawScale < 0.88 ? 'Small' : rawScale > 1.14 ? 'Large' : null;

    updates.dimensionsLabel = cleanLabel;
    updates.widthScale = clamped;
    updates.heightScale = clamped;
    updates.size = numericSize ?? sizeKeyword ?? 'Medium';
    updates.hasExplicitSizeOrDimensions = true;
    updates.appliedLabels.push(cleanLabel);
  } else if (sizeKeyword) {
    updates.size = sizeKeyword;
    updates.hasExplicitSizeOrDimensions = true;
    updates.appliedLabels.push(sizeKeyword);
  }

  return updates;
}

function resolveArtisanForStudio(
  artisans: Artisan[],
  craftId: StudioCraftId,
  finishId: SurfaceFinishType,
  userLocation: UserLocation,
): { artisan: Artisan; distanceKm: number; reason: string } {
  const craftCriteria: Record<
    StudioCraftId,
    {
      primaryCategory: CraftCategory;
      secondaryCategory?: CraftCategory;
      keywords: string[];
      reason: string;
    }
  > = {
    vase: {
      primaryCategory: 'Pottery',
      keywords: ['potter', 'ceramic', 'quartz', 'kiln', 'clay', 'terracotta', 'glaze'],
      reason: 'Matched for Ceramic & Wheel Pottery',
    },
    lamp: {
      primaryCategory: 'Trash into Art',
      secondaryCategory: 'Wood & Brass',
      keywords: ['lamp', 'luminaire', 'lantern', 'copper', 'brass', 'glass', 'upcycl'],
      reason: 'Matched for Handcrafted Lighting & Brass Luminaires',
    },
    textile: {
      primaryCategory: 'Textiles',
      keywords: ['textile', 'dye', 'block', 'loom', 'rug', 'weave', 'ajrakh', 'cotton'],
      reason: 'Matched for Natural Dye & Handloom Rugs',
    },
    sculpture: {
      primaryCategory: 'Wood & Brass',
      secondaryCategory: 'Trash into Art',
      keywords:
        finishId === 'polished_rosewood' || finishId === 'raw_handloom'
          ? ['wood', 'lathe', 'carv', 'lacquer', 'rosewood', 'channapatna']
          : ['brass', 'dhokra', 'cast', 'foundry', 'copper', 'metal', 'sculpture'],
      reason:
        finishId === 'polished_rosewood' || finishId === 'raw_handloom'
          ? 'Matched for Carved Wood & Lacquer Sculpture'
          : 'Matched for Lost-Wax Brass & Tribal Sculpture',
    },
    tote: {
      primaryCategory: 'Textiles',
      secondaryCategory: 'Trash into Art',
      keywords: ['textile', 'dye', 'block', 'tote', 'print', 'upcycl', 'canvas', 'cotton'],
      reason: 'Matched for Hand-Printed & Quilted Artisan Totes',
    },
  };

  const finishKeywords: Record<SurfaceFinishType, string[]> = {
    glazed_ceramic: ['glaze', 'quartz', 'glass', 'ceramic', 'cobalt'],
    matte_clay: ['clay', 'terracotta', 'potter', 'earth'],
    hammered_brass: ['brass', 'copper', 'bell metal', 'dhokra', 'foundry'],
    polished_rosewood: ['wood', 'lathe', 'lacquer', 'shellac', 'teak'],
    raw_handloom: ['handloom', 'cotton', 'silk', 'dye', 'indigo', 'weave'],
  };

  const criteria = craftCriteria[craftId];
  const fKeywords = finishKeywords[finishId] ?? [];

  const scored = artisans.map((artisan) => {
    let specialtyScore = 0;

    if (artisan.specialties.includes(criteria.primaryCategory)) {
      specialtyScore += 100;
    } else if (
      criteria.secondaryCategory &&
      artisan.specialties.includes(criteria.secondaryCategory)
    ) {
      specialtyScore += 55;
    }

    const profileText = `${artisan.craftTradition} ${artisan.bio}`.toLowerCase();
    for (const kw of criteria.keywords) {
      if (profileText.includes(kw)) {
        specialtyScore += 18;
      }
    }
    for (const fkw of fKeywords) {
      if (profileText.includes(fkw)) {
        specialtyScore += 12;
      }
    }

    const distanceKm = getDistanceKm(
      userLocation.lat,
      userLocation.lng,
      artisan.lat,
      artisan.lng,
    );
    // Proximity boost favors closer workshops among qualified craft specialists
    const proximityBoost = Math.max(0, 35 - distanceKm / 45);

    return {
      artisan,
      distanceKm,
      totalScore: specialtyScore + proximityBoost,
    };
  });

  scored.sort((a, b) => b.totalScore - a.totalScore || a.distanceKm - b.distanceKm);
  const top = scored[0] ?? {
    artisan: artisans[0],
    distanceKm: 0,
  };

  return {
    artisan: top.artisan,
    distanceKm: top.distanceKm,
    reason: criteria.reason,
  };
}

export const CustomStudioScratchView: React.FC<CustomStudioScratchViewProps> = ({
  artisans,
  userLocation,
  currentUser = null,
  savedDesigns = [],
  designToLoad = null,
  isRequestingGps,
  geoNotice,
  onRequestGps,
  onBackToHome,
  onRequestAuth,
  onSaveDesign,
  onDesignLoaded,
  onSubmitCustomOrder,
  onOpenOrderTracking,
}) => {
  // Step 1: Pick a Base Craft
  const [selectedCraftId, setSelectedCraftId] = useState<StudioCraftId | null>(null);

  // Step 2: Live 3D Customization State
  const [primaryHex, setPrimaryHex] = useState('#C85A32');
  const [accentHex, setAccentHex] = useState('#B8860B');
  const [surfaceFinish, setSurfaceFinish] = useState<SurfaceFinishType>('glazed_ceramic');
  const [motif, setMotif] = useState<ThreeDMotif>('jaipuri');
  const [patternDensity, setPatternDensity] = useState(1.1);
  const [size, setSize] = useState<StudioSizeId>('Medium');
  const [customDimensions, setCustomDimensions] = useState<string>('36 cm H × 22 cm Ø');
  const [customWidthScale, setCustomWidthScale] = useState<number | null>(null);
  const [customHeightScale, setCustomHeightScale] = useState<number | null>(null);
  const [lampGlowEnabled, setLampGlowEnabled] = useState(true);

  // Step 3: Optional AI Design Assistant & Two-Way Production Brief
  const [aiInput, setAiInput] = useState('');
  const [aiStyling, setAiStyling] = useState(false);
  const [productionBrief, setProductionBrief] = useState('');
  const [isBriefManuallyEdited, setIsBriefManuallyEdited] = useState(false);
  const [briefSyncStatus, setBriefSyncStatus] = useState<string | null>(null);
  const aiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Step 4: Match Artisan & Quote (Hidden until user clicks Match with an Artisan)
  const [matchRevealed, setMatchRevealed] = useState(false);
  const [selectedArtisanId, setSelectedArtisanId] = useState('');
  const [matchReason, setMatchReason] = useState('');
  const [artisanManuallySwitched, setArtisanManuallySwitched] = useState(false);

  // Order Request Form State
  const [buyerName, setBuyerName] = useState(currentUser?.name ?? '');
  const [buyerEmail, setBuyerEmail] = useState(
    currentUser?.emailOrPhone?.includes('@') ? currentUser.emailOrPhone : '',
  );
  const [buyerPhone, setBuyerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [pincode, setPincode] = useState('400001');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [commissionMode, setCommissionMode] = useState<'quote' | 'pay_now'>('quote');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser) {
      setBuyerName((prev) => prev || currentUser.name);
      if (currentUser.emailOrPhone.includes('@')) {
        setBuyerEmail((prev) => prev || currentUser.emailOrPhone);
      }
    }
  }, [currentUser]);

  useEffect(() => {
    return () => {
      if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!designToLoad) return;
    const craftTemplate =
      BASE_CRAFTS.find((c) => c.id === designToLoad.craftType) ?? BASE_CRAFTS[0];
    setSelectedCraftId(craftTemplate.id);
    setPrimaryHex(designToLoad.primaryColor);
    setAccentHex(designToLoad.accentColor);
    setSurfaceFinish(designToLoad.finish);
    setMotif(designToLoad.motif);
    setPatternDensity(designToLoad.patternDensity ?? 1.1);
    setSize(designToLoad.size);
    setCustomDimensions(
      designToLoad.customDimensions || craftTemplate.dimensionsBySize[designToLoad.size],
    );
    if (typeof designToLoad.lampGlowEnabled === 'boolean') {
      setLampGlowEnabled(designToLoad.lampGlowEnabled);
    }
    const standardPreset = craftTemplate.dimensionsBySize[designToLoad.size];
    if (designToLoad.customDimensions && designToLoad.customDimensions !== standardPreset) {
      const parsedDims = parseBriefTo3DSettings(
        designToLoad.customDimensions,
        craftTemplate.id,
      );
      setCustomWidthScale(parsedDims.widthScale ?? null);
      setCustomHeightScale(parsedDims.heightScale ?? null);
    } else {
      setCustomWidthScale(null);
      setCustomHeightScale(null);
    }
    setIsBriefManuallyEdited(true);
    setProductionBrief(designToLoad.productionBrief);
    setBriefSyncStatus(`Loaded saved design: ${designToLoad.title}`);
    setMatchRevealed(false);
    setSubmitSuccess(null);
    setSubmitError(null);
    onDesignLoaded?.();
  }, [designToLoad, onDesignLoaded]);

  const selectedCraft = useMemo(
    () => BASE_CRAFTS.find((c) => c.id === selectedCraftId) ?? null,
    [selectedCraftId],
  );

  const finishOption = useMemo(
    () => SURFACE_FINISH_OPTIONS.find((f) => f.id === surfaceFinish) ?? SURFACE_FINISH_OPTIONS[0],
    [surfaceFinish],
  );

  const motifOption = useMemo(
    () => TRADITIONAL_MOTIFS.find((m) => m.id === motif) ?? TRADITIONAL_MOTIFS[0],
    [motif],
  );

  const sizeOption = useMemo(
    () => SIZE_OPTIONS.find((s) => s.id === size) ?? SIZE_OPTIONS[1],
    [size],
  );

  const activeDimensionsText = useMemo(() => {
    if (!selectedCraft) return '';
    return customDimensions || selectedCraft.dimensionsBySize[size];
  }, [customDimensions, selectedCraft, size]);

  const liveThreeDConfig: ThreeDConfig | null = useMemo(() => {
    if (!selectedCraft) return null;
    return {
      shape: selectedCraft.id,
      materialType: finishOption.materialType,
      patternMotif: motif,
      primaryHex,
      secondaryHex: accentHex,
      accentHex,
      heightScale: customHeightScale ?? sizeOption.scale,
      widthScale: customWidthScale ?? sizeOption.scale,
      finishRoughness: finishOption.roughness,
      finishMetalness: finishOption.metalness,
      patternDensity,
      surfaceFinish,
      lampGlowEnabled,
    };
  }, [
    accentHex,
    customHeightScale,
    customWidthScale,
    finishOption.materialType,
    finishOption.metalness,
    finishOption.roughness,
    lampGlowEnabled,
    motif,
    patternDensity,
    primaryHex,
    selectedCraft,
    sizeOption.scale,
    surfaceFinish,
  ]);

  // Auto-update Production Brief ONLY when the user has not manually edited or synced a custom brief
  useEffect(() => {
    if (!selectedCraft || isBriefManuallyEdited) return;
    setProductionBrief(
      buildProductionBrief(
        selectedCraft,
        primaryHex,
        accentHex,
        finishOption.label,
        motifOption.label,
        size,
      ),
    );
  }, [
    accentHex,
    finishOption.label,
    isBriefManuallyEdited,
    motifOption.label,
    primaryHex,
    selectedCraft,
    size,
  ]);

  const effectiveBrief = useMemo(() => {
    if (!selectedCraft) return '';
    if (productionBrief.trim()) return productionBrief;
    return buildProductionBrief(
      selectedCraft,
      primaryHex,
      accentHex,
      finishOption.label,
      motifOption.label,
      size,
    );
  }, [
    accentHex,
    finishOption.label,
    motifOption.label,
    primaryHex,
    productionBrief,
    selectedCraft,
    size,
  ]);

  const dynamicQuoteINR = useMemo(() => {
    if (!selectedCraft) return 0;
    const raw =
      (selectedCraft.basePriceINR +
        finishOption.priceAdderINR +
        motifOption.priceAdderINR) *
      sizeOption.multiplier;
    return Math.round(raw / 50) * 50;
  }, [finishOption.priceAdderINR, motifOption.priceAdderINR, selectedCraft, sizeOption.multiplier]);

  const matchedArtisan = useMemo(() => {
    if (!matchRevealed || !selectedArtisanId) return null;
    return artisans.find((a) => a.id === selectedArtisanId) ?? artisans[0] ?? null;
  }, [artisans, matchRevealed, selectedArtisanId]);

  const matchedDistanceKm = useMemo(() => {
    if (!matchedArtisan) return 0;
    return getDistanceKm(
      userLocation.lat,
      userLocation.lng,
      matchedArtisan.lat,
      matchedArtisan.lng,
    );
  }, [matchedArtisan, userLocation.lat, userLocation.lng]);

  useEffect(() => {
    if (!matchRevealed || !selectedCraft || artisanManuallySwitched) return;
    const resolved = resolveArtisanForStudio(
      artisans,
      selectedCraft.id,
      surfaceFinish,
      userLocation,
    );
    setSelectedArtisanId(resolved.artisan.id);
    setMatchReason(resolved.reason);
  }, [
    artisans,
    artisanManuallySwitched,
    matchRevealed,
    selectedCraft,
    surfaceFinish,
    userLocation,
  ]);

  const handleSelectBaseCraft = (craft: BaseCraftTemplate) => {
    setSelectedCraftId(craft.id);
    setPrimaryHex(craft.defaultPrimaryHex);
    setAccentHex(craft.defaultAccentHex);
    setSurfaceFinish(craft.defaultFinish);
    setMotif(craft.defaultMotif);
    setPatternDensity(1.1);
    setSize('Medium');
    setCustomDimensions(craft.dimensionsBySize.Medium);
    setCustomWidthScale(null);
    setCustomHeightScale(null);
    setLampGlowEnabled(true);
    setIsBriefManuallyEdited(false);
    setBriefSyncStatus(null);
    setMatchRevealed(false);
    setArtisanManuallySwitched(false);
    setSubmitSuccess(null);
    setSubmitError(null);
  };

  const handleSyncBriefTo3D = () => {
    if (!selectedCraft) return;
    const parsed = parseBriefTo3DSettings(productionBrief, selectedCraft.id);
    setIsBriefManuallyEdited(true);

    const targetCraft =
      (parsed.craftId ? BASE_CRAFTS.find((c) => c.id === parsed.craftId) : null) ??
      selectedCraft;
    const nextSize = parsed.size ?? size;

    if (parsed.craftId) setSelectedCraftId(parsed.craftId);
    if (parsed.primaryHex) setPrimaryHex(parsed.primaryHex);
    if (parsed.accentHex) setAccentHex(parsed.accentHex);
    if (parsed.surfaceFinish) setSurfaceFinish(parsed.surfaceFinish);
    if (parsed.motif) setMotif(parsed.motif);
    if (parsed.size) setSize(parsed.size);

    let updatedDims = customDimensions;
    if (parsed.dimensionsLabel) {
      updatedDims = parsed.dimensionsLabel;
      setCustomDimensions(parsed.dimensionsLabel);
      setCustomWidthScale(parsed.widthScale ?? null);
      setCustomHeightScale(parsed.heightScale ?? null);
    } else if (parsed.hasExplicitSizeOrDimensions || parsed.craftId) {
      updatedDims = targetCraft.dimensionsBySize[nextSize];
      setCustomDimensions(updatedDims);
      setCustomWidthScale(null);
      setCustomHeightScale(null);
    }

    if (parsed.appliedLabels.length > 0) {
      const labels = [...parsed.appliedLabels];
      if (!labels.includes(updatedDims)) {
        labels.push(updatedDims);
      }
      setBriefSyncStatus(`Synced to 3D: ${labels.join(' · ')}`);
    } else {
      setBriefSyncStatus(
        'No matching 3D keywords found — try craft type, dimensions (e.g. 70 cm H × 45 cm Ø, 5x3 ft, 18 inches), color, motif, finish, or size words.',
      );
    }
  };

  const applyAiPresetOrPrompt = async (style: {
    primaryHex: string;
    accentHex: string;
    finish: SurfaceFinishType;
    motif: ThreeDMotif;
    density: number;
    size?: StudioSizeId;
    note: string;
  }) => {
    if (!selectedCraft || aiStyling) return;
    setAiStyling(true);
    try {
      await new Promise<void>((resolve) => {
        aiTimerRef.current = setTimeout(() => {
          aiTimerRef.current = null;
          resolve();
        }, 350);
      });

      const nextSize = style.size ?? size;
      const nextFinish =
        SURFACE_FINISH_OPTIONS.find((f) => f.id === style.finish) ?? finishOption;
      const nextMotif =
        TRADITIONAL_MOTIFS.find((m) => m.id === style.motif) ?? motifOption;

      setPrimaryHex(style.primaryHex);
      setAccentHex(style.accentHex);
      setSurfaceFinish(style.finish);
      setMotif(style.motif);
      setPatternDensity(style.density);
      if (style.size) {
        setSize(style.size);
        setCustomDimensions(selectedCraft.dimensionsBySize[style.size]);
        setCustomWidthScale(null);
        setCustomHeightScale(null);
      }

      setIsBriefManuallyEdited(true);
      setBriefSyncStatus(null);
      setProductionBrief(
        `${style.note} Spec: ${nextSize} ${selectedCraft.label} (${selectedCraft.dimensionsBySize[nextSize]}) in ${nextFinish.label} with ${getColorName(style.primaryHex)} base, ${getColorName(style.accentHex)} trim, and ${nextMotif.label} motif.`,
      );
    } finally {
      setAiStyling(false);
    }
  };

  const handleApplyAiPrompt = async () => {
    if (!selectedCraft) return;
    const lower = aiInput.toLowerCase().trim();
    if (!lower) {
      await applyAiPresetOrPrompt(AI_STYLE_PRESETS[0]);
      return;
    }

    let nextPrimary = primaryHex;
    let nextAccent = accentHex;
    let nextFinish: SurfaceFinishType = surfaceFinish;
    let nextMotif: ThreeDMotif = motif;
    let nextDensity = patternDensity;
    let nextSize: StudioSizeId | undefined;

    if (lower.includes('indigo') || lower.includes('blue') || lower.includes('jaipur')) {
      nextPrimary = '#264653';
      nextAccent = lower.includes('gold') || lower.includes('brass') ? '#B8860B' : '#FAF6F0';
      nextMotif = 'jaipuri';
      nextFinish = 'raw_handloom';
    } else if (lower.includes('minimal') || lower.includes('earthy') || lower.includes('jute')) {
      nextPrimary = '#D4B483';
      nextAccent = '#5C3A21';
      nextMotif = 'none';
      nextFinish = 'matte_clay';
    } else if (lower.includes('festive') || lower.includes('crimson') || lower.includes('brass') || lower.includes('royal')) {
      nextPrimary = '#9E2A2B';
      nextAccent = '#B8860B';
      nextMotif = 'mandala';
      nextFinish = 'hammered_brass';
    } else if (lower.includes('peacock') || lower.includes('kalamkari') || lower.includes('forest')) {
      nextPrimary = '#2A6F68';
      nextAccent = '#D4A017';
      nextMotif = 'kalamkari';
      nextFinish = 'glazed_ceramic';
    } else if (lower.includes('copper') || lower.includes('terracotta')) {
      nextPrimary = '#C85A32';
      nextAccent = '#B87333';
      nextFinish = 'matte_clay';
    }

    if (lower.includes('warli')) nextMotif = 'warli';
    else if (lower.includes('madhubani')) nextMotif = 'madhubani';
    else if (lower.includes('paisley') || lower.includes('kairi')) nextMotif = 'paisley';
    else if (lower.includes('gond')) nextMotif = 'gond';
    else if (lower.includes('ikat')) nextMotif = 'ikat';
    else if (lower.includes('mandala')) nextMotif = 'mandala';
    else if (lower.includes('temple')) nextMotif = 'temple';

    if (lower.includes('dense') || lower.includes('intricate')) nextDensity = 1.6;
    else if (lower.includes('large')) nextSize = 'Large';
    else if (lower.includes('small') || lower.includes('compact')) nextSize = 'Small';

    await applyAiPresetOrPrompt({
      primaryHex: nextPrimary,
      accentHex: nextAccent,
      finish: nextFinish,
      motif: nextMotif,
      density: nextDensity,
      size: nextSize,
      note: `AI Styled from "${aiInput.trim()}":`,
    });
  };

  const handleMatchWithArtisan = () => {
    if (!selectedCraft) return;
    setArtisanManuallySwitched(false);
    const resolved = resolveArtisanForStudio(
      artisans,
      selectedCraft.id,
      surfaceFinish,
      userLocation,
    );
    setSelectedArtisanId(resolved.artisan.id);
    setMatchReason(resolved.reason);
    setMatchRevealed(true);
    setSubmitSuccess(null);
    setSubmitError(null);
  };

  const handleResetStudio = () => {
    if (aiTimerRef.current) {
      clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    setAiStyling(false);
    setSelectedCraftId(null);
    setMatchRevealed(false);
    setArtisanManuallySwitched(false);
    setSelectedArtisanId('');
    setMatchReason('');
    setAiInput('');
    setProductionBrief('');
    setCustomDimensions('36 cm H × 22 cm Ø');
    setCustomWidthScale(null);
    setCustomHeightScale(null);
    setIsBriefManuallyEdited(false);
    setBriefSyncStatus(null);
    setSubmitSuccess(null);
    setSubmitError(null);
  };

  const currentConfigKey = useMemo(() => {
    if (!selectedCraft) return '';
    return computeDesignConfigKey({
      craftType: selectedCraft.id,
      primaryColor: primaryHex,
      accentColor: accentHex,
      finish: surfaceFinish,
      motif,
      patternDensity,
      size,
      customDimensions: activeDimensionsText,
      productionBrief: effectiveBrief,
    });
  }, [
    selectedCraft,
    primaryHex,
    accentHex,
    surfaceFinish,
    motif,
    patternDensity,
    size,
    activeDimensionsText,
    effectiveBrief,
  ]);

  const isCurrentDesignSaved = useMemo(
    () =>
      Boolean(
        currentConfigKey && savedDesigns.some((d) => d.configKey === currentConfigKey),
      ),
    [currentConfigKey, savedDesigns],
  );

  const executeSaveDesign = (sessionOverride?: UserSession) => {
    if (!selectedCraft || !liveThreeDConfig || !onSaveDesign) return;
    onSaveDesign(
      {
        configKey: currentConfigKey,
        title: `Custom ${size} ${selectedCraft.label}`,
        craftType: selectedCraft.id,
        craftLabel: selectedCraft.label,
        category: selectedCraft.category,
        primaryColor: primaryHex,
        accentColor: accentHex,
        finish: surfaceFinish,
        finishLabel: finishOption.label,
        motif,
        motifLabel: motifOption.label,
        patternDensity,
        size,
        customDimensions: activeDimensionsText,
        productionBrief: effectiveBrief,
        estimatedPriceINR: dynamicQuoteINR,
        lampGlowEnabled,
        artisanId: matchedArtisan?.id,
      },
      sessionOverride,
    );
  };

  const handleSaveDesignClick = () => {
    if (!selectedCraft || !liveThreeDConfig) return;
    if (!currentUser && onRequestAuth) {
      onRequestAuth('Sign in to save your custom craft design', (session) => {
        executeSaveDesign(session);
      });
      return;
    }
    executeSaveDesign();
  };

  const executeSubmitOrderRequest = async (sessionOverride?: UserSession) => {
    setSubmitError(null);
    const activeUser = sessionOverride ?? currentUser;
    const effectiveName = buyerName.trim() || activeUser?.name || '';
    const effectiveEmail =
      buyerEmail.trim() ||
      (activeUser?.emailOrPhone?.includes('@') ? activeUser.emailOrPhone : '');

    if (effectiveName && !buyerName.trim()) setBuyerName(effectiveName);
    if (effectiveEmail && !buyerEmail.trim()) setBuyerEmail(effectiveEmail);

    if (!selectedCraft || !liveThreeDConfig || !matchRevealed || !matchedArtisan) {
      setSubmitError('Please match with an artisan before submitting.');
      return;
    }
    if (!effectiveName) {
      setSubmitError('Please enter your Name to submit this request.');
      return;
    }
    if (commissionMode === 'pay_now' && !shippingAddress.trim()) {
      setSubmitError('Signed in! Enter your delivery street address to finish commissioning.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await onSubmitCustomOrder({
        buyerName: effectiveName,
        buyerEmail: effectiveEmail,
        buyerPhone,
        shippingAddress,
        city,
        pincode,
        artisanId: matchedArtisan.id,
        title: `Custom ${size} ${selectedCraft.label}`,
        category: selectedCraft.category,
        prompt: effectiveBrief,
        customNotes: effectiveBrief,
        dimensionsText: activeDimensionsText,
        estimatedPriceINR: dynamicQuoteINR,
        threeDConfig: liveThreeDConfig,
        createOrderNow: commissionMode === 'pay_now',
        paymentMethod,
      });
      setSubmitSuccess(
        result.orderId
          ? `Custom order request confirmed (${result.orderId})! Sent directly to ${matchedArtisan.workshopName}.`
          : `Custom order request sent directly to ${matchedArtisan.workshopName}.`,
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to submit custom order request.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitOrderRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser && onRequestAuth) {
      onRequestAuth('Sign in to submit your custom brief to an artisan', (session) => {
        void executeSubmitOrderRequest(session);
      });
      return;
    }
    await executeSubmitOrderRequest();
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      {/* Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DFD3BF] pb-5">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#DFD3BF] bg-white px-4 py-2 text-xs font-semibold text-[#3E342B] transition-colors hover:bg-[#E9DDC8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </button>
          <div>
            <p className="text-xs font-semibold text-[#8B5E3C]">
              3D Modular Craft Studio · Interactive Configurator
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#3E342B] sm:text-3xl">
              Customize in Real-Time 3D
            </h1>
          </div>
        </div>

        {selectedCraft && (
          <div className="flex items-center gap-2">
            {onSaveDesign && (
              <button
                type="button"
                onClick={handleSaveDesignClick}
                aria-pressed={isCurrentDesignSaved}
                title={
                  isCurrentDesignSaved
                    ? 'Click to remove from Saved Designs'
                    : 'Save this design'
                }
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  isCurrentDesignSaved
                    ? 'border-[#5E5C3E] bg-[#5E5C3E] text-white hover:bg-[#4B4930]'
                    : 'border-[#8B5E3C]/40 bg-white text-[#8B5E3C] hover:bg-[#8B5E3C] hover:text-white'
                }`}
              >
                {isCurrentDesignSaved ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Bookmark className="h-3.5 w-3.5" />
                )}
                <span>{isCurrentDesignSaved ? 'Design Saved ✓' : 'Save Design'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleResetStudio}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD3BF] bg-white px-3.5 py-2 text-xs font-semibold text-[#6C5E52] transition-colors hover:bg-[#E9DDC8] hover:text-[#3E342B]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Studio</span>
            </button>
          </div>
        )}
      </div>

      {/* STEP 1 — Pick a Base Craft (5 Clickable 3D Craft Templates) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#5E5C3E]">
            Step 1 — Pick a Base Craft
          </p>
          <span className="text-xs text-[#6C5E52]">
            Click any template to load its interactive 3D mesh on the studio pedestal
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {BASE_CRAFTS.map((craft) => {
            const active = craft.id === selectedCraftId;
            return (
              <button
                key={craft.id}
                type="button"
                onClick={() => handleSelectBaseCraft(craft)}
                className={`flex flex-col items-center rounded-xl border p-4 text-center transition-all ${
                  active
                    ? 'border-[#8B5E3C] bg-[#8B5E3C] text-white shadow-sm'
                    : 'border-[#DFD3BF] bg-white text-[#3E342B] hover:border-[#8B5E3C] hover:bg-[#F7F2E8]'
                }`}
              >
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                    active ? 'bg-white/20 text-white' : 'bg-[#F7F2E8] text-[#8B5E3C]'
                  }`}
                >
                  {renderCraftIcon(craft.id)}
                </div>
                <span className="mt-2.5 text-xs font-semibold sm:text-sm">{craft.label}</span>
                <span
                  className={`mt-0.5 text-[11px] ${
                    active ? 'text-[#F7F2E8]' : 'text-[#6C5E52]'
                  }`}
                >
                  {craft.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Configurator Area */}
      {!selectedCraft || !liveThreeDConfig ? (
        <div className="flex min-h-[340px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#DFD3BF] bg-[#F7F2E8] p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#DFD3BF] bg-white text-[#8B5E3C]">
            <Box className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-display text-xl font-semibold text-[#3E342B]">
            Select a Base Craft Above to Launch the 3D Studio
          </h2>
          <p className="mt-2 max-w-md text-sm text-[#6C5E52]">
            Pick a Pot/Vase, Table Lamp, Woven Rug, Brass/Wood Sculpture, or Artisan Tote Bag to orbit, zoom, adjust studio lighting, and paint motifs directly onto the 3D model.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* LEFT COLUMN: Real-Time Interactive 3D Three.js Viewport + Live Specs + Production Brief */}
          <div className="space-y-5 lg:col-span-6">
            <Craft3DViewer
              config={liveThreeDConfig}
              title={`${size} ${selectedCraft.label} (${activeDimensionsText}) · ${finishOption.label}`}
              heightClass="h-[460px]"
              showLightingPresets
              onLampGlowChange={setLampGlowEnabled}
            />

            {/* Live Craft Spec Summary (NO Price or Artisan shown before Step 4!) */}
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#DFD3BF] bg-white p-4 text-xs sm:grid-cols-4">
              <div>
                <p className="text-[11px] font-medium text-[#6C5E52]">Surface Finish</p>
                <p className="mt-0.5 font-semibold text-[#3E342B]">{finishOption.label}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#6C5E52]">Traditional Motif</p>
                <p className="mt-0.5 font-semibold text-[#5E5C3E]">{motifOption.label}</p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#6C5E52]">Dimensions</p>
                <p className="mt-0.5 font-mono font-semibold text-[#3E342B]">
                  {activeDimensionsText}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#6C5E52]">Palette</p>
                <p className="mt-0.5 truncate font-semibold text-[#8B5E3C]">
                  {getColorName(primaryHex)} / {getColorName(accentHex)}
                </p>
              </div>
            </div>

            {/* Editable Artisan Production Brief */}
            <div className="rounded-2xl border border-[#DFD3BF] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="studio-production-brief"
                  className="text-xs font-semibold text-[#3E342B]"
                >
                  Artisan Production Brief (Editable)
                </label>
                <div className="flex items-center gap-2">
                  {isBriefManuallyEdited && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomDimensions(selectedCraft.dimensionsBySize[size]);
                        setCustomWidthScale(null);
                        setCustomHeightScale(null);
                        setIsBriefManuallyEdited(false);
                        setBriefSyncStatus(null);
                      }}
                      className="text-[11px] font-medium text-[#6C5E52] hover:text-[#3E342B] hover:underline"
                    >
                      Reset to 3D Spec
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSyncBriefTo3D}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      isBriefManuallyEdited
                        ? 'border-[#8B5E3C] bg-[#8B5E3C] text-white hover:bg-[#744C2F]'
                        : 'border-[#DFD3BF] bg-[#F7F2E8] text-[#8B5E3C] hover:border-[#8B5E3C]'
                    }`}
                  >
                    Sync Brief to 3D
                  </button>
                </div>
              </div>
              <textarea
                id="studio-production-brief"
                rows={3}
                value={productionBrief}
                onChange={(e) => {
                  setIsBriefManuallyEdited(true);
                  setBriefSyncStatus(null);
                  setProductionBrief(e.target.value);
                }}
                placeholder="Describe craft type, colors, motifs, finish, or size and click Sync Brief to 3D..."
                className="mt-2 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs leading-relaxed text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
              />
              {briefSyncStatus && (
                <p className="mt-1.5 text-[11px] font-medium text-[#5E5C3E]">
                  {briefSyncStatus}
                </p>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Step 2 Expanded Controls, Step 3 AI Stylist, Step 4 Match & Quote */}
          <div className="space-y-6 lg:col-span-6">
            {/* STEP 2 — Expanded Customization Controls */}
            <div className="space-y-5 rounded-2xl border border-[#DFD3BF] bg-white p-6">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#5E5C3E]">
                Step 2 — 3D Colors, Material Finish, Motifs & Scale
              </p>

              {/* Primary Base Color (12 Indian Craft Swatches + Custom Color Picker) */}
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#3E342B]">Primary Base Color</span>
                  <span className="font-medium text-[#8B5E3C]">{getColorName(primaryHex)}</span>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {INDIAN_CRAFT_COLORS.map((swatch) => {
                    const selected = primaryHex.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={`p-${swatch.hex}`}
                        type="button"
                        onClick={() => {
                          setIsBriefManuallyEdited(false);
                          setBriefSyncStatus(null);
                          setPrimaryHex(swatch.hex);
                        }}
                        title={swatch.name}
                        className={`group relative flex h-8 w-8 items-center justify-center rounded-full border border-[#3E342B]/25 transition-transform hover:scale-105 ${swatch.bgClass} ${
                          selected ? 'ring-2 ring-[#8B5E3C] ring-offset-2' : ''
                        }`}
                      >
                        {selected && (
                          <Check
                            className={`h-3.5 w-3.5 ${
                              swatch.isLight ? 'text-[#3E342B]' : 'text-white'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}

                  <label
                    title="Pick any custom primary color"
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-1 text-[11px] font-semibold text-[#3E342B] hover:border-[#8B5E3C]"
                  >
                    <input
                      type="color"
                      aria-label="Custom Primary Color Picker"
                      value={primaryHex}
                      onChange={(e) => {
                        setIsBriefManuallyEdited(false);
                        setBriefSyncStatus(null);
                        setPrimaryHex(e.target.value);
                      }}
                      className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span>Custom</span>
                  </label>
                </div>
              </div>

              {/* Accent / Motif Color (12 Indian Craft Swatches + Custom Color Picker) */}
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#3E342B]">Accent & Motif Color</span>
                  <span className="font-medium text-[#5E5C3E]">{getColorName(accentHex)}</span>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {INDIAN_CRAFT_COLORS.map((swatch) => {
                    const selected = accentHex.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={`a-${swatch.hex}`}
                        type="button"
                        onClick={() => {
                          setIsBriefManuallyEdited(false);
                          setBriefSyncStatus(null);
                          setAccentHex(swatch.hex);
                        }}
                        title={swatch.name}
                        className={`group relative flex h-8 w-8 items-center justify-center rounded-full border border-[#3E342B]/25 transition-transform hover:scale-105 ${swatch.bgClass} ${
                          selected ? 'ring-2 ring-[#5E5C3E] ring-offset-2' : ''
                        }`}
                      >
                        {selected && (
                          <Check
                            className={`h-3.5 w-3.5 ${
                              swatch.isLight ? 'text-[#3E342B]' : 'text-white'
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}

                  <label
                    title="Pick any custom accent color"
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-1 text-[11px] font-semibold text-[#3E342B] hover:border-[#8B5E3C]"
                  >
                    <input
                      type="color"
                      aria-label="Custom Accent Color Picker"
                      value={accentHex}
                      onChange={(e) => {
                        setIsBriefManuallyEdited(false);
                        setBriefSyncStatus(null);
                        setAccentHex(e.target.value);
                      }}
                      className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span>Custom</span>
                  </label>
                </div>
              </div>

              {/* Surface Material / Finish (Adjusts PBR roughness & metalness) */}
              <div>
                <p className="text-xs font-semibold text-[#3E342B]">
                  Surface Material / Finish (3D Roughness & Metalness)
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {SURFACE_FINISH_OPTIONS.map((opt) => {
                    const active = surfaceFinish === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setIsBriefManuallyEdited(false);
                          setBriefSyncStatus(null);
                          setSurfaceFinish(opt.id);
                        }}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#8B5E3C] bg-[#8B5E3C] text-white'
                            : 'border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:border-[#8B5E3C]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Expanded Traditional Indian Motif Palette (10 Motifs mapped onto 3D CanvasTexture) */}
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#3E342B]">
                    Traditional Indian Motif (3D CanvasTexture)
                  </span>
                  <span className="font-medium text-[#5E5C3E]">{motifOption.label}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {TRADITIONAL_MOTIFS.map((m) => {
                    const active = motif === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setIsBriefManuallyEdited(false);
                          setBriefSyncStatus(null);
                          setMotif(m.id);
                        }}
                        className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'border-[#5E5C3E] bg-[#5E5C3E] text-white'
                            : 'border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:border-[#5E5C3E]'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pattern Density / Scale Slider + Size Toggle */}
              <div className="grid grid-cols-1 gap-4 border-t border-[#E9DDC8] pt-4 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#3E342B]">Pattern Density / Scale</span>
                    <span className="font-mono font-semibold text-[#8B5E3C]">
                      {patternDensity.toFixed(1)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={2.2}
                    step={0.1}
                    value={patternDensity}
                    onChange={(e) => setPatternDensity(Number(e.target.value))}
                    className="mt-2.5 w-full accent-[#8B5E3C]"
                  />
                </div>

                <div>
                  <p className="text-xs font-semibold text-[#3E342B]">Size</p>
                  <div className="mt-2 flex gap-1.5 rounded-lg bg-[#E9DDC8] p-1">
                    {SIZE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setCustomDimensions(selectedCraft.dimensionsBySize[opt.id]);
                          setCustomWidthScale(null);
                          setCustomHeightScale(null);
                          setIsBriefManuallyEdited(false);
                          setBriefSyncStatus(null);
                          setSize(opt.id);
                        }}
                        className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors ${
                          size === opt.id
                            ? 'bg-white text-[#3E342B] shadow-sm'
                            : 'text-[#6C5E52] hover:text-[#3E342B]'
                        }`}
                      >
                        {opt.id}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* STEP 3 — Optional AI Design Assistant (<0.8s instant auto-styling) */}
            <div className="space-y-3 rounded-2xl border border-[#DFD3BF] bg-[#F7F2E8] p-5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[#3E342B]">
                <Wand2 className="h-3.5 w-3.5 text-[#8B5E3C]" />
                <span>Step 3 — Ask AI to Enhance or Auto-Style (Optional)</span>
              </p>

              <div className="flex flex-wrap gap-1.5">
                {AI_STYLE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={aiStyling}
                    onClick={() => applyAiPresetOrPrompt(preset)}
                    className="rounded-full border border-[#DFD3BF] bg-white px-3 py-1 text-[11px] font-semibold text-[#3E342B] transition-colors hover:border-[#8B5E3C] hover:text-[#8B5E3C] disabled:opacity-60"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleApplyAiPrompt();
                    }
                  }}
                  placeholder="e.g., 'Royal festive brass mandala', 'Indigo heritage ikat'..."
                  className="min-w-0 flex-1 rounded-lg border border-[#DFD3BF] bg-white px-3 py-2 text-xs text-[#3E342B] placeholder:text-[#8A7B6D] focus:border-[#8B5E3C] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={aiStyling}
                  onClick={handleApplyAiPrompt}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#5E5C3E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4B4930] disabled:opacity-60"
                >
                  {aiStyling ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Styling...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Enhance 3D Look</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* STEP 4 — Match with an Artisan (Quote & Artisan hidden until clicked) */}
            {!matchRevealed ? (
              <div className="rounded-2xl border border-[#DFD3BF] bg-[#E9DDC8]/65 p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[#5E5C3E]">
                      Step 4 — Ready for Workshop Pairing
                    </p>
                    <h2 className="mt-0.5 font-display text-lg font-semibold text-[#3E342B]">
                      Match Your {size} {selectedCraft.label}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6C5E52]">
                      Pair your 3D design with a verified artisan studio to reveal crafting timeline and transparent ₹ pricing.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {onSaveDesign && (
                      <button
                        type="button"
                        onClick={handleSaveDesignClick}
                        aria-pressed={isCurrentDesignSaved}
                        title={
                          isCurrentDesignSaved
                            ? 'Click to remove from Saved Designs'
                            : 'Save this design'
                        }
                        className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border px-4 py-3 text-sm font-semibold transition-colors ${
                          isCurrentDesignSaved
                            ? 'border-[#5E5C3E] bg-[#5E5C3E] text-white hover:bg-[#4B4930]'
                            : 'border-[#8B5E3C]/50 bg-white text-[#8B5E3C] hover:bg-[#8B5E3C]/10'
                        }`}
                      >
                        {isCurrentDesignSaved ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          <Bookmark className="h-4 w-4" />
                        )}
                        <span>{isCurrentDesignSaved ? 'Design Saved!!' : 'Save Design'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleMatchWithArtisan}
                      className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#8B5E3C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#744C2F]"
                    >
                      <UserCheck className="h-4 w-4" />
                      <span>Match with an Artisan</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              matchedArtisan && (
                <form
                  onSubmit={handleSubmitOrderRequest}
                  className="space-y-5 rounded-2xl border border-[#DFD3BF] bg-white p-6"
                >
                  {/* Matched Artisan Card */}
                  <div className="space-y-3 border-b border-[#E9DDC8] pb-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
                          userLocation.isGpsActive
                            ? 'bg-[#2A6F68]/15 text-[#2A6F68]'
                            : 'bg-[#A3A17A]/20 text-[#5E5C3E]'
                        }`}
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>
                          {userLocation.isGpsActive
                            ? `Best Local Match • ${formatDistanceKm(matchedDistanceKm)}`
                            : `Specialty Match • ${userLocation.city}`}
                        </span>
                      </span>

                      {!userLocation.isGpsActive && (
                        <button
                          type="button"
                          onClick={onRequestGps}
                          disabled={isRequestingGps}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A6F68]/40 bg-[#F7F2E8] px-2.5 py-1 text-[11px] font-semibold text-[#2A6F68] transition-colors hover:bg-[#2A6F68] hover:text-white disabled:opacity-60"
                        >
                          {isRequestingGps ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Navigation className="h-3 w-3" />
                          )}
                          <span>
                            {isRequestingGps
                              ? 'Locating…'
                              : 'Enable GPS for closer matches'}
                          </span>
                        </button>
                      )}
                    </div>

                    {geoNotice && (
                      <p className="rounded-lg border border-[#DFD3BF] bg-[#FAF6F0] px-3 py-1.5 text-[11px] text-[#6C5E52]">
                        {geoNotice}
                      </p>
                    )}

                    <div className="flex items-start gap-4 rounded-xl border border-[#DFD3BF] bg-[#F7F2E8] p-3.5">
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-[#DFD3BF]">
                        <CraftArtwork
                          artworkKey={matchedArtisan.portraitKey}
                          title={matchedArtisan.name}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#8B5E3C]">
                          {matchedArtisan.workshopName}
                        </p>
                        <h3 className="font-display text-lg font-semibold text-[#3E342B]">
                          {matchedArtisan.name}
                        </h3>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-[#6C5E52]">
                          <MapPin className="h-3 w-3 shrink-0 text-[#8B5E3C]" />
                          <span>
                            {matchedArtisan.city}, {matchedArtisan.state} ·{' '}
                            {formatDistanceKm(matchedDistanceKm)} ·{' '}
                            {matchedArtisan.yearsExperience} yrs experience
                          </span>
                        </p>
                        <p className="mt-1 text-[11px] font-medium text-[#5E5C3E]">
                          {matchReason}
                        </p>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="studio-artisan-switcher"
                        className="block text-[11px] font-medium text-[#6C5E52]"
                      >
                        Switch Artisan Studio:
                      </label>
                      <select
                        id="studio-artisan-switcher"
                        value={matchedArtisan.id}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setArtisanManuallySwitched(true);
                          setSelectedArtisanId(nextId);
                          const chosen = artisans.find((a) => a.id === nextId);
                          if (chosen) {
                            setMatchReason(`Selected Studio · ${chosen.craftTradition}`);
                          }
                        }}
                        className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs font-medium text-[#3E342B]"
                      >
                        {artisans.map((art) => {
                          const dist = getDistanceKm(
                            userLocation.lat,
                            userLocation.lng,
                            art.lat,
                            art.lng,
                          );
                          return (
                            <option key={art.id} value={art.id}>
                              {art.name} — {art.craftTradition} ({art.city} ·{' '}
                              {formatDistanceKm(dist)})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>

                  {/* Dynamic Quote & Timeline */}
                  <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#DFD3BF] bg-[#F7F2E8] p-4 sm:grid-cols-2">
                    <div>
                      <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#6C5E52]">
                        <Clock className="h-3.5 w-3.5 text-[#8B5E3C]" />
                        <span>Estimated Timeline</span>
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#3E342B]">
                        {selectedCraft.timelineBySize[size]}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#6C5E52]">
                        {activeDimensionsText}
                      </p>
                    </div>
                    <div className="sm:text-right">
                      <p className="text-[11px] font-medium text-[#6C5E52]">
                        Custom Price Quote ({size} · {finishOption.label})
                      </p>
                      <p className="mt-0.5 font-mono text-2xl font-semibold tabular-nums text-[#8B5E3C]">
                        ₹{dynamicQuoteINR.toLocaleString('en-IN')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#5E5C3E]">
                        ~88% direct payout to {matchedArtisan.workshopName}
                      </p>
                    </div>
                  </div>

                  {submitSuccess ? (
                    <div className="rounded-xl border border-[#A3A17A] bg-[#F1F0E4] p-4 text-xs text-[#3E342B]">
                      <div className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#5E5C3E]" />
                        <div>
                          <p className="font-semibold">{submitSuccess}</p>
                          <button
                            type="button"
                            onClick={onOpenOrderTracking}
                            className="mt-2 font-semibold text-[#8B5E3C] underline"
                          >
                            Open Order Tracking →
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <input
                          type="text"
                          required
                          placeholder="Your Name *"
                          value={buyerName}
                          onChange={(e) => setBuyerName(e.target.value)}
                          className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs"
                        />
                        <input
                          type="email"
                          placeholder="Email"
                          value={buyerEmail}
                          onChange={(e) => setBuyerEmail(e.target.value)}
                          className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs"
                        />
                        <input
                          type="tel"
                          placeholder="Phone"
                          value={buyerPhone}
                          onChange={(e) => setBuyerPhone(e.target.value)}
                          className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs"
                        />
                      </div>

                      <div className="flex gap-2 rounded-lg bg-[#E9DDC8] p-1 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => setCommissionMode('quote')}
                          className={`flex-1 rounded-md px-3 py-1.5 ${
                            commissionMode === 'quote'
                              ? 'bg-white text-[#3E342B] shadow-sm'
                              : 'text-[#6C5E52]'
                          }`}
                        >
                          Request Custom Quote
                        </button>
                        <button
                          type="button"
                          onClick={() => setCommissionMode('pay_now')}
                          className={`flex-1 rounded-md px-3 py-1.5 ${
                            commissionMode === 'pay_now'
                              ? 'bg-white text-[#3E342B] shadow-sm'
                              : 'text-[#6C5E52]'
                          }`}
                        >
                          Commission & Pay Now
                        </button>
                      </div>

                      {commissionMode === 'pay_now' && (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <input
                              type="text"
                              required
                              placeholder="Street Address *"
                              value={shippingAddress}
                              onChange={(e) => setShippingAddress(e.target.value)}
                              className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs sm:col-span-2"
                            />
                            <input
                              type="text"
                              placeholder="City & PIN"
                              value={`${city} ${pincode}`}
                              onChange={(e) => {
                                const parts = e.target.value.split(' ');
                                setCity(parts[0] || '');
                                if (parts[1]) setPincode(parts[1]);
                              }}
                              className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs"
                            />
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {(
                              ['UPI', 'Card', 'NetBanking', 'Cash on Delivery'] as PaymentMethod[]
                            ).map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setPaymentMethod(m)}
                                className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                                  paymentMethod === m
                                    ? 'border-[#8B5E3C] bg-[#8B5E3C] text-white'
                                    : 'border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B]'
                                }`}
                              >
                                {m}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {submitError && <p className="text-xs text-red-700">{submitError}</p>}

                      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                        {onSaveDesign && (
                          <button
                            type="button"
                            onClick={handleSaveDesignClick}
                            aria-pressed={isCurrentDesignSaved}
                            title={
                              isCurrentDesignSaved
                                ? 'Click to remove from Saved Designs'
                                : 'Save this design'
                            }
                            className={`inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border px-4 py-3 text-sm font-semibold transition-colors ${
                              isCurrentDesignSaved
                                ? 'border-[#5E5C3E] bg-[#5E5C3E] text-white hover:bg-[#4B4930]'
                                : 'border-[#8B5E3C]/50 bg-white text-[#8B5E3C] hover:bg-[#8B5E3C]/10'
                            }`}
                          >
                            {isCurrentDesignSaved ? (
                              <Check className="h-4 w-4" />
                            ) : (
                              <Bookmark className="h-4 w-4" />
                            )}
                            <span>{isCurrentDesignSaved ? 'Design Saved ✓' : 'Save Design'}</span>
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={submitting}
                          onClick={(e) => {
                            if (!currentUser && onRequestAuth) {
                              e.preventDefault();
                              onRequestAuth(
                                'Sign in to submit your custom brief to an artisan',
                                (session) => {
                                  void executeSubmitOrderRequest(session);
                                },
                              );
                            }
                          }}
                          className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#8B5E3C] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#744C2F] disabled:opacity-60"
                        >
                          <Palette className="h-4 w-4" />
                          <span>
                            {submitting
                              ? 'Submitting Request...'
                              : commissionMode === 'pay_now'
                                ? `Submit Custom Order Request · Pay ₹${dynamicQuoteINR.toLocaleString('en-IN')}`
                                : 'Submit Custom Order Request'}
                          </span>
                        </button>
                      </div>
                    </>
                  )}
                </form>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};
