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

-- Safe idempotent columns/constraints in case public.profiles already existed
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS default_address TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS default_city TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS default_pincode TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'buyer';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS has_seller_access BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW());
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW());
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('buyer', 'artisan', 'admin'));

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public profiles are viewable by everyone." ON public.profiles;
DROP POLICY IF EXISTS "Users can view only their own profile." ON public.profiles;
DROP POLICY IF EXISTS "users can view own profile" ON public.profiles;
CREATE POLICY "Users can view only their own profile."
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert their own profile." ON public.profiles;
DROP POLICY IF EXISTS "Users can insert their own buyer profile." ON public.profiles;
DROP POLICY IF EXISTS "users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert their own buyer profile."
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND role = 'buyer'
    AND has_seller_access = false
  );

DROP POLICY IF EXISTS "Users can update their own profile." ON public.profiles;
DROP POLICY IF EXISTS "user can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile."
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS TRIGGER AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.has_seller_access IS DISTINCT FROM OLD.has_seller_access THEN
      RAISE EXCEPTION 'Direct modification of profile id, role, or seller access is not permitted';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

REVOKE ALL ON FUNCTION public.protect_profile_privileged_columns() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_columns ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_columns();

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

-- Safe idempotent columns in case public.artisans already existed
ALTER TABLE public.artisans ADD COLUMN IF NOT EXISTS portrait_url TEXT;
ALTER TABLE public.artisans ADD COLUMN IF NOT EXISTS upcycles_waste BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.artisans ADD COLUMN IF NOT EXISTS verified_direct BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.artisans ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW());

ALTER TABLE public.artisans ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON TABLE public.artisans TO authenticated;

DROP POLICY IF EXISTS "Artisan directory is viewable by everyone." ON public.artisans;
DROP POLICY IF EXISTS "Public can read artisans" ON public.artisans;
CREATE POLICY "Artisan directory is viewable by everyone."
  ON public.artisans FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Authenticated users can create their own artisan workshop." ON public.artisans;
DROP POLICY IF EXISTS "Users can insert own artisan workshop" ON public.artisans;
CREATE POLICY "Authenticated users can create their own artisan workshop."
  ON public.artisans FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = owner_user_id
    AND verified_direct = false
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.has_seller_access = true
    )
  );

DROP POLICY IF EXISTS "Artisans can update only their own workshop." ON public.artisans;
DROP POLICY IF EXISTS "user can update own artisians workshop" ON public.artisans;
CREATE POLICY "Artisans can update only their own workshop."
  ON public.artisans FOR UPDATE
  TO authenticated
  USING (auth.uid() = owner_user_id)
  WITH CHECK (auth.uid() = owner_user_id);

CREATE OR REPLACE FUNCTION public.protect_artisan_sensitive_columns()
RETURNS TRIGGER AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.owner_user_id IS DISTINCT FROM OLD.owner_user_id
       OR NEW.verified_direct IS DISTINCT FROM OLD.verified_direct THEN
      RAISE EXCEPTION 'Cannot modify artisan ownership or verification status directly';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

REVOKE ALL ON FUNCTION public.protect_artisan_sensitive_columns() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_protect_artisan_sensitive_columns ON public.artisans;
CREATE TRIGGER trg_protect_artisan_sensitive_columns
  BEFORE UPDATE ON public.artisans
  FOR EACH ROW EXECUTE FUNCTION public.protect_artisan_sensitive_columns();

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

-- Safe idempotent columns in case public.products already existed
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW());

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active products are viewable by everyone." ON public.products;
DROP POLICY IF EXISTS "Public can read active products" ON public.products;
CREATE POLICY "Active products are viewable by everyone."
  ON public.products FOR SELECT
  USING (is_active = true OR EXISTS (
    SELECT 1 FROM public.artisans
    WHERE artisans.id = products.artisan_id AND artisans.owner_user_id = auth.uid()
  ));

DROP POLICY IF EXISTS "Artisans can create products under their workshop." ON public.products;
DROP POLICY IF EXISTS "Artisan owner can insert products" ON public.products;
CREATE POLICY "Artisans can create products under their workshop."
  ON public.products FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.artisans
    WHERE artisans.id = products.artisan_id AND artisans.owner_user_id = auth.uid()
  ));

DROP POLICY IF EXISTS "Artisans can update products under their workshop." ON public.products;
DROP POLICY IF EXISTS "Artisan owner can update products" ON public.products;
CREATE POLICY "Artisans can update products under their workshop."
  ON public.products FOR UPDATE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.artisans
    WHERE artisans.id = products.artisan_id AND artisans.owner_user_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.artisans
    WHERE artisans.id = products.artisan_id AND artisans.owner_user_id = auth.uid()
  ));

CREATE OR REPLACE FUNCTION public.protect_product_ownership()
RETURNS TRIGGER AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.artisan_id IS DISTINCT FROM OLD.artisan_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Cannot reassign product ID or artisan ownership';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

