export type ActivePage =
  | 'home'
  | 'catalog'
  | 'custom-studio'
  | 'login'
  | 'product-detail'
  | 'all-artisans'
  | 'artisan-profile'
  | 'artisan-dashboard';

export type AuthRole = 'guest' | 'buyer' | 'artisan';
export type UserRole = 'buyer' | 'artisan';
export type ActiveAccountMode = 'buyer' | 'artisan';

export interface UserSession {
  id: string;
  name: string;
  emailOrPhone: string;
  hasBuyerAccess: boolean;
  hasSellerAccess: boolean;
  activeMode: ActiveAccountMode;
  artisanId?: string;
  phone?: string;
  defaultAddress?: string;
  defaultCity?: string;
  defaultPincode?: string;
}

export type StudioCraftId = 'vase' | 'lamp' | 'textile' | 'sculpture' | 'tote';
export type StudioSizeId = 'Small' | 'Medium' | 'Large';

export interface SavedCustomDesign {
  id: string;
  configKey: string;
  title: string;
  craftType: StudioCraftId;
  craftLabel: string;
  category: CraftCategory;
  primaryColor: string;
  accentColor: string;
  finish: SurfaceFinishType;
  finishLabel: string;
  motif: ThreeDMotif;
  motifLabel: string;
  patternDensity: number;
  size: StudioSizeId;
  customDimensions: string;
  productionBrief: string;
  estimatedPriceINR: number;
  lampGlowEnabled?: boolean;
  artisanId?: string;
  savedAt: string;
}

export type CraftCategory =
  | 'Pottery'
  | 'Paintings & Drawings'
  | 'Wood & Brass'
  | 'Textiles'
  | 'Gifts'
  | 'Trash into Art';

export type OrderStatus =
  | 'Placed'
  | 'Paid'
  | 'Crafting'
  | 'Quality Check'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered';

export type PaymentMethod =
  | 'UPI'
  | 'Card'
  | 'Net Banking'
  | 'NetBanking'
  | 'Cash on Delivery';

export type ThreeDShape =
  | 'vase'
  | 'lamp'
  | 'bowl'
  | 'sculpture'
  | 'plate'
  | 'tote'
  | 'organizer'
  | 'canvas'
  | 'textile'
  | 'concept';
export type ThreeDMaterial =
  | 'ceramic'
  | 'brass'
  | 'wood'
  | 'recycled_glass'
  | 'terracotta';
export type ThreeDMotif =
  | 'none'
  | 'warli'
  | 'madhubani'
  | 'jaipuri'
  | 'paisley'
  | 'kalamkari'
  | 'gond'
  | 'ikat'
  | 'mandala'
  | 'temple'
  | 'floral'
  | 'geometric'
  | 'tribal'
  | 'wave';

export type SurfaceFinishType =
  | 'matte_clay'
  | 'glazed_ceramic'
  | 'hammered_brass'
  | 'raw_handloom'
  | 'polished_rosewood';

export interface ThreeDConfig {
  shape: ThreeDShape;
  materialType: ThreeDMaterial;
  patternMotif: ThreeDMotif;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  heightScale: number;
  widthScale: number;
  finishRoughness: number;
  finishMetalness?: number;
  patternDensity?: number;
  surfaceFinish?: SurfaceFinishType;
  lampGlowEnabled?: boolean;
}

export interface CraftDNA {
  materials: string[];
  techniques: string[];
  origin: string;
  laborHours: number;
  artisanSharePercent: number;
  sustainabilityNote: string;
  massProducedContrast: {
    craftMitra: string;
    massProduced: string;
  }[];
  wasteDivertedKg?: number;
}

export interface Artisan {
  id: string;
  name: string;
  workshopName: string;
  craftTradition: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  yearsExperience: number;
  bio: string;
  galleryType: 'Rural Workshop' | 'Artisan Collective' | 'Heritage Gallery';
  visitingHours: string;
  specialties: CraftCategory[];
  portraitKey: string;
  portraitUrl?: string;
  upcyclesWaste: boolean;
  verifiedDirect: boolean;
}

export interface Product {
  id: string;
  title: string;
  subtitle: string;
  category: CraftCategory;
  priceINR: number;
  artisanId: string;
  stock: number;
  customizable: boolean;
  isTrashToArt: boolean;
  dimensions: string;
  weightGrams: number;
  artworkKey: string;
  imageDataUrl?: string;
  description: string;
  craftDna: CraftDNA;
  threeDConfig: ThreeDConfig;
  leadTimeDays: number;
}

export interface OrderItem {
  productId: string;
  title: string;
  priceINR: number;
  quantity: number;
  artisanId: string;
  artisanName?: string;
  workshopName?: string;
  customNote?: string;
  threeDConfig?: ThreeDConfig;
}

export interface Order {
  id: string;
  createdAt: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  shippingAddress: string;
  city: string;
  pincode: string;
  paymentMethod: PaymentMethod;
  paymentDetail?: string;
  paymentReference?: string;
  paymentStatus: 'Paid' | 'Simulated Paid' | 'COD Pending' | 'Pending' | 'Failed';
  status: OrderStatus;
  items: OrderItem[];
  subtotalINR: number;
  shippingINR: number;
  totalINR: number;
  trackingCode: string;
  artisanNote: string;
  estimatedDelivery: string;
  isCustomOrder?: boolean;
}

export interface CustomOrderRequest {
  id: string;
  createdAt: string;
  buyerName: string;
  buyerEmail: string;
  artisanId: string;
  title: string;
  category: CraftCategory;
  prompt: string;
  customNotes: string;
  dimensionsText: string;
  estimatedPriceINR: number;
  threeDConfig: ThreeDConfig;
  status: 'Requested' | 'Accepted' | 'In Crafting' | 'Completed';
  linkedOrderId?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  customNote?: string;
}

export interface AISearchResponse {
  matchedProductIds: string[];
  explanation: string;
  detectedMotifs: string[];
  suggestedCategory: CraftCategory | 'All';
}

export interface AIDesignResponse {
  title: string;
  craftTradition: string;
  recommendedArtisanId: string;
  estimatedPriceINR: number;
  leadTimeDays: number;
  designNarrative: string;
  artisanInstructions: string;
  threeDConfig: ThreeDConfig;
}
