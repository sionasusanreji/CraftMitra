import { SEED_ARTISANS, SEED_PRODUCTS } from '../data/seedData';
import { isSupabaseConfigured, supabase } from './supabase';
import { mapArtisanRowToArtisan } from './supabaseAuth';
import type {
  Artisan,
  CartItem,
  CraftCategory,
  CraftDNA,
  CustomOrderRequest,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  SavedCustomDesign,
  ThreeDConfig,
} from '../types/craftmitra';
import type { ArtisanRow } from '../types/database';

function mapProductRowToProduct(row: any): Product {
  const craftDna: CraftDNA =
    row.craft_dna && typeof row.craft_dna === 'object'
      ? {
          materials: Array.isArray(row.craft_dna.materials) ? row.craft_dna.materials : [],
          techniques: Array.isArray(row.craft_dna.techniques) ? row.craft_dna.techniques : [],
          origin: String(row.craft_dna.origin || 'India'),
          laborHours: Number(row.craft_dna.laborHours) || 10,
          artisanSharePercent: Number(row.craft_dna.artisanSharePercent) || 88,
          sustainabilityNote: String(row.craft_dna.sustainabilityNote || ''),
          massProducedContrast: Array.isArray(row.craft_dna.massProducedContrast)
            ? row.craft_dna.massProducedContrast
            : [],
          ...(row.craft_dna.wasteDivertedKg !== undefined
            ? { wasteDivertedKg: Number(row.craft_dna.wasteDivertedKg) }
            : {}),
        }
      : {
          materials: ['Natural Regional Materials'],
          techniques: ['Traditional Handcrafting'],
          origin: 'India',
          laborHours: 10,
          artisanSharePercent: 88,
          sustainabilityNote: 'Handcrafted in small batches.',
          massProducedContrast: [],
        };

  const threeDConfig: ThreeDConfig =
    row.three_d_config && typeof row.three_d_config === 'object'
      ? {
          shape: row.three_d_config.shape || 'vase',
          materialType: row.three_d_config.materialType || 'ceramic',
          patternMotif: row.three_d_config.patternMotif || 'floral',
          primaryHex: row.three_d_config.primaryHex || '#F4F1EA',
          secondaryHex: row.three_d_config.secondaryHex || '#1E3A5F',
          accentHex: row.three_d_config.accentHex || '#A67C2E',
          heightScale: Number(row.three_d_config.heightScale) || 1,
          widthScale: Number(row.three_d_config.widthScale) || 1,
          finishRoughness: Number(row.three_d_config.finishRoughness) || 0.25,
          ...(row.three_d_config.finishMetalness !== undefined
            ? { finishMetalness: Number(row.three_d_config.finishMetalness) }
            : {}),
          ...(row.three_d_config.patternDensity !== undefined
            ? { patternDensity: Number(row.three_d_config.patternDensity) }
            : {}),
          ...(row.three_d_config.surfaceFinish
            ? { surfaceFinish: row.three_d_config.surfaceFinish }
            : {}),
          ...(row.three_d_config.lampGlowEnabled !== undefined
            ? { lampGlowEnabled: Boolean(row.three_d_config.lampGlowEnabled) }
            : {}),
          ...(row.three_d_config.previewMode
            ? { previewMode: row.three_d_config.previewMode }
            : {}),
          ...(row.three_d_config.assemblySpec
            ? { assemblySpec: row.three_d_config.assemblySpec }
            : {}),
          ...(row.three_d_config.designBlueprint
            ? { designBlueprint: row.three_d_config.designBlueprint }
            : {}),
        }
      : {
          shape: 'vase',
          materialType: 'ceramic',
          patternMotif: 'floral',
          primaryHex: '#F4F1EA',
          secondaryHex: '#1E3A5F',
          accentHex: '#A67C2E',
          heightScale: 1,
          widthScale: 1,
          finishRoughness: 0.25,
        };

  return {
    id: String(row.id),
    title: String(row.title || 'Handcrafted Piece'),
    subtitle: String(row.subtitle || ''),
    category: (row.category || 'Pottery') as CraftCategory,
    priceINR: Number(row.price_inr) || 0,
    artisanId: String(row.artisan_id),
    stock: Number(row.stock ?? 0),
    customizable: Boolean(row.customizable),
    isTrashToArt: Boolean(row.is_trash_to_art),
    dimensions: String(row.dimensions || ''),
    weightGrams: Number(row.weight_grams) || 500,
    artworkKey: String(row.artwork_key || 'blue-pottery-urn'),
    imageDataUrl: row.image_url ?? undefined,
    description: String(row.description || ''),
    leadTimeDays: Number(row.lead_time_days) || 7,
    craftDna,
    threeDConfig,
  };
}

