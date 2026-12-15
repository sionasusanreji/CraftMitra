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
    specialties:
      Array.isArray(row.specialties) && row.specialties.length > 0
        ? (row.specialties as CraftCategory[])
        : ['Pottery'],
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
    stock: Number(row.stock ?? 0),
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
    paymentReference: row.payment_reference || undefined,
    paymentStatus: row.payment_status || 'Simulated Paid',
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
      artisanName: i.artisans?.name || i.artisanName || undefined,
      workshopName: i.artisans?.workshop_name || i.workshopName || undefined,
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
  if (!supabase || !isSupabaseConfigured) {
    return SEED_ORDERS;
  }
  if (!buyerUserId) {
    return [];
  }

  try {
    const { data: ordersData, error: ordersErr } = await supabase
      .from('orders')
      .select('*, order_items (*, artisans (name, workshop_name))')
      .eq('buyer_user_id', buyerUserId)
      .order('created_at', { ascending: false });

    if (ordersErr) {
      console.warn('[CraftMitra Data] Error fetching buyer orders:', {
        code: ordersErr.code,
        message: ordersErr.message,
        details: ordersErr.details,
        hint: ordersErr.hint,
      });

      // If nested artisans join failed (for example missing join privilege), retry orders + order_items directly
      if (ordersErr.code !== '42501') {
        const { data: plainOrders, error: plainErr } = await supabase
          .from('orders')
          .select('*, order_items (*)')
          .eq('buyer_user_id', buyerUserId)
          .order('created_at', { ascending: false });
        if (!plainErr && plainOrders) {
          return plainOrders.map((o: any) => mapOrderRow(o, o.order_items || []));
        }
      }
      return [];
    }

    if (!ordersData) return [];
    return ordersData.map((o: any) => mapOrderRow(o, o.order_items || []));
  } catch (err) {
    console.warn('[CraftMitra Data] Exception fetching buyer orders:', err);
    return [];
  }
}

/**
 * Generates a unique demo payment transaction / reference ID.
 */
export function generateDemoPaymentReference(paymentMethod: Order['paymentMethod']): string {
  const prefix = paymentMethod === 'Cash on Delivery' ? 'COD-REF' : 'SIM-TXN';
  const timeCode = Date.now().toString(36).toUpperCase().slice(-6);
  const rand = Math.floor(1000 + Math.random() * 8999);
  return `${prefix}-${timeCode}-${rand}`;
}

/**
 * Persists the buyer's default shipping details onto their profile row.
 */