REVOKE ALL ON FUNCTION public.protect_product_ownership() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_protect_product_ownership ON public.products;
CREATE TRIGGER trg_protect_product_ownership
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.protect_product_ownership();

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
  idempotency_key TEXT,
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
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW());
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_idempotency_key_key;
DROP INDEX IF EXISTS public.orders_idempotency_key_idx;
CREATE UNIQUE INDEX IF NOT EXISTS orders_buyer_idempotency_key_idx
  ON public.orders (buyer_user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_method_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_method_check
  CHECK (payment_method IN ('UPI', 'Card', 'Net Banking', 'NetBanking', 'Cash on Delivery'));
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_status_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_payment_status_check
  CHECK (payment_status IN ('Paid', 'Simulated Paid', 'COD Pending', 'Pending', 'Failed'));
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_status_check
  CHECK (status IN ('Placed', 'Paid', 'Crafting', 'Quality Check', 'Shipped', 'Out for Delivery', 'Delivered'));

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

GRANT SELECT, UPDATE ON TABLE public.orders TO authenticated;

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

-- Allow custom-order line items where product_id is NULL
ALTER TABLE public.order_items ALTER COLUMN product_id DROP NOT NULL;

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON TABLE public.order_items TO authenticated;

-- Helper function to break infinite RLS recursion between orders and order_items
CREATE OR REPLACE FUNCTION public.is_order_artisan(_order_id TEXT, _user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  IF _user_id IS NULL OR _user_id <> auth.uid() THEN
    RETURN FALSE;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.order_items oi
    JOIN public.artisans a ON a.id = oi.artisan_id
    WHERE oi.order_id = _order_id AND a.owner_user_id = _user_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = '';

REVOKE ALL ON FUNCTION public.is_order_artisan(TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_order_artisan(TEXT, UUID) TO authenticated;

DROP POLICY IF EXISTS "Buyers can view their own orders." ON public.orders;
DROP POLICY IF EXISTS "Buyers or involved artisans can view orders" ON public.orders;
CREATE POLICY "Buyers can view their own orders."
  ON public.orders FOR SELECT
  TO authenticated
  USING (auth.uid() = buyer_user_id);

-- Direct client INSERT into orders is disabled; all orders must go through create_order_with_items RPC.
DROP POLICY IF EXISTS "Buyers can insert their own orders." ON public.orders;
DROP POLICY IF EXISTS "Authenticated users can create own orders" ON public.orders;

DROP POLICY IF EXISTS "Artisans can view orders containing their crafted items." ON public.orders;
CREATE POLICY "Artisans can view orders containing their crafted items."
  ON public.orders FOR SELECT
  TO authenticated
  USING (public.is_order_artisan(id, auth.uid()));

DROP POLICY IF EXISTS "Artisans can update order progress and notes." ON public.orders;
DROP POLICY IF EXISTS "Involved artisans can update order fulfillment" ON public.orders;
CREATE POLICY "Artisans can update order progress and notes."
  ON public.orders FOR UPDATE
  TO authenticated
  USING (public.is_order_artisan(id, auth.uid()))
  WITH CHECK (public.is_order_artisan(id, auth.uid()));

CREATE OR REPLACE FUNCTION public.restrict_artisan_order_update()
RETURNS TRIGGER AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.buyer_user_id IS DISTINCT FROM OLD.buyer_user_id
       OR NEW.buyer_name IS DISTINCT FROM OLD.buyer_name
       OR NEW.buyer_email IS DISTINCT FROM OLD.buyer_email
       OR NEW.buyer_phone IS DISTINCT FROM OLD.buyer_phone
       OR NEW.shipping_address IS DISTINCT FROM OLD.shipping_address
       OR NEW.city IS DISTINCT FROM OLD.city
       OR NEW.pincode IS DISTINCT FROM OLD.pincode
       OR NEW.payment_method IS DISTINCT FROM OLD.payment_method
       OR NEW.payment_detail IS DISTINCT FROM OLD.payment_detail
       OR NEW.payment_reference IS DISTINCT FROM OLD.payment_reference
       OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
       OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
       OR NEW.subtotal_inr IS DISTINCT FROM OLD.subtotal_inr
       OR NEW.shipping_inr IS DISTINCT FROM OLD.shipping_inr
       OR NEW.total_inr IS DISTINCT FROM OLD.total_inr
       OR NEW.estimated_delivery IS DISTINCT FROM OLD.estimated_delivery
       OR NEW.is_custom_order IS DISTINCT FROM OLD.is_custom_order
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Artisans may only update order status, tracking_code, and artisan_note';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

REVOKE ALL ON FUNCTION public.restrict_artisan_order_update() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_restrict_artisan_order_update ON public.orders;
CREATE TRIGGER trg_restrict_artisan_order_update
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.restrict_artisan_order_update();

DROP POLICY IF EXISTS "Order items viewable by order buyer or item artisan." ON public.order_items;
DROP POLICY IF EXISTS "Buyers or artisans can read order items" ON public.order_items;
CREATE POLICY "Order items viewable by order buyer or item artisan."
  ON public.order_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_items.order_id AND o.buyer_user_id = auth.uid())
    OR
    EXISTS (SELECT 1 FROM public.artisans a WHERE a.id = order_items.artisan_id AND a.owner_user_id = auth.uid())
  );

-- Direct client INSERT into order_items is disabled; all items are created via create_order_with_items RPC.
DROP POLICY IF EXISTS "Buyers can insert items for their own orders." ON public.order_items;
DROP POLICY IF EXISTS "Buyers can insert order items for own orders" ON public.order_items;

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

-- Safe idempotent columns in case public.custom_order_requests already existed
ALTER TABLE public.custom_order_requests ADD COLUMN IF NOT EXISTS linked_order_id TEXT REFERENCES public.orders(id) ON DELETE SET NULL;
ALTER TABLE public.custom_order_requests ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc', NOW());

ALTER TABLE public.custom_order_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Buyers can view their own custom requests." ON public.custom_order_requests;
DROP POLICY IF EXISTS "Buyers or assigned artisans can view custom requests" ON public.custom_order_requests;
CREATE POLICY "Buyers can view their own custom requests."
  ON public.custom_order_requests FOR SELECT
  TO authenticated
  USING (auth.uid() = buyer_user_id);

DROP POLICY IF EXISTS "Buyers can create custom requests." ON public.custom_order_requests;
DROP POLICY IF EXISTS "Buyers can create custom requests" ON public.custom_order_requests;
CREATE POLICY "Buyers can create custom requests."
  ON public.custom_order_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = buyer_user_id
    AND status = 'Requested'
    AND linked_order_id IS NULL
    AND estimated_price_inr >= 500
  );