function mapOrderRowToOrder(row: any, itemsRows: any[]): Order {
  const items: OrderItem[] = (itemsRows || []).map((item) => ({
    productId: String(item.product_id || ''),
    title: String(item.title || 'Handcrafted Piece'),
    priceINR: Number(item.price_inr) || 0,
    quantity: Number(item.quantity) || 1,
    artisanId: String(item.artisan_id || ''),
    customNote: item.custom_note ?? undefined,
    threeDConfig: item.three_d_config ?? undefined,
  }));

  return {
    id: String(row.id),
    createdAt: String(row.created_at || new Date().toISOString()),
    buyerName: String(row.buyer_name || ''),
    buyerEmail: String(row.buyer_email || ''),
    buyerPhone: String(row.buyer_phone || ''),
    shippingAddress: String(row.shipping_address || ''),
    city: String(row.city || ''),
    pincode: String(row.pincode || ''),
    paymentMethod: (row.payment_method || 'UPI') as PaymentMethod,
    paymentDetail: row.payment_detail ?? undefined,
    paymentReference: row.payment_reference ?? undefined,
    paymentStatus: row.payment_status || 'Simulated Paid',
    status: (row.status || 'Placed') as OrderStatus,
    items,
    subtotalINR: Number(row.subtotal_inr) || 0,
    shippingINR: Number(row.shipping_inr) || 0,
    totalINR: Number(row.total_inr) || 0,
    trackingCode: String(row.tracking_code || ''),
    artisanNote: String(row.artisan_note || ''),
    estimatedDelivery: String(row.estimated_delivery || ''),
    isCustomOrder: Boolean(row.is_custom_order),
  };
}

function mapCustomRequestRowToDomain(row: any): CustomOrderRequest {
  return {
    id: String(row.id),
    createdAt: String(row.created_at || new Date().toISOString()),
    buyerName: String(row.buyer_name || ''),
    buyerEmail: String(row.buyer_email || ''),
    artisanId: String(row.artisan_id),
    title: String(row.title || 'Custom Design'),
    category: (row.category || 'Pottery') as CraftCategory,
    prompt: String(row.prompt || ''),
    customNotes: String(row.custom_notes || ''),
    dimensionsText: String(row.dimensions_text || ''),
    estimatedPriceINR: Number(row.estimated_price_inr) || 2500,
    threeDConfig: row.three_d_config as ThreeDConfig,
    status: row.status || 'Requested',
    linkedOrderId: row.linked_order_id ?? undefined,
  };
}

export function generateDemoPaymentReference(method: PaymentMethod): string {
  const prefix = method === 'Cash on Delivery' ? 'COD-REF' : 'SIM-TXN';
  const rand = Math.floor(1000 + Math.random() * 8999);
  const ts = Date.now().toString(36).toUpperCase().slice(-6);
  return `${prefix}-${ts}-${rand}`;
}