export async function saveUserDefaultAddress(
  userId: string,
  details: {
    phone?: string;
    shippingAddress?: string;
    city?: string;
    pincode?: string;
  },
): Promise<boolean> {
  if (!supabase || !isSupabaseConfigured || !userId) return false;

  try {
    const { error } = await supabase
      .from('profiles')
      .update({
        phone: details.phone || null,
        default_address: details.shippingAddress || null,
        default_city: details.city || null,
        default_pincode: details.pincode || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Creates an order atomically in Supabase via `create_order_with_items` RPC
 * with server-verified pricing, stock checks, and idempotency protection.
 */
export async function createOrder(
  payload: Partial<Order> & { items: OrderItem[]; idempotencyKey?: string },
  buyerUserId?: string,
): Promise<{ order: Order | null; error: string | null }> {
  if (!payload.buyerName || !payload.shippingAddress || !payload.items || payload.items.length === 0) {
    return { order: null, error: 'Buyer name, address, and items are required.' };
  }

  // Client-side preview calculation (overridden by PostgreSQL RPC when Supabase is active)
  const subtotalINR = payload.items.reduce((acc, i) => acc + i.priceINR * i.quantity, 0);
  const shippingINR = subtotalINR >= 2500 ? 0 : 180;
  const totalINR = subtotalINR + shippingINR;
  const paymentMethod = payload.paymentMethod || 'UPI';
  const isCod = paymentMethod === 'Cash on Delivery';

  const deliveryDate = new Date();
  deliveryDate.setDate(deliveryDate.getDate() + (payload.isCustomOrder ? 14 : 7));

  const orderId = `CM-2026-${Math.floor(1000 + Math.random() * 8999)}`;
  const trackingCode = `IND-CRAFT-${Math.floor(10000 + Math.random() * 89999)}`;
  const paymentReference = payload.paymentReference || generateDemoPaymentReference(paymentMethod);
  const artisanNote = isCod
    ? 'COD order received by workshop. Preparing materials for dispatch.'
    : 'Simulated online payment confirmed. Artisan workshop notified to begin preparation.';

  const newOrder: Order = {
    id: orderId,
    createdAt: new Date().toISOString(),
    buyerName: payload.buyerName.trim(),
    buyerEmail: payload.buyerEmail?.trim() || 'buyer@craftmitra.in',
    buyerPhone: payload.buyerPhone?.trim() || '+91 98000 00000',
    shippingAddress: payload.shippingAddress.trim(),
    city: payload.city?.trim() || 'Jaipur',
    pincode: payload.pincode?.trim() || '302001',
    paymentMethod,
    paymentDetail: payload.paymentDetail?.trim() || undefined,
    paymentReference,
    paymentStatus: isCod ? 'COD Pending' : 'Simulated Paid',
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
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return { order: null, error: 'Please sign in to place your order.' };
    }

    const effectiveBuyerId = buyerUserId || user.id;

    const rpcOrderPayload = {
      id: orderId,
      buyer_user_id: effectiveBuyerId,
      buyer_name: newOrder.buyerName,
      buyer_email: newOrder.buyerEmail,
      buyer_phone: newOrder.buyerPhone,
      shipping_address: newOrder.shippingAddress,
      city: newOrder.city,
      pincode: newOrder.pincode,
      payment_method: newOrder.paymentMethod,
      payment_detail: newOrder.paymentDetail || null,
      payment_reference: paymentReference,
      idempotency_key: payload.idempotencyKey || null,
      payment_status: newOrder.paymentStatus,
      status: newOrder.status,
      tracking_code: trackingCode,
      artisan_note: artisanNote,
      estimated_delivery: newOrder.estimatedDelivery,
      is_custom_order: newOrder.isCustomOrder,
    };

    const rpcItemsPayload = payload.items.map((item) => ({
      productId: item.productId,
      title: item.title,
      priceINR: item.priceINR,
      quantity: item.quantity,
      artisanId: item.artisanId,
      customNote: item.customNote || null,
      threeDConfig: item.threeDConfig || null,
    }));

    const { data: rpcData, error: rpcErr } = await supabase.rpc('create_order_with_items', {
      _order: rpcOrderPayload,
      _items: rpcItemsPayload,
    });

    if (rpcErr) {
      console.warn('[CraftMitra Data] Order RPC error:', rpcErr.message);
      const isMissingMigration =
        rpcErr.code === 'PGRST202' ||
        rpcErr.code === '42883' ||
        rpcErr.code === '42P01' ||
        rpcErr.message.includes('create_order_with_items') ||
        rpcErr.message.includes('payment_reference') ||
        rpcErr.message.includes('idempotency_key');

      if (isMissingMigration) {
        console.warn(
          '[CraftMitra Data] Supabase checkout schema/RPC missing or outdated:',
          rpcErr.message,
        );
        return {
          order: null,
          error: 'Checkout service is temporarily unavailable. Please try again shortly.',
        };
      }
      return { order: null, error: rpcErr.message };
    }

    const rpcObj =
      rpcData && typeof rpcData === 'object' ? (rpcData as Record<string, any>) : null;
    if (rpcObj && rpcObj.success === false) {
      return {
        order: null,
        error: String(rpcObj.error || 'Could not place order.'),
      };
    }

    const persistedOrderId =
      (rpcObj && rpcObj.order_id ? String(rpcObj.order_id) : null) || orderId;

    const { data: persistedRow, error: fetchErr } = await supabase
      .from('orders')
      .select('*, order_items (*, artisans (name, workshop_name))')
      .eq('id', persistedOrderId)
      .maybeSingle();

    void saveUserDefaultAddress(effectiveBuyerId, {
      phone: newOrder.buyerPhone,
      shippingAddress: newOrder.shippingAddress,
      city: newOrder.city,
      pincode: newOrder.pincode,
    });

    if (persistedRow) {
      return {
        order: mapOrderRow(persistedRow, persistedRow.order_items || []),
        error: null,
      };
    }

    if (fetchErr) {
      console.warn('[CraftMitra Data] Post-RPC order lookup error (order already created):', {
        orderId: persistedOrderId,
        code: fetchErr.code,
        message: fetchErr.message,
        details: fetchErr.details,
        hint: fetchErr.hint,
      });
    }

    // RPC already committed the order cleanly; return the confirmed order so cart clears & receipt shows.
    const confirmedFallbackOrder: Order = {
      ...newOrder,
      id: persistedOrderId,
      paymentStatus:
        (rpcObj?.payment_status as Order['paymentStatus'] | undefined) || newOrder.paymentStatus,
      paymentReference:
        (rpcObj?.payment_reference ? String(rpcObj.payment_reference) : undefined) ||
        newOrder.paymentReference,
      subtotalINR:
        rpcObj?.subtotal_inr !== undefined ? Number(rpcObj.subtotal_inr) : newOrder.subtotalINR,
      shippingINR:
        rpcObj?.shipping_inr !== undefined ? Number(rpcObj.shipping_inr) : newOrder.shippingINR,
      totalINR: rpcObj?.total_inr !== undefined ? Number(rpcObj.total_inr) : newOrder.totalINR,
    };

    return {
      order: confirmedFallbackOrder,
      error: null,
    };
  } catch (err) {
    return {
      order: null,
      error: err instanceof Error ? err.message : 'Failed to create order.',
    };
  }
}

/**
 * Verifies that the currently authenticated Supabase user owns the specified artisan workshop
 * (or resolves their owned artisan workshop ID when none is specified).
 */
async function verifyAuthenticatedArtisanOwnership(
  requestedArtisanId?: string,
): Promise<{ userId: string | null; artisanId: string | null; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { userId: null, artisanId: requestedArtisanId || null, error: null };
  }

  try {
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return {
        userId: null,
        artisanId: null,
        error: 'Authentication required for seller operations.',
      };
    }

    const { data: ownedArtisan, error: artisanErr } = await supabase
      .from('artisans')
      .select('id')
      .eq('owner_user_id', user.id)
      .maybeSingle();

    if (artisanErr) {
      return { userId: user.id, artisanId: null, error: artisanErr.message };
    }

    if (!ownedArtisan?.id) {
      return {
        userId: user.id,
        artisanId: null,
        error: 'No artisan workshop is linked to your authenticated account.',
      };
    }

    if (requestedArtisanId && requestedArtisanId !== ownedArtisan.id) {
      return {
        userId: user.id,
        artisanId: null,
        error: 'Unauthorized: You cannot access or modify another artisan workshop.',
      };
    }

    return { userId: user.id, artisanId: ownedArtisan.id, error: null };
  } catch (err) {
    return {
      userId: null,
      artisanId: null,
      error: err instanceof Error ? err.message : 'Unable to verify seller permissions.',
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
    const authCheck = await verifyAuthenticatedArtisanOwnership(artisanId);
    if (!authCheck.artisanId) {
      console.warn('[CraftMitra Data] Unauthorized artisan orders fetch:', authCheck.error);
      return [];
    }

    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items (*)')
      .order('created_at', { ascending: false });

    if (error || !data) {
      console.warn('[CraftMitra Data] Error fetching artisan orders:', {
        code: error?.code,
        message: error?.message,
        details: error?.details,
        hint: error?.hint,
      });
      return [];
    }

    return data
      .map((o: any) => {
        const sellerItems = (o.order_items || []).filter(
          (item: any) => (item.artisan_id || item.artisanId) === authCheck.artisanId,
        );
        return mapOrderRow(o, sellerItems);
      })
      .filter((o: Order) => o.items.length > 0);
  } catch (err) {
    console.warn('[CraftMitra Data] Exception fetching artisan orders:', err);
    return [];
  }
}

/**
 * Updates an order's status, progress note, or tracking code for the authenticated seller.
 */
export async function updateOrderStatus(
  orderId: string,
  updates: { status?: OrderStatus; artisanNote?: string; trackingCode?: string },
  artisanId?: string,
): Promise<{ order: Order | null; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { order: null, error: null };
  }

  try {
    const authCheck = await verifyAuthenticatedArtisanOwnership(artisanId);
    if (!authCheck.artisanId) {
      return { order: null, error: authCheck.error || 'Unauthorized order update.' };
    }

    // Verify this order actually includes at least one item belonging to this seller
    const { data: itemMatch, error: itemErr } = await supabase
      .from('order_items')
      .select('id')
      .eq('order_id', orderId)
      .eq('artisan_id', authCheck.artisanId)
      .limit(1);

    if (itemErr) {
      return { order: null, error: itemErr.message };
    }
    if (!itemMatch || itemMatch.length === 0) {
      return {
        order: null,
        error: 'Unauthorized: You can only update orders belonging to your workshop.',
      };
    }

    const payload: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };
    if (updates.status) payload.status = updates.status;
    if (updates.artisanNote !== undefined) payload.artisan_note = updates.artisanNote;
    if (updates.trackingCode !== undefined) payload.tracking_code = updates.trackingCode;

    const { data, error } = await supabase
      .from('orders')
      .update(payload)
      .eq('id', orderId)
      .select('*, order_items (*)')
      .maybeSingle();

    if (error) {
      return { order: null, error: error.message };
    }
    if (!data) {
      return {
        order: null,
        error: 'Order not found or you do not have permission to update it.',
      };
    }

    const sellerItems = (data.order_items || []).filter(
      (item: any) => (item.artisan_id || item.artisanId) === authCheck.artisanId,
    );
    return { order: mapOrderRow(data, sellerItems), error: null };
  } catch (err) {
    return {
      order: null,
      error: err instanceof Error ? err.message : 'Failed to update order status.',
    };
  }
}

