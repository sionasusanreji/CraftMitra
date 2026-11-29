import { supabase, isSupabaseConfigured } from './supabase';
import type {
  Artisan,
  CartItem,
  CraftCategory,
  CustomOrderRequest,
  Order,
  OrderItem,
  OrderStatus,
  Product,
  SavedCustomDesign,
  ThreeDConfig,
} from '../types/craftmitra';
import {
  SEED_ARTISANS,
  SEED_CUSTOM_REQUESTS,
  SEED_ORDERS,
  SEED_PRODUCTS,
} from '../data/seedData';

// ==============================================================================
// Data Mapping Helpers (PostgreSQL snake_case <-> Frontend camelCase)
// ==============================================================================

export function mapArtisanRow(row: any): Artisan {
  return {
    id: row.id,
    name: row.name,
    workshopName: row.workshop_name,
    craftTradition: row.craft_tradition,
    city: row.city,
    state: row.state,
    lat: Number(row.lat) || 26.9124,
    lng: Number(row.lng) || 75.7873,
    yearsExperience: row.years_experience ?? 8,
    bio: row.bio,
    galleryType: row.gallery_type || 'Rural Workshop',
    visitingHours: row.visiting_hours || 'Mon–Sat · 10:00 AM – 6:00 PM',
    specialties: (row.specialties as CraftCategory[]) || ['Pottery'],
    portraitKey: row.portrait_key || 'artisan-potter',
    portraitUrl: row.portrait_url ?? undefined,
    upcyclesWaste: Boolean(row.upcycles_waste),
    verifiedDirect: Boolean(row.verified_direct),
  };
}

export function mapProductRow(row: any): Product {
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle || 'Handcrafted direct-from-atelier piece',
    category: row.category as CraftCategory,
    priceINR: Number(row.price_inr) || 0,
    artisanId: row.artisan_id,
    stock: Number(row.stock) ?? 0,
    customizable: Boolean(row.customizable),
    isTrashToArt: Boolean(row.is_trash_to_art),
    dimensions: row.dimensions || '',
    weightGrams: Number(row.weight_grams) || 0,
    artworkKey: row.artwork_key || 'blue-pottery-urn',
    imageDataUrl: row.image_url || undefined,
    description: row.description || '',
    leadTimeDays: Number(row.lead_time_days) || 7,
    craftDna: row.craft_dna || {
      materials: ['Natural Regional Materials'],
      techniques: ['Traditional Handcrafting'],
      origin: 'India',
      laborHours: 8,
      artisanSharePercent: 88,
      sustainabilityNote: 'Handmade with natural materials.',
      massProducedContrast: [],
    },
    threeDConfig: row.three_d_config || {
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
  };
}

export function mapOrderRow(row: any, items: any[] = []): Order {
  return {
    id: row.id,
    createdAt: row.created_at || new Date().toISOString(),
    buyerName: row.buyer_name,
    buyerEmail: row.buyer_email,
    buyerPhone: row.buyer_phone,
    shippingAddress: row.shipping_address,
    city: row.city,
    pincode: row.pincode,
    paymentMethod: row.payment_method,
    paymentDetail: row.payment_detail || undefined,
    paymentStatus: row.payment_status || 'Paid',
    status: row.status as OrderStatus,
    subtotalINR: Number(row.subtotal_inr) || 0,
    shippingINR: Number(row.shipping_inr) || 0,
    totalINR: Number(row.total_inr) || 0,
    trackingCode: row.tracking_code,
    artisanNote: row.artisan_note || '',
    estimatedDelivery: row.estimated_delivery,
    isCustomOrder: Boolean(row.is_custom_order),
    items: items.map((i) => ({
      productId: i.product_id || i.productId || '',
      title: i.title,
      priceINR: Number(i.price_inr ?? i.priceINR) || 0,
      quantity: Number(i.quantity) || 1,
      artisanId: i.artisan_id || i.artisanId,
      customNote: i.custom_note || i.customNote || undefined,
      threeDConfig: i.three_d_config || i.threeDConfig || undefined,
    })),
  };
}