export async function fetchArtisans(): Promise<Artisan[]> {
  if (!supabase || !isSupabaseConfigured) return SEED_ARTISANS;
  const { data, error } = await supabase
    .from('artisans')
    .select('*')
    .order('created_at', { ascending: false });
  if (error || !data || data.length === 0) return SEED_ARTISANS;
  return (data as ArtisanRow[]).map(mapArtisanRowToArtisan);
}

export async function fetchArtisanByOwner(ownerUserId: string): Promise<Artisan | null> {
  if (!supabase || !isSupabaseConfigured || !ownerUserId) return null;
  const { data, error } = await supabase
    .from('artisans')
    .select('*')
    .eq('owner_user_id', ownerUserId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return mapArtisanRowToArtisan(data as ArtisanRow);
}

export async function fetchProducts(): Promise<Product[]> {
  if (!supabase || !isSupabaseConfigured) return SEED_PRODUCTS;
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false });
  if (error || !data || data.length === 0) return SEED_PRODUCTS;
  return data.map(mapProductRowToProduct);
}

export async function fetchArtisanProducts(
  artisanId: string,
): Promise<{ products: Product[]; fromSupabase: boolean; error?: string }> {
  if (!supabase || !isSupabaseConfigured) {
    return {
      products: SEED_PRODUCTS.filter((p) => p.artisanId === artisanId),
      fromSupabase: false,
    };
  }
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('artisan_id', artisanId)
    .eq('is_active', true)
    .order('created_at', { ascending: false });
  if (error) {
    return { products: [], fromSupabase: false, error: error.message };
  }
  return {
    products: (data ?? []).map(mapProductRowToProduct),
    fromSupabase: true,
  };
}

export async function createArtisanProduct(
  payload: Partial<Product> & { artisanId: string },
): Promise<{ product: Product | null; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { product: null, error: 'Supabase is not configured.' };
  }
  const id = payload.id || `prod-${Date.now().toString(36)}`;
  const row = {
    id,
    artisan_id: payload.artisanId,
    title: (payload.title || 'Handcrafted Creation').trim(),
    subtitle: (payload.subtitle || 'Direct from artisan studio').trim(),
    category: payload.category || 'Pottery',
    price_inr: Math.max(50, Number(payload.priceINR) || 1500),
    stock: Math.max(0, Number(payload.stock ?? 5)),
    customizable: Boolean(payload.customizable),
    is_trash_to_art: Boolean(payload.isTrashToArt || payload.category === 'Trash into Art'),
    dimensions: (payload.dimensions || '20 cm × 15 cm').trim(),
    weight_grams: Number(payload.weightGrams) || 850,
    artwork_key: payload.artworkKey || 'blue-pottery-urn',
    image_url: payload.imageDataUrl || null,
    description:
      (payload.description ||
        'Crafted directly in our workshop using traditional techniques.').trim(),
    lead_time_days: Number(payload.leadTimeDays) || 7,
    craft_dna: payload.craftDna || {
      materials: ['Natural Regional Materials'],
      techniques: ['Traditional Handcrafting'],
      origin: 'India',
      laborHours: 12,
      artisanSharePercent: 88,
      sustainabilityNote: 'Small-batch handmade production.',
      massProducedContrast: [],
    },
    three_d_config: payload.threeDConfig || {
      shape: 'vase',
      materialType: 'ceramic',
      patternMotif: 'floral',
      primaryHex: '#F4F1EA',
      secondaryHex: '#1E3A5F',
      accentHex: '#A67C2E',
      heightScale: 1,
      widthScale: 1,
      finishRoughness: 0.25,
    },
    is_active: true,
  };

  const { data, error } = await supabase.from('products').insert(row).select('*').single();
  if (error || !data) {
    return { product: null, error: error?.message || 'Unable to create craft listing.' };
  }
  return { product: mapProductRowToProduct(data), error: null };
}

