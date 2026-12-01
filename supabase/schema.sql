-- ==============================================================================
-- CraftMitra — Supabase & PostgreSQL Production Database Schema
-- Idempotent script: Safe to run in Supabase Dashboard -> SQL Editor
-- ==============================================================================

-- 1. Enable UUID extension if not already present
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==============================================================================
-- 2. Profiles Table (1:1 with auth.users)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  phone TEXT,
  default_address TEXT,
  default_city TEXT,
  default_pincode TEXT,
  role TEXT NOT NULL DEFAULT 'buyer' CHECK (role IN ('buyer', 'artisan', 'admin')),
  has_seller_access BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW())
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public profiles are viewable by everyone." ON public.profiles;
CREATE POLICY "Public profiles are viewable by everyone."
  ON public.profiles FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Users can insert their own profile." ON public.profiles;
CREATE POLICY "Users can insert their own profile."
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update their own profile." ON public.profiles;
CREATE POLICY "Users can update their own profile."
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id);

-- ==============================================================================
-- 3. Artisans Table (Artisan Studios & Workshops)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.artisans (
  id TEXT PRIMARY KEY,
  owner_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  workshop_name TEXT NOT NULL,
  craft_tradition TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  lat NUMERIC(9,6) NOT NULL DEFAULT 26.9124,
  lng NUMERIC(9,6) NOT NULL DEFAULT 75.7873,
  years_experience INTEGER NOT NULL DEFAULT 1,
  bio TEXT NOT NULL,
  gallery_type TEXT NOT NULL DEFAULT 'Rural Workshop' CHECK (gallery_type IN ('Rural Workshop', 'Artisan Collective', 'Heritage Gallery')),
  visiting_hours TEXT NOT NULL DEFAULT 'Mon–Sat · 10:00 AM – 6:00 PM',
  specialties TEXT[] NOT NULL DEFAULT '{}',
  portrait_key TEXT NOT NULL DEFAULT 'artisan-potter',
  portrait_url TEXT,
  upcycles_waste BOOLEAN NOT NULL DEFAULT FALSE,
  verified_direct BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW())
);

ALTER TABLE public.artisans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Artisan directory is viewable by everyone." ON public.artisans;
CREATE POLICY "Artisan directory is viewable by everyone."
  ON public.artisans FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Authenticated users can create their own artisan workshop." ON public.artisans;
CREATE POLICY "Authenticated users can create their own artisan workshop."
  ON public.artisans FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = owner_user_id);

DROP POLICY IF EXISTS "Artisans can update only their own workshop." ON public.artisans;
CREATE POLICY "Artisans can update only their own workshop."
  ON public.artisans FOR UPDATE
  TO authenticated
  USING (auth.uid() = owner_user_id);

-- ==============================================================================
-- 4. Products Table (Craft Listings & DNA)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.products (
  id TEXT PRIMARY KEY,
  artisan_id TEXT NOT NULL REFERENCES public.artisans(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Pottery', 'Paintings & Drawings', 'Wood & Brass', 'Textiles', 'Gifts', 'Trash into Art')),
  price_inr NUMERIC(10, 2) NOT NULL CHECK (price_inr >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  customizable BOOLEAN NOT NULL DEFAULT FALSE,
  is_trash_to_art BOOLEAN NOT NULL DEFAULT FALSE,
  dimensions TEXT NOT NULL DEFAULT '',
  weight_grams INTEGER NOT NULL DEFAULT 0,
  artwork_key TEXT NOT NULL DEFAULT 'blue-pottery-urn',
  image_url TEXT,
  description TEXT NOT NULL DEFAULT '',
  lead_time_days INTEGER NOT NULL DEFAULT 7,
  craft_dna JSONB NOT NULL DEFAULT '{}'::jsonb,
  three_d_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW())
);

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active products are viewable by everyone." ON public.products;
CREATE POLICY "Active products are viewable by everyone."
  ON public.products FOR SELECT
  USING (is_active = true OR EXISTS (
    SELECT 1 FROM public.artisans
    WHERE artisans.id = products.artisan_id AND artisans.owner_user_id = auth.uid()
  ));

DROP POLICY IF EXISTS "Artisans can create products under their workshop." ON public.products;
CREATE POLICY "Artisans can create products under their workshop."
  ON public.products FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.artisans
    WHERE artisans.id = products.artisan_id AND artisans.owner_user_id = auth.uid()
  ));