// ==============================================================================
// 4. Custom 3D Requests & AI Commissions
// ==============================================================================

/**
 * Fetches custom 3D design requests submitted by the logged-in buyer.
 */
export async function fetchBuyerCustomRequests(buyerUserId: string): Promise<CustomOrderRequest[]> {
  if (!supabase || !isSupabaseConfigured) {
    return SEED_CUSTOM_REQUESTS;
  }
  if (!buyerUserId) {
    return [];
  }

  try {
    const { data, error } = await supabase
      .from('custom_order_requests')
      .select('*')
      .eq('buyer_user_id', buyerUserId)
      .order('created_at', { ascending: false });

    if (error || !data) {
      console.warn('[CraftMitra Data] Error fetching buyer custom requests:', error?.message);
      return [];
    }
    return data.map(mapCustomRequestRow);
  } catch (err) {
    console.warn('[CraftMitra Data] Exception fetching buyer custom requests:', err);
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
    const authCheck = await verifyAuthenticatedArtisanOwnership(artisanId);
    if (!authCheck.artisanId) {
      console.warn('[CraftMitra Data] Unauthorized custom requests fetch:', authCheck.error);
      return [];
    }

    const { data, error } = await supabase
      .from('custom_order_requests')
      .select('*')
      .eq('artisan_id', authCheck.artisanId)
      .order('created_at', { ascending: false });

    if (error || !data) {
      console.warn('[CraftMitra Data] Error fetching artisan custom requests:', error?.message);
      return [];
    }
    return data.map(mapCustomRequestRow);
  } catch (err) {
    console.warn('[CraftMitra Data] Exception fetching artisan custom requests:', err);
    return [];
  }
}

