import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  Box,
  Check,
  CheckCircle2,
  Clock,
  Info,
  LampFloor,
  Layers,
  Loader2,
  MapPin,
  MessageSquarePlus,
  Navigation,
  Palette,
  RotateCcw,
  Send,
  ShoppingBag,
  Sparkles,
  Undo2,
  UserCheck,
  Wand2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ConceptBlueprintView } from './ConceptBlueprintView';
import { Craft3DViewer } from './Craft3DViewer';
import { CraftArtwork } from './CraftArtwork';
import { normalizeLanguageCode } from '../i18n/config';
import {
  ensureBlueprintTranslation,
  getLocalizedBlueprint,
} from '../lib/contentTranslationService';
import { computeDesignConfigKey } from '../utils/designConfigKey';
import { hasDrawableSvgGeometry, sanitizeConceptSvg } from '../utils/designSpecSchema';
import {
  formatDistanceKm,
  getDistanceKm,
  type UserLocation,
} from '../utils/geolocation';
import type {
  Artisan,
  CraftCategory,
  DesignBlueprint,
  PaymentMethod,
  SavedCustomDesign,
  StudioCraftId,
  StudioSizeId,
  SupportedLanguage,
  SurfaceFinishType,
  ThreeDConfig,
  ThreeDMaterial,
  ThreeDMotif,
  UserSession,
} from '../types/craftmitra';

interface CustomStudioScratchViewProps {
  artisans: Artisan[];
  localizedArtisans?: Artisan[];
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
  { id: 'floral', label: 'Floral Relief', priceAdderINR: 250 },
  { id: 'geometric', label: 'Geometric Pattern', priceAdderINR: 200 },
  { id: 'tribal', label: 'Tribal Linework', priceAdderINR: 250 },
  { id: 'wave', label: 'Coastal Wave', priceAdderINR: 200 },
];

const SIZE_OPTIONS: Array<{ id: StudioSizeId; multiplier: number; scale: number }> = [
  { id: 'Small', multiplier: 0.82, scale: 0.84 },
  { id: 'Medium', multiplier: 1.0, scale: 1.0 },
  { id: 'Large', multiplier: 1.28, scale: 1.24 },
];

const NATURAL_LANGUAGE_EXAMPLES = [
  'Create a terracotta vase inspired by traditional Kerala architecture, with intricate floral patterns.',
  'I want a wooden wall hanging shaped like a peacock, with traditional Indian detailing in emerald and antique gold.',
  'Design a handwoven cotton tote bag with indigo geometric patterns and a minimalist finish.',
  'A hammered brass table lamp with perforated temple arch cutouts and warm ambient glow.',
];

const REFINEMENT_SUGGESTIONS = [
  'Use emerald green and antique gold accents',
  'Make the patterns more intricate',
  'Increase the height to 40 cm',
  'Switch finish to matte clay',
];

function inferSurfaceFinishFromConfig(cfg: ThreeDConfig): SurfaceFinishType {
  if (cfg.surfaceFinish) return cfg.surfaceFinish;
  switch (cfg.materialType) {
    case 'brass':
      return 'hammered_brass';
    case 'terracotta':
      return 'matte_clay';
    case 'ceramic':
    case 'recycled_glass':
      return cfg.finishRoughness > 0.55 ? 'matte_clay' : 'glazed_ceramic';
    case 'wood':
      return cfg.finishRoughness > 0.55 ? 'raw_handloom' : 'polished_rosewood';
    default:
      return 'glazed_ceramic';
  }
}