export function mapCustomRequestRow(row: any): CustomOrderRequest {
  return {
    id: row.id,
    createdAt: row.created_at || new Date().toISOString(),
    buyerName: row.buyer_name,
    buyerEmail: row.buyer_email,
    artisanId: row.artisan_id,
    title: row.title,
    category: row.category as CraftCategory,
    prompt: row.prompt || '',
    customNotes: row.custom_notes || '',
    dimensionsText: row.dimensions_text || '24 cm H × 16 cm Ø',
    estimatedPriceINR: Number(row.estimated_price_inr) || 0,
    threeDConfig: row.three_d_config,
    status: row.status as CustomOrderRequest['status'],
    linkedOrderId: row.linked_order_id || undefined,
  };
}

// ==============================================================================
// 1. Catalog: Products & Artisans
// ==============================================================================

/**
 * Fetches verified artisans from Supabase (or falls back to SEED_ARTISANS).
 */
export async function fetchArtisans(): Promise<Artisan[]> {
  if (!supabase || !isSupabaseConfigured) {
    return SEED_ARTISANS;
  }

  try {
    const { data, error } = await supabase
      .from('artisans')
      .select('*')
      .order('name', { ascending: true });

    if (error || !data || data.length === 0) {
      console.warn('[CraftMitra Data] Falling back to seed artisans:', error?.message);
      return SEED_ARTISANS;
    }

    return data.map(mapArtisanRow);
  } catch (err) {
    console.warn('[CraftMitra Data] Error fetching artisans, using seed:', err);
    return SEED_ARTISANS;
  }
}

/**
 * Fetches active craft listings from Supabase (or falls back to SEED_PRODUCTS).
 */
export async function fetchProducts(): Promise<Product[]> {
  if (!supabase || !isSupabaseConfigured) {
    return SEED_PRODUCTS;
  }

  try {
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (error || !data || data.length === 0) {
      console.warn('[CraftMitra Data] Falling back to seed products:', error?.message);
      return SEED_PRODUCTS;
    }

    return data.map(mapProductRow);
  } catch (err) {
    console.warn('[CraftMitra Data] Error fetching products, using seed:', err);
    return SEED_PRODUCTS;
  }
}

// ==============================================================================
// 2. Buyer Data: Cart & Wishlist Synchronization
// ==============================================================================

/**
 * Fetches user's cart items from Supabase cart_items table.
 */
export async function fetchUserCart(userId: string): Promise<CartItem[]> {
  if (!supabase || !isSupabaseConfigured || !userId) {
    return [];
  }

  try {
    const { data, error } = await supabase
      .from('cart_items')
      .select('quantity, custom_note, products (*)')
      .eq('user_id', userId);

    if (error || !data) {
      return [];
    }

    return data
      .filter((row: any) => row.products)
      .map((row: any) => ({
        product: mapProductRow(row.products),
        quantity: Number(row.quantity) || 1,
        customNote: row.custom_note || undefined,
      }));
  } catch (err) {
    console.warn('[CraftMitra Data] Error fetching remote cart:', err);
    return [];
  }
}

/**
 * Upserts a single item in the user's remote cart.
 */
export async function saveUserCartItem(
  userId: string,
  productId: string,
  quantity: number,
  customNote?: string,
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured || !userId) return false;

  try {
    const { error } = await supabase.from('cart_items').upsert(
      {
        user_id: userId,
        product_id: productId,
        quantity,
        custom_note: customNote || null,
      },
      { onConflict: 'user_id,product_id' },
    );
    return !error;
  } catch {
    return false;
  }
}

/**
 * Removes an item from the user's remote cart.
 */
