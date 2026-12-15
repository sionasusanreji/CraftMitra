-- ==============================================================================
-- CraftMitra — Stage 2A: Additive Multilingual Content Translations Migration
-- DO NOT EXECUTE AUTOMATICALLY — Present for review before running in Supabase.
-- ==============================================================================
-- Preserves all canonical marketplace records (artisans, products, orders,
-- order_items, custom_order_requests, saved_custom_designs, reviews) and existing
-- column-protection triggers/RLS policies untouched.
--
-- Primary key compatibility verified against supabase/schema.sql:
--   public.artisans.id               -> TEXT
--   public.products.id               -> TEXT
--   public.orders.id                 -> TEXT
--   public.order_items.id            -> BIGSERIAL (compared via id::text)
--   public.custom_order_requests.id  -> TEXT
--   public.saved_custom_designs.id   -> TEXT
--   public.reviews.id                -> BIGSERIAL (compared via id::text)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.content_translations (
  id BIGSERIAL PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (
    entity_type IN (
      'artisan',
      'product',
      'order',
      'order_item',
      'custom_request',
      'saved_design',
      'review'
    )
  ),
  entity_id TEXT NOT NULL CHECK (char_length(pg_catalog.btrim(entity_id)) BETWEEN 1 AND 128),
  field_name TEXT NOT NULL CHECK (char_length(pg_catalog.btrim(field_name)) BETWEEN 1 AND 80),
  source_lang TEXT NOT NULL CHECK (
    source_lang IN ('en', 'hi', 'kn', 'ml', 'ta', 'te', 'bn', 'unknown')
  ),
  source_hash TEXT NOT NULL CHECK (source_hash ~ '^[0-9a-f]{64}$'),
  target_lang TEXT NOT NULL CHECK (
    target_lang IN ('en', 'hi', 'kn', 'ml', 'ta', 'te', 'bn')
  ),
  translated_text TEXT NOT NULL,
  is_transliterated BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'ready' CHECK (
    status IN ('pending', 'ready', 'failed', 'stale')
  ),
  model_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_content_translations_entry UNIQUE (entity_type, entity_id, field_name, target_lang)
);

CREATE INDEX IF NOT EXISTS idx_content_translations_entity_lookup
  ON public.content_translations (entity_type, target_lang, entity_id);

CREATE INDEX IF NOT EXISTS idx_content_translations_hash_check
  ON public.content_translations (entity_type, entity_id, field_name, source_hash);

CREATE OR REPLACE FUNCTION public.set_content_translations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = pg_catalog.now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';

REVOKE ALL ON FUNCTION public.set_content_translations_updated_at() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_content_translations_updated_at() TO service_role;

DROP TRIGGER IF EXISTS trg_content_translations_updated_at ON public.content_translations;
CREATE TRIGGER trg_content_translations_updated_at
  BEFORE UPDATE ON public.content_translations
  FOR EACH ROW EXECUTE FUNCTION public.set_content_translations_updated_at();

ALTER TABLE public.content_translations ENABLE ROW LEVEL SECURITY;

-- Zero client INSERT/UPDATE/DELETE privileges: browser clients cannot poison
-- shared translations or inject unvalidated text. Writes run server-side only.
REVOKE ALL ON TABLE public.content_translations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.content_translations TO anon, authenticated;
GRANT ALL ON TABLE public.content_translations TO service_role;

REVOKE ALL ON SEQUENCE public.content_translations_id_seq FROM PUBLIC, anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.content_translations_id_seq TO service_role;