/**
 * Creates a custom 3D commission request first, then (if requested) creates the
 * linked order via `create_order_with_items` so price validation and request linking
 * are atomic in PostgreSQL.
 */
export async function createCustomOrderRequest(
  payload: Partial<CustomOrderRequest> & {
    createOrderNow?: boolean;
    idempotencyKey?: string;
    buyerPhone?: string;
    shippingAddress?: string;
    city?: string;
    pincode?: string;
    paymentMethod?: Order['paymentMethod'];
  },
  buyerUserId?: string,
): Promise<{
  customRequest: CustomOrderRequest | null;
  order?: Order | null;
  orderId?: string;
  error: string | null;
}> {
  if (!payload.buyerName?.trim() || !payload.title?.trim() || !payload.artisanId || !payload.threeDConfig) {
    return {
      customRequest: null,
      order: null,
      error: 'Buyer name, title, artisan, and 3D specification are required.',
    };
  }

  if (payload.createOrderNow && !payload.shippingAddress?.trim()) {
    return {
      customRequest: null,
      order: null,
      error: 'Delivery street address is required to commission and pay now.',
    };
  }

  const safeEstimatedPrice = Math.max(500, Number(payload.estimatedPriceINR) || 3800);
  const requestId = payload.id?.startsWith('REQ-')
    ? payload.id
    : `REQ-2026-${Date.now().toString(36).toUpperCase().slice(-4)}${Math.floor(100 + Math.random() * 899)}`;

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
    estimatedPriceINR: safeEstimatedPrice,
    threeDConfig: payload.threeDConfig,
    status: 'Requested',
  };

  // Demo / unconfigured local fallback
  if (!supabase || !isSupabaseConfigured) {
    let createdOrder: Order | null = null;
    let linkedOrderId: string | undefined;

    if (payload.createOrderNow && payload.shippingAddress?.trim()) {
      const orderRes = await createOrder(
        {
          buyerName: customReq.buyerName,
          buyerEmail: customReq.buyerEmail,
          buyerPhone: payload.buyerPhone,
          shippingAddress: payload.shippingAddress,
          city: payload.city,
          pincode: payload.pincode,
          paymentMethod: payload.paymentMethod || 'UPI',
          idempotencyKey: payload.idempotencyKey || `custom-${requestId}`,
          items: [
            {
              productId: requestId,
              title: `Custom 3D: ${customReq.title}`,
              priceINR: safeEstimatedPrice,
              quantity: 1,
              artisanId: customReq.artisanId,
              customNote: payload.customNotes || payload.prompt,
              threeDConfig: payload.threeDConfig,
            },
          ],
          isCustomOrder: true,
        },
        buyerUserId,
      );

      if (orderRes.error || !orderRes.order) {
        return {
          customRequest: null,
          order: null,
          error: orderRes.error || 'Could not create simulated custom order.',
        };
      }
      createdOrder = orderRes.order;
      linkedOrderId = orderRes.order.id;
      customReq.status = 'In Crafting';
      customReq.linkedOrderId = linkedOrderId;
    }

    return {
      customRequest: customReq,
      order: createdOrder,
      orderId: linkedOrderId,
      error: null,
    };
  }

  try {
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return {
        customRequest: null,
        order: null,
        error: 'Please sign in to submit a custom commission request.',
      };
    }

    const effectiveBuyerId = user.id;

    // Pre-check own-studio guard before persisting a payable custom request
    if (payload.createOrderNow) {
      const { data: ownWorkshop } = await supabase
        .from('artisans')
        .select('id')
        .eq('id', customReq.artisanId)
        .eq('owner_user_id', effectiveBuyerId)
        .maybeSingle();

      if (ownWorkshop?.id) {
        return {
          customRequest: null,
          order: null,
          error: 'You cannot commission a paid order from your own artisan studio.',
        };
      }
    }

    // Step 1: Persist (or reuse unlinked retry of) the custom_order_requests row first as 'Requested'
    let savedCustomReq: CustomOrderRequest | null = null;
    if (payload.id?.startsWith('REQ-')) {
      const { data: existingReq } = await supabase
        .from('custom_order_requests')
        .select('*')
        .eq('id', requestId)
        .eq('buyer_user_id', effectiveBuyerId)
        .maybeSingle();

      if (existingReq) {
        if (existingReq.linked_order_id) {
          return {
            customRequest: mapCustomRequestRow(existingReq),
            order: null,
            orderId: existingReq.linked_order_id,
            error: null,
          };
        }
        savedCustomReq = mapCustomRequestRow(existingReq);
      }
    }

    if (!savedCustomReq) {
      const { data: insertedRow, error: reqErr } = await supabase
        .from('custom_order_requests')
        .insert({
          id: requestId,
          buyer_user_id: effectiveBuyerId,
          artisan_id: customReq.artisanId,
          linked_order_id: null,
          buyer_name: customReq.buyerName,
          buyer_email: customReq.buyerEmail,
          title: customReq.title,
          category: customReq.category,
          prompt: customReq.prompt,
          custom_notes: customReq.customNotes,
          dimensions_text: customReq.dimensionsText,
          estimated_price_inr: customReq.estimatedPriceINR,
          three_d_config: customReq.threeDConfig,
          status: 'Requested',
        })
        .select()
        .maybeSingle();

      if (reqErr) {
        console.warn('[CraftMitra Data] Error inserting custom request:', reqErr.message);
        return { customRequest: null, order: null, error: reqErr.message };
      }

      if (!insertedRow) {
        return {
          customRequest: null,
          order: null,
          error: 'Could not verify the saved custom design request. Please check your Custom Requests before retrying.',
        };
      }

      savedCustomReq = mapCustomRequestRow(insertedRow);
    }

    if (!payload.createOrderNow) {
      return { customRequest: savedCustomReq, order: null, error: null };
    }

    // Step 2: Create the order via create_order_with_items RPC, which locks the REQ-* row,
    // reads the persisted DB price, and atomically updates linked_order_id + status = 'In Crafting'.
    const orderRes = await createOrder(
      {
        buyerName: savedCustomReq.buyerName,
        buyerEmail: savedCustomReq.buyerEmail,
        buyerPhone: payload.buyerPhone,
        shippingAddress: payload.shippingAddress,
        city: payload.city,
        pincode: payload.pincode,
        paymentMethod: payload.paymentMethod || 'UPI',
        idempotencyKey: payload.idempotencyKey || `custom-${savedCustomReq.id}`,
        items: [
          {
            productId: savedCustomReq.id,
            title: `Custom 3D: ${savedCustomReq.title}`,
            priceINR: savedCustomReq.estimatedPriceINR,
            quantity: 1,
            artisanId: savedCustomReq.artisanId,
            customNote: payload.customNotes || payload.prompt,
            threeDConfig: payload.threeDConfig,
          },
        ],
        isCustomOrder: true,
      },
      effectiveBuyerId,
    );

    if (orderRes.error || !orderRes.order) {
      return {
        customRequest: savedCustomReq,
        order: null,
        error: `Custom design request (${savedCustomReq.id}) was saved, but checkout failed: ${orderRes.error || 'Could not place order.'}`,
      };
    }

    // Step 3: Read back the atomically updated custom request row
    const { data: updatedReqRow } = await supabase
      .from('custom_order_requests')
      .select('*')
      .eq('id', savedCustomReq.id)
      .maybeSingle();

    const finalCustomReq: CustomOrderRequest = updatedReqRow
      ? mapCustomRequestRow(updatedReqRow)
      : {
          ...savedCustomReq,
          linkedOrderId: orderRes.order.id,
          status: 'In Crafting',
        };

    return {
      customRequest: finalCustomReq,
      order: orderRes.order,
      orderId: orderRes.order.id,
      error: null,
    };
  } catch (err) {
    return {
      customRequest: null,
      order: null,
      error: err instanceof Error ? err.message : 'Failed to create custom commission.',
    };
  }
}