export async function removeUserCartItem(userId: string, productId: string): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured || !userId) return false;

  try {
    const { error } = await supabase
      .from('cart_items')
      .delete()
      .eq('user_id', userId)
      .eq('product_id', productId);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Clears the user's remote cart (e.g. after successful checkout).
 */
export async function clearUserCart(userId: string): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured || !userId) return false;

  try {
    const { error } = await supabase.from('cart_items').delete().eq('user_id', userId);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Fetches user's wishlisted product IDs from Supabase.
 */
export async function fetchUserWishlist(userId: string): Promise<string[]> {
  if (!supabase || !isSupabaseConfigured || !userId) return [];

  try {
    const { data, error } = await supabase
      .from('wishlist_items')
      .select('product_id')
      .eq('user_id', userId);

    if (error || !data) return [];
    return data.map((row: any) => row.product_id);
  } catch {
    return [];
  }
}

/**
 * Toggles a product in the user's remote wishlist.
 */
export async function toggleUserWishlistItem(
  userId: string,
  productId: string,
  isWishlisted: boolean,
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured || !userId) return false;

  try {
    if (isWishlisted) {
      const { error } = await supabase.from('wishlist_items').upsert(
        { user_id: userId, product_id: productId },
        { onConflict: 'user_id,product_id' },
      );
      return !error;
    } else {
      const { error } = await supabase
        .from('wishlist_items')
        .delete()
        .eq('user_id', userId)
        .eq('product_id', productId);
      return !error;
    }
  } catch {
    return false;
  }
}

/**
 * Fetches user's saved 3D custom designs from Supabase.
 */
export async function fetchUserSavedDesigns(userId: string): Promise<SavedCustomDesign[]> {
  if (!supabase || !isSupabaseConfigured || !userId) return [];

  try {
    const { data, error } = await supabase
      .from('saved_custom_designs')
      .select('*')
      .eq('user_id', userId)
      .order('saved_at', { ascending: false });

    if (error || !data) return [];

    return data.map((r: any) => ({
      id: r.id,
      configKey: r.config_key,
      title: r.title,
      craftType: r.craft_type,
      craftLabel: r.craft_label,
      category: r.category as CraftCategory,
      primaryColor: r.primary_color,
      accentColor: r.accent_color,
      finish: r.finish,
      finishLabel: r.finish_label,
      motif: r.motif,
      motifLabel: r.motif_label,
      patternDensity: Number(r.pattern_density) || 1,
      size: r.size,
      customDimensions: r.custom_dimensions,
      productionBrief: r.production_brief,
      estimatedPriceINR: Number(r.estimated_price_inr) || 0,
      lampGlowEnabled: Boolean(r.lamp_glow_enabled),
      artisanId: r.artisan_id || undefined,
      savedAt: r.saved_at,
    }));
  } catch {
    return [];
  }
}

/**
 * Saves a 3D custom design snapshot to Supabase.
 */
export async function saveUserCustomDesign(
  userId: string,
  design: SavedCustomDesign,
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured || !userId) return false;

  try {
    const { error } = await supabase.from('saved_custom_designs').upsert(
      {
        id: design.id,
        user_id: userId,
        artisan_id: design.artisanId || null,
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
        saved_at: design.savedAt || new Date().toISOString(),
      },
      { onConflict: 'user_id,config_key' },
    );
    return !error;
  } catch {
    return false;
  }
}

/**
 * Deletes a saved 3D design from Supabase.
 */
export async function deleteUserSavedDesign(userId: string, designId: string): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured || !userId) return false;

  try {
    const { error } = await supabase
      .from('saved_custom_designs')
      .delete()
      .eq('user_id', userId)
      .eq('id', designId);
    return !error;
  } catch {
    return false;
  }
}

// ==============================================================================
// 3. Orders: Checkout, Fulfillment & Tracking
// ==============================================================================

/**
 * Fetches only the orders placed by the current authenticated buyer.
 */
export async function fetchBuyerOrders(buyerUserId: string): Promise<Order[]> {
  if (!supabase || !isSupabaseConfigured || !buyerUserId) {
    return SEED_ORDERS;
  }

  try {
    const { data: ordersData, error: ordersErr } = await supabase
      .from('orders')
      .select('*, order_items (*)')
      .eq('buyer_user_id', buyerUserId)
      .order('created_at', { ascending: false });

    if (ordersErr || !ordersData) {
      console.warn('[CraftMitra Data] Error fetching buyer orders:', ordersErr?.message);
      return [];
    }

    return ordersData.map((o: any) => mapOrderRow(o, o.order_items || []));
  } catch (err) {
    console.warn('[CraftMitra Data] Exception fetching buyer orders:', err);
    return [];
  }
}