DROP POLICY IF EXISTS "Artisans can view custom requests sent to their workshop." ON public.custom_order_requests;
CREATE POLICY "Artisans can view custom requests sent to their workshop."
  ON public.custom_order_requests FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.artisans
    WHERE artisans.id = custom_order_requests.artisan_id AND artisans.owner_user_id = auth.uid()
  ));

DROP POLICY IF EXISTS "Artisans can update custom requests sent to their workshop." ON public.custom_order_requests;
DROP POLICY IF EXISTS "Assigned artisan can update custom request status" ON public.custom_order_requests;
CREATE POLICY "Artisans can update custom requests sent to their workshop."
  ON public.custom_order_requests FOR UPDATE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.artisans
    WHERE artisans.id = custom_order_requests.artisan_id AND artisans.owner_user_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.artisans
    WHERE artisans.id = custom_order_requests.artisan_id AND artisans.owner_user_id = auth.uid()
  ));

CREATE OR REPLACE FUNCTION public.protect_custom_request_fields()
RETURNS TRIGGER AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.buyer_user_id IS DISTINCT FROM OLD.buyer_user_id
       OR NEW.artisan_id IS DISTINCT FROM OLD.artisan_id
       OR NEW.linked_order_id IS DISTINCT FROM OLD.linked_order_id
       OR NEW.buyer_name IS DISTINCT FROM OLD.buyer_name
       OR NEW.buyer_email IS DISTINCT FROM OLD.buyer_email
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.category IS DISTINCT FROM OLD.category
       OR NEW.prompt IS DISTINCT FROM OLD.prompt
       OR NEW.custom_notes IS DISTINCT FROM OLD.custom_notes
       OR NEW.dimensions_text IS DISTINCT FROM OLD.dimensions_text
       OR NEW.three_d_config IS DISTINCT FROM OLD.three_d_config
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Cannot reassign ownership or alter buyer custom request specifications';
    END IF;

    IF OLD.linked_order_id IS NOT NULL AND NEW.estimated_price_inr IS DISTINCT FROM OLD.estimated_price_inr THEN
      RAISE EXCEPTION 'Cannot change price after custom request is linked to an order';
    END IF;

    IF NEW.estimated_price_inr < 500 THEN
      RAISE EXCEPTION 'Custom request estimated price must be at least 500 INR';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

REVOKE ALL ON FUNCTION public.protect_custom_request_fields() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_protect_custom_request_fields ON public.custom_order_requests;
CREATE TRIGGER trg_protect_custom_request_fields
  BEFORE UPDATE ON public.custom_order_requests
  FOR EACH ROW EXECUTE FUNCTION public.protect_custom_request_fields();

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
DROP POLICY IF EXISTS "Users manage own cart" ON public.cart_items;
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
DROP POLICY IF EXISTS "Users manage own wishlist" ON public.wishlist_items;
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
DROP POLICY IF EXISTS "Users manage own saved designs" ON public.saved_custom_designs;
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
DROP POLICY IF EXISTS "Public can read reviews" ON public.reviews;
DROP POLICY IF EXISTS "Buyers can submit reviews." ON public.reviews;
DROP POLICY IF EXISTS "Authenticated buyers can insert own reviews" ON public.reviews;