export async function updateArtisanProduct(
  id: string,
  updates: Partial<Product>,
  artisanId?: string,
): Promise<{ product: Product | null; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { product: null, error: 'Supabase is not configured.' };
  }
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (updates.title !== undefined) patch.title = updates.title.trim();
  if (updates.subtitle !== undefined) patch.subtitle = updates.subtitle.trim();
  if (updates.category !== undefined) patch.category = updates.category;
  if (updates.priceINR !== undefined) patch.price_inr = Math.max(50, Number(updates.priceINR));
  if (updates.stock !== undefined) patch.stock = Math.max(0, Number(updates.stock));
  if (updates.customizable !== undefined) patch.customizable = Boolean(updates.customizable);
  if (updates.isTrashToArt !== undefined) patch.is_trash_to_art = Boolean(updates.isTrashToArt);
  if (updates.dimensions !== undefined) patch.dimensions = updates.dimensions.trim();
  if (updates.description !== undefined) patch.description = updates.description.trim();
  if (updates.imageDataUrl !== undefined) patch.image_url = updates.imageDataUrl;
  if (updates.craftDna !== undefined) patch.craft_dna = updates.craftDna;
  if (updates.threeDConfig !== undefined) patch.three_d_config = updates.threeDConfig;

  let query = supabase.from('products').update(patch).eq('id', id);
  if (artisanId) query = query.eq('artisan_id', artisanId);
  const { data, error } = await query.select('*').single();
  if (error || !data) {
    return { product: null, error: error?.message || 'Unable to update craft listing.' };
  }
  return { product: mapProductRowToProduct(data), error: null };
}

export async function deleteArtisanProduct(
  id: string,
  artisanId?: string,
): Promise<{ deleted: boolean; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { deleted: false, error: 'Supabase is not configured.' };
  }
  let query = supabase
    .from('products')
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (artisanId) query = query.eq('artisan_id', artisanId);
  const { error } = await query;
  if (error) return { deleted: false, error: error.message };
  return { deleted: true, error: null };
}

export async function fetchUserCart(userId: string): Promise<CartItem[]> {
  if (!supabase || !isSupabaseConfigured || !userId) return [];
  const { data, error } = await supabase
    .from('cart_items')
    .select('product_id, quantity, custom_note, products(*)')
    .eq('user_id', userId);
  if (error || !data) return [];
  const result: CartItem[] = [];
  for (const row of data as any[]) {
    if (row.products) {
      result.push({
        product: mapProductRowToProduct(row.products),
        quantity: Number(row.quantity) || 1,
        customNote: row.custom_note ?? undefined,
      });
    }
  }
  return result;
}

export async function saveUserCartItem(
  userId: string,
  productId: string,
  quantity: number,
  customNote?: string,
): Promise<void> {
  if (!supabase || !isSupabaseConfigured || !userId) return;
  await supabase.from('cart_items').upsert(
    {
      user_id: userId,
      product_id: productId,
      quantity: Math.max(1, quantity),
      custom_note: customNote ?? null,
    },
    { onConflict: 'user_id,product_id' },
  );
}

export async function removeUserCartItem(userId: string, productId: string): Promise<void> {
  if (!supabase || !isSupabaseConfigured || !userId) return;
  await supabase
    .from('cart_items')
    .delete()
    .eq('user_id', userId)
    .eq('product_id', productId);
}

export async function clearUserCart(userId: string): Promise<void> {
  if (!supabase || !isSupabaseConfigured || !userId) return;
  await supabase.from('cart_items').delete().eq('user_id', userId);
}

export async function fetchUserWishlist(userId: string): Promise<string[]> {
  if (!supabase || !isSupabaseConfigured || !userId) return [];
  const { data, error } = await supabase
    .from('wishlist_items')
    .select('product_id')
    .eq('user_id', userId);
  if (error || !data) return [];
  return data.map((row: any) => String(row.product_id));
}