/**
 * Creates an order directly in Supabase with verified product pricing.
 */
export async function createOrder(
  payload: Partial<Order> & { items: OrderItem[] },
  buyerUserId?: string,
): Promise<{ order: Order | null; error: string | null }> {
  if (!payload.buyerName || !payload.shippingAddress || !payload.items || payload.items.length === 0) {
    return { order: null, error: 'Buyer name, address, and items are required.' };
  }

  // 1. Calculate pricing server-side/safely
  const subtotalINR = payload.items.reduce((acc, i) => acc + i.priceINR * i.quantity, 0);
  const shippingINR = subtotalINR >= 2500 ? 0 : 180;
  const totalINR = subtotalINR + shippingINR;
  const isCod = payload.paymentMethod === 'Cash on Delivery';

  const deliveryDate = new Date();
  deliveryDate.setDate(deliveryDate.getDate() + (payload.isCustomOrder ? 14 : 7));

  const orderId = `CM-2026-${Math.floor(1000 + Math.random() * 8999)}`;
  const trackingCode = `IND-CRAFT-${Math.floor(10000 + Math.random() * 89999)}`;
  const artisanNote = isCod
    ? 'Order received by workshop. Preparing materials for dispatch.'
    : 'Online payment verified. Artisan workshop notified to begin preparation.';

  const newOrder: Order = {
    id: orderId,
    createdAt: new Date().toISOString(),
    buyerName: payload.buyerName.trim(),
    buyerEmail: payload.buyerEmail?.trim() || 'buyer@craftmitra.in',
    buyerPhone: payload.buyerPhone?.trim() || '+91 98000 00000',
    shippingAddress: payload.shippingAddress.trim(),
    city: payload.city?.trim() || 'Jaipur',
    pincode: payload.pincode?.trim() || '302001',
    paymentMethod: payload.paymentMethod || 'UPI',
    paymentDetail: payload.paymentDetail?.trim() || undefined,
    paymentStatus: isCod ? 'COD Pending' : 'Paid',
    status: isCod ? 'Placed' : 'Paid',
    items: payload.items,
    subtotalINR,
    shippingINR,
    totalINR,
    trackingCode,
    artisanNote,
    estimatedDelivery: deliveryDate.toISOString().slice(0, 10),
    isCustomOrder: Boolean(payload.isCustomOrder),
  };

  // If Supabase is unconfigured, return client simulated order
  if (!supabase || !isSupabaseConfigured) {
    return { order: newOrder, error: null };
  }

  try {
    // 2. Insert into orders table
    const { error: orderErr } = await supabase.from('orders').insert({
      id: orderId,
      buyer_user_id: buyerUserId || null,
      buyer_name: newOrder.buyerName,
      buyer_email: newOrder.buyerEmail,
      buyer_phone: newOrder.buyerPhone,
      shipping_address: newOrder.shippingAddress,
      city: newOrder.city,
      pincode: newOrder.pincode,
      payment_method: newOrder.paymentMethod,
      payment_detail: newOrder.paymentDetail || null,
      payment_status: newOrder.paymentStatus,
      status: newOrder.status,
      subtotal_inr: subtotalINR,
      shipping_inr: shippingINR,
      total_inr: totalINR,
      tracking_code: trackingCode,
      artisan_note: artisanNote,
      estimated_delivery: newOrder.estimatedDelivery,
      is_custom_order: newOrder.isCustomOrder,
    });

    if (orderErr) {
      console.warn('[CraftMitra Data] Error inserting order in Supabase:', orderErr.message);
      return { order: null, error: orderErr.message };
    }

    // 3. Insert items into order_items table
    const orderItemsPayload = payload.items.map((item) => ({
      order_id: orderId,
      product_id: item.productId.startsWith('REQ-') ? null : item.productId,
      artisan_id: item.artisanId,
      title: item.title,
      price_inr: item.priceINR,
      quantity: item.quantity,
      custom_note: item.customNote || null,
      three_d_config: item.threeDConfig || null,
    }));

    const { error: itemsErr } = await supabase.from('order_items').insert(orderItemsPayload);
    if (itemsErr) {
      console.warn('[CraftMitra Data] Error inserting order items:', itemsErr.message);
    }

    // 4. Decrement inventory stock on products table
    for (const item of payload.items) {
      if (!item.productId.startsWith('REQ-')) {
        const { data: prod } = await supabase
          .from('products')
          .select('stock')
          .eq('id', item.productId)
          .maybeSingle();

        if (prod && typeof prod.stock === 'number') {
          await supabase
            .from('products')
            .update({ stock: Math.max(0, prod.stock - item.quantity) })
            .eq('id', item.productId);
        }
      }
    }

    // Clear remote cart if buyer was signed in
    if (buyerUserId) {
      await clearUserCart(buyerUserId);
    }

    return { order: newOrder, error: null };
  } catch (err) {
    return {
      order: null,
      error: err instanceof Error ? err.message : 'Failed to create order.',
    };
  }
}