DROP POLICY IF EXISTS "Artisans can update products under their workshop." ON public.products;
CREATE POLICY "Artisans can update products under their workshop."
  ON public.products FOR UPDATE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.artisans
    WHERE artisans.id = products.artisan_id AND artisans.owner_user_id = auth.uid()
  ));

-- ==============================================================================
-- 5. Orders & Order Items (Fulfillment & Tracking)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.orders (
  id TEXT PRIMARY KEY,
  buyer_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  buyer_name TEXT NOT NULL,
  buyer_email TEXT NOT NULL,
  buyer_phone TEXT NOT NULL,
  shipping_address TEXT NOT NULL,
  city TEXT NOT NULL,
  pincode TEXT NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('UPI', 'Card', 'Net Banking', 'NetBanking', 'Cash on Delivery')),
  payment_detail TEXT,
  payment_reference TEXT,
  idempotency_key TEXT UNIQUE,
  payment_status TEXT NOT NULL DEFAULT 'Simulated Paid' CHECK (payment_status IN ('Paid', 'Simulated Paid', 'COD Pending', 'Pending', 'Failed')),
  status TEXT NOT NULL DEFAULT 'Placed' CHECK (status IN ('Placed', 'Paid', 'Crafting', 'Quality Check', 'Shipped', 'Out for Delivery', 'Delivered')),
  subtotal_inr NUMERIC(10,2) NOT NULL DEFAULT 0,
  shipping_inr NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_inr NUMERIC(10,2) NOT NULL DEFAULT 0,
  tracking_code TEXT NOT NULL,
  artisan_note TEXT DEFAULT '',
  estimated_delivery TEXT NOT NULL,
  is_custom_order BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW())
);

-- Safe idempotent columns/constraints in case public.orders already existed
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_reference TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS orders_idempotency_key_idx
  ON public.orders (idempotency_key)
  WHERE idempotency_key IS NOT NULL;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_status_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_status_check
  CHECK (payment_status IN ('Paid', 'Simulated Paid', 'COD Pending', 'Pending', 'Failed'));

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.order_items (
  id BIGSERIAL PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES public.products(id) ON DELETE SET NULL,
  artisan_id TEXT NOT NULL REFERENCES public.artisans(id),
  title TEXT NOT NULL,
  price_inr NUMERIC(10,2) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  custom_note TEXT,
  three_d_config JSONB
);

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

-- Helper function to break infinite RLS recursion between orders and order_items
CREATE OR REPLACE FUNCTION public.is_order_artisan(_order_id TEXT, _user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.order_items oi
    JOIN public.artisans a ON a.id = oi.artisan_id
    WHERE oi.order_id = _order_id AND a.owner_user_id = _user_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

DROP POLICY IF EXISTS "Buyers can view their own orders." ON public.orders;
CREATE POLICY "Buyers can view their own orders."
  ON public.orders FOR SELECT
  TO authenticated
  USING (auth.uid() = buyer_user_id);

DROP POLICY IF EXISTS "Buyers can insert their own orders." ON public.orders;
CREATE POLICY "Buyers can insert their own orders."
  ON public.orders FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = buyer_user_id);

DROP POLICY IF EXISTS "Artisans can view orders containing their crafted items." ON public.orders;
CREATE POLICY "Artisans can view orders containing their crafted items."
  ON public.orders FOR SELECT
  TO authenticated
  USING (public.is_order_artisan(id, auth.uid()));