function mapShapeToSavedCraftId(shape: string): StudioCraftId {
  if (shape === 'vase' || shape === 'bowl' || shape === 'plate') return 'vase';
  if (shape === 'lamp') return 'lamp';
  if (shape === 'textile' || shape === 'canvas') return 'textile';
  if (shape === 'tote') return 'tote';
  return 'sculpture';
}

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

  // Strip structured finish/craft-title phrases before color matching so finish names
  // like "Polished Rosewood" or craft titles like "Brass / Wood Sculpture" do not masquerade as colors.
  const colorScanText = lower
    .replace(/\bcrafted in [^,;.]*?\bfinish\b/gi, ' ')
    .replace(
      /\bin (?:matte clay|glazed ceramic|hammered brass|raw handloom weave|raw handloom|polished rosewood)\b/gi,
      ' ',
    )
    .replace(/\bbrass\s*\/\s*wood\s*sculpture\b/gi, ' ');

  // Detect explicit #RRGGBB hex codes in structured brief clauses (e.g. from custom color pickers)
  const hexPrimaryMatch = briefText.match(
    /(#[0-9a-f]{6})\s+(?:primary\s+body|primary|base)\b/i,
  );
  const hexAccentMatch = briefText.match(
    /(#[0-9a-f]{6})\s+(?:accent\s+trim|accent|trim)\b/i,
  );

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
    while ((match = rule.regex.exec(colorScanText)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      const surrounding = colorScanText.slice(
        Math.max(0, start - 20),
        Math.min(colorScanText.length, end + 24),
      );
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

  if (hexPrimaryMatch?.[1]) {
    updates.primaryHex = hexPrimaryMatch[1].toUpperCase();
  }
  if (hexAccentMatch?.[1]) {
    updates.accentHex = hexAccentMatch[1].toUpperCase();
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

  // 4. Surface Finish detection (strip craft titles so "Brass / Wood Sculpture" doesn't override chosen finish)
  const finishScanText = lower.replace(/\bbrass\s*\/\s*wood\s*sculpture\b/gi, ' ');
  if (/\b(glazed ceramic|glossy|glazed|ceramic|porcelain|shiny|lustrous|enamel)\b/.test(finishScanText)) {
    updates.surfaceFinish = 'glazed_ceramic';
    updates.appliedLabels.push('Glazed Ceramic');
  } else if (/\b(matte clay|matte|unglazed|earthen)\b/.test(finishScanText)) {
    updates.surfaceFinish = 'matte_clay';
    updates.appliedLabels.push('Matte Clay');
  } else if (/\b(hammered brass|hammered|brass|metal|metallic|dhokra|cast brass)\b/.test(finishScanText)) {
    updates.surfaceFinish = 'hammered_brass';
    updates.appliedLabels.push('Hammered Brass');
  } else if (/\b(polished rosewood|wood|wooden|rosewood|polished|lacquer|teak)\b/.test(finishScanText)) {
    updates.surfaceFinish = 'polished_rosewood';
    updates.appliedLabels.push('Polished Rosewood');
  } else if (/\b(raw handloom|handloom|woven|weave|cotton|khadi|linen|raw)\b/.test(finishScanText)) {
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
  craftId: StudioCraftId | null,
  craftCategory: CraftCategory | undefined,
  finishId: SurfaceFinishType,
  userLocation: UserLocation,
  promptKeywordsText = '',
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

  const categoryKeywords: Record<CraftCategory, string[]> = {
    Pottery: ['potter', 'ceramic', 'clay', 'terracotta', 'kiln', 'glaze'],
    'Paintings & Drawings': ['paint', 'mural', 'madhubani', 'warli', 'gond', 'kalamkari', 'art'],
    'Wood & Brass': ['wood', 'carv', 'brass', 'metal', 'dhokra', 'lacquer', 'inlay'],
    Textiles: ['textile', 'loom', 'weave', 'cotton', 'silk', 'block', 'dye', 'tote'],
    Gifts: ['gift', 'craft', 'artisan', 'decor', 'handcrafted'],
    'Trash into Art': ['upcycl', 'reclaim', 'recycl', 'lamp', 'glass', 'scrap'],
  };

  const finishKeywords: Record<SurfaceFinishType, string[]> = {
    glazed_ceramic: ['glaze', 'quartz', 'glass', 'ceramic', 'cobalt'],
    matte_clay: ['clay', 'terracotta', 'potter', 'earth'],
    hammered_brass: ['brass', 'copper', 'bell metal', 'dhokra', 'foundry'],
    polished_rosewood: ['wood', 'lathe', 'lacquer', 'shellac', 'teak'],
    raw_handloom: ['handloom', 'cotton', 'silk', 'dye', 'indigo', 'weave'],
  };

  const baseCriteria = craftId
    ? craftCriteria[craftId]
    : {
        primaryCategory: craftCategory ?? 'Gifts',
        secondaryCategory: undefined,
        keywords: categoryKeywords[craftCategory ?? 'Gifts'] ?? [],
        reason: craftCategory
          ? `Matched for ${craftCategory} Craftsmanship`
          : 'Matched for Custom Craft Expertise',
      };
  const fKeywords = finishKeywords[finishId] ?? [];
  const promptTokens = promptKeywordsText
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 4)
    .slice(0, 10);

  const scored = artisans.map((artisan) => {
    let specialtyScore = 0;

    if (artisan.specialties.includes(baseCriteria.primaryCategory)) {
      specialtyScore += 100;
    } else if (
      baseCriteria.secondaryCategory &&
      artisan.specialties.includes(baseCriteria.secondaryCategory)
    ) {
      specialtyScore += 55;
    }

    const profileText = `${artisan.craftTradition} ${artisan.bio}`.toLowerCase();
    for (const kw of baseCriteria.keywords) {
      if (profileText.includes(kw)) {
        specialtyScore += 18;
      }
    }
    for (const fkw of fKeywords) {
      if (profileText.includes(fkw)) {
        specialtyScore += 12;
      }
    }
    for (const tok of promptTokens) {
      if (profileText.includes(tok)) {
        specialtyScore += 10;
      }
    }

    const distanceKm = getDistanceKm(
      userLocation.lat,
      userLocation.lng,
      artisan.lat,
      artisan.lng,
    );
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
    reason: baseCriteria.reason,
  };
}

interface AiErrorState {
  message: string;
  code: string;
  retryable: boolean;
}

interface RefinementTurn {
  id: string;
  role: 'buyer' | 'assistant';
  text: string;
  changedFields?: string[];
}

interface DesignSnapshot {
  blueprint: DesignBlueprint;
  threeDConfig: ThreeDConfig;
  estimatedPriceINR: number | null;
  leadTimeDays: number | null;
}

export const CustomStudioScratchView: React.FC<CustomStudioScratchViewProps> = ({
  artisans,
  localizedArtisans,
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
  const { t, i18n } = useTranslation();
  const currentLanguage: SupportedLanguage =
    normalizeLanguageCode(i18n.resolvedLanguage || i18n.language) ?? 'en';
  const [blueprintTranslationVersion, setBlueprintTranslationVersion] = useState(0);
  const displayArtisanById = useMemo(
    () => new Map((localizedArtisans ?? artisans).map((a) => [a.id, a])),
    [localizedArtisans, artisans],
  );
  // Natural-language AI Craft Studio state (primary flow)
  const [designPrompt, setDesignPrompt] = useState('');
  const [preferredCategory, setPreferredCategory] = useState<CraftCategory | ''>('');
  const [materialPreference, setMaterialPreference] = useState('');
  const [interpreting, setInterpreting] = useState(false);
  const [interpretError, setInterpretError] = useState<AiErrorState | null>(null);
  const [aiBlueprint, setAiBlueprint] = useState<DesignBlueprint | null>(null);
  const [aiThreeDConfig, setAiThreeDConfig] = useState<ThreeDConfig | null>(null);
  const [aiEstimatedPriceINR, setAiEstimatedPriceINR] = useState<number | null>(null);
  const [aiLeadTimeDays, setAiLeadTimeDays] = useState<number | null>(null);
  const [aiRecommendedArtisanId, setAiRecommendedArtisanId] = useState<string | null>(null);

  // Multi-turn conversational refinement state
  const [refineInput, setRefineInput] = useState('');
  const [refining, setRefining] = useState(false);
  const [refineError, setRefineError] = useState<AiErrorState | null>(null);
  const [refinementHistory, setRefinementHistory] = useState<RefinementTurn[]>([]);
  const [undoSnapshots, setUndoSnapshots] = useState<DesignSnapshot[]>([]);

  // Optional base template selection
  const [selectedCraftId, setSelectedCraftId] = useState<StudioCraftId | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);

  // Live 3D / Blueprint customization controls
  const [primaryHex, setPrimaryHex] = useState('#C85A32');
  const [secondaryHex, setSecondaryHex] = useState('#B8860B');
  const [accentHex, setAccentHex] = useState('#B8860B');
  const [surfaceFinish, setSurfaceFinish] = useState<SurfaceFinishType>('glazed_ceramic');
  const [motif, setMotif] = useState<ThreeDMotif>('jaipuri');
  const [patternDensity, setPatternDensity] = useState(1.1);
  const [size, setSize] = useState<StudioSizeId>('Medium');
  const [customDimensions, setCustomDimensions] = useState<string>('36 cm H × 22 cm Ø');
  const [customWidthScale, setCustomWidthScale] = useState<number | null>(null);
  const [customHeightScale, setCustomHeightScale] = useState<number | null>(null);
  const [lampGlowEnabled, setLampGlowEnabled] = useState(true);
  const [hasManualFinishEdit, setHasManualFinishEdit] = useState(false);

  // Two-Way Editable Artisan Production Brief
  const [productionBrief, setProductionBrief] = useState('');
  const [isBriefManuallyEdited, setIsBriefManuallyEdited] = useState(false);
  const [briefSyncStatus, setBriefSyncStatus] = useState<string | null>(null);
  const lastBaselineBriefRef = useRef<string>('');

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
    if (!designToLoad) return;
    const craftTemplate =
      BASE_CRAFTS.find((c) => c.id === designToLoad.craftType) ?? BASE_CRAFTS[0];
    setAiBlueprint(null);
    setAiThreeDConfig(null);
    setAiEstimatedPriceINR(null);
    setAiLeadTimeDays(null);
    setAiRecommendedArtisanId(designToLoad.artisanId ?? null);
    setInterpretError(null);
    setRefineError(null);
    setRefinementHistory([]);
    setUndoSnapshots([]);
    setSelectedCraftId(craftTemplate.id);
    setPrimaryHex(designToLoad.primaryColor);
    setSecondaryHex(designToLoad.accentColor);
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
    lastBaselineBriefRef.current = designToLoad.productionBrief;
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

  const hasActiveDesign = Boolean(selectedCraft || (aiBlueprint && aiThreeDConfig));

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
    if (aiBlueprint) {
      return customDimensions || aiBlueprint.dimensionsText;
    }
    if (!selectedCraft) return '';
    return customDimensions || selectedCraft.dimensionsBySize[size];
  }, [aiBlueprint, customDimensions, selectedCraft, size]);

  const activeBlueprint: DesignBlueprint | null = useMemo(() => {
    if (!aiBlueprint) return null;

    if (aiBlueprint.previewMode === 'concept_visual') {
      return {
        ...aiBlueprint,
        dimensionsText: activeDimensionsText || aiBlueprint.dimensionsText,
        artisanInstructions: productionBrief.trim() || aiBlueprint.artisanInstructions,
      };
    }

    return {
      ...aiBlueprint,
      primaryHex,
      secondaryHex,
      accentHex,
      primaryColorName:
        primaryHex.toLowerCase() === aiBlueprint.primaryHex.toLowerCase()
          ? aiBlueprint.primaryColorName
          : getColorName(primaryHex),
      secondaryColorName:
        secondaryHex.toLowerCase() === aiBlueprint.secondaryHex.toLowerCase()
          ? aiBlueprint.secondaryColorName
          : getColorName(secondaryHex),
      dimensionsText: activeDimensionsText || aiBlueprint.dimensionsText,
      artisanInstructions: productionBrief.trim() || aiBlueprint.artisanInstructions,
    };
  }, [
    activeDimensionsText,
    aiBlueprint,
    accentHex,
    primaryHex,
    productionBrief,
    secondaryHex,
  ]);

  const liveThreeDConfig: ThreeDConfig | null = useMemo(() => {
    if (aiThreeDConfig) {
      const sizeAdjustedHeight =
        customHeightScale ??
        clampStudioScale(aiThreeDConfig.heightScale * (size === 'Medium' ? 1 : sizeOption.scale));
      const sizeAdjustedWidth =
        customWidthScale ??
        clampStudioScale(aiThreeDConfig.widthScale * (size === 'Medium' ? 1 : sizeOption.scale));
      return {
        ...aiThreeDConfig,
        materialType: hasManualFinishEdit ? finishOption.materialType : aiThreeDConfig.materialType,
        patternMotif: motif,
        primaryHex,
        secondaryHex,
        accentHex,
        heightScale: sizeAdjustedHeight,
        widthScale: sizeAdjustedWidth,
        finishRoughness: hasManualFinishEdit
          ? finishOption.roughness
          : aiThreeDConfig.finishRoughness,
        finishMetalness: hasManualFinishEdit
          ? finishOption.metalness
          : aiThreeDConfig.finishMetalness,
        patternDensity,
        surfaceFinish: hasManualFinishEdit
          ? surfaceFinish
          : (aiThreeDConfig.surfaceFinish ?? surfaceFinish),
        lampGlowEnabled,
        ...(activeBlueprint ? { designBlueprint: activeBlueprint } : {}),
      };
    }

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
      previewMode: 'editable_3d',
    };
  }, [
    accentHex,
    activeBlueprint,
    aiThreeDConfig,
    customHeightScale,
    customWidthScale,
    finishOption.materialType,
    finishOption.metalness,
    finishOption.roughness,
    hasManualFinishEdit,
    lampGlowEnabled,
    motif,
    patternDensity,
    primaryHex,
    secondaryHex,
    selectedCraft,
    size,
    sizeOption.scale,
    surfaceFinish,
  ]);

  const activeCraftTitle = useMemo(() => {
    if (activeBlueprint) return activeBlueprint.title;
    if (selectedCraft) return `Custom ${size} ${selectedCraft.label}`;
    return 'Custom Craft Design';
  }, [activeBlueprint, selectedCraft, size]);

  useEffect(() => {
    void ensureBlueprintTranslation({
      blueprint: activeBlueprint,
      lang: currentLanguage,
      onUpdated: () => setBlueprintTranslationVersion((v) => v + 1),
    });
  }, [activeBlueprint, currentLanguage]);

  const displayBlueprint = useMemo(
    () => (activeBlueprint ? getLocalizedBlueprint(activeBlueprint, currentLanguage) : null),
    [activeBlueprint, currentLanguage, blueprintTranslationVersion],
  );

  const displayCraftTitle = useMemo(() => {
    if (displayBlueprint) return displayBlueprint.title;
    return activeCraftTitle;
  }, [displayBlueprint, activeCraftTitle]);

  const activeCategory: CraftCategory = useMemo(() => {
    if (activeBlueprint) return activeBlueprint.craftCategory;
    if (selectedCraft) return selectedCraft.category;
    return 'Gifts';
  }, [activeBlueprint, selectedCraft]);

  // Auto-update Production Brief ONLY when using a template and user hasn't manually edited/synced
  useEffect(() => {
    if (aiBlueprint || !selectedCraft || isBriefManuallyEdited) return;
    const nextBrief = buildProductionBrief(
      selectedCraft,
      primaryHex,
      accentHex,
      finishOption.label,
      motifOption.label,
      size,
    );
    lastBaselineBriefRef.current = nextBrief;
    setProductionBrief(nextBrief);
  }, [
    accentHex,
    aiBlueprint,
    finishOption.label,
    isBriefManuallyEdited,
    motifOption.label,
    primaryHex,
    selectedCraft,
    size,
  ]);

  const effectiveBrief = useMemo(() => {
    if (productionBrief.trim()) return productionBrief;
    if (activeBlueprint) return activeBlueprint.artisanInstructions;
    if (!selectedCraft) return '';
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
    activeBlueprint,
    finishOption.label,
    motifOption.label,
    primaryHex,
    productionBrief,
    selectedCraft,
    size,
  ]);

  const dynamicQuoteINR = useMemo(() => {
    if (aiBlueprint && aiEstimatedPriceINR) {
      const scaled = aiEstimatedPriceINR * sizeOption.multiplier;
      return Math.max(500, Math.round(scaled / 50) * 50);
    }
    if (!selectedCraft) return 0;
    const raw =
      (selectedCraft.basePriceINR +
        finishOption.priceAdderINR +
        motifOption.priceAdderINR) *
      sizeOption.multiplier;
    return Math.round(raw / 50) * 50;
  }, [
    aiBlueprint,
    aiEstimatedPriceINR,
    finishOption.priceAdderINR,
    motifOption.priceAdderINR,
    selectedCraft,
    sizeOption.multiplier,
  ]);

  const activeTimelineLabel = useMemo(() => {
    if (aiLeadTimeDays) {
      return `${aiLeadTimeDays}–${aiLeadTimeDays + 3} days bespoke crafting`;
    }
    if (selectedCraft) return selectedCraft.timelineBySize[size];
    return '7–12 days artisanal crafting';
  }, [aiLeadTimeDays, selectedCraft, size]);

  const matchedArtisan = useMemo(() => {
    if (!matchRevealed || !selectedArtisanId) return null;
    return artisans.find((a) => a.id === selectedArtisanId) ?? artisans[0] ?? null;
  }, [artisans, matchRevealed, selectedArtisanId]);

  const displayMatchedArtisan = useMemo(() => {
    if (!matchedArtisan) return null;
    return displayArtisanById.get(matchedArtisan.id) ?? matchedArtisan;
  }, [matchedArtisan, displayArtisanById]);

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
    if (!matchRevealed || !hasActiveDesign || artisanManuallySwitched) return;
    if (aiRecommendedArtisanId && artisans.some((a) => a.id === aiRecommendedArtisanId)) {
      const rec = artisans.find((a) => a.id === aiRecommendedArtisanId)!;
      setSelectedArtisanId(rec.id);
      setMatchReason(`AI Workshop Match · ${rec.craftTradition}`);
      return;
    }
    const resolved = resolveArtisanForStudio(
      artisans,
      selectedCraft?.id ?? null,
      activeCategory,
      surfaceFinish,
      userLocation,
      `${activeBlueprint?.suggestedMaterial ?? ''} ${activeBlueprint?.handicraftType ?? ''}`,
    );
    setSelectedArtisanId(resolved.artisan.id);
    setMatchReason(resolved.reason);
  }, [
    activeBlueprint?.handicraftType,
    activeBlueprint?.suggestedMaterial,
    activeCategory,
    aiRecommendedArtisanId,
    artisanManuallySwitched,
    artisans,
    hasActiveDesign,
    matchRevealed,
    selectedCraft,
    surfaceFinish,
    userLocation,
  ]);

  const applyAiDesignToControls = (
    blueprint: DesignBlueprint,
    threeDConfig: ThreeDConfig,
    estimatedPriceINR: number | null,
    leadTimeDays: number | null,
  ) => {
    setSelectedCraftId(null);
    setAiBlueprint(blueprint);
    setAiThreeDConfig(threeDConfig);
    setAiEstimatedPriceINR(estimatedPriceINR);
    setAiLeadTimeDays(leadTimeDays);
    setPrimaryHex(threeDConfig.primaryHex);
    setSecondaryHex(threeDConfig.secondaryHex);
    setAccentHex(threeDConfig.accentHex);
    setSurfaceFinish(inferSurfaceFinishFromConfig(threeDConfig));
    setMotif(threeDConfig.patternMotif);
    setPatternDensity(threeDConfig.patternDensity ?? 1.1);
    setSize('Medium');
    setCustomDimensions(blueprint.dimensionsText);
    setCustomWidthScale(threeDConfig.widthScale);
    setCustomHeightScale(threeDConfig.heightScale);
    setLampGlowEnabled(threeDConfig.lampGlowEnabled ?? true);
    setHasManualFinishEdit(false);
    lastBaselineBriefRef.current = blueprint.artisanInstructions;
    setIsBriefManuallyEdited(true);
    setBriefSyncStatus(null);
    setProductionBrief(blueprint.artisanInstructions);
  };

  const buildSyntheticBlueprintFromTemplate = (): {
    blueprint: DesignBlueprint;
    threeDConfig: ThreeDConfig;
  } | null => {
    if (activeBlueprint && liveThreeDConfig) {
      return { blueprint: activeBlueprint, threeDConfig: liveThreeDConfig };
    }
    if (!selectedCraft || !liveThreeDConfig) return null;
    const blueprint: DesignBlueprint = {
      title: `Custom ${size} ${selectedCraft.label}`,
      description: effectiveBrief,
      handicraftType: selectedCraft.label,
      craftCategory: selectedCraft.category,
      suggestedMaterial: finishOption.label,
      finishAndTexture: finishOption.label,
      dimensionsText: activeDimensionsText,
      primaryColorName: getColorName(primaryHex),
      secondaryColorName: getColorName(accentHex),
      primaryHex,
      secondaryHex: accentHex,
      accentHex,
      patternsAndDetails: motif === 'none' ? [] : [motifOption.label],
      traditionalInfluences: motif === 'none' ? [] : [motifOption.label],
      artisanInstructions: effectiveBrief,
      previewMode: liveThreeDConfig.previewMode ?? 'editable_3d',
      previewReason: 'Parametric template starting point.',
      originalPrompt: effectiveBrief,
    };
    return { blueprint, threeDConfig: liveThreeDConfig };
  };

  const handleInterpretPrompt = async (e?: React.FormEvent, promptOverride?: string) => {
    if (e) e.preventDefault();
    if (interpreting) return;

    const targetPrompt = (promptOverride ?? designPrompt).trim();
    if (targetPrompt.length < 3) {
      setInterpretError({
        message: 'Please describe your craft idea in at least a few words.',
        code: 'INVALID_INPUT',
        retryable: false,
      });
      return;
    }

    setInterpreting(true);
    setInterpretError(null);
    setRefineError(null);
    setSubmitSuccess(null);
    setSubmitError(null);

    try {
      const response = await fetch('/api/ai/design/interpret', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: targetPrompt,
          preferredCategory: preferredCategory || undefined,
          materialPreference: materialPreference.trim() || undefined,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        retryable?: boolean;
        blueprint?: DesignBlueprint;
        threeDConfig?: ThreeDConfig;
        estimatedPriceINR?: number;
        leadTimeDays?: number;
        recommendedArtisanId?: string;
      };

      if (!response.ok || !payload.blueprint || !payload.threeDConfig) {
        const code = payload.code || (response.status === 429 ? 'QUOTA_EXHAUSTED' : 'AI_FAILED');
        setInterpretError({
          message:
            payload.error ||
            'Unable to interpret your design right now. Any existing design was preserved.',
          code,
          retryable: code !== 'QUOTA_EXHAUSTED' && payload.retryable !== false,
        });
        return;
      }

      if (
        payload.blueprint.previewMode === 'concept_visual' &&
        !hasDrawableSvgGeometry(sanitizeConceptSvg(payload.blueprint.conceptSvg))
      ) {
        setInterpretError({
          message:
            'The conceptual SVG illustration could not be generated cleanly. Your existing design was preserved — please retry.',
          code: 'INVALID_AI_RESPONSE',
          retryable: true,
        });
        return;
      }

      setUndoSnapshots([]);
      setMatchRevealed(false);
      setArtisanManuallySwitched(false);
      setAiRecommendedArtisanId(payload.recommendedArtisanId ?? null);
      applyAiDesignToControls(
        payload.blueprint,
        payload.threeDConfig,
        typeof payload.estimatedPriceINR === 'number' ? payload.estimatedPriceINR : 3200,
        typeof payload.leadTimeDays === 'number' ? payload.leadTimeDays : 10,
      );
      setRefinementHistory([
        {
          id: `turn-${Date.now()}-buyer`,
          role: 'buyer',
          text: targetPrompt,
        },
        {
          id: `turn-${Date.now()}-ai`,
          role: 'assistant',
          text: `Created "${payload.blueprint.title}" (${
            payload.blueprint.previewMode === 'concept_visual'
              ? 'Conceptual Craft Illustration'
              : 'Interactive 3D Preview'
          }).`,
          changedFields: [
            payload.blueprint.craftCategory,
            payload.blueprint.suggestedMaterial,
            payload.blueprint.dimensionsText,
          ],
        },
      ]);
    } catch {
      setInterpretError({
        message: 'Network error while contacting CraftMitra AI. Any current design was preserved.',
        code: 'NETWORK_ERROR',
        retryable: true,
      });
    } finally {
      setInterpreting(false);
    }
  };

  const handleRefineDesign = async (instructionOverride?: string) => {
    if (refining) return;
    const instruction = (instructionOverride ?? refineInput).trim();
    if (instruction.length < 2) {
      setRefineError({
        message: 'Enter a specific refinement instruction (e.g., "use forest green and gold").',
        code: 'INVALID_INPUT',
        retryable: false,
      });
      return;
    }

    const currentSnapshot = buildSyntheticBlueprintFromTemplate();
    if (!currentSnapshot) return;

    setRefining(true);
    setRefineError(null);
    setSubmitSuccess(null);

    try {
      const response = await fetch('/api/ai/design/refine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instruction,
          currentBlueprint: currentSnapshot.blueprint,
          currentThreeDConfig: currentSnapshot.threeDConfig,
          history: refinementHistory.slice(-6).map((t) => ({ role: t.role, text: t.text })),
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        retryable?: boolean;
        assistantSummary?: string;
        blueprint?: DesignBlueprint;
        threeDConfig?: ThreeDConfig;
        changedFields?: string[];
        estimatedPriceINR?: number;
      };

      if (!response.ok || !payload.blueprint || !payload.threeDConfig) {
        const code = payload.code || (response.status === 429 ? 'QUOTA_EXHAUSTED' : 'AI_FAILED');
        setRefineError({
          message:
            payload.error ||
            'Refinement failed. Your current design specifications remain unchanged.',
          code,
          retryable: code !== 'QUOTA_EXHAUSTED' && payload.retryable !== false,
        });
        return;
      }

      if (
        payload.blueprint.previewMode === 'concept_visual' &&
        !hasDrawableSvgGeometry(sanitizeConceptSvg(payload.blueprint.conceptSvg))
      ) {
        setRefineError({
          message:
            'The updated conceptual illustration was invalid. Your current design specifications remain unchanged — please retry.',
          code: 'INVALID_AI_RESPONSE',
          retryable: true,
        });
        return;
      }

      setUndoSnapshots((prev) => [
        ...prev.slice(-4),
        {
          blueprint: currentSnapshot.blueprint,
          threeDConfig: currentSnapshot.threeDConfig,
          estimatedPriceINR: aiEstimatedPriceINR,
          leadTimeDays: aiLeadTimeDays,
        },
      ]);

      const nextPrice =
        typeof payload.estimatedPriceINR === 'number'
          ? payload.estimatedPriceINR
          : aiEstimatedPriceINR ?? (dynamicQuoteINR || null);

      applyAiDesignToControls(
        payload.blueprint,
        payload.threeDConfig,
        nextPrice,
        aiLeadTimeDays,
      );

      if (!instructionOverride) setRefineInput('');
      setRefinementHistory((prev) => [
        ...prev,
        {
          id: `turn-${Date.now()}-buyer`,
          role: 'buyer',
          text: instruction,
        },
        {
          id: `turn-${Date.now()}-ai`,
          role: 'assistant',
          text: payload.assistantSummary || 'Updated requested design properties.',
          changedFields: Array.isArray(payload.changedFields) ? payload.changedFields : [],
        },
      ]);
    } catch {
      setRefineError({
        message: 'Network error during refinement. Your current design was preserved.',
        code: 'NETWORK_ERROR',
        retryable: true,
      });
    } finally {
      setRefining(false);
    }
  };

  const handleUndoRefinement = () => {
    const last = undoSnapshots[undoSnapshots.length - 1];
    if (!last) return;
    setUndoSnapshots((prev) => prev.slice(0, -1));
    applyAiDesignToControls(
      last.blueprint,
      last.threeDConfig,
      last.estimatedPriceINR,
      last.leadTimeDays,
    );
    setRefineError(null);
    setRefinementHistory((prev) => [
      ...prev,
      {
        id: `turn-${Date.now()}-undo`,
        role: 'assistant',
        text: 'Reverted to the previous design snapshot.',
      },
    ]);
  };

  const handleSelectBaseCraft = (craft: BaseCraftTemplate) => {
    setAiBlueprint(null);
    setAiThreeDConfig(null);
    setAiEstimatedPriceINR(null);
    setAiLeadTimeDays(null);
    setAiRecommendedArtisanId(null);
    setInterpretError(null);
    setRefineError(null);
    setRefinementHistory([]);
    setUndoSnapshots([]);
    setSelectedCraftId(craft.id);
    setPrimaryHex(craft.defaultPrimaryHex);
    setSecondaryHex(craft.defaultAccentHex);
    setAccentHex(craft.defaultAccentHex);
    setSurfaceFinish(craft.defaultFinish);
    setMotif(craft.defaultMotif);
    setPatternDensity(1.1);
    setSize('Medium');
    setCustomDimensions(craft.dimensionsBySize.Medium);
    setCustomWidthScale(null);
    setCustomHeightScale(null);
    setLampGlowEnabled(true);
    setHasManualFinishEdit(false);
    setIsBriefManuallyEdited(false);
    setBriefSyncStatus(null);
    setMatchRevealed(false);
    setArtisanManuallySwitched(false);
    setSubmitSuccess(null);
    setSubmitError(null);
  };

  const handleSyncBriefTo3D = () => {
    const syncCraftId: StudioCraftId =
      selectedCraft?.id ?? mapShapeToSavedCraftId(liveThreeDConfig?.shape || 'vase');
    const syncTemplate = selectedCraft ?? BASE_CRAFTS.find((c) => c.id === syncCraftId) ?? BASE_CRAFTS[0];
    if (!hasActiveDesign) return;
    if (liveThreeDConfig?.previewMode === 'concept_visual') {
      setBriefSyncStatus(
        t('studio.briefSavedConceptStatus'),
      );
      return;
    }

    const prevParsed = lastBaselineBriefRef.current
      ? parseBriefTo3DSettings(lastBaselineBriefRef.current, syncCraftId)
      : null;
    const parsed = parseBriefTo3DSettings(productionBrief, syncCraftId);
    setIsBriefManuallyEdited(true);

    const craftChanged = Boolean(
      selectedCraft && parsed.craftId && (!prevParsed || parsed.craftId !== prevParsed.craftId),
    );
    const primaryChanged = Boolean(
      parsed.primaryHex && (!prevParsed || parsed.primaryHex !== prevParsed.primaryHex),
    );
    const accentChanged = Boolean(
      parsed.accentHex && (!prevParsed || parsed.accentHex !== prevParsed.accentHex),
    );
    const finishChanged = Boolean(
      parsed.surfaceFinish && (!prevParsed || parsed.surfaceFinish !== prevParsed.surfaceFinish),
    );
    const motifChanged = Boolean(
      parsed.motif && (!prevParsed || parsed.motif !== prevParsed.motif),
    );
    const dimsChanged = Boolean(
      parsed.hasExplicitSizeOrDimensions &&
        (!prevParsed ||
          parsed.dimensionsLabel !== prevParsed.dimensionsLabel ||
          parsed.size !== prevParsed.size ||
          parsed.widthScale !== prevParsed.widthScale ||
          parsed.heightScale !== prevParsed.heightScale),
    );

    const targetCraft =
      (craftChanged && parsed.craftId
        ? BASE_CRAFTS.find((c) => c.id === parsed.craftId)
        : null) ?? syncTemplate;
    const nextSize = dimsChanged && parsed.size ? parsed.size : size;

    const changedLabels: string[] = [];
    if (craftChanged && parsed.craftId) {
      setSelectedCraftId(parsed.craftId);
      changedLabels.push(targetCraft.label);
    }
    if (primaryChanged && parsed.primaryHex) {
      setPrimaryHex(parsed.primaryHex);
      changedLabels.push(getColorName(parsed.primaryHex));
    }
    if (accentChanged && parsed.accentHex) {
      setAccentHex(parsed.accentHex);
      changedLabels.push(`${getColorName(parsed.accentHex)} Accent`);
    }
    if (finishChanged && parsed.surfaceFinish) {
      setSurfaceFinish(parsed.surfaceFinish);
      setHasManualFinishEdit(true);
      const fOpt = SURFACE_FINISH_OPTIONS.find((f) => f.id === parsed.surfaceFinish);
      if (fOpt) changedLabels.push(fOpt.label);
    }
    if (motifChanged && parsed.motif) {
      setMotif(parsed.motif);
      const mOpt = TRADITIONAL_MOTIFS.find((m) => m.id === parsed.motif);
      if (mOpt) changedLabels.push(mOpt.label);
    }
    if (dimsChanged && parsed.size) {
      setSize(parsed.size);
    }

    let updatedDims = customDimensions;
    if (dimsChanged && parsed.dimensionsLabel) {
      updatedDims = parsed.dimensionsLabel;
      setCustomDimensions(parsed.dimensionsLabel);
      setCustomWidthScale(parsed.widthScale ?? null);
      setCustomHeightScale(parsed.heightScale ?? null);
      changedLabels.push(updatedDims);
    } else if (dimsChanged || craftChanged) {
      updatedDims = targetCraft.dimensionsBySize[nextSize];
      setCustomDimensions(updatedDims);
      setCustomWidthScale(null);
      setCustomHeightScale(null);
      changedLabels.push(updatedDims);
    }

    lastBaselineBriefRef.current = productionBrief;

    if (changedLabels.length > 0) {
      setBriefSyncStatus(`Synced to preview: ${changedLabels.join(' · ')}`);
    } else if (parsed.appliedLabels.length > 0) {
      setBriefSyncStatus('Preview already matches this brief.');
    } else {
      setBriefSyncStatus(
        'No matching dimension/style tokens found — use the Conversational AI Refinement box for natural-language edits.',
      );
    }
  };

  const handleMatchWithArtisan = () => {
    if (!hasActiveDesign) return;
    setArtisanManuallySwitched(false);
    if (aiRecommendedArtisanId && artisans.some((a) => a.id === aiRecommendedArtisanId)) {
      const rec = artisans.find((a) => a.id === aiRecommendedArtisanId)!;
      setSelectedArtisanId(rec.id);
      setMatchReason(`AI Workshop Match · ${rec.craftTradition}`);
    } else {
      const resolved = resolveArtisanForStudio(
        artisans,
        selectedCraft?.id ?? null,
        activeCategory,
        surfaceFinish,
        userLocation,
        `${activeBlueprint?.suggestedMaterial ?? ''} ${activeBlueprint?.handicraftType ?? ''}`,
      );
      setSelectedArtisanId(resolved.artisan.id);
      setMatchReason(resolved.reason);
    }
    setMatchRevealed(true);
    setSubmitSuccess(null);
    setSubmitError(null);
  };

  const handleResetStudio = () => {
    setInterpreting(false);
    setRefining(false);
    setInterpretError(null);
    setRefineError(null);
    setAiBlueprint(null);
    setAiThreeDConfig(null);
    setAiEstimatedPriceINR(null);
    setAiLeadTimeDays(null);
    setAiRecommendedArtisanId(null);
    setRefinementHistory([]);
    setUndoSnapshots([]);
    setDesignPrompt('');
    setPreferredCategory('');
    setMaterialPreference('');
    setRefineInput('');
    setSelectedCraftId(null);
    setMatchRevealed(false);
    setArtisanManuallySwitched(false);
    setSelectedArtisanId('');
    setMatchReason('');
    lastBaselineBriefRef.current = '';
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
    if (!hasActiveDesign) return '';
    const craftIdForKey =
      selectedCraft?.id ?? mapShapeToSavedCraftId(liveThreeDConfig?.shape || 'sculpture');
    return computeDesignConfigKey({
      craftType: craftIdForKey,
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
    hasActiveDesign,
    selectedCraft,
    liveThreeDConfig?.shape,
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
    if (!hasActiveDesign || !liveThreeDConfig || !onSaveDesign) return;
    const savedCraftType: StudioCraftId =
      selectedCraft?.id ?? mapShapeToSavedCraftId(liveThreeDConfig.shape);
    onSaveDesign(
      {
        configKey: currentConfigKey,
        title: activeCraftTitle,
        craftType: savedCraftType,
        craftLabel: activeBlueprint?.handicraftType ?? selectedCraft?.label ?? 'Custom Craft',
        category: activeCategory,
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
    if (!hasActiveDesign || !liveThreeDConfig) return;
    if (!currentUser && onRequestAuth) {
      onRequestAuth(t('product.signInToSaveDesign'), (session) => {
        executeSaveDesign(session);
      });
      return;
    }
    executeSaveDesign();
  };

  const executeSubmitOrderRequest = async (sessionOverride?: UserSession) => {
    if (submitting) return;
    setSubmitError(null);
    const activeUser = sessionOverride ?? currentUser;
    const effectiveName = buyerName.trim() || activeUser?.name || '';
    const effectiveEmail =
      buyerEmail.trim() ||
      (activeUser?.emailOrPhone?.includes('@') ? activeUser.emailOrPhone : '');

    if (effectiveName && !buyerName.trim()) setBuyerName(effectiveName);
    if (effectiveEmail && !buyerEmail.trim()) setBuyerEmail(effectiveEmail);

    if (!hasActiveDesign || !liveThreeDConfig || !matchRevealed || !matchedArtisan) {
      setSubmitError('Please match with an artisan before submitting.');
      return;
    }
    if (!effectiveName) {
      setSubmitError(t('product.nameRequiredError'));
      return;
    }
    if (commissionMode === 'pay_now' && !shippingAddress.trim()) {
      setSubmitError(t('product.addressRequiredError'));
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
        title: activeCraftTitle,
        category: activeCategory,
        prompt: activeBlueprint ? activeBlueprint.originalPrompt : effectiveBrief,
        customNotes: effectiveBrief,
        dimensionsText: activeDimensionsText,
        estimatedPriceINR: dynamicQuoteINR,
        threeDConfig: liveThreeDConfig,
        createOrderNow: commissionMode === 'pay_now',
        paymentMethod,
      });
      setSubmitSuccess(
        result.orderId
          ? t('product.confirmOrderSuccess', {
              orderId: result.orderId,
              workshop: displayMatchedArtisan?.workshopName ?? matchedArtisan.workshopName,
            })
          : t('product.sendRequestSuccess', {
              workshop: displayMatchedArtisan?.workshopName ?? matchedArtisan.workshopName,
            }),
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : t('product.submitFailedError'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitOrderRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!currentUser && onRequestAuth) {
      onRequestAuth(t('product.signInToSubmitBrief'), (session) => {
        void executeSubmitOrderRequest(session);
      });
      return;
    }
    await executeSubmitOrderRequest();
  };

  return (
    <div className="mx-auto max-w-7xl space-y-7 px-4 py-8 sm:px-6">
      {/* Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DFD3BF] pb-5">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#DFD3BF] bg-white px-4 py-2 text-xs font-semibold text-[#3E342B] transition-colors hover:bg-[#E9DDC8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t('common.backToHome')}</span>
          </button>
          <div>
            <p className="text-xs font-semibold text-[#8B5E3C]">
              {t('studio.eyebrow')}
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#3E342B] sm:text-3xl">
              {t('studio.heading')}
            </h1>
          </div>
        </div>

        {hasActiveDesign && (
          <div className="flex items-center gap-2">
            {onSaveDesign && (
              <button
                type="button"
                onClick={handleSaveDesignClick}
                aria-pressed={isCurrentDesignSaved}
                title={
                  isCurrentDesignSaved
                    ? t('studio.designSaved')
                    : t('studio.saveDesign')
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
                <span>{isCurrentDesignSaved ? t('studio.designSaved') : t('studio.saveDesign')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleResetStudio}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD3BF] bg-white px-3.5 py-2 text-xs font-semibold text-[#6C5E52] transition-colors hover:bg-[#E9DDC8] hover:text-[#3E342B]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t('studio.resetStudio')}</span>
            </button>
          </div>
        )}
      </div>

      {/* PRIMARY ENTRY — Natural-Language AI Design Prompt */}
      <section className="rounded-2xl border border-[#DFD3BF] bg-white p-5 sm:p-6">
        <form onSubmit={handleInterpretPrompt} className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#5E5C3E]">
                <Sparkles className="h-3.5 w-3.5 text-[#8B5E3C]" />
                <span>{t('studio.describeEyebrow')}</span>
              </p>
              <p className="mt-1 text-xs text-[#6C5E52]">
                {t('studio.describeSub')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowTemplates((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-1.5 text-xs font-semibold text-[#3E342B] transition-colors hover:border-[#8B5E3C]"
            >
              <Box className="h-3.5 w-3.5 text-[#8B5E3C]" />
              <span>{showTemplates ? t('studio.hideQuickTemplates') : t('studio.showQuickTemplates')}</span>
            </button>
          </div>

          <textarea
            rows={3}
            value={designPrompt}
            onChange={(e) => setDesignPrompt(e.target.value)}
            maxLength={1500}
            placeholder={t('studio.promptPlaceholder')}
            className="w-full rounded-xl border border-[#DFD3BF] bg-[#FAF6F0] px-4 py-3 text-sm leading-relaxed text-[#3E342B] placeholder:text-[#8A7B6D] focus:border-[#8B5E3C] focus:bg-white focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#6C5E52]">{t('studio.tryIdeaLabel')}</span>
            {NATURAL_LANGUAGE_EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                disabled={interpreting}
                onClick={() => setDesignPrompt(example)}
                className="rounded-full border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-1 text-left text-[11px] font-medium text-[#3E342B] transition-colors hover:border-[#8B5E3C] hover:bg-white disabled:opacity-60"
              >
                {example.length > 58 ? `${example.slice(0, 56)}…` : example}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              aria-label="Optional craft category"
              value={preferredCategory}
              onChange={(e) => setPreferredCategory(e.target.value as CraftCategory | '')}
              className="rounded-lg border border-[#DFD3BF] bg-[#FAF6F0] px-3 py-2 text-xs font-medium text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
            >
              <option value="">{t('studio.categoryAutoDetect')}</option>
              <option value="Pottery">{t('common.categories.Pottery')}</option>
              <option value="Wood & Brass">{t('common.categories.Wood & Brass')}</option>
              <option value="Textiles">{t('common.categories.Textiles')}</option>
              <option value="Paintings & Drawings">{t('common.categories.Paintings & Drawings')}</option>
              <option value="Trash into Art">{t('common.categories.Trash into Art')}</option>
              <option value="Gifts">{t('common.categories.Gifts')}</option>
            </select>

            <input
              type="text"
              value={materialPreference}
              onChange={(e) => setMaterialPreference(e.target.value)}
              maxLength={120}
              placeholder={t('studio.optionalMaterialPlaceholder')}
              className="rounded-lg border border-[#DFD3BF] bg-[#FAF6F0] px-3 py-2 text-xs text-[#3E342B] placeholder:text-[#8A7B6D] focus:border-[#8B5E3C] focus:outline-none"
            />

            <button
              type="submit"
              disabled={interpreting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#8B5E3C] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#744C2F] disabled:opacity-60 sm:text-sm"
            >
              {interpreting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{t('studio.interpretingBtn')}</span>
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" />
                  <span>{t('studio.generateConceptBtn')}</span>
                </>
              )}
            </button>
          </div>

          {interpretError && (
            <div
              role="alert"
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                interpretError.code === 'QUOTA_EXHAUSTED'
                  ? 'border-amber-300 bg-amber-50 text-amber-950'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">
                    {interpretError.code === 'QUOTA_EXHAUSTED'
                      ? t('studio.quotaReachedTitle')
                      : t('studio.interpretFailedTitle')}
                  </p>
                  <p className="mt-0.5">{interpretError.message}</p>
                </div>
              </div>
              {interpretError.retryable && (
                <button
                  type="button"
                  onClick={() => void handleInterpretPrompt()}
                  disabled={interpreting}
                  className="rounded-lg border border-current bg-white px-3 py-1.5 font-semibold hover:bg-[#FAF6F0]"
                >
                  {t('common.retry')}
                </button>
              )}
            </div>
          )}
        </form>
      </section>

      {/* OPTIONAL STARTING TEMPLATES */}
      {(showTemplates || !hasActiveDesign) && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#5E5C3E]">
              {t('studio.templatesEyebrow')}
            </p>
            <span className="text-xs text-[#6C5E52]">
              {t('studio.templatesHint')}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {BASE_CRAFTS.map((craft) => {
              const active = craft.id === selectedCraftId && !aiBlueprint;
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
                  <span className="mt-2.5 text-xs font-semibold sm:text-sm">
                    {t(`studio.templates.${craft.id}.label`, { defaultValue: craft.label })}
                  </span>
                  <span
                    className={`mt-0.5 text-[11px] ${
                      active ? 'text-[#F7F2E8]' : 'text-[#6C5E52]'
                    }`}
                  >
                    {t(`studio.templates.${craft.id}.subtitle`, { defaultValue: craft.subtitle })}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Configurator Area */}
      {!hasActiveDesign || !liveThreeDConfig ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#DFD3BF] bg-[#F7F2E8] p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#DFD3BF] bg-white text-[#8B5E3C]">
            <Sparkles className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-display text-xl font-semibold text-[#3E342B]">
            {t('studio.emptyStateTitle')}
          </h2>
          <p className="mt-2 max-w-lg text-sm text-[#6C5E52]">
            {t('studio.emptyStateBody')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* LEFT COLUMN: Interactive 3D OR Conceptual Illustration + Structured Specs + Brief */}
          <div className="space-y-5 lg:col-span-6">
            {liveThreeDConfig.previewMode === 'concept_visual' && activeBlueprint ? (
              <ConceptBlueprintView
                blueprint={displayBlueprint ?? activeBlueprint}
                heightClass="min-h-[460px]"
              />
            ) : (
              <Craft3DViewer
                config={liveThreeDConfig}
                title={`${displayCraftTitle} (${activeDimensionsText}) · ${
                  hasManualFinishEdit || !activeBlueprint
                    ? t(`studio.finishes.${finishOption.id}`, { defaultValue: finishOption.label })
                    : (displayBlueprint?.finishAndTexture ?? activeBlueprint.finishAndTexture)
                }`}
                heightClass="h-[460px] sm:h-[490px]"
                showLightingPresets
                onLampGlowChange={setLampGlowEnabled}
              />
            )}

            {/* Full Structured Craft Specification Summary */}
            <div className="space-y-4 rounded-2xl border border-[#DFD3BF] bg-white p-5 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#F1EAE0] pb-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8B5E3C]">
                    {t(`common.categories.${activeCategory}`, { defaultValue: activeCategory })}
                    {(displayBlueprint?.handicraftType ?? activeBlueprint?.handicraftType)
                      ? ` · ${displayBlueprint?.handicraftType ?? activeBlueprint?.handicraftType}`
                      : ''}
                  </p>
                  <h2 className="mt-0.5 font-display text-lg font-semibold text-[#3E342B]">
                    {displayCraftTitle}
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-1 text-[11px] font-medium text-[#5E5C3E]">
                  <Info className="h-3 w-3" />
                  <span>
                    {liveThreeDConfig.previewMode === 'concept_visual'
                      ? t('studio.conceptIllustrationBadge')
                      : t('studio.editable3dBadge')}
                  </span>
                </span>
              </div>

              {(displayBlueprint?.description ?? activeBlueprint?.description) && (
                <p className="leading-relaxed text-[#6C5E52]">
                  {displayBlueprint?.description ?? activeBlueprint?.description}
                </p>
              )}

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <p className="text-[11px] font-medium text-[#6C5E52]">{t('studio.materialAndFinish')}</p>
                  <p className="mt-0.5 font-semibold text-[#3E342B]">
                    {displayBlueprint ?? activeBlueprint
                      ? `${(displayBlueprint ?? activeBlueprint)!.suggestedMaterial} (${t(`studio.finishes.${finishOption.id}`, { defaultValue: finishOption.label })})`
                      : t(`studio.finishes.${finishOption.id}`, { defaultValue: finishOption.label })}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#6C5E52]">{t('studio.patternMotif')}</p>
                  <p className="mt-0.5 font-semibold text-[#5E5C3E]">
                    {t(`studio.motifs.${motifOption.id}`, { defaultValue: motifOption.label })}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#6C5E52]">{t('product.dimensionsLabel')}</p>
                  <p className="mt-0.5 font-mono font-semibold text-[#3E342B]">
                    {activeDimensionsText}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#6C5E52]">{t('studio.colourPalette')}</p>
                  <div className="mt-1 flex items-center gap-1.5">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-[#DFD3BF]"
                      style={{ backgroundColor: primaryHex }}
                      title={`Primary: ${primaryHex}`}
                    />
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-[#DFD3BF]"
                      style={{ backgroundColor: secondaryHex }}
                      title={`Secondary: ${secondaryHex}`}
                    />
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-[#DFD3BF]"
                      style={{ backgroundColor: accentHex }}
                      title={`Accent: ${accentHex}`}
                    />
                    <span className="truncate font-semibold text-[#8B5E3C]">
                      {(displayBlueprint ?? activeBlueprint)?.primaryColorName ??
                        getColorName(primaryHex)}
                    </span>
                  </div>
                </div>
              </div>

              {(displayBlueprint ?? activeBlueprint) && (
                <div className="space-y-2 border-t border-[#F1EAE0] pt-3">
                  <p className="text-[11px] text-[#6C5E52]">
                    <span className="font-semibold text-[#3E342B]">{t('studio.finishTextureLabel')}</span>{' '}
                    {(displayBlueprint ?? activeBlueprint)!.finishAndTexture}
                  </p>
                  {((displayBlueprint ?? activeBlueprint)!.patternsAndDetails.length > 0 ||
                    (displayBlueprint ?? activeBlueprint)!.traditionalInfluences.length > 0) && (
                    <div className="flex flex-wrap gap-1.5">
                      {(displayBlueprint ?? activeBlueprint)!.patternsAndDetails.map((pat) => (
                        <span
                          key={pat}
                          className="rounded-full border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-0.5 text-[11px] font-medium text-[#3E342B]"
                        >
                          {pat}
                        </span>
                      ))}
                      {(displayBlueprint ?? activeBlueprint)!.traditionalInfluences.map((inf) => (
                        <span
                          key={inf}
                          className="rounded-full bg-[#A3A17A]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#5E5C3E]"
                        >
                          {inf}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Editable Artisan Production Brief */}
            <div className="rounded-2xl border border-[#DFD3BF] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="studio-production-brief"
                  className="text-xs font-semibold text-[#3E342B]"
                >
                  {t('studio.productionBriefLabel')}
                </label>
                <div className="flex items-center gap-2">
                  {selectedCraft && isBriefManuallyEdited && (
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
                      {t('studio.resetTo3dSpec')}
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
                    {t('studio.syncDimensionsTokens')}
                  </button>
                </div>
              </div>
              <textarea
                id="studio-production-brief"
                rows={4}
                value={productionBrief}
                onChange={(e) => {
                  setIsBriefManuallyEdited(true);
                  setBriefSyncStatus(null);
                  setProductionBrief(e.target.value);
                }}
                placeholder={t('studio.productionBriefPlaceholder')}
                className="mt-2 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs leading-relaxed text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
              />
              {briefSyncStatus && (
                <p className="mt-1.5 text-[11px] font-medium text-[#5E5C3E]">
                  {briefSyncStatus}
                </p>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Conversational AI Refinement, Direct Controls (locked for concept_visual), Match & Quote */}
          <div className="space-y-6 lg:col-span-6">
            {(() => {
              const isConceptVisual = liveThreeDConfig.previewMode === 'concept_visual';
              return (
                <>
                  {/* CONVERSATIONAL REFINEMENT */}
                  <div className="space-y-3 rounded-2xl border border-[#DFD3BF] bg-[#F7F2E8] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#5E5C3E]">
                        <MessageSquarePlus className="h-3.5 w-3.5 text-[#8B5E3C]" />
                        <span>{t('studio.conversationalTitle')}</span>
                      </p>
                      {undoSnapshots.length > 0 && (
                        <button
                          type="button"
                          onClick={handleUndoRefinement}
                          className="inline-flex items-center gap-1 rounded-md border border-[#DFD3BF] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3E342B] hover:border-[#8B5E3C]"
                        >
                          <Undo2 className="h-3 w-3" />
                          <span>{t('studio.undoLastChange')}</span>
                        </button>
                      )}
                    </div>

                    <p className="text-[11px] text-[#6C5E52]">
                      {t('studio.conversationalSub')}
                    </p>

                    {refinementHistory.length > 0 && (
                      <div className="max-h-48 space-y-2 overflow-y-auto rounded-xl border border-[#DFD3BF] bg-white p-3">
                        {refinementHistory.map((turn) => (
                          <div
                            key={turn.id}
                            className={`rounded-lg px-3 py-2 text-xs ${
                              turn.role === 'buyer'
                                ? 'bg-[#F7F2E8] text-[#3E342B]'
                                : 'border border-[#E9DDC8] bg-[#FAF6F0] text-[#3E342B]'
                            }`}
                          >
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8B5E3C]">
                              {turn.role === 'buyer' ? t('studio.youLabel') : t('studio.aiLabel')}
                            </p>
                            <p className="mt-0.5 leading-relaxed">{turn.text}</p>
                            {turn.changedFields && turn.changedFields.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {turn.changedFields.slice(0, 5).map((field) => (
                                  <span
                                    key={field}
                                    className="rounded-full bg-[#A3A17A]/20 px-2 py-0.5 text-[10px] font-semibold text-[#5E5C3E]"
                                  >
                                    {field}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5">
                      {REFINEMENT_SUGGESTIONS.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          disabled={refining}
                          onClick={() => setRefineInput(suggestion)}
                          className="rounded-full border border-[#DFD3BF] bg-white px-2.5 py-1 text-[11px] font-medium text-[#3E342B] transition-colors hover:border-[#8B5E3C] hover:text-[#8B5E3C] disabled:opacity-60"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={refineInput}
                        onChange={(e) => setRefineInput(e.target.value)}
                        maxLength={800}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleRefineDesign();
                          }
                        }}
                        placeholder={t('studio.refineInputPlaceholder')}
                        className="min-w-[180px] flex-1 rounded-lg border border-[#DFD3BF] bg-white px-3 py-2 text-xs text-[#3E342B] placeholder:text-[#8A7B6D] focus:border-[#8B5E3C] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={refining}
                        onClick={() => void handleRefineDesign()}
                        className="inline-flex max-w-full shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#5E5C3E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4B4930] disabled:opacity-60 sm:whitespace-nowrap"
                      >
                        {refining ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>{t('studio.refiningBtn')}</span>
                          </>
                        ) : (
                          <>
                            <Send className="h-3.5 w-3.5" />
                            <span>{t('studio.refineDesignBtn')}</span>
                          </>
                        )}
                      </button>
                    </div>

                    {refineError && (
                      <div
                        role="alert"
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                          refineError.code === 'QUOTA_EXHAUSTED'
                            ? 'border-amber-300 bg-amber-50 text-amber-950'
                            : 'border-red-200 bg-red-50 text-red-900'
                        }`}
                      >
                        <p className="flex-1">{refineError.message}</p>
                        {refineError.retryable && (
                          <button
                            type="button"
                            onClick={() => void handleRefineDesign()}
                            disabled={refining}
                            className="rounded-md border border-current bg-white px-2.5 py-1 font-semibold hover:bg-[#FAF6F0]"
                          >
                            {t('common.retry')}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Direct Customization Controls */}
                  <div
                    className={`space-y-4 rounded-2xl border p-6 transition-colors ${
                      isConceptVisual
                        ? 'border-[#DFD3BF] bg-[#FAF6F0]/80'
                        : 'border-[#DFD3BF] bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p
                        className={`text-xs font-semibold uppercase tracking-wide ${
                          isConceptVisual ? 'text-[#6C5E52]' : 'text-[#5E5C3E]'
                        }`}
                      >
                        {t('studio.fineTuneTitle')}
                      </p>
                      {isConceptVisual && (
                        <span className="rounded-full border border-[#DFD3BF] bg-white px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#6C5E52]">
                          {t('studio.lockedForIllustration')}
                        </span>
                      )}
                    </div>

                    {isConceptVisual && (
                      <div
                        role="status"
                        className="flex items-start gap-2 rounded-xl border border-[#8B5E3C]/30 bg-white px-3.5 py-2.5 text-xs text-[#3E342B]"
                      >
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5E3C]" />
                        <p className="font-medium leading-relaxed">
                          {t('studio.manualLockedMessage')}
                        </p>
                      </div>
                    )}

                    <fieldset
                      disabled={isConceptVisual}
                      aria-disabled={isConceptVisual}
                      className={
                        isConceptVisual
                          ? 'pointer-events-none select-none space-y-5 opacity-45'
                          : 'space-y-5'
                      }
                    >
                      {/* Primary Base Color */}
                      <div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#3E342B]">{t('studio.primaryBaseColor')}</span>
                          <span className="font-medium text-[#8B5E3C]">{getColorName(primaryHex)}</span>
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          {INDIAN_CRAFT_COLORS.map((swatch) => {
                            const selected = primaryHex.toLowerCase() === swatch.hex.toLowerCase();
                            return (
                              <button
                                key={`p-${swatch.hex}`}
                                type="button"
                                disabled={isConceptVisual}
                                tabIndex={isConceptVisual ? -1 : undefined}
                                onClick={() => {
                                  if (isConceptVisual) return;
                                  if (!aiBlueprint) setIsBriefManuallyEdited(false);
                                  setBriefSyncStatus(null);
                                  setPrimaryHex(swatch.hex);
                                }}
                                title={swatch.name}
                                className={`group relative flex h-8 w-8 items-center justify-center rounded-full border border-[#3E342B]/25 transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:hover:scale-100 ${swatch.bgClass} ${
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
                            className={`inline-flex items-center gap-1.5 rounded-full border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-1 text-[11px] font-semibold text-[#3E342B] ${
                              isConceptVisual
                                ? 'cursor-not-allowed'
                                : 'cursor-pointer hover:border-[#8B5E3C]'
                            }`}
                          >
                            <input
                              type="color"
                              disabled={isConceptVisual}
                              tabIndex={isConceptVisual ? -1 : undefined}
                              aria-label="Custom Primary Color Picker"
                              value={primaryHex}
                              onChange={(e) => {
                                if (isConceptVisual) return;
                                if (!aiBlueprint) setIsBriefManuallyEdited(false);
                                setBriefSyncStatus(null);
                                setPrimaryHex(e.target.value);
                              }}
                              className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0 disabled:cursor-not-allowed"
                            />
                            <span>{t('studio.custom')}</span>
                          </label>
                        </div>
                      </div>

                      {/* Accent / Motif Color */}
                      <div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#3E342B]">{t('studio.accentMotifColor')}</span>
                          <span className="font-medium text-[#5E5C3E]">{getColorName(accentHex)}</span>
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          {INDIAN_CRAFT_COLORS.map((swatch) => {
                            const selected = accentHex.toLowerCase() === swatch.hex.toLowerCase();
                            return (
                              <button
                                key={`a-${swatch.hex}`}
                                type="button"
                                disabled={isConceptVisual}
                                tabIndex={isConceptVisual ? -1 : undefined}
                                onClick={() => {
                                  if (isConceptVisual) return;
                                  if (!aiBlueprint) {
                                    setIsBriefManuallyEdited(false);
                                    setSecondaryHex(swatch.hex);
                                  }
                                  setBriefSyncStatus(null);
                                  setAccentHex(swatch.hex);
                                }}
                                title={swatch.name}
                                className={`group relative flex h-8 w-8 items-center justify-center rounded-full border border-[#3E342B]/25 transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:hover:scale-100 ${swatch.bgClass} ${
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
                            className={`inline-flex items-center gap-1.5 rounded-full border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-1 text-[11px] font-semibold text-[#3E342B] ${
                              isConceptVisual
                                ? 'cursor-not-allowed'
                                : 'cursor-pointer hover:border-[#8B5E3C]'
                            }`}
                          >
                            <input
                              type="color"
                              disabled={isConceptVisual}
                              tabIndex={isConceptVisual ? -1 : undefined}
                              aria-label="Custom Accent Color Picker"
                              value={accentHex}
                              onChange={(e) => {
                                if (isConceptVisual) return;
                                if (!aiBlueprint) {
                                  setIsBriefManuallyEdited(false);
                                  setSecondaryHex(e.target.value);
                                }
                                setBriefSyncStatus(null);
                                setAccentHex(e.target.value);
                              }}
                              className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0 disabled:cursor-not-allowed"
                            />
                            <span>{t('studio.custom')}</span>
                          </label>
                        </div>
                      </div>

                      {/* Surface Material / Finish */}
                      <div>
                        <p className="text-xs font-semibold text-[#3E342B]">
                          {t('studio.surfaceMaterialFinish')}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {SURFACE_FINISH_OPTIONS.map((opt) => {
                            const active = surfaceFinish === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={isConceptVisual}
                                tabIndex={isConceptVisual ? -1 : undefined}
                                onClick={() => {
                                  if (isConceptVisual) return;
                                  if (!aiBlueprint) setIsBriefManuallyEdited(false);
                                  setHasManualFinishEdit(true);
                                  setBriefSyncStatus(null);
                                  setSurfaceFinish(opt.id);
                                }}
                                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed ${
                                  active
                                    ? 'border-[#8B5E3C] bg-[#8B5E3C] text-white'
                                    : 'border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:border-[#8B5E3C]'
                                }`}
                              >
                                {t(`studio.finishes.${opt.id}`, { defaultValue: opt.label })}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Traditional Indian Motif Palette */}
                      <div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#3E342B]">
                            {t('studio.traditionalMotifTitle')}
                          </span>
                          <span className="font-medium text-[#5E5C3E]">
                            {t(`studio.motifs.${motifOption.id}`, { defaultValue: motifOption.label })}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {TRADITIONAL_MOTIFS.map((m) => {
                            const active = motif === m.id;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                disabled={isConceptVisual}
                                tabIndex={isConceptVisual ? -1 : undefined}
                                onClick={() => {
                                  if (isConceptVisual) return;
                                  if (!aiBlueprint) setIsBriefManuallyEdited(false);
                                  setBriefSyncStatus(null);
                                  setMotif(m.id);
                                }}
                                className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed ${
                                  active
                                    ? 'border-[#5E5C3E] bg-[#5E5C3E] text-white'
                                    : 'border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:border-[#5E5C3E]'
                                }`}
                              >
                                {t(`studio.motifs.${m.id}`, { defaultValue: m.label })}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Pattern Density / Scale Slider + Size Toggle */}
                      <div className="grid grid-cols-1 gap-4 border-t border-[#E9DDC8] pt-4 sm:grid-cols-2">
                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#3E342B]">{t('studio.patternDensityLabel')}</span>
                            <span className="font-mono font-semibold text-[#8B5E3C]">
                              {patternDensity.toFixed(1)}×
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.6}
                            max={2.2}
                            step={0.1}
                            disabled={isConceptVisual}
                            tabIndex={isConceptVisual ? -1 : undefined}
                            value={patternDensity}
                            onChange={(e) => {
                              if (isConceptVisual) return;
                              setPatternDensity(Number(e.target.value));
                            }}
                            className="mt-2.5 w-full accent-[#8B5E3C] disabled:cursor-not-allowed"
                          />
                        </div>

                        <div>
                          <p className="text-xs font-semibold text-[#3E342B]">{t('studio.sizeTierLabel')}</p>
                          <div className="mt-2 flex gap-1.5 rounded-lg bg-[#E9DDC8] p-1">
                            {SIZE_OPTIONS.map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={isConceptVisual}
                                tabIndex={isConceptVisual ? -1 : undefined}
                                onClick={() => {
                                  if (isConceptVisual) return;
                                  if (selectedCraft) {
                                    setCustomDimensions(selectedCraft.dimensionsBySize[opt.id]);
                                    setIsBriefManuallyEdited(false);
                                  }
                                  setCustomWidthScale(null);
                                  setCustomHeightScale(null);
                                  setBriefSyncStatus(null);
                                  setSize(opt.id);
                                }}
                                className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed ${
                                  size === opt.id
                                    ? 'bg-white text-[#3E342B] shadow-sm'
                                    : 'text-[#6C5E52] hover:text-[#3E342B]'
                                }`}
                              >
                                {t(`common.sizeTiers.${opt.id}`, { defaultValue: opt.id })}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </fieldset>
                  </div>
                </>
              );
            })()}

            {/* STEP 4 — Match with an Artisan (Quote & Artisan hidden until clicked) */}
            {!matchRevealed ? (
              <div className="rounded-2xl border border-[#DFD3BF] bg-[#E9DDC8]/65 p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[#5E5C3E]">
                      {t('studio.readyForPairing')}
                    </p>
                    <h2 className="mt-0.5 font-display text-lg font-semibold text-[#3E342B]">
                      {t('studio.matchYourCraft', { title: activeCraftTitle })}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6C5E52]">
                      {t('studio.pairingSubtitle')}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                    {onSaveDesign && (
                      <button
                        type="button"
                        onClick={handleSaveDesignClick}
                        aria-pressed={isCurrentDesignSaved}
                        title={
                          isCurrentDesignSaved
                            ? t('studio.designSaved')
                            : t('studio.saveDesign')
                        }
                        className={`inline-flex w-full items-center justify-center gap-2 rounded-lg border px-4 py-3 text-center text-sm font-semibold transition-colors sm:w-auto sm:whitespace-nowrap ${
                          isCurrentDesignSaved
                            ? 'border-[#5E5C3E] bg-[#5E5C3E] text-white hover:bg-[#4B4930]'
                            : 'border-[#8B5E3C]/50 bg-white text-[#8B5E3C] hover:bg-[#8B5E3C]/10'
                        }`}
                      >
                        {isCurrentDesignSaved ? (
                          <Check className="h-4 w-4 shrink-0" />
                        ) : (
                          <Bookmark className="h-4 w-4 shrink-0" />
                        )}
                        <span>{isCurrentDesignSaved ? t('studio.designSaved') : t('studio.saveDesign')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleMatchWithArtisan}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8B5E3C] px-5 py-3 text-center text-sm font-semibold text-white transition-colors hover:bg-[#744C2F] sm:w-auto sm:shrink-0 sm:whitespace-nowrap"
                    >
                      <UserCheck className="h-4 w-4 shrink-0" />
                      <span>{t('studio.matchWithArtisanBtn')}</span>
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
                            ? t('studio.bestLocalMatch', { distance: formatDistanceKm(matchedDistanceKm) })
                            : t('studio.specialtyMatch', { city: userLocation.city })}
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
                              ? t('studio.locatingGps')
                              : t('studio.enableGpsMatches')}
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
                          title={displayMatchedArtisan?.name ?? matchedArtisan.name}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#8B5E3C]">
                          {displayMatchedArtisan?.workshopName ?? matchedArtisan.workshopName}
                        </p>
                        <h3 className="font-display text-lg font-semibold text-[#3E342B]">
                          {displayMatchedArtisan?.name ?? matchedArtisan.name}
                        </h3>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-[#6C5E52]">
                          <MapPin className="h-3 w-3 shrink-0 text-[#8B5E3C]" />
                          <span>
                            {displayMatchedArtisan?.city ?? matchedArtisan.city},{' '}
                            {displayMatchedArtisan?.state ?? matchedArtisan.state} ·{' '}
                            {formatDistanceKm(matchedDistanceKm)} ·{' '}
                            {matchedArtisan.yearsExperience} {t('product.yrsHeritage')}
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
                        {t('studio.switchArtisanLabel')}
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
                          const dArt = displayArtisanById.get(art.id) ?? art;
                          const dist = getDistanceKm(
                            userLocation.lat,
                            userLocation.lng,
                            art.lat,
                            art.lng,
                          );
                          return (
                            <option key={art.id} value={art.id}>
                              {dArt.name} — {dArt.craftTradition} ({dArt.city} ·{' '}
                              {formatDistanceKm(dist, (distance) =>
                                t('directory.kmAway', { distance }),
                              )}
                              )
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
                        <span>{t('studio.estimatedTimeline')}</span>
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#3E342B]">
                        {activeTimelineLabel}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#6C5E52]">
                        {activeDimensionsText}
                      </p>
                    </div>
                    <div className="sm:text-right">
                      <p className="text-[11px] font-medium text-[#6C5E52]">
                        {t('studio.customPriceQuote', {
                          size: t(`common.sizeTiers.${size}`, { defaultValue: size }),
                          finish: t(`studio.finishes.${finishOption.id}`, { defaultValue: finishOption.label }),
                        })}
                      </p>
                      <p className="mt-0.5 font-mono text-2xl font-semibold tabular-nums text-[#8B5E3C]">
                        ₹{dynamicQuoteINR.toLocaleString('en-IN')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#5E5C3E]">
                        {t('studio.directPayoutStudio', {
                          workshop:
                            displayMatchedArtisan?.workshopName ?? matchedArtisan.workshopName,
                        })}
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
                            {t('product.openOrderTrackingArrow')}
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
                          placeholder={t('product.yourNameRequired')}
                          value={buyerName}
                          onChange={(e) => setBuyerName(e.target.value)}
                          className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs"
                        />
                        <input
                          type="email"
                          placeholder={t('product.emailPlaceholder')}
                          value={buyerEmail}
                          onChange={(e) => setBuyerEmail(e.target.value)}
                          className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs"
                        />
                        <input
                          type="tel"
                          placeholder={t('product.phonePlaceholder')}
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
                          {t('product.requestArtisanQuote')}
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
                          {t('product.commissionPayNow')}
                        </button>
                      </div>

                      {commissionMode === 'pay_now' && (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <input
                              type="text"
                              required
                              placeholder={t('product.streetAddressRequired')}
                              value={shippingAddress}
                              onChange={(e) => setShippingAddress(e.target.value)}
                              className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs sm:col-span-2"
                            />
                            <input
                              type="text"
                              placeholder={t('product.cityPinPlaceholder')}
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
                                {t(`common.paymentMethods.${m}`, { defaultValue: m })}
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
                                ? t('studio.designSaved')
                                : t('studio.saveDesign')
                            }
                            className={`inline-flex w-full items-center justify-center gap-2 rounded-lg border px-4 py-3 text-center text-sm font-semibold transition-colors sm:w-auto sm:shrink-0 sm:whitespace-nowrap ${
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
                            <span>{isCurrentDesignSaved ? t('studio.designSaved') : t('studio.saveDesign')}</span>
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={submitting}
                          onClick={(e) => {
                            if (!currentUser && onRequestAuth) {
                              e.preventDefault();
                              onRequestAuth(
                                t('product.signInToSubmitBrief'),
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
                              ? t('studio.submittingRequest')
                              : commissionMode === 'pay_now'
                                ? t('studio.submitPayBtn', { price: dynamicQuoteINR.toLocaleString('en-IN') })
                                : t('studio.submitRequestBtn')}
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