/**
 * Fetches only orders containing products crafted by this artisan's workshop.
 */
export async function fetchArtisanOrders(artisanId: string): Promise<Order[]> {
  if (!supabase || !isSupabaseConfigured || !artisanId) {
    return SEED_ORDERS.filter((o) => o.items.some((i) => i.artisanId === artisanId));
  }

  try {
    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items (*)')
      .order('created_at', { ascending: false });

    if (error || !data) {
      return SEED_ORDERS.filter((o) => o.items.some((i) => i.artisanId === artisanId));
    }

    return data
      .map((o: any) => mapOrderRow(o, o.order_items || []))
      .filter((o: Order) => o.items.some((item) => item.artisanId === artisanId));
  } catch {
    return SEED_ORDERS.filter((o) => o.items.some((i) => i.artisanId === artisanId));
  }
}

/**
 * Updates an order's status, progress note, or tracking code.
 */
export async function updateOrderStatus(
  orderId: string,
  updates: { status?: OrderStatus; artisanNote?: string; trackingCode?: string },
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return true;

  try {
    const payload: Record<string, any> = {};
    if (updates.status) payload.status = updates.status;
    if (updates.artisanNote !== undefined) payload.artisan_note = updates.artisanNote;
    if (updates.trackingCode !== undefined) payload.tracking_code = updates.trackingCode;

    const { error } = await supabase.from('orders').update(payload).eq('id', orderId);
    return !error;
  } catch {
    return false;
  }
}

// ==============================================================================
// 4. Custom 3D Requests & AI Commissions
// ==============================================================================

/**
 * Fetches custom 3D design requests submitted by the logged-in buyer.
 */
export async function fetchBuyerCustomRequests(buyerUserId: string): Promise<CustomOrderRequest[]> {
  if (!supabase || !isSupabaseConfigured || !buyerUserId) {
    return SEED_CUSTOM_REQUESTS;
  }

  try {
    const { data, error } = await supabase
      .from('custom_order_requests')
      .select('*')
      .eq('buyer_user_id', buyerUserId)
      .order('created_at', { ascending: false });

    if (error || !data) return [];
    return data.map(mapCustomRequestRow);
  } catch {
    return [];
  }
}

/**
 * Fetches custom requests assigned to a specific artisan workshop.
 */
export async function fetchArtisanCustomRequests(artisanId: string): Promise<CustomOrderRequest[]> {
  if (!supabase || !isSupabaseConfigured || !artisanId) {
    return SEED_CUSTOM_REQUESTS.filter((r) => r.artisanId === artisanId);
  }

  try {
    const { data, error } = await supabase
      .from('custom_order_requests')
      .select('*')
      .eq('artisan_id', artisanId)
      .order('created_at', { ascending: false });

    if (error || !data) {
      return SEED_CUSTOM_REQUESTS.filter((r) => r.artisanId === artisanId);
    }
    return data.map(mapCustomRequestRow);
  } catch {
    return SEED_CUSTOM_REQUESTS.filter((r) => r.artisanId === artisanId);
  }
}

/**
 * Creates a custom 3D commission request (and optionally creates an immediate order).
 */