DROP POLICY IF EXISTS "Artisans can update order progress and notes." ON public.orders;
CREATE POLICY "Artisans can update order progress and notes."
  ON public.orders FOR UPDATE
  TO authenticated
  USING (public.is_order_artisan(id, auth.uid()));

DROP POLICY IF EXISTS "Order items viewable by order buyer or item artisan." ON public.order_items;
CREATE POLICY "Order items viewable by order buyer or item artisan."
  ON public.order_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_items.order_id AND o.buyer_user_id = auth.uid())
    OR
    EXISTS (SELECT 1 FROM public.artisans a WHERE a.id = order_items.artisan_id AND a.owner_user_id = auth.uid())
  );

DROP POLICY IF EXISTS "Buyers can insert items for their own orders." ON public.order_items;
CREATE POLICY "Buyers can insert items for their own orders."
  ON public.order_items FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id AND o.buyer_user_id = auth.uid()
    )
  );

-- ==============================================================================
-- 6. Custom Order Requests (3D AI Commissions)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.custom_order_requests (
  id TEXT PRIMARY KEY,
  buyer_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  artisan_id TEXT NOT NULL REFERENCES public.artisans(id),
  linked_order_id TEXT REFERENCES public.orders(id) ON DELETE SET NULL,
  buyer_name TEXT NOT NULL,
  buyer_email TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Pottery', 'Paintings & Drawings', 'Wood & Brass', 'Textiles', 'Gifts', 'Trash into Art')),
  prompt TEXT NOT NULL,
  custom_notes TEXT DEFAULT '',
  dimensions_text TEXT NOT NULL,
  estimated_price_inr NUMERIC(10,2) NOT NULL,
  three_d_config JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'Requested' CHECK (status IN ('Requested', 'Accepted', 'In Crafting', 'Completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW())
);

ALTER TABLE public.custom_order_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Buyers can view their own custom requests." ON public.custom_order_requests;
CREATE POLICY "Buyers can view their own custom requests."
  ON public.custom_order_requests FOR SELECT
  TO authenticated
  USING (auth.uid() = buyer_user_id);

DROP POLICY IF EXISTS "Buyers can create custom requests." ON public.custom_order_requests;
CREATE POLICY "Buyers can create custom requests."
  ON public.custom_order_requests FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = buyer_user_id);

DROP POLICY IF EXISTS "Artisans can view custom requests sent to their workshop." ON public.custom_order_requests;
CREATE POLICY "Artisans can view custom requests sent to their workshop."
  ON public.custom_order_requests FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.artisans
    WHERE artisans.id = custom_order_requests.artisan_id AND artisans.owner_user_id = auth.uid()
  ));

DROP POLICY IF EXISTS "Artisans can update custom requests sent to their workshop." ON public.custom_order_requests;
CREATE POLICY "Artisans can update custom requests sent to their workshop."
  ON public.custom_order_requests FOR UPDATE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.artisans
    WHERE artisans.id = custom_order_requests.artisan_id AND artisans.owner_user_id = auth.uid()
  ));

-- ==============================================================================
-- 7. Cart, Wishlist & Saved 3D Designs
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.cart_items (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  custom_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW()),
  UNIQUE(user_id, product_id)
);

ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage their own cart items." ON public.cart_items;
CREATE POLICY "Users manage their own cart items."
  ON public.cart_items FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.wishlist_items (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW()),
  PRIMARY KEY (user_id, product_id)
);

ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage their own wishlist." ON public.wishlist_items;
CREATE POLICY "Users manage their own wishlist."
  ON public.wishlist_items FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.saved_custom_designs (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  artisan_id TEXT REFERENCES public.artisans(id) ON DELETE SET NULL,
  config_key TEXT NOT NULL,
  title TEXT NOT NULL,
  craft_type TEXT NOT NULL,
  craft_label TEXT NOT NULL,
  category TEXT NOT NULL,
  primary_color TEXT NOT NULL,
  accent_color TEXT NOT NULL,
  finish TEXT NOT NULL,
  finish_label TEXT NOT NULL,
  motif TEXT NOT NULL,
  motif_label TEXT NOT NULL,
  pattern_density NUMERIC(5,2) NOT NULL DEFAULT 1.0,
  size TEXT NOT NULL,
  custom_dimensions TEXT NOT NULL,
  production_brief TEXT NOT NULL,
  estimated_price_inr NUMERIC(10,2) NOT NULL,
  lamp_glow_enabled BOOLEAN DEFAULT FALSE,
  saved_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW()),
  UNIQUE(user_id, config_key)
);