-- 1. Public catalog translations (artisans, active products, public reviews)
DROP POLICY IF EXISTS "Public catalog translations are viewable by everyone." ON public.content_translations;
CREATE POLICY "Public catalog translations are viewable by everyone."
  ON public.content_translations FOR SELECT
  USING (
    (
      entity_type = 'artisan'
      AND EXISTS (
        SELECT 1 FROM public.artisans a
        WHERE a.id = content_translations.entity_id
      )
    )
    OR (
      entity_type = 'product'
      AND EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = content_translations.entity_id
          AND p.is_active = true
      )
    )
    OR (
      entity_type = 'review'
      AND EXISTS (
        SELECT 1 FROM public.reviews r
        WHERE r.id::text = content_translations.entity_id
          AND (
            r.product_id IS NULL
            OR EXISTS (
              SELECT 1 FROM public.products p
              WHERE p.id = r.product_id
                AND (
                  p.is_active = true
                  OR EXISTS (
                    SELECT 1 FROM public.artisans a
                    WHERE a.id = p.artisan_id
                      AND a.owner_user_id = auth.uid()
                  )
                )
            )
          )
      )
    )
  );

-- 2. Inactive/draft product translations visible only to the owning artisan
DROP POLICY IF EXISTS "Artisan owners can view translations for their own products." ON public.content_translations;
CREATE POLICY "Artisan owners can view translations for their own products."
  ON public.content_translations FOR SELECT
  TO authenticated
  USING (
    entity_type = 'product'
    AND EXISTS (
      SELECT 1
      FROM public.products p
      JOIN public.artisans a ON a.id = p.artisan_id
      WHERE p.id = content_translations.entity_id
        AND a.owner_user_id = auth.uid()
    )
  );

-- 3. Private order translations (buyer or involved artisan via existing SECURITY DEFINER helper)
DROP POLICY IF EXISTS "Private order translations viewable by buyer or involved artisan." ON public.content_translations;
CREATE POLICY "Private order translations viewable by buyer or involved artisan."
  ON public.content_translations FOR SELECT
  TO authenticated
  USING (
    entity_type = 'order'
    AND (
      EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.id = content_translations.entity_id
          AND o.buyer_user_id = auth.uid()
      )
      OR public.is_order_artisan(content_translations.entity_id, auth.uid())
    )
  );

-- 4. Private order item translations (e.g., custom item titles/notes)
DROP POLICY IF EXISTS "Private order item translations viewable by buyer or item artisan." ON public.content_translations;
CREATE POLICY "Private order item translations viewable by buyer or item artisan."
  ON public.content_translations FOR SELECT
  TO authenticated
  USING (
    entity_type = 'order_item'
    AND EXISTS (
      SELECT 1
      FROM public.order_items oi
      WHERE oi.id::text = content_translations.entity_id
        AND (
          EXISTS (
            SELECT 1 FROM public.orders o
            WHERE o.id = oi.order_id
              AND o.buyer_user_id = auth.uid()
          )
          OR EXISTS (
            SELECT 1 FROM public.artisans a
            WHERE a.id = oi.artisan_id
              AND a.owner_user_id = auth.uid()
          )
        )
    )
  );

-- 5. Private custom request translations (buyer prompt, custom notes, design blueprint)
DROP POLICY IF EXISTS "Private custom request translations viewable by buyer or assigned artisan." ON public.content_translations;
CREATE POLICY "Private custom request translations viewable by buyer or assigned artisan."
  ON public.content_translations FOR SELECT
  TO authenticated
  USING (
    entity_type = 'custom_request'
    AND EXISTS (
      SELECT 1
      FROM public.custom_order_requests r
      WHERE r.id = content_translations.entity_id
        AND (
          r.buyer_user_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.artisans a
            WHERE a.id = r.artisan_id
              AND a.owner_user_id = auth.uid()
          )
        )
    )
  );

-- 6. Private saved custom design translations
DROP POLICY IF EXISTS "Saved design translations viewable only by owner." ON public.content_translations;
CREATE POLICY "Saved design translations viewable only by owner."
  ON public.content_translations FOR SELECT
  TO authenticated
  USING (
    entity_type = 'saved_design'
    AND EXISTS (
      SELECT 1 FROM public.saved_custom_designs d
      WHERE d.id = content_translations.entity_id
        AND d.user_id = auth.uid()
    )
  );