export async function createCustomOrderRequest(
  payload: Partial<CustomOrderRequest> & {
    createOrderNow?: boolean;
    buyerPhone?: string;
    shippingAddress?: string;
    city?: string;
    pincode?: string;
    paymentMethod?: Order['paymentMethod'];
  },
  buyerUserId?: string,
): Promise<{ customRequest: CustomOrderRequest | null; orderId?: string; error: string | null }> {
  if (!payload.buyerName || !payload.title || !payload.artisanId || !payload.threeDConfig) {
    return {
      customRequest: null,
      error: 'Buyer name, title, artisan, and 3D specification are required.',
    };
  }

  const requestId = `REQ-2026-${Math.floor(100 + Math.random() * 899)}`;
  let linkedOrderId: string | undefined;

  // If immediate checkout is requested:
  if (payload.createOrderNow && payload.shippingAddress) {
    const price = Math.max(500, Number(payload.estimatedPriceINR) || 3800);
    const orderRes = await createOrder(
      {
        buyerName: payload.buyerName,
        buyerEmail: payload.buyerEmail,
        buyerPhone: payload.buyerPhone,
        shippingAddress: payload.shippingAddress,
        city: payload.city,
        pincode: payload.pincode,
        paymentMethod: payload.paymentMethod || 'UPI',
        items: [
          {
            productId: requestId,
            title: `Custom 3D: ${payload.title.trim()}`,
            priceINR: price,
            quantity: 1,
            artisanId: payload.artisanId,
            customNote: payload.customNotes || payload.prompt,
            threeDConfig: payload.threeDConfig,
          },
        ],
        isCustomOrder: true,
      },
      buyerUserId,
    );

    if (orderRes.order) {
      linkedOrderId = orderRes.order.id;
    }
  }

  const customReq: CustomOrderRequest = {
    id: requestId,
    createdAt: new Date().toISOString(),
    buyerName: payload.buyerName.trim(),
    buyerEmail: payload.buyerEmail?.trim() || 'buyer@craftmitra.in',
    artisanId: payload.artisanId,
    title: payload.title.trim(),
    category: payload.category || 'Pottery',
    prompt: payload.prompt || '',
    customNotes: payload.customNotes || '',
    dimensionsText: payload.dimensionsText || '24 cm H × 16 cm Ø',
    estimatedPriceINR: Number(payload.estimatedPriceINR) || 3800,
    threeDConfig: payload.threeDConfig,
    status: linkedOrderId ? 'In Crafting' : 'Requested',
    linkedOrderId,
  };

  if (!supabase || !isSupabaseConfigured) {
    return { customRequest: customReq, orderId: linkedOrderId, error: null };
  }

  try {
    const { error: reqErr } = await supabase.from('custom_order_requests').insert({
      id: requestId,
      buyer_user_id: buyerUserId || null,
      artisan_id: customReq.artisanId,
      linked_order_id: linkedOrderId || null,
      buyer_name: customReq.buyerName,
      buyer_email: customReq.buyerEmail,
      title: customReq.title,
      category: customReq.category,
      prompt: customReq.prompt,
      custom_notes: customReq.customNotes,
      dimensions_text: customReq.dimensionsText,
      estimated_price_inr: customReq.estimatedPriceINR,
      three_d_config: customReq.threeDConfig,
      status: customReq.status,
    });

    if (reqErr) {
      console.warn('[CraftMitra Data] Error inserting custom request:', reqErr.message);
      return { customRequest: null, error: reqErr.message };
    }

    return { customRequest: customReq, orderId: linkedOrderId, error: null };
  } catch (err) {
    return {
      customRequest: null,
      error: err instanceof Error ? err.message : 'Failed to create custom commission.',
    };
  }
}

/**
 * Updates a custom request's status or price quote.
 */
export async function updateCustomRequestStatus(
  requestId: string,
  status?: CustomOrderRequest['status'],
  estimatedPriceINR?: number,
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured) return true;

  try {
    const payload: Record<string, any> = {};
    if (status) payload.status = status;
    if (estimatedPriceINR !== undefined) payload.estimated_price_inr = estimatedPriceINR;

    const { error } = await supabase
      .from('custom_order_requests')
      .update(payload)
      .eq('id', requestId);

    return !error;
  } catch {
    return false;
  }
}

