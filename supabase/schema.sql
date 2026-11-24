-- ==============================================================================
-- CraftMitra — Supabase & PostgreSQL Production Database Schema
-- Run this in the Supabase Dashboard -> SQL Editor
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

CREATE POLICY "Public profiles are viewable by everyone."
  ON public.profiles FOR SELECT
  USING (true);

CREATE POLICY "Users can insert their own profile."
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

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

CREATE POLICY "Artisan directory is viewable by everyone."
  ON public.artisans FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can create their own artisan workshop."
  ON public.artisans FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = owner_user_id);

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

CREATE POLICY "Active products are viewable by everyone."
  ON public.products FOR SELECT
  USING (is_active = true OR EXISTS (
    SELECT 1 FROM public.artisans
    WHERE artisans.id = products.artisan_id AND artisans.owner_user_id = auth.uid()
  ));

CREATE POLICY "Artisans can create products under their workshop."
  ON public.products FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.artisans
    WHERE artisans.id = products.artisan_id AND artisans.owner_user_id = auth.uid()
  ));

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
  payment_method TEXT NOT NULL CHECK (payment_method IN ('UPI', 'Card', 'Net Banking', 'Cash on Delivery')),
  payment_detail TEXT,
  payment_status TEXT NOT NULL DEFAULT 'Paid' CHECK (payment_status IN ('Paid', 'COD Pending', 'Pending', 'Failed')),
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

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Buyers can view their own orders."
  ON public.orders FOR SELECT
  TO authenticated
  USING (auth.uid() = buyer_user_id);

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

CREATE POLICY "Order items viewable by order buyer or item artisan."
  ON public.order_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.orders WHERE orders.id = order_items.order_id AND orders.buyer_user_id = auth.uid())
    OR
    EXISTS (SELECT 1 FROM public.artisans WHERE artisans.id = order_items.artisan_id AND artisans.owner_user_id = auth.uid())
  );

-- Artisans can view orders containing their items
CREATE POLICY "Artisans can view orders containing their crafted items."
  ON public.orders FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.order_items
      JOIN public.artisans ON artisans.id = order_items.artisan_id
      WHERE order_items.order_id = orders.id AND artisans.owner_user_id = auth.uid()
    )
  );

CREATE POLICY "Artisans can update order progress and notes."
  ON public.orders FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.order_items
      JOIN public.artisans ON artisans.id = order_items.artisan_id
      WHERE order_items.order_id = orders.id AND artisans.owner_user_id = auth.uid()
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

CREATE POLICY "Buyers can view their own custom requests."
  ON public.custom_order_requests FOR SELECT
  TO authenticated
  USING (auth.uid() = buyer_user_id);

CREATE POLICY "Artisans can view custom requests sent to their workshop."
  ON public.custom_order_requests FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.artisans
    WHERE artisans.id = custom_order_requests.artisan_id AND artisans.owner_user_id = auth.uid()
  ));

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

CREATE POLICY "Reviews are viewable by everyone."
  ON public.reviews FOR SELECT
  USING (true);

CREATE POLICY "Buyers can submit reviews."
  ON public.reviews FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = buyer_user_id);

-- ==============================================================================
-- 9. Profile Trigger (Creates profiles row on auth.users sign-up)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role, has_seller_access)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'role', 'buyer'),
    (COALESCE(NEW.raw_user_meta_data->>'role', 'buyer') = 'artisan')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