-- Normalize legacy reviews.buyer_id column to buyer_user_id if pre-existing table used buyer_id
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'buyer_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'buyer_user_id'
  ) THEN
    ALTER TABLE public.reviews RENAME COLUMN buyer_id TO buyer_user_id;
  END IF;
END $$;

CREATE POLICY "Reviews are viewable by everyone."
  ON public.reviews FOR SELECT
  USING (true);

CREATE POLICY "Buyers can submit reviews."
  ON public.reviews FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = buyer_user_id);

-- ==============================================================================
-- 9. Automatic Profile & Artisan Creation Trigger + Controlled Upgrade RPC
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  _role TEXT;
  _is_artisan BOOLEAN;
  _full_name TEXT;
  _artisan_id TEXT;
BEGIN
  -- Clamp role from signup metadata so self-assignment of 'admin' is impossible
  _role := CASE WHEN NEW.raw_user_meta_data->>'role' = 'artisan' THEN 'artisan' ELSE 'buyer' END;
  _is_artisan := (_role = 'artisan');
  _full_name := COALESCE(
    NULLIF(pg_catalog.btrim(NEW.raw_user_meta_data->>'full_name'), ''),
    pg_catalog.split_part(NEW.email, '@', 1)
  );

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
    _artisan_id := 'art-' || pg_catalog.substr(NEW.id::text, 1, 8);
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
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Controlled RPC for an authenticated buyer to register their workshop & unlock seller access
CREATE OR REPLACE FUNCTION public.upgrade_to_artisan(
  _workshop JSONB
)
RETURNS JSONB AS $$
DECLARE
  _uid UUID;
  _profile RECORD;
  _existing_artisan RECORD;
  _artisan_id TEXT;
  _raw_text TEXT;
  _name TEXT;
  _workshop_name TEXT;
  _specialty TEXT;
  _craft_tradition TEXT;
  _city TEXT;
  _state TEXT;
  _lat NUMERIC(9,6) := 26.9124;
  _lng NUMERIC(9,6) := 75.7873;
  _years_experience INTEGER := 8;
  _bio TEXT;
  _gallery_type TEXT;
  _visiting_hours TEXT;
  _portrait_key TEXT;
  _upcycles_waste BOOLEAN := false;
  _spec_elem JSONB;
  _spec_text TEXT;
  _specialties TEXT[];