/**
 * Updates a custom request's status or price quote for the authenticated seller.
 */
export async function updateCustomRequestStatus(
  requestId: string,
  status?: CustomOrderRequest['status'],
  estimatedPriceINR?: number,
  artisanId?: string,
): Promise<{ customRequest: CustomOrderRequest | null; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { customRequest: null, error: null };
  }

  try {
    const authCheck = await verifyAuthenticatedArtisanOwnership(artisanId);
    if (!authCheck.artisanId) {
      return {
        customRequest: null,
        error: authCheck.error || 'Unauthorized custom request update.',
      };
    }

    const payload: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };
    if (status) payload.status = status;
    if (estimatedPriceINR !== undefined) {
      payload.estimated_price_inr = Math.max(500, Number(estimatedPriceINR));
    }

    const { data, error } = await supabase
      .from('custom_order_requests')
      .update(payload)
      .eq('id', requestId)
      .eq('artisan_id', authCheck.artisanId)
      .select()
      .maybeSingle();

    if (error) {
      return { customRequest: null, error: error.message };
    }
    if (!data) {
      return {
        customRequest: null,
        error: 'Custom request not found or you do not have permission to update it.',
      };
    }

    return { customRequest: mapCustomRequestRow(data), error: null };
  } catch (err) {
    return {
      customRequest: null,
      error: err instanceof Error ? err.message : 'Failed to update custom request.',
    };
  }
}