export async function toggleUserWishlistItem(
  userId: string,
  productId: string,
  shouldAdd: boolean,
): Promise<void> {
  if (!supabase || !isSupabaseConfigured || !userId) return;
  if (shouldAdd) {
    await supabase
      .from('wishlist_items')
      .upsert({ user_id: userId, product_id: productId }, { onConflict: 'user_id,product_id' });
  } else {
    await supabase
      .from('wishlist_items')
      .delete()
      .eq('user_id', userId)
      .eq('product_id', productId);
  }
}

export async function fetchUserSavedDesigns(userId: string): Promise<SavedCustomDesign[]> {
  if (!supabase || !isSupabaseConfigured || !userId) return [];
  const { data, error } = await supabase
    .from('saved_custom_designs')
    .select('*')
    .eq('user_id', userId)
    .order('saved_at', { ascending: false });
  if (error || !data) return [];
  return data.map((row: any) => ({
    id: String(row.id),
    configKey: String(row.config_key),
    title: String(row.title),
    craftType: row.craft_type,
    craftLabel: String(row.craft_label),
    category: row.category,
    primaryColor: String(row.primary_color),
    accentColor: String(row.accent_color),
    finish: row.finish,
    finishLabel: String(row.finish_label),
    motif: row.motif,
    motifLabel: String(row.motif_label),
    patternDensity: Number(row.pattern_density) || 1,
    size: row.size,
    customDimensions: String(row.custom_dimensions),
    productionBrief: String(row.production_brief),
    estimatedPriceINR: Number(row.estimated_price_inr) || 2500,
    lampGlowEnabled: Boolean(row.lamp_glow_enabled),
    artisanId: row.artisan_id ?? undefined,
    savedAt: String(row.saved_at || new Date().toISOString()),
  }));
}

export async function saveUserCustomDesign(
  userId: string,
  design: SavedCustomDesign,
): Promise<void> {
  if (!supabase || !isSupabaseConfigured || !userId) return;
  await supabase.from('saved_custom_designs').upsert(
    {
      id: design.id,
      user_id: userId,
      artisan_id: design.artisanId ?? null,
      config_key: design.configKey,
      title: design.title,
      craft_type: design.craftType,
      craft_label: design.craftLabel,
      category: design.category,
      primary_color: design.primaryColor,
      accent_color: design.accentColor,
      finish: design.finish,
      finish_label: design.finishLabel,
      motif: design.motif,
      motif_label: design.motifLabel,
      pattern_density: design.patternDensity,
      size: design.size,
      custom_dimensions: design.customDimensions,
      production_brief: design.productionBrief,
      estimated_price_inr: design.estimatedPriceINR,
      lamp_glow_enabled: Boolean(design.lampGlowEnabled),
      saved_at: design.savedAt,
    },
    { onConflict: 'user_id,config_key' },
  );
}

export async function deleteUserSavedDesign(userId: string, designId: string): Promise<void> {
  if (!supabase || !isSupabaseConfigured || !userId) return;
  await supabase
    .from('saved_custom_designs')
    .delete()
    .eq('user_id', userId)
    .eq('id', designId);
}