ALTER TABLE public.saved_custom_designs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage their own saved designs." ON public.saved_custom_designs;
CREATE POLICY "Users manage their own saved designs."
  ON public.saved_custom_designs FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ==============================================================================
-- 8. Reviews Table (Artisan & Product Reviews)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.reviews (
  id BIGSERIAL PRIMARY KEY,
  buyer_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES public.products(id) ON DELETE CASCADE,
  artisan_id TEXT NOT NULL REFERENCES public.artisans(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW())
);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Reviews are viewable by everyone." ON public.reviews;
CREATE POLICY "Reviews are viewable by everyone."
  ON public.reviews FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Buyers can submit reviews." ON public.reviews;
CREATE POLICY "Buyers can submit reviews."
  ON public.reviews FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = buyer_user_id);

-- ==============================================================================
-- 9. Automatic Profile & Artisan Creation Trigger
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  _role TEXT;
  _is_artisan BOOLEAN;
  _full_name TEXT;
  _artisan_id TEXT;
BEGIN
  _role := COALESCE(NEW.raw_user_meta_data->>'role', 'buyer');
  _is_artisan := (_role = 'artisan');
  _full_name := COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1));

  -- 1. Create or update profile row
  INSERT INTO public.profiles (id, full_name, email, phone, role, has_seller_access)
  VALUES (
    NEW.id,
    _full_name,
    NEW.email,
    NEW.raw_user_meta_data->>'phone',
    _role,
    _is_artisan
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    phone = COALESCE(EXCLUDED.phone, public.profiles.phone),
    role = EXCLUDED.role,
    has_seller_access = EXCLUDED.has_seller_access;

  -- 2. If registering as an artisan with workshop details, create the artisan workshop row
  IF _is_artisan AND NEW.raw_user_meta_data->>'workshop_name' IS NOT NULL THEN
    _artisan_id := 'art-' || substring(NEW.id::text from 1 for 8);
    INSERT INTO public.artisans (
      id, owner_user_id, name, workshop_name, craft_tradition,
      city, state, lat, lng, years_experience, bio,
      gallery_type, visiting_hours, specialties, portrait_key, upcycles_waste, verified_direct
    ) VALUES (
      _artisan_id,
      NEW.id,
      _full_name,
      NEW.raw_user_meta_data->>'workshop_name',
      COALESCE(NEW.raw_user_meta_data->>'craft_tradition', 'Heritage Craft Studio'),
      COALESCE(NEW.raw_user_meta_data->>'city', 'Jaipur'),
      COALESCE(NEW.raw_user_meta_data->>'state', 'Rajasthan'),
      26.9124, 75.7873,
      COALESCE((NEW.raw_user_meta_data->>'years_experience')::INTEGER, 8),
      COALESCE(NEW.raw_user_meta_data->>'bio', 'Craft atelier founded by ' || _full_name),
      'Rural Workshop',
      'Mon–Sat · 10:00 AM – 6:00 PM',
      ARRAY[COALESCE(NEW.raw_user_meta_data->>'craft_specialty', 'Pottery')],
      COALESCE(NEW.raw_user_meta_data->>'portrait_key', 'artisan-potter'),
      COALESCE((NEW.raw_user_meta_data->>'upcycles_waste')::BOOLEAN, false),
      false
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ==============================================================================
-- 10. Atomic Order Creation, Trusted Pricing, Idempotency & Stock Decrement RPC
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.create_order_with_items(
  _order JSONB,
  _items JSONB
)
RETURNS JSONB AS $$
DECLARE
  _buyer_uid UUID;
  _order_id TEXT;
  _idem_key TEXT;
  _existing_order_id TEXT;
  _item JSONB;
  _product_id TEXT;
  _qty INTEGER;
  _prod RECORD;
  _req RECORD;
  _line_price NUMERIC(10,2);
  _line_title TEXT;
  _line_artisan_id TEXT;
  _subtotal NUMERIC(10,2) := 0;
  _shipping NUMERIC(10,2) := 0;
  _total NUMERIC(10,2) := 0;
  _payment_method TEXT;
  _is_cod BOOLEAN;
  _payment_status TEXT;
  _order_status TEXT;
  _payment_ref TEXT;
BEGIN
  _buyer_uid := auth.uid();
  IF _buyer_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order';
  END IF;

  IF _items IS NULL OR jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one item';
  END IF;

  _idem_key := NULLIF(BTRIM(_order->>'idempotency_key'), '');
  IF _idem_key IS NOT NULL THEN
    SELECT id INTO _existing_order_id
    FROM public.orders
    WHERE idempotency_key = _idem_key
      AND buyer_user_id = _buyer_uid
    LIMIT 1;

    IF _existing_order_id IS NOT NULL THEN
      RETURN jsonb_build_object(
        'success', true,
        'order_id', _existing_order_id,
        'duplicate', true
      );
    END IF;
  END IF;

  -- 1. Lock inventory rows, enforce own-studio guard, verify stock, and compute trusted subtotal
  FOR _item IN SELECT * FROM jsonb_array_elements(_items) LOOP
    _product_id := _item->>'productId';
    _qty := COALESCE((_item->>'quantity')::INTEGER, 0);
    IF _qty <= 0 THEN
      RAISE EXCEPTION 'Item quantity must be at least 1';
    END IF;

    IF _product_id IS NOT NULL AND NOT _product_id LIKE 'REQ-%' THEN
      SELECT p.id, p.title, p.price_inr, p.stock, p.artisan_id, p.is_active
      INTO _prod
      FROM public.products p
      WHERE p.id = _product_id
      FOR UPDATE;

      IF NOT FOUND OR NOT _prod.is_active THEN
        RAISE EXCEPTION 'Product % is unavailable or inactive', _product_id;
      END IF;

      IF EXISTS (
        SELECT 1 FROM public.artisans a
        WHERE a.id = _prod.artisan_id AND a.owner_user_id = _buyer_uid
      ) THEN
        RAISE EXCEPTION 'You cannot purchase listings from your own artisan studio';
      END IF;

      IF _prod.stock < _qty THEN
        RAISE EXCEPTION 'Insufficient stock for % (available: %)', _prod.title, _prod.stock;
      END IF;

      _subtotal := _subtotal + (_prod.price_inr * _qty);
    ELSE
      SELECT r.id, r.estimated_price_inr
      INTO _req
      FROM public.custom_order_requests r
      WHERE r.id = _product_id AND r.buyer_user_id = _buyer_uid;

      IF FOUND THEN
        _line_price := GREATEST(100, _req.estimated_price_inr);
      ELSE
        _line_price := GREATEST(100, COALESCE((_item->>'priceINR')::NUMERIC, 0));
      END IF;

      _subtotal := _subtotal + (_line_price * _qty);
    END IF;
  END LOOP;

  _shipping := CASE WHEN _subtotal >= 2500 THEN 0 ELSE 180 END;
  _total := _subtotal + _shipping;

  _payment_method := COALESCE(_order->>'payment_method', 'UPI');
  _is_cod := (_payment_method = 'Cash on Delivery');
  _payment_status := CASE WHEN _is_cod THEN 'COD Pending' ELSE 'Simulated Paid' END;
  _order_status := CASE WHEN _is_cod THEN 'Placed' ELSE 'Paid' END;
  _payment_ref := NULLIF(BTRIM(_order->>'payment_reference'), '');
  _order_id := COALESCE(NULLIF(BTRIM(_order->>'id'), ''), 'CM-2026-' || floor(1000 + random() * 8999)::TEXT);

  -- 2. Insert order with server-verified pricing & authenticated buyer_user_id
  INSERT INTO public.orders (
    id, buyer_user_id, buyer_name, buyer_email, buyer_phone,
    shipping_address, city, pincode, payment_method, payment_detail,
    payment_reference, idempotency_key, payment_status, status,
    subtotal_inr, shipping_inr, total_inr,
    tracking_code, artisan_note, estimated_delivery, is_custom_order
  ) VALUES (
    _order_id,
    _buyer_uid,
    _order->>'buyer_name',
    _order->>'buyer_email',
    _order->>'buyer_phone',
    _order->>'shipping_address',
    _order->>'city',
    _order->>'pincode',
    _payment_method,
    _order->>'payment_detail',
    _payment_ref,
    _idem_key,
    _payment_status,
    _order_status,
    _subtotal,
    _shipping,
    _total,
    _order->>'tracking_code',
    COALESCE(_order->>'artisan_note', ''),
    _order->>'estimated_delivery',
    COALESCE((_order->>'is_custom_order')::BOOLEAN, false)
  );

  -- 3. Insert order items with trusted prices and decrement stock atomically
  FOR _item IN SELECT * FROM jsonb_array_elements(_items) LOOP
    _product_id := _item->>'productId';
    _qty := COALESCE((_item->>'quantity')::INTEGER, 1);

    IF _product_id IS NOT NULL AND NOT _product_id LIKE 'REQ-%' THEN
      SELECT p.title, p.price_inr, p.artisan_id
      INTO _prod
      FROM public.products p
      WHERE p.id = _product_id;

      _line_title := _prod.title;
      _line_price := _prod.price_inr;
      _line_artisan_id := _prod.artisan_id;

      UPDATE public.products
      SET stock = GREATEST(0, stock - _qty),
          updated_at = TIMEZONE('utc', NOW())
      WHERE id = _product_id;
    ELSE
      SELECT r.title, r.estimated_price_inr, r.artisan_id
      INTO _req
      FROM public.custom_order_requests r
      WHERE r.id = _product_id AND r.buyer_user_id = _buyer_uid;

      IF FOUND THEN
        _line_title := 'Custom 3D: ' || _req.title;
        _line_price := GREATEST(100, _req.estimated_price_inr);
        _line_artisan_id := _req.artisan_id;
      ELSE
        _line_title := _item->>'title';
        _line_price := GREATEST(100, COALESCE((_item->>'priceINR')::NUMERIC, 0));
        _line_artisan_id := _item->>'artisanId';
      END IF;
    END IF;

    INSERT INTO public.order_items (
      order_id, product_id, artisan_id, title, price_inr, quantity, custom_note, three_d_config
    ) VALUES (
      _order_id,
      CASE WHEN _product_id LIKE 'REQ-%' THEN NULL ELSE _product_id END,
      _line_artisan_id,
      _line_title,
      _line_price,
      _qty,
      _item->>'customNote',
      _item->'threeDConfig'
    );
  END LOOP;

  -- 4. Clear buyer's remote cart atomically after order creation succeeds
  DELETE FROM public.cart_items WHERE user_id = _buyer_uid;

  RETURN jsonb_build_object(
    'success', true,
    'order_id', _order_id,
    'payment_status', _payment_status,
    'payment_reference', _payment_ref,
    'subtotal_inr', _subtotal,
    'shipping_inr', _shipping,
    'total_inr', _total
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.create_order_with_items(JSONB, JSONB) TO authenticated;