// ==============================================================================
// 5. Seller Workshop & Product Management
// ==============================================================================

/**
 * Fetches the authenticated seller's artisan workshop record from Supabase.
 */
export async function fetchArtisanByOwner(ownerUserId: string): Promise<Artisan | null> {
  if (!supabase || !isSupabaseConfigured || !ownerUserId) {
    return null;
  }

  try {
    const { data, error } = await supabase
      .from('artisans')
      .select('*')
      .eq('owner_user_id', ownerUserId)
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) {
      console.warn('[CraftMitra Data] fetchArtisanByOwner failed:', {
        code: error.code,
        message: error.message,
        details: error.details,
      });
      return null;
    }

    if (!data || data.length === 0) {
      return null;
    }

    return mapArtisanRow(data[0]);
  } catch (err) {
    console.warn('[CraftMitra Data] fetchArtisanByOwner exception:', err);
    return null;
  }
}

/**
 * Fetches active craft listings owned by a specific authenticated artisan workshop.
 */
export async function fetchArtisanProducts(
  artisanId: string,
): Promise<{ products: Product[]; fromSupabase: boolean; error: string | null }> {
  if (!supabase || !isSupabaseConfigured || !artisanId) {
    return {
      products: SEED_PRODUCTS.filter((p) => p.artisanId === artisanId),
      fromSupabase: false,
      error: null,
    };
  }

  try {
    const authCheck = await verifyAuthenticatedArtisanOwnership(artisanId);
    if (!authCheck.artisanId) {
      return {
        products: [],
        fromSupabase: false,
        error: authCheck.error || 'Unauthorized artisan product query.',
      };
    }

    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('artisan_id', authCheck.artisanId)
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (error || !data) {
      console.warn('[CraftMitra Data] Error fetching artisan products:', error?.message);
      return {
        products: [],
        fromSupabase: false,
        error: error?.message || 'Unable to load workshop listings.',
      };
    }

    return {
      products: data.map(mapProductRow),
      fromSupabase: true,
      error: null,
    };
  } catch (err) {
    return {
      products: [],
      fromSupabase: false,
      error: err instanceof Error ? err.message : 'Failed to load workshop listings.',
    };
  }
}