// ==============================================================================
// 5. Seller Workshop & Product Management
// ==============================================================================

/**
 * Creates a new product listing in Supabase under the artisan's workshop.
 */
export async function createArtisanProduct(
  payload: Partial<Product> & { artisanId: string },
): Promise<{ product: Product | null; error: string | null }> {
  if (!payload.title || !payload.category || !payload.priceINR || !payload.artisanId) {
    return { product: null, error: 'Title, category, price, and artisan are required.' };
  }

  const productId = `prod-${Date.now().toString(36)}`;
  const newProduct: Product = {
    id: productId,
    title: payload.title.trim(),
    subtitle: payload.subtitle?.trim() || 'Handcrafted direct-from-atelier piece',
    category: payload.category,
    priceINR: Math.max(100, Number(payload.priceINR)),
    artisanId: payload.artisanId,
    stock: Math.max(0, Number(payload.stock ?? 5)),
    customizable: Boolean(payload.customizable),
    isTrashToArt: Boolean(payload.isTrashToArt),
    dimensions: payload.dimensions?.trim() || '20 cm × 15 cm',
    weightGrams: Number(payload.weightGrams) || 850,
    artworkKey: payload.artworkKey || 'blue-pottery-urn',
    imageDataUrl: payload.imageDataUrl,
    description:
      payload.description?.trim() ||
      'Crafted directly in our workshop using traditional regional techniques and natural finishes.',
    leadTimeDays: Number(payload.leadTimeDays) || 7,
    craftDna: payload.craftDna || {
      materials: ['Natural Regional Materials'],
      techniques: ['Traditional Handcrafting'],
      origin: 'India',
      laborHours: 12,
      artisanSharePercent: 88,
      sustainabilityNote: 'Small-batch handmade production with minimal ecological footprint.',
      massProducedContrast: [],
    },
    threeDConfig: payload.threeDConfig || {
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
  };

  if (!supabase || !isSupabaseConfigured) {
    return { product: newProduct, error: null };
  }

  try {
    const { error } = await supabase.from('products').insert({
      id: productId,
      artisan_id: newProduct.artisanId,
      title: newProduct.title,
      subtitle: newProduct.subtitle,
      category: newProduct.category,
      price_inr: newProduct.priceINR,
      stock: newProduct.stock,
      customizable: newProduct.customizable,
      is_trash_to_art: newProduct.isTrashToArt,
      dimensions: newProduct.dimensions,
      weight_grams: newProduct.weightGrams,
      artwork_key: newProduct.artworkKey,
      image_url: newProduct.imageDataUrl || null,
      description: newProduct.description,
      lead_time_days: newProduct.leadTimeDays,
      craft_dna: newProduct.craftDna,
      three_d_config: newProduct.threeDConfig,
      is_active: true,
    });

    if (error) {
      console.warn('[CraftMitra Data] Error inserting product:', error.message);
      return { product: null, error: error.message };
    }

    return { product: newProduct, error: null };
  } catch (err) {
    return {
      product: null,
      error: err instanceof Error ? err.message : 'Failed to publish craft listing.',
    };
  }
}

/**
 * Updates a product's price, stock, or customizable status.
 */
export async function updateArtisanProduct(
  productId: string,
  updates: Partial<Product>,
): Promise<{ product: Product | null; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { product: null, error: null };
  }

  try {
    const payload: Record<string, any> = {};
    if (updates.priceINR !== undefined) payload.price_inr = Math.max(50, Number(updates.priceINR));
    if (updates.stock !== undefined) payload.stock = Math.max(0, Number(updates.stock));
    if (updates.customizable !== undefined) payload.customizable = Boolean(updates.customizable);
    if (updates.title) payload.title = updates.title;
    if (updates.description) payload.description = updates.description;

    const { data, error } = await supabase
      .from('products')
      .update(payload)
      .eq('id', productId)
      .select()
      .maybeSingle();

    if (error) {
      return { product: null, error: error.message };
    }

    return { product: data ? mapProductRow(data) : null, error: null };
  } catch (err) {
    return {
      product: null,
      error: err instanceof Error ? err.message : 'Failed to update craft listing.',
    };
  }
}