BEGIN
  _uid := auth.uid();
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to upgrade to an artisan account';
  END IF;

  IF _workshop IS NULL OR pg_catalog.jsonb_typeof(_workshop) <> 'object' THEN
    RAISE EXCEPTION 'Workshop details must be a JSON object';
  END IF;

  SELECT id, full_name, email, role
  INTO _profile
  FROM public.profiles
  WHERE id = _uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found for artisan upgrade';
  END IF;

  -- Validate required workshop_name
  IF NOT (_workshop ? 'workshop_name')
     OR pg_catalog.jsonb_typeof(_workshop->'workshop_name') <> 'string' THEN
    RAISE EXCEPTION 'Workshop name is required';
  END IF;
  _workshop_name := NULLIF(pg_catalog.btrim(_workshop->>'workshop_name'), '');
  IF _workshop_name IS NULL THEN
    RAISE EXCEPTION 'Workshop name is required';
  END IF;
  IF pg_catalog.char_length(_workshop_name) > 120 THEN
    RAISE EXCEPTION 'Workshop name must be 120 characters or fewer';
  END IF;

  -- Validate optional text fields gracefully
  IF _workshop ? 'name' AND pg_catalog.jsonb_typeof(_workshop->'name') NOT IN ('string', 'null') THEN
    RAISE EXCEPTION 'Artisan name must be a string';
  END IF;
  _name := COALESCE(
    NULLIF(pg_catalog.btrim(_workshop->>'name'), ''),
    NULLIF(pg_catalog.btrim(_profile.full_name), ''),
    'CraftMitra Artisan'
  );
  IF pg_catalog.char_length(_name) > 120 THEN
    RAISE EXCEPTION 'Artisan name must be 120 characters or fewer';
  END IF;

  IF _workshop ? 'craft_specialty'
     AND pg_catalog.jsonb_typeof(_workshop->'craft_specialty') NOT IN ('string', 'null') THEN
    RAISE EXCEPTION 'Craft specialty must be a string';
  END IF;
  _specialty := COALESCE(NULLIF(pg_catalog.btrim(_workshop->>'craft_specialty'), ''), 'Pottery');
  IF pg_catalog.char_length(_specialty) > 60 THEN
    RAISE EXCEPTION 'Craft specialty must be 60 characters or fewer';
  END IF;

  IF _workshop ? 'craft_tradition'
     AND pg_catalog.jsonb_typeof(_workshop->'craft_tradition') NOT IN ('string', 'null') THEN
    RAISE EXCEPTION 'Craft tradition must be a string';
  END IF;
  _craft_tradition := COALESCE(
    NULLIF(pg_catalog.btrim(_workshop->>'craft_tradition'), ''),
    _specialty || ' Heritage Studio'
  );
  IF pg_catalog.char_length(_craft_tradition) > 120 THEN
    RAISE EXCEPTION 'Craft tradition must be 120 characters or fewer';
  END IF;

  IF _workshop ? 'city' AND pg_catalog.jsonb_typeof(_workshop->'city') NOT IN ('string', 'null') THEN
    RAISE EXCEPTION 'City must be a string';
  END IF;
  _city := COALESCE(NULLIF(pg_catalog.btrim(_workshop->>'city'), ''), 'Jaipur');
  IF pg_catalog.char_length(_city) > 80 THEN
    RAISE EXCEPTION 'City must be 80 characters or fewer';
  END IF;

  IF _workshop ? 'state' AND pg_catalog.jsonb_typeof(_workshop->'state') NOT IN ('string', 'null') THEN
    RAISE EXCEPTION 'State must be a string';
  END IF;
  _state := COALESCE(NULLIF(pg_catalog.btrim(_workshop->>'state'), ''), 'Rajasthan');
  IF pg_catalog.char_length(_state) > 80 THEN
    RAISE EXCEPTION 'State must be 80 characters or fewer';
  END IF;

  IF _workshop ? 'bio' AND pg_catalog.jsonb_typeof(_workshop->'bio') NOT IN ('string', 'null') THEN
    RAISE EXCEPTION 'Bio must be a string';
  END IF;
  _bio := COALESCE(NULLIF(pg_catalog.btrim(_workshop->>'bio'), ''), 'Direct-from-maker craft workshop.');
  IF pg_catalog.char_length(_bio) > 2000 THEN
    RAISE EXCEPTION 'Workshop bio must be 2000 characters or fewer';
  END IF;

  IF _workshop ? 'gallery_type'
     AND pg_catalog.jsonb_typeof(_workshop->'gallery_type') NOT IN ('string', 'null') THEN
    RAISE EXCEPTION 'Gallery type must be a string';
  END IF;
  _gallery_type := COALESCE(NULLIF(pg_catalog.btrim(_workshop->>'gallery_type'), ''), 'Rural Workshop');
  IF _gallery_type NOT IN ('Rural Workshop', 'Artisan Collective', 'Heritage Gallery') THEN
    RAISE EXCEPTION 'Invalid gallery type: %', _gallery_type;
  END IF;

  IF _workshop ? 'visiting_hours'
     AND pg_catalog.jsonb_typeof(_workshop->'visiting_hours') NOT IN ('string', 'null') THEN
    RAISE EXCEPTION 'Visiting hours must be a string';
  END IF;
  _visiting_hours := COALESCE(
    NULLIF(pg_catalog.btrim(_workshop->>'visiting_hours'), ''),
    'Mon–Sat · 10:00 AM – 6:00 PM'
  );
  IF pg_catalog.char_length(_visiting_hours) > 120 THEN
    RAISE EXCEPTION 'Visiting hours must be 120 characters or fewer';
  END IF;

  IF _workshop ? 'portrait_key'
     AND pg_catalog.jsonb_typeof(_workshop->'portrait_key') NOT IN ('string', 'null') THEN
    RAISE EXCEPTION 'Portrait key must be a string';
  END IF;
  _portrait_key := COALESCE(NULLIF(pg_catalog.btrim(_workshop->>'portrait_key'), ''), 'artisan-potter');
  IF pg_catalog.char_length(_portrait_key) > 80 THEN
    RAISE EXCEPTION 'Portrait key must be 80 characters or fewer';
  END IF;

  -- Validate latitude (-90 to 90)
  IF _workshop ? 'lat' AND pg_catalog.jsonb_typeof(_workshop->'lat') <> 'null' THEN
    IF pg_catalog.jsonb_typeof(_workshop->'lat') NOT IN ('number', 'string') THEN
      RAISE EXCEPTION 'Latitude must be a valid number';
    END IF;
    _raw_text := NULLIF(pg_catalog.btrim(_workshop->>'lat'), '');
    IF _raw_text IS NOT NULL THEN
      BEGIN
        _lat := _raw_text::NUMERIC(9,6);
      EXCEPTION
        WHEN OTHERS THEN
          RAISE EXCEPTION 'Latitude must be a valid decimal coordinate';
      END;
      IF _lat IS NULL OR _lat::TEXT IN ('NaN', 'Infinity', '-Infinity') OR _lat < -90 OR _lat > 90 THEN
        RAISE EXCEPTION 'Latitude must be between -90 and 90';
      END IF;
    END IF;
  END IF;

  -- Validate longitude (-180 to 180)
  IF _workshop ? 'lng' AND pg_catalog.jsonb_typeof(_workshop->'lng') <> 'null' THEN
    IF pg_catalog.jsonb_typeof(_workshop->'lng') NOT IN ('number', 'string') THEN
      RAISE EXCEPTION 'Longitude must be a valid number';
    END IF;
    _raw_text := NULLIF(pg_catalog.btrim(_workshop->>'lng'), '');
    IF _raw_text IS NOT NULL THEN
      BEGIN
        _lng := _raw_text::NUMERIC(9,6);
      EXCEPTION
        WHEN OTHERS THEN
          RAISE EXCEPTION 'Longitude must be a valid decimal coordinate';
      END;
      IF _lng IS NULL OR _lng::TEXT IN ('NaN', 'Infinity', '-Infinity') OR _lng < -180 OR _lng > 180 THEN
        RAISE EXCEPTION 'Longitude must be between -180 and 180';
      END IF;
    END IF;
  END IF;

  -- Validate years_experience (non-negative reasonable integer: 0..100)
  IF _workshop ? 'years_experience' AND pg_catalog.jsonb_typeof(_workshop->'years_experience') <> 'null' THEN
    IF pg_catalog.jsonb_typeof(_workshop->'years_experience') NOT IN ('number', 'string') THEN
      RAISE EXCEPTION 'Years of experience must be a valid whole number';
    END IF;
    _raw_text := NULLIF(pg_catalog.btrim(_workshop->>'years_experience'), '');
    IF _raw_text IS NOT NULL THEN
      BEGIN
        _years_experience := _raw_text::INTEGER;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE EXCEPTION 'Years of experience must be a whole number between 0 and 100';
      END;
      IF _years_experience < 0 OR _years_experience > 100 THEN
        RAISE EXCEPTION 'Years of experience must be between 0 and 100';
      END IF;
    END IF;
  END IF;

  -- Validate upcycles_waste boolean
  IF _workshop ? 'upcycles_waste' AND pg_catalog.jsonb_typeof(_workshop->'upcycles_waste') <> 'null' THEN
    IF pg_catalog.jsonb_typeof(_workshop->'upcycles_waste') = 'boolean' THEN
      _upcycles_waste := (_workshop->>'upcycles_waste')::BOOLEAN;
    ELSIF pg_catalog.jsonb_typeof(_workshop->'upcycles_waste') = 'string'
          AND pg_catalog.lower(pg_catalog.btrim(_workshop->>'upcycles_waste')) IN ('true', 'false') THEN
      _upcycles_waste := (pg_catalog.lower(pg_catalog.btrim(_workshop->>'upcycles_waste')))::BOOLEAN;
    ELSE
      RAISE EXCEPTION 'upcycles_waste must be a boolean';
    END IF;
  END IF;

  -- Validate specialties JSON array (strictly reject invalid entries)
  IF _workshop ? 'specialties' AND pg_catalog.jsonb_typeof(_workshop->'specialties') <> 'null' THEN
    IF pg_catalog.jsonb_typeof(_workshop->'specialties') <> 'array' THEN
      RAISE EXCEPTION 'Workshop specialties must be a JSON array';
    END IF;
    IF pg_catalog.jsonb_array_length(_workshop->'specialties') > 10 THEN
      RAISE EXCEPTION 'Workshop specialties cannot exceed 10 entries';
    END IF;

    FOR _spec_elem IN
      SELECT elem.val
      FROM pg_catalog.jsonb_array_elements(_workshop->'specialties') AS elem(val)
    LOOP
      IF pg_catalog.jsonb_typeof(_spec_elem) <> 'string' THEN
        RAISE EXCEPTION 'Each workshop specialty must be a non-empty string';
      END IF;
      _spec_text := NULLIF(pg_catalog.btrim(_spec_elem #>> '{}'), '');
      IF _spec_text IS NULL THEN
        RAISE EXCEPTION 'Workshop specialty entries cannot be blank';
      END IF;
      IF pg_catalog.char_length(_spec_text) > 60 THEN
        RAISE EXCEPTION 'Each workshop specialty must be 60 characters or fewer';
      END IF;
    END LOOP;

    SELECT pg_catalog.array_agg(pg_catalog.btrim(elem.val #>> '{}'))
    INTO _specialties
    FROM pg_catalog.jsonb_array_elements(_workshop->'specialties') AS elem(val);
  END IF;

  IF _specialties IS NULL OR pg_catalog.array_length(_specialties, 1) IS NULL THEN
    _specialties := ARRAY[_specialty];
  END IF;

  UPDATE public.profiles
  SET role = CASE WHEN _profile.role = 'admin' THEN 'admin' ELSE 'artisan' END,
      has_seller_access = true,
      updated_at = pg_catalog.timezone('utc', pg_catalog.now())
  WHERE id = _uid;

  SELECT * INTO _existing_artisan
  FROM public.artisans
  WHERE owner_user_id = _uid
  LIMIT 1;

  IF FOUND THEN
    RETURN pg_catalog.jsonb_build_object(
      'success', true,
      'artisan_id', _existing_artisan.id,
      'already_exists', true
    );
  END IF;

  _artisan_id := 'art-' || pg_catalog.substr(_uid::text, 1, 8);

  INSERT INTO public.artisans (
    id, owner_user_id, name, workshop_name, craft_tradition,
    city, state, lat, lng, years_experience, bio,
    gallery_type, visiting_hours, specialties, portrait_key, upcycles_waste, verified_direct
  ) VALUES (
    _artisan_id,
    _uid,
    _name,
    _workshop_name,
    _craft_tradition,
    _city,
    _state,
    _lat,
    _lng,
    _years_experience,
    _bio,
    _gallery_type,
    _visiting_hours,
    _specialties,
    _portrait_key,
    _upcycles_waste,
    false
  );

  RETURN pg_catalog.jsonb_build_object(
    'success', true,
    'artisan_id', _artisan_id,
    'already_exists', false
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

REVOKE ALL ON FUNCTION public.upgrade_to_artisan(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upgrade_to_artisan(JSONB) TO authenticated;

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
  _tracking_code TEXT;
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
  _is_custom BOOLEAN;
  _estimated_delivery TEXT;
  _buyer_name TEXT;
  _buyer_email TEXT;
  _buyer_phone TEXT;
  _shipping_address TEXT;
  _city TEXT;
  _pincode TEXT;
BEGIN
  _buyer_uid := auth.uid();
  IF _buyer_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to place an order';
  END IF;

  IF _order IS NULL OR pg_catalog.jsonb_typeof(_order) <> 'object' THEN
    RAISE EXCEPTION 'Order details must be a JSON object';
  END IF;

  IF _items IS NULL OR pg_catalog.jsonb_typeof(_items) <> 'array' OR pg_catalog.jsonb_array_length(_items) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one item';
  END IF;

  _buyer_name := NULLIF(pg_catalog.btrim(_order->>'buyer_name'), '');
  _buyer_email := COALESCE(NULLIF(pg_catalog.btrim(_order->>'buyer_email'), ''), 'buyer@craftmitra.in');
  _buyer_phone := NULLIF(pg_catalog.btrim(_order->>'buyer_phone'), '');
  _shipping_address := NULLIF(pg_catalog.btrim(_order->>'shipping_address'), '');
  _city := NULLIF(pg_catalog.btrim(_order->>'city'), '');
  _pincode := NULLIF(pg_catalog.btrim(_order->>'pincode'), '');

  IF _buyer_name IS NULL OR _buyer_phone IS NULL OR _shipping_address IS NULL OR _city IS NULL OR _pincode IS NULL THEN
    RAISE EXCEPTION 'Buyer name, phone, shipping address, city, and pincode are required';
  END IF;

  _payment_method := COALESCE(NULLIF(pg_catalog.btrim(_order->>'payment_method'), ''), 'UPI');
  IF _payment_method NOT IN ('UPI', 'Card', 'Net Banking', 'NetBanking', 'Cash on Delivery') THEN
    RAISE EXCEPTION 'Unsupported payment method: %', _payment_method;
  END IF;

  _idem_key := NULLIF(pg_catalog.btrim(_order->>'idempotency_key'), '');
  IF _idem_key IS NOT NULL THEN
    SELECT id INTO _existing_order_id
    FROM public.orders
    WHERE idempotency_key = _idem_key
      AND buyer_user_id = _buyer_uid
    LIMIT 1;

    IF _existing_order_id IS NOT NULL THEN
      RETURN pg_catalog.jsonb_build_object(
        'success', true,
        'order_id', _existing_order_id,
        'duplicate', true
      );
    END IF;
  END IF;

  -- 1. Lock catalog/custom rows, enforce own-studio guard, verify stock/status, and compute trusted subtotal
  FOR _item IN
    SELECT elem.val
    FROM pg_catalog.jsonb_array_elements(_items) AS elem(val)
  LOOP
    IF _item IS NULL OR pg_catalog.jsonb_typeof(_item) <> 'object' THEN
      RAISE EXCEPTION 'Each order item must be a JSON object';
    END IF;
    _product_id := NULLIF(pg_catalog.btrim(_item->>'productId'), '');
    _qty := COALESCE((_item->>'quantity')::INTEGER, 0);
    IF _product_id IS NULL THEN
      RAISE EXCEPTION 'Every order item must reference a valid product or custom request ID';
    END IF;
    IF _qty <= 0 THEN
      RAISE EXCEPTION 'Item quantity must be at least 1';
    END IF;

    IF NOT (_product_id LIKE 'REQ-%') THEN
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
      SELECT r.id, r.artisan_id, r.estimated_price_inr, r.status, r.linked_order_id
      INTO _req
      FROM public.custom_order_requests r
      WHERE r.id = _product_id
        AND r.buyer_user_id = _buyer_uid
      FOR UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Custom order request % not found or unauthorized', _product_id;
      END IF;

      IF _req.linked_order_id IS NOT NULL THEN
        RAISE EXCEPTION 'Custom order request % has already been ordered', _product_id;
      END IF;

      IF _req.status NOT IN ('Requested', 'Accepted') THEN
        RAISE EXCEPTION 'Custom order request % is not eligible for checkout', _product_id;
      END IF;

      IF EXISTS (
        SELECT 1 FROM public.artisans a
        WHERE a.id = _req.artisan_id AND a.owner_user_id = _buyer_uid
      ) THEN
        RAISE EXCEPTION 'You cannot commission a paid order from your own artisan studio';
      END IF;

      _line_price := GREATEST(500, _req.estimated_price_inr);
      _subtotal := _subtotal + (_line_price * _qty);
    END IF;
  END LOOP;

  _shipping := CASE WHEN _subtotal >= 2500 THEN 0 ELSE 180 END;
  _total := _subtotal + _shipping;

  _is_cod := (_payment_method = 'Cash on Delivery');
  _payment_status := CASE WHEN _is_cod THEN 'COD Pending' ELSE 'Simulated Paid' END;
  _order_status := CASE WHEN _is_cod THEN 'Placed' ELSE 'Paid' END;
  _payment_ref := NULLIF(pg_catalog.btrim(_order->>'payment_reference'), '');
  _is_custom := COALESCE((_order->>'is_custom_order')::BOOLEAN, false);
  _order_id := 'CM-2026-' || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 6));
  _tracking_code := 'IND-CRAFT-' || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 6));
  _estimated_delivery := COALESCE(
    NULLIF(pg_catalog.btrim(_order->>'estimated_delivery'), ''),
    pg_catalog.to_char((pg_catalog.timezone('utc', pg_catalog.now()))::DATE + CASE WHEN _is_custom THEN 14 ELSE 7 END, 'YYYY-MM-DD')
  );

  -- 2. Insert order with server-verified pricing, server-generated IDs & authenticated buyer_user_id
  INSERT INTO public.orders (
    id, buyer_user_id, buyer_name, buyer_email, buyer_phone,
    shipping_address, city, pincode, payment_method, payment_detail,
    payment_reference, idempotency_key, payment_status, status,
    subtotal_inr, shipping_inr, total_inr,
    tracking_code, artisan_note, estimated_delivery, is_custom_order
  ) VALUES (
    _order_id,
    _buyer_uid,
    _buyer_name,
    _buyer_email,
    _buyer_phone,
    _shipping_address,
    _city,
    _pincode,
    _payment_method,
    _order->>'payment_detail',
    _payment_ref,
    _idem_key,
    _payment_status,
    _order_status,
    _subtotal,
    _shipping,
    _total,
    _tracking_code,
    COALESCE(_order->>'artisan_note', ''),
    _estimated_delivery,
    _is_custom
  );

  -- 3. Insert order items with trusted prices, decrement stock, and link custom requests atomically
  FOR _item IN
    SELECT elem.val
    FROM pg_catalog.jsonb_array_elements(_items) AS elem(val)
  LOOP
    _product_id := NULLIF(pg_catalog.btrim(_item->>'productId'), '');
    _qty := COALESCE((_item->>'quantity')::INTEGER, 1);

    IF NOT (_product_id LIKE 'REQ-%') THEN
      SELECT p.title, p.price_inr, p.stock, p.artisan_id
      INTO _prod
      FROM public.products p
      WHERE p.id = _product_id;

      IF _prod.stock < _qty THEN
        RAISE EXCEPTION 'Insufficient stock for % (duplicate or concurrent item)', _prod.title;
      END IF;

      _line_title := _prod.title;
      _line_price := _prod.price_inr;
      _line_artisan_id := _prod.artisan_id;

      UPDATE public.products
      SET stock = stock - _qty,
          updated_at = pg_catalog.timezone('utc', pg_catalog.now())
      WHERE id = _product_id;
    ELSE
      SELECT r.title, r.estimated_price_inr, r.artisan_id
      INTO _req
      FROM public.custom_order_requests r
      WHERE r.id = _product_id
        AND r.buyer_user_id = _buyer_uid
        AND r.linked_order_id IS NULL;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Custom order request % could not be linked (duplicate or already ordered)', _product_id;
      END IF;

      _line_title := 'Custom 3D: ' || _req.title;
      _line_price := GREATEST(500, _req.estimated_price_inr);
      _line_artisan_id := _req.artisan_id;

      UPDATE public.custom_order_requests
      SET linked_order_id = _order_id,
          status = 'In Crafting',
          updated_at = pg_catalog.timezone('utc', pg_catalog.now())
      WHERE id = _product_id
        AND linked_order_id IS NULL;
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

  RETURN pg_catalog.jsonb_build_object(
    'success', true,
    'order_id', _order_id,
    'payment_status', _payment_status,
    'payment_reference', _payment_ref,
    'subtotal_inr', _subtotal,
    'shipping_inr', _shipping,
    'total_inr', _total
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

REVOKE ALL ON FUNCTION public.create_order_with_items(JSONB, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_order_with_items(JSONB, JSONB) TO authenticated;