/**
 * Creates a new product listing in Supabase under the authenticated artisan's workshop.
 */
export async function createArtisanProduct(
  payload: Partial<Product> & { artisanId: string },
): Promise<{ product: Product | null; error: string | null }> {
  if (!payload.title || !payload.category || !payload.priceINR || !payload.artisanId) {
    return { product: null, error: 'Title, category, price, and artisan are required.' };
  }

  let verifiedArtisanId = payload.artisanId;

  if (supabase && isSupabaseConfigured) {
    const authCheck = await verifyAuthenticatedArtisanOwnership(payload.artisanId);
    if (!authCheck.artisanId) {
      return {
        product: null,
        error: authCheck.error || 'Unauthorized: Cannot publish under this workshop.',
      };
    }
    verifiedArtisanId = authCheck.artisanId;
  }

  const productId = `prod-${Date.now().toString(36)}`;
  const newProduct: Product = {
    id: productId,
    title: payload.title.trim(),
    subtitle: payload.subtitle?.trim() || 'Handcrafted direct-from-atelier piece',
    category: payload.category,
    priceINR: Math.max(100, Number(payload.priceINR)),
    artisanId: verifiedArtisanId,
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
    const { data, error } = await supabase
      .from('products')
      .insert({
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
      })
      .select()
      .maybeSingle();

    if (error) {
      console.warn('[CraftMitra Data] Error inserting product:', error.message);
      return { product: null, error: error.message };
    }

    return { product: data ? mapProductRow(data) : newProduct, error: null };
  } catch (err) {
    return {
      product: null,
      error: err instanceof Error ? err.message : 'Failed to publish craft listing.',
    };
  }
}