export async function fetchBuyerOrders(buyerUserId: string): Promise<Order[]> {
  if (!supabase || !isSupabaseConfigured || !buyerUserId) return [];
  const { data: ordersData, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .eq('buyer_user_id', buyerUserId)
    .order('created_at', { ascending: false });
  if (error || !ordersData) return [];
  return ordersData.map((row: any) => mapOrderRowToOrder(row, row.order_items ?? []));
}

export async function fetchArtisanOrders(artisanId: string): Promise<Order[]> {
  if (!supabase || !isSupabaseConfigured || !artisanId) return [];
  const { data: itemRows, error: itemErr } = await supabase
    .from('order_items')
    .select('order_id')
    .eq('artisan_id', artisanId);
  if (itemErr || !itemRows || itemRows.length === 0) return [];
  const orderIds = Array.from(new Set(itemRows.map((r: any) => String(r.order_id))));
  const { data: ordersData, error } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .in('id', orderIds)
    .order('created_at', { ascending: false });
  if (error || !ordersData) return [];
  return ordersData.map((row: any) => mapOrderRowToOrder(row, row.order_items ?? []));
}

export async function createOrder(
  payload: {
    buyerName: string;
    buyerEmail: string;
    buyerPhone: string;
    shippingAddress: string;
    city: string;
    pincode: string;
    paymentMethod: PaymentMethod;
    paymentDetail?: string;
    paymentReference?: string;
    idempotencyKey?: string;
    isCustomOrder?: boolean;
    items: Array<{
      productId: string;
      title: string;
      priceINR: number;
      quantity: number;
      artisanId: string;
      customNote?: string;
      threeDConfig?: ThreeDConfig;
    }>;
  },
  _buyerUserId: string,
): Promise<{ order: Order | null; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { order: null, error: 'Supabase is not configured.' };
  }
  const { data: rpcData, error: rpcErr } = await supabase.rpc('create_order_with_items', {
    _order: {
      buyer_name: payload.buyerName,
      buyer_email: payload.buyerEmail,
      buyer_phone: payload.buyerPhone,
      shipping_address: payload.shippingAddress,
      city: payload.city,
      pincode: payload.pincode,
      payment_method: payload.paymentMethod,
      payment_detail: payload.paymentDetail ?? null,
      payment_reference: payload.paymentReference ?? null,
      idempotency_key: payload.idempotencyKey ?? null,
      is_custom_order: Boolean(payload.isCustomOrder),
    },
    _items: payload.items.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      customNote: item.customNote ?? null,
      threeDConfig: item.threeDConfig ?? null,
    })),
  });

  if (rpcErr || !rpcData || typeof rpcData !== 'object') {
    return { order: null, error: rpcErr?.message || 'Order creation failed.' };
  }

  const orderId = String((rpcData as { order_id?: string }).order_id || '');
  if (!orderId) {
    return { order: null, error: 'Order ID missing from server response.' };
  }

  const { data: orderRow, error: fetchErr } = await supabase
    .from('orders')
    .select('*, order_items(*)')
    .eq('id', orderId)
    .single();
  if (fetchErr || !orderRow) {
    return { order: null, error: fetchErr?.message || 'Order placed but reload failed.' };
  }
  return { order: mapOrderRowToOrder(orderRow, (orderRow as any).order_items ?? []), error: null };
}

export async function updateOrderStatus(
  orderId: string,
  updates: { status?: OrderStatus; artisanNote?: string; trackingCode?: string },
  _artisanId?: string,
): Promise<{ order: Order | null; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { order: null, error: 'Supabase is not configured.' };
  }
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (updates.status !== undefined) patch.status = updates.status;
  if (updates.artisanNote !== undefined) patch.artisan_note = updates.artisanNote;
  if (updates.trackingCode !== undefined) patch.tracking_code = updates.trackingCode;

  const { data, error } = await supabase
    .from('orders')
    .update(patch)
    .eq('id', orderId)
    .select('*, order_items(*)')
    .single();
  if (error || !data) {
    return { order: null, error: error?.message || 'Could not update order.' };
  }
  return { order: mapOrderRowToOrder(data, (data as any).order_items ?? []), error: null };
}

export async function fetchBuyerCustomRequests(
  buyerUserId: string,
): Promise<CustomOrderRequest[]> {
  if (!supabase || !isSupabaseConfigured || !buyerUserId) return [];
  const { data, error } = await supabase
    .from('custom_order_requests')
    .select('*')
    .eq('buyer_user_id', buyerUserId)
    .order('created_at', { ascending: false });
  if (error || !data) return [];
  return data.map(mapCustomRequestRowToDomain);
}

export async function fetchArtisanCustomRequests(
  artisanId: string,
): Promise<CustomOrderRequest[]> {
  if (!supabase || !isSupabaseConfigured || !artisanId) return [];
  const { data, error } = await supabase
    .from('custom_order_requests')
    .select('*')
    .eq('artisan_id', artisanId)
    .order('created_at', { ascending: false });
  if (error || !data) return [];
  return data.map(mapCustomRequestRowToDomain);
}

export async function createCustomOrderRequest(
  payload: {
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
  },
  buyerUserId: string,
): Promise<{
  customRequest: CustomOrderRequest | null;
  order?: Order | null;
  orderId?: string;
  error: string | null;
}> {
  if (!supabase || !isSupabaseConfigured) {
    return { customRequest: null, error: 'Supabase is not configured.' };
  }
  const requestId = `REQ-2026-${Math.floor(100 + Math.random() * 899)}-${Date.now().toString(36).slice(-3).toUpperCase()}`;
  const { data: insertedReq, error: insertErr } = await supabase
    .from('custom_order_requests')
    .insert({
      id: requestId,
      buyer_user_id: buyerUserId,
      artisan_id: payload.artisanId,
      buyer_name: payload.buyerName.trim(),
      buyer_email: payload.buyerEmail.trim() || 'buyer@craftmitra.in',
      title: payload.title.trim(),
      category: payload.category,
      prompt: payload.prompt || '',
      custom_notes: payload.customNotes || '',
      dimensions_text: payload.dimensionsText || '24 cm H × 16 cm Ø',
      estimated_price_inr: Math.max(500, Number(payload.estimatedPriceINR) || 2500),
      three_d_config: payload.threeDConfig,
      status: 'Requested',
      linked_order_id: null,
    })
    .select('*')
    .single();

  if (insertErr || !insertedReq) {
    return {
      customRequest: null,
      error: insertErr?.message || 'Unable to submit custom design request.',
    };
  }

  let customRequest = mapCustomRequestRowToDomain(insertedReq);
  let linkedOrder: Order | null = null;
  let orderId: string | undefined;

  if (payload.createOrderNow && payload.shippingAddress.trim()) {
    const orderRes = await createOrder(
      {
        buyerName: payload.buyerName,
        buyerEmail: payload.buyerEmail,
        buyerPhone: payload.buyerPhone,
        shippingAddress: payload.shippingAddress,
        city: payload.city,
        pincode: payload.pincode,
        paymentMethod: payload.paymentMethod,
        isCustomOrder: true,
        items: [
          {
            productId: requestId,
            title: `Custom 3D: ${payload.title.trim()}`,
            priceINR: customRequest.estimatedPriceINR,
            quantity: 1,
            artisanId: payload.artisanId,
            customNote: payload.customNotes || payload.prompt,
            threeDConfig: payload.threeDConfig,
          },
        ],
      },
      buyerUserId,
    );
    if (orderRes.error || !orderRes.order) {
      return {
        customRequest,
        error: orderRes.error || 'Request saved, but linked order failed.',
      };
    }
    linkedOrder = orderRes.order;
    orderId = orderRes.order.id;
    customRequest = {
      ...customRequest,
      status: 'In Crafting',
      linkedOrderId: orderId,
    };
  }

  return {
    customRequest,
    order: linkedOrder,
    orderId,
    error: null,
  };
}

export async function updateCustomRequestStatus(
  id: string,
  status: CustomOrderRequest['status'],
  estimatedPriceINR: number,
  artisanId?: string,
): Promise<{ customRequest: CustomOrderRequest | null; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { customRequest: null, error: 'Supabase is not configured.' };
  }
  let query = supabase
    .from('custom_order_requests')
    .update({
      status,
      estimated_price_inr: Math.max(500, Number(estimatedPriceINR) || 500),
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);
  if (artisanId) query = query.eq('artisan_id', artisanId);
  const { data, error } = await query.select('*').single();
  if (error || !data) {
    return {
      customRequest: null,
      error: error?.message || 'Unable to update custom request.',
    };
  }
  return { customRequest: mapCustomRequestRowToDomain(data), error: null };
}