/**
 * Updates a product owned by the authenticated seller in Supabase.
 */
export async function updateArtisanProduct(
  productId: string,
  updates: Partial<Product>,
  artisanId?: string,
): Promise<{ product: Product | null; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { product: null, error: null };
  }

  try {
    const authCheck = await verifyAuthenticatedArtisanOwnership(artisanId);
    if (!authCheck.artisanId) {
      return {
        product: null,
        error: authCheck.error || 'Unauthorized: Cannot edit this listing.',
      };
    }

    const payload: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };
    if (updates.priceINR !== undefined) payload.price_inr = Math.max(50, Number(updates.priceINR));
    if (updates.stock !== undefined) payload.stock = Math.max(0, Number(updates.stock));
    if (updates.customizable !== undefined) payload.customizable = Boolean(updates.customizable);
    if (updates.isTrashToArt !== undefined) payload.is_trash_to_art = Boolean(updates.isTrashToArt);
    if (updates.title !== undefined) payload.title = updates.title.trim();
    if (updates.subtitle !== undefined) payload.subtitle = updates.subtitle.trim();
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.dimensions !== undefined) payload.dimensions = updates.dimensions.trim();
    if (updates.description !== undefined) payload.description = updates.description.trim();
    if (updates.leadTimeDays !== undefined) payload.lead_time_days = Math.max(1, Number(updates.leadTimeDays));
    if (updates.imageDataUrl !== undefined) payload.image_url = updates.imageDataUrl || null;
    if (updates.artworkKey !== undefined) payload.artwork_key = updates.artworkKey;
    if (updates.craftDna !== undefined) payload.craft_dna = updates.craftDna;
    if (updates.threeDConfig !== undefined) payload.three_d_config = updates.threeDConfig;

    const { data, error } = await supabase
      .from('products')
      .update(payload)
      .eq('id', productId)
      .eq('artisan_id', authCheck.artisanId)
      .select()
      .maybeSingle();

    if (error) {
      return { product: null, error: error.message };
    }
    if (!data) {
      return {
        product: null,
        error: 'Product not found or you do not have permission to update this listing.',
      };
    }

    return { product: mapProductRow(data), error: null };
  } catch (err) {
    return {
      product: null,
      error: err instanceof Error ? err.message : 'Failed to update craft listing.',
    };
  }
}

/**
 * Safely removes a product listing from active storefront & marketplace visibility
 * by setting `is_active = false` for the authenticated owner's workshop,
 * preserving historical `orders`, `order_items`, and `custom_order_requests`.
 */
export async function deleteArtisanProduct(
  productId: string,
  artisanId?: string,
): Promise<{ deleted: boolean; error: string | null }> {
  if (!supabase || !isSupabaseConfigured) {
    return { deleted: false, error: 'Supabase is not configured.' };
  }

  try {
    const authCheck = await verifyAuthenticatedArtisanOwnership(artisanId);
    if (!authCheck.artisanId) {
      return {
        deleted: false,
        error: authCheck.error || 'Unauthorized: Cannot delete this listing.',
      };
    }

    const { data, error } = await supabase
      .from('products')
      .update({
        is_active: false,
        updated_at: new Date().toISOString(),
      })
      .eq('id', productId)
      .eq('artisan_id', authCheck.artisanId)
      .select('id')
      .maybeSingle();

    if (error) {
      console.error('[CraftMitra Data] Error archiving product:', {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      });
      const codePrefix = error.code ? `[${error.code}] ` : '';
      return { deleted: false, error: `${codePrefix}${error.message}` };
    }

    if (!data) {
      return {
        deleted: false,
        error: 'Product not found or you do not have permission to delete this listing.',
      };
    }

    return { deleted: true, error: null };
  } catch (err) {
    return {
      deleted: false,
      error: err instanceof Error ? err.message : 'Failed to delete craft listing.',
    };
  }
}
