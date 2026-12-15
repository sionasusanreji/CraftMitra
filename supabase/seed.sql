-- ==============================================================================
-- CraftMitra — Safe, Insert-Only Demo Catalogue Seed Script (Artisans & Products)
-- Source: src/data/seedData.ts (SEED_ARTISANS & SEED_PRODUCTS)
-- Target: public.artisans & public.products in supabase/schema.sql
--
-- DISCLAIMER (Demo / Illustrative Content):
--   All 7 artisan records (verified_direct = false) and 10 product records below
--   are fictional/illustrative sample catalogue entries for demonstration only.
--   Sustainability notes, labor hours, waste-diversion estimates, and payout
--   percentages in craft_dna are illustrative UI examples, not verified audits
--   or confirmed real-world partnerships.
--
-- IMPORTANT PREREQUISITE (Do not run as anon/authenticated):
--   1. Run this script in Supabase Dashboard -> SQL Editor (privileged postgres role).
--   2. public.artisans has owner_user_id UUID NOT NULL REFERENCES public.profiles(id)
--      AND public.artisans_owner_user_id_key UNIQUE (owner_user_id), and
--      public.profiles.id REFERENCES auth.users(id).
--   3. Before running, ensure all 7 dedicated demo-owner accounts exist in
--      Supabase Dashboard -> Authentication -> Users (and public.profiles):
--        - art-jaipur-pottery    -> seed-catalog@craftmitra.in (existing account)
--        - art-bastar-dhokra     -> seed-bastar@craftmitra.in
--        - art-kutch-ajrakh      -> seed-kutch@craftmitra.in
--        - art-channapatna-wood  -> seed-channapatna@craftmitra.in
--        - art-puri-pattachitra  -> seed-puri@craftmitra.in
--        - art-kochi-upcycle     -> seed-kochi@craftmitra.in
--        - art-madhubani-mithila -> seed-madhubani@craftmitra.in
--      Do NOT assign your buyer test account as an artisan owner, because
--      create_order_with_items() blocks purchasing from your own artisan studio.
--   4. Re-running this script is safe & insert-only: existing artisan and product
--      rows (including stock levels and artisan edits) are NOT overwritten.
-- ==============================================================================

DO $$
DECLARE
  v_owner_rec RECORD;
  v_matched_owner_ids UUID[];
  v_resolved_owner_id UUID;
  v_missing_emails TEXT[] := ARRAY[]::TEXT[];
  v_seen_owner_uuids UUID[] := ARRAY[]::UUID[];
  v_owner_ids JSONB := '{}'::JSONB;
  v_owner_user_id UUID;

  v_rec RECORD;
  v_artisan_id TEXT;
  v_candidate_ids TEXT[];
  v_artisan_ids JSONB := '{}'::JSONB;
BEGIN
  -- Respect RLS & column-protection triggers: never bypass via client roles.
  IF current_user IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION 'supabase/seed.sql must be run as a privileged SQL Editor role (postgres/service_role), not %', current_user;
  END IF;

  -- ----------------------------------------------------------------------------
  -- 0. Resolve & validate all 7 distinct artisan owner accounts before inserts.
  --    Does NOT create Auth users/profiles or modify profile roles/seller flags.
  -- ----------------------------------------------------------------------------
  FOR v_owner_rec IN
    SELECT *
    FROM (
      VALUES
        ('art-jaipur-pottery',    'seed-catalog@craftmitra.in'),
        ('art-bastar-dhokra',     'seed-bastar@craftmitra.in'),
        ('art-kutch-ajrakh',      'seed-kutch@craftmitra.in'),
        ('art-channapatna-wood',  'seed-channapatna@craftmitra.in'),
        ('art-puri-pattachitra',  'seed-puri@craftmitra.in'),
        ('art-kochi-upcycle',     'seed-kochi@craftmitra.in'),
        ('art-madhubani-mithila', 'seed-madhubani@craftmitra.in')
    ) AS om(seed_key, owner_email)
  LOOP
    SELECT pg_catalog.array_agg(p.id ORDER BY p.id) INTO v_matched_owner_ids
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE u.deleted_at IS NULL
      AND pg_catalog.lower(COALESCE(NULLIF(pg_catalog.btrim(p.email), ''), u.email)) = pg_catalog.lower(v_owner_rec.owner_email);

    IF COALESCE(pg_catalog.array_length(v_matched_owner_ids, 1), 0) = 0 THEN
      v_missing_emails := pg_catalog.array_append(v_missing_emails, v_owner_rec.owner_email);
    ELSIF pg_catalog.array_length(v_matched_owner_ids, 1) > 1 THEN
      RAISE EXCEPTION
        'Ambiguous owner lookup for % (%): found % matching auth.users/public.profiles rows. Clean up duplicate accounts before seeding.',
        v_owner_rec.seed_key,
        v_owner_rec.owner_email,
        pg_catalog.array_length(v_matched_owner_ids, 1);
    ELSE
      v_resolved_owner_id := v_matched_owner_ids[1];

      IF v_resolved_owner_id = ANY(v_seen_owner_uuids) THEN
        RAISE EXCEPTION
          'Duplicate owner UUID (%) resolved for artisan % (%). Each of the 7 artisans requires a distinct owner_user_id under artisans_owner_user_id_key.',
          v_resolved_owner_id,
          v_owner_rec.seed_key,
          v_owner_rec.owner_email;
      END IF;

      v_seen_owner_uuids := pg_catalog.array_append(v_seen_owner_uuids, v_resolved_owner_id);
      v_owner_ids := v_owner_ids || pg_catalog.jsonb_build_object(v_owner_rec.seed_key, v_resolved_owner_id::TEXT);
    END IF;
  END LOOP;

  IF COALESCE(pg_catalog.array_length(v_missing_emails, 1), 0) > 0 THEN
    RAISE EXCEPTION
      'Cannot seed public.artisans: % required demo-owner account(s) are missing from auth.users / public.profiles: [%]. Create the missing accounts in Supabase Dashboard -> Authentication -> Users and re-run supabase/seed.sql.',
      pg_catalog.array_length(v_missing_emails, 1),
      pg_catalog.array_to_string(v_missing_emails, ', ');
  END IF;

  IF COALESCE(pg_catalog.array_length(v_seen_owner_uuids, 1), 0) <> 7 THEN
    RAISE EXCEPTION 'Expected 7 distinct resolved artisan owner accounts, found %.', COALESCE(pg_catalog.array_length(v_seen_owner_uuids, 1), 0);
  END IF;

  -- ----------------------------------------------------------------------------
  -- 1. Seed SEED_ARTISANS (7 unverified demo studios) — insert-only if absent
  -- ----------------------------------------------------------------------------
  FOR v_rec IN
    SELECT *
    FROM (
      VALUES
        (
          'art-jaipur-pottery',
          'Raghavendra Kumawat',
          'Neelam Blue Pottery Karkhana',
          'Jaipur Quartz Blue Pottery',
          'Jaipur',
          'Rajasthan',
          26.912400::NUMERIC(9,6),
          75.787300::NUMERIC(9,6),
          28,
          'Illustrative Jaipur studio profile showcasing traditional low-fired quartz-and-glass vessel craft decorated with cobalt and turquoise-style mineral pigments.',
          'Rural Workshop',
          'Tue–Sun · 10:00 AM – 6:00 PM',
          ARRAY['Pottery', 'Gifts']::TEXT[],
          'artisan-potter',
          false,
          false
        ),
        (
          'art-bastar-dhokra',
          'Sukmati Baghel',
          'Kondagaon Dhokra Foundry',
          'Bastar Lost-Wax Brass Casting',
          'Kondagaon',
          'Chhattisgarh',
          19.591900::NUMERIC(9,6),
          81.663700::NUMERIC(9,6),
          22,
          'Illustrative Bastar collective profile demonstrating traditional cire-perdue lost-wax brass casting techniques using river clay cores, wax threads, and reclaimed bell metal.',
          'Artisan Collective',
          'Mon–Sat · 9:30 AM – 5:30 PM',
          ARRAY['Wood & Brass', 'Trash into Art']::TEXT[],
          'artisan-metalsmith',
          true,
          false
        ),
        (
          'art-kutch-ajrakh',
          'AbdulJabbar Khatri',
          'Ajrakhpur Natural Dye Studio',
          '16-Step Ajrakh Block Printing',
          'Bhuj',
          'Gujarat',
          23.242000::NUMERIC(9,6),
          69.666900::NUMERIC(9,6),
          31,
          'Illustrative Kutch dyeing studio profile highlighting multi-stage Ajrakh resist block printing with botanical indigo, madder, and hand-carved wooden blocks.',
          'Rural Workshop',
          'Mon–Sat · 10:00 AM – 6:30 PM',
          ARRAY['Textiles', 'Gifts']::TEXT[],
          'artisan-weaver',
          false,
          false
        ),
        (
          'art-channapatna-wood',
          'Meenakshi Gowda',
          'Cauvery Ivory-Wood Lathe Guild',
          'Channapatna Lacquerware',
          'Channapatna',
          'Karnataka',
          12.651800::NUMERIC(9,6),
          77.206600::NUMERIC(9,6),
          19,
          'Illustrative Channapatna woodworking profile showing hand-lathed Wrightia tinctoria wood turned and polished with traditional lac resin and botanical colorants.',
          'Artisan Collective',
          'Tue–Sun · 10:00 AM – 5:00 PM',
          ARRAY['Wood & Brass', 'Gifts']::TEXT[],
          'artisan-woodcarver',
          false,
          false
        ),
        (
          'art-puri-pattachitra',
          'Bhagaban Maharana',
          'Raghurajpur Chitrakar Studio',
          'Pattachitra Mineral Scroll Painting',
          'Puri',
          'Odisha',
          19.813500::NUMERIC(9,6),
          85.831200::NUMERIC(9,6),
          34,
          'Illustrative Odisha scroll-painting profile depicting hand-primed cotton and tussar canvases coated with tamarind-seed paste and traditional stone pigments.',
          'Heritage Gallery',
          'Daily · 9:00 AM – 7:00 PM',
          ARRAY['Paintings & Drawings', 'Gifts']::TEXT[],
          'artisan-painter',
          false,
          false
        ),
        (
          'art-kochi-upcycle',
          'Devika & Iqbal Collective',
          'Backwater Reclaim Atelier',
          'Upcycled Sea-Glass & Salvaged Copper Art',
          'Kochi',
          'Kerala',
          9.931200::NUMERIC(9,6),
          76.267300::NUMERIC(9,6),
          11,
          'Illustrative Kerala upcycling atelier profile showcasing sculptural luminaires and mosaic mirrors assembled from reclaimed glass bottles, copper wire, and driftwood.',
          'Heritage Gallery',
          'Wed–Sun · 11:00 AM – 7:30 PM',
          ARRAY['Trash into Art', 'Gifts', 'Wood & Brass']::TEXT[],
          'artisan-upcycler',
          true,
          false
        ),
        (
          'art-madhubani-mithila',
          'Sita Devi Jha',
          'Ranti Mithila Chitrakala Kendra',
          'Kachni & Bharni Madhubani Painting',
          'Madhubani',
          'Bihar',
          26.348300::NUMERIC(9,6),
          86.071200::NUMERIC(9,6),
          26,
          'Illustrative Mithila painting studio profile featuring fine-nibbed bamboo linework and botanical pigment washes on handmade cotton paper.',
          'Rural Workshop',
          'Mon–Sat · 9:30 AM – 5:30 PM',
          ARRAY['Paintings & Drawings', 'Gifts']::TEXT[],
          'artisan-madhubani',
          false,
          false
        )
    ) AS sa(
      seed_key, name, workshop_name, craft_tradition, city, state, lat, lng,
      years_experience, bio, gallery_type, visiting_hours, specialties,
      portrait_key, upcycles_waste, verified_direct
    )
  LOOP
    v_owner_user_id := (v_owner_ids ->> v_rec.seed_key)::UUID;
    IF v_owner_user_id IS NULL THEN
      RAISE EXCEPTION 'Missing resolved owner_user_id for artisan seed key %.', v_rec.seed_key;
    END IF;

    -- Insert-only check scoped strictly to this artisan's resolved v_owner_user_id:
    -- never reuse an artisan owned by an unrelated account or pick arbitrarily with LIMIT 1.
    SELECT pg_catalog.array_agg(a.id ORDER BY a.id) INTO v_candidate_ids
    FROM public.artisans a
    WHERE a.owner_user_id = v_owner_user_id
      AND (
        a.id = v_rec.seed_key
        OR (a.name = v_rec.name AND a.workshop_name = v_rec.workshop_name)
      );

    IF COALESCE(pg_catalog.array_length(v_candidate_ids, 1), 0) > 1 THEN
      RAISE EXCEPTION
        'Ambiguous artisan match for seed entry % (% / %) owned by %: found % matching rows (%). Resolve duplicate artisan records before re-running supabase/seed.sql.',
        v_rec.seed_key,
        v_rec.name,
        v_rec.workshop_name,
        v_owner_user_id,
        pg_catalog.array_length(v_candidate_ids, 1),
        pg_catalog.array_to_string(v_candidate_ids, ', ');
    ELSIF COALESCE(pg_catalog.array_length(v_candidate_ids, 1), 0) = 1 THEN
      v_artisan_id := v_candidate_ids[1];
    ELSE
      v_artisan_id := pg_catalog.gen_random_uuid()::TEXT;

      INSERT INTO public.artisans (
        id, owner_user_id, name, workshop_name, craft_tradition,
        city, state, lat, lng, years_experience, bio,
        gallery_type, visiting_hours, specialties, portrait_key,
        portrait_url, upcycles_waste, verified_direct
      ) VALUES (
        v_artisan_id,
        v_owner_user_id,
        v_rec.name,
        v_rec.workshop_name,
        v_rec.craft_tradition,
        v_rec.city,
        v_rec.state,
        v_rec.lat,
        v_rec.lng,
        v_rec.years_experience,
        v_rec.bio,
        v_rec.gallery_type,
        v_rec.visiting_hours,
        v_rec.specialties,
        v_rec.portrait_key,
        NULL,
        v_rec.upcycles_waste,
        false
      )
      ON CONFLICT (id) DO NOTHING;
    END IF;

    -- Guarantee the resolved/inserted artisan ID exists and is owned by v_owner_user_id
    IF NOT EXISTS (
      SELECT 1 FROM public.artisans a
      WHERE a.id = v_artisan_id
        AND a.owner_user_id = v_owner_user_id
    ) THEN
      RAISE EXCEPTION
        'Artisan record % (%) does not exist under seed owner %; aborting without linking products.',
        v_rec.seed_key,
        v_artisan_id,
        v_owner_user_id;
    END IF;

    v_artisan_ids := v_artisan_ids || pg_catalog.jsonb_build_object(v_rec.seed_key, v_artisan_id);
  END LOOP;

  -- ----------------------------------------------------------------------------
  -- 2. Seed SEED_PRODUCTS (10 demo items) — insert-only (ON CONFLICT DO NOTHING)
  --    Preserves existing stock, prices, and artisan edits on subsequent runs.
  -- ----------------------------------------------------------------------------
  INSERT INTO public.products (
    id, artisan_id, title, subtitle, category, price_inr, stock,
    customizable, is_trash_to_art, dimensions, weight_grams,
    artwork_key, image_url, description, lead_time_days,
    craft_dna, three_d_config, is_active
  )
  SELECT
    sp.id,
    v_artisan_ids ->> sp.artisan_seed_key,
    sp.title,
    sp.subtitle,
    sp.category,
    sp.price_inr,
    sp.stock,
    sp.customizable,
    sp.is_trash_to_art,
    sp.dimensions,
    sp.weight_grams,
    sp.artwork_key,
    NULL::TEXT,
    sp.description,
    sp.lead_time_days,
    sp.craft_dna,
    sp.three_d_config,
    true
  FROM (
    VALUES
      (
        'prod-jaipur-urn',
        'art-jaipur-pottery',
        'Mehrab Cobalt Floral Urn',
        'Hand-painted quartz-dough ceramic vessel (Demo)',
        'Pottery',
        3450.00::NUMERIC(10,2),
        9,
        true,
        false,
        '26 cm H × 16 cm Ø',
        1180,
        'blue-pottery-urn',
        'Illustrative demo listing inspired by Jaipur quartz-and-glass pottery decorated with cobalt and turquoise-style mineral motifs and low-temperature glaze firing.',
        6,
        '{
          "materials": ["Crushed Quartz Stone", "Recycled Glass Frit", "Cobalt & Copper Oxides", "Katira Tree Gum"],
          "techniques": ["Stone-Mould Slip Casting", "Freehand Squirrel-Hair Brushwork", "Low-Temperature Glaze Firing"],
          "origin": "Jaipur Craft Tradition (Illustrative Demo)",
          "laborHours": 14,
          "artisanSharePercent": 88,
          "sustainabilityNote": "Demo metadata: illustrates lead-free mineral glaze craft traditions (unverified sample data).",
          "massProducedContrast": [
            {"craftMitra": "Illustrative quartz-glass vessel with hand-painted brushwork", "massProduced": "Slip-cast factory porcelain with transfer decal prints"},
            {"craftMitra": "Illustrative demo payout target (88%); subject to verified onboarding", "massProduced": "Illustrative retail-margin comparison with multi-tier wholesale"}
          ]
        }'::JSONB,
        '{
          "shape": "vase",
          "materialType": "ceramic",
          "patternMotif": "floral",
          "primaryHex": "#F7F5EE",
          "secondaryHex": "#1E3A5F",
          "accentHex": "#2F8F9D",
          "heightScale": 1.15,
          "widthScale": 0.95,
          "finishRoughness": 0.16
        }'::JSONB
      ),
      (
        'prod-bastar-bull',
        'art-bastar-dhokra',
        'Nandi Coiled-Wire Brass Sculpture',
        'Lost-wax cast heirloom bell metal (Demo)',
        'Wood & Brass',
        4800.00::NUMERIC(10,2),
        5,
        true,
        true,
        '19 cm H × 21 cm L',
        1450,
        'dhokra-brass-bull',
        'Illustrative demo listing inspired by lost-wax coiled-wire casting over a clay core using reclaimed brass scrap.',
        9,
        '{
          "materials": ["Reclaimed Brass & Bell Metal Scrap", "Forest Beeswax", "River Clay Core", "Natural Tree Resin"],
          "techniques": ["Hand-Extruded Wax Wire Coiling", "Single-Use Clay Mould Breaking", "Hand-Burnished Antique Patina"],
          "origin": "Kondagaon Craft Tradition (Illustrative Demo)",
          "laborHours": 22,
          "artisanSharePercent": 90,
          "sustainabilityNote": "Demo metadata: illustrative reclaimed-brass casting example (~1.5 kg sample estimate; not independently audited).",
          "wasteDivertedKg": 1.5,
          "massProducedContrast": [
            {"craftMitra": "Illustrative single-use lost-wax mould technique", "massProduced": "Sand-cast or die-stamped factory copies"},
            {"craftMitra": "Illustrative sample estimate: ~1.5 kg reclaimed brass per demo piece", "massProduced": "Virgin smelted alloy with lacquer spray"}
          ]
        }'::JSONB,
        '{
          "shape": "sculpture",
          "materialType": "brass",
          "patternMotif": "tribal",
          "primaryHex": "#B68932",
          "secondaryHex": "#4E3818",
          "accentHex": "#E0B85B",
          "heightScale": 1.0,
          "widthScale": 1.05,
          "finishRoughness": 0.28
        }'::JSONB
      ),
      (
        'prod-kutch-ajrakh',
        'art-kutch-ajrakh',
        'Indigo Starlight Ajrakh Stole',
        'Double-sided hand-block printed organic cotton (Demo)',
        'Textiles',
        2650.00::NUMERIC(10,2),
        14,
        false,
        false,
        '215 cm × 75 cm',
        240,
        'ajrakh-textile-stole',
        'Illustrative demo listing inspired by double-sided multi-stage Ajrakh resist block printing and botanical indigo dyeing on cotton.',
        4,
        '{
          "materials": ["Unbleached Cotton", "Botanical Indigo", "Madder Root Crimson", "Carved Teakwood Blocks"],
          "techniques": ["16-Stage Resist Block Printing", "Traditional Scouring", "Sun-Cured Vat Dyeing"],
          "origin": "Ajrakhpur Craft Tradition (Illustrative Demo)",
          "laborHours": 18,
          "artisanSharePercent": 87,
          "sustainabilityNote": "Demo metadata: illustrates plant-dye traditions and studio water filtration concepts (not independently audited).",
          "massProducedContrast": [
            {"craftMitra": "Illustrative double-sided manual block registration", "massProduced": "Single-pass rotary screen print with synthetic pigment"},
            {"craftMitra": "Illustrative botanical indigo & madder dye profile", "massProduced": "Industrial binder-based print finish"}
          ]
        }'::JSONB,
        '{
          "shape": "textile",
          "materialType": "wood",
          "patternMotif": "geometric",
          "primaryHex": "#1D3557",
          "secondaryHex": "#9E3B2E",
          "accentHex": "#F4EFE6",
          "heightScale": 0.9,
          "widthScale": 1.15,
          "finishRoughness": 0.72
        }'::JSONB
      ),
      (
        'prod-channapatna-bowls',
        'art-channapatna-wood',
        'Saffron & Indigo Turned Bowl Trio',
        'Vegetable-lacquered ivory-wood vessels (Demo)',
        'Gifts',
        1850.00::NUMERIC(10,2),
        16,
        true,
        false,
        '18 cm / 14 cm / 10 cm Ø',
        680,
        'channapatna-bowls',
        'Illustrative demo listing inspired by hand-turned Wrightia tinctoria wood bowls friction-polished with natural lac and botanical colorants.',
        5,
        '{
          "materials": ["Wrightia Tinctoria Wood", "Natural Shellac Resin", "Turmeric & Indigo Pigments", "Screwpine Leaf Polish"],
          "techniques": ["Hand-Lathe Wood Turning", "Friction-Heat Lacquer Application", "Leaf Mirror Buffing"],
          "origin": "Channapatna Craft Tradition (Illustrative Demo)",
          "laborHours": 8,
          "artisanSharePercent": 86,
          "sustainabilityNote": "Demo metadata: illustrates pruned-branch woodturning and botanical lac finishes (not independently certified).",
          "massProducedContrast": [
            {"craftMitra": "Illustrative friction-bonded lac & botanical colorants", "massProduced": "Polyurethane spray paint over composite MDF"},
            {"craftMitra": "Illustrative regional softwood turning craft", "massProduced": "Mass-milled composite timberware"}
          ]
        }'::JSONB,
        '{
          "shape": "bowl",
          "materialType": "wood",
          "patternMotif": "wave",
          "primaryHex": "#C67D24",
          "secondaryHex": "#1E3A5F",
          "accentHex": "#EFE6D5",
          "heightScale": 0.85,
          "widthScale": 1.15,
          "finishRoughness": 0.22
        }'::JSONB
      ),
      (
        'prod-puri-pattachitra',
        'art-puri-pattachitra',
        'Kadamba Forest Tussar Scroll',
        'Natural mineral pigment Pattachitra painting (Demo)',
        'Paintings & Drawings',
        5600.00::NUMERIC(10,2),
        3,
        true,
        false,
        '60 cm × 42 cm (Unframed Scroll)',
        310,
        'pattachitra-scroll',
        'Illustrative demo listing inspired by hand-drawn Pattachitra mineral scrollwork on double-layered tussar cloth stiffened with tamarind-seed paste.',
        12,
        '{
          "materials": ["Handspun Tussar Cloth", "Tamarind Seed Gum", "Conch Shell White", "Stone & Lampblack Pigments"],
          "techniques": ["Multi-Layer Tamarind Canvas Priming", "Freehand Fine-Line Tipana Drawing", "Tree-Gum Varnish Seal"],
          "origin": "Raghurajpur Craft Tradition (Illustrative Demo)",
          "laborHours": 36,
          "artisanSharePercent": 91,
          "sustainabilityNote": "Demo metadata: illustrates hand-ground stone and mineral pigment traditions (not independently audited).",
          "massProducedContrast": [
            {"craftMitra": "Illustrative mineral pigment brushwork on primed tussar", "massProduced": "Inkjet giclée print on synthetic canvas"},
            {"craftMitra": "Illustrative multi-layer tamarind-chalk priming tradition", "massProduced": "Mass-printed decorative wall posters"}
          ]
        }'::JSONB,
        '{
          "shape": "canvas",
          "materialType": "terracotta",
          "patternMotif": "floral",
          "primaryHex": "#A63A2B",
          "secondaryHex": "#F3ECE0",
          "accentHex": "#233D4D",
          "heightScale": 1.0,
          "widthScale": 1.0,
          "finishRoughness": 0.55
        }'::JSONB
      ),
      (
        'prod-kochi-lamp',
        'art-kochi-upcycle',
        'Monsoon Sea-Glass & Copper Luminaire',
        'Reclaimed bottle glass & salvaged coil pendant (Demo)',
        'Trash into Art',
        3900.00::NUMERIC(10,2),
        7,
        true,
        true,
        '30 cm H × 22 cm Ø',
        1620,
        'trash-seaglass-lamp',
        'Illustrative demo listing inspired by kiln-slumped reclaimed coastal glass bottles, hand-hammered salvaged copper wire, and a weathered driftwood collar.',
        7,
        '{
          "materials": ["Reclaimed Coastal Glass Bottles", "Salvaged Copper Wire", "River Driftwood", "Natural Wax Seal"],
          "techniques": ["Cold-Scoring & Kiln Slumping", "Hand-Woven Copper Wire Cage", "Driftwood Lathe Turning"],
          "origin": "Kochi Upcycling Tradition (Illustrative Demo)",
          "laborHours": 16,
          "artisanSharePercent": 89,
          "sustainabilityNote": "Demo metadata: illustrative sample estimate (~3.4 kg reclaimed glass and copper; not independently verified).",
          "wasteDivertedKg": 3.4,
          "massProducedContrast": [
            {"craftMitra": "Illustrative sample estimate: ~3.4 kg reclaimed glass and copper", "massProduced": "Virgin acrylic diffuser with electroplated steel"},
            {"craftMitra": "Illustrative varied light refraction from reclaimed glass", "massProduced": "Uniform injection-molded plastic shade"}
          ]
        }'::JSONB,
        '{
          "shape": "lamp",
          "materialType": "recycled_glass",
          "patternMotif": "wave",
          "primaryHex": "#2F8F9D",
          "secondaryHex": "#B87333",
          "accentHex": "#E9C46A",
          "heightScale": 1.1,
          "widthScale": 1.0,
          "finishRoughness": 0.14
        }'::JSONB
      ),
      (
        'prod-bastar-upcycle-plate',
        'art-bastar-dhokra',
        'Reclaimed Copper & Terracotta Wall Medallion',
        'Salvaged wire inlay over hand-beaten terracotta (Demo)',
        'Trash into Art',
        2250.00::NUMERIC(10,2),
        11,
        true,
        true,
        '28 cm Ø × 3.5 cm D',
        920,
        'trash-copper-medallion',
        'Illustrative demo listing inspired by hand-pressed river clay medallions inlaid with salvaged copper electrical strands in traditional sunburst geometry.',
        5,
        '{
          "materials": ["Salvaged Copper Electrical Wire", "River Terracotta", "Rice-Husk Ash Slip", "Linseed Oil Rub"],
          "techniques": ["Wire-Twisting Sunburst Inlay", "Pit Firing", "Cold-Press Oil Burnishing"],
          "origin": "Kondagaon Craft Tradition (Illustrative Demo)",
          "laborHours": 11,
          "artisanSharePercent": 90,
          "sustainabilityNote": "Demo metadata: illustrative sample estimate (~0.9 kg reclaimed copper wire; not independently verified).",
          "wasteDivertedKg": 0.9,
          "massProducedContrast": [
            {"craftMitra": "Illustrative hand-twisted wire inlaid into fired clay", "massProduced": "Resin-cast faux-metal wall plaque"},
            {"craftMitra": "Illustrative unsealed terracotta and wire inlay concept", "massProduced": "Molded polyurethane foam wall decor"}
          ]
        }'::JSONB,
        '{
          "shape": "plate",
          "materialType": "terracotta",
          "patternMotif": "tribal",
          "primaryHex": "#A44A3F",
          "secondaryHex": "#C57B3A",
          "accentHex": "#2B2118",
          "heightScale": 1.0,
          "widthScale": 1.0,
          "finishRoughness": 0.45
        }'::JSONB
      ),
      (
        'prod-jaipur-gift-set',
        'art-jaipur-pottery',
        'Cobalt & Brass Tea Table Gift Duo',
        'Blue pottery pitcher with Channapatna coasters (Demo)',
        'Gifts',
        2950.00::NUMERIC(10,2),
        12,
        true,
        false,
        'Pitcher 20 cm H + 4 Coasters (9 cm Ø)',
        1100,
        'blue-pottery-gift',
        'Illustrative demo gift concept pairing a cobalt-style stoneware pitcher with four turned wood coasters in recycled cotton-rag paper packaging.',
        4,
        '{
          "materials": ["Quartz Ceramic Body", "Cobalt Mineral Pigment", "Seasoned Ivory Wood", "Recycled Cotton-Rag Gift Box"],
          "techniques": ["Slip-Cast Glazed Pitcher", "Hand-Lathed Lacquered Coasters", "Honeycomb Paper Wrap"],
          "origin": "Jaipur & Channapatna Craft Traditions (Demo Concept)",
          "laborHours": 10,
          "artisanSharePercent": 88,
          "sustainabilityNote": "Demo metadata: illustrative sample estimate (~0.4 kg reclaimed paper packaging; not independently verified).",
          "wasteDivertedKg": 0.4,
          "massProducedContrast": [
            {"craftMitra": "Illustrative demo gift concept showcasing two regional craft styles", "massProduced": "Factory gift hamper with foam inserts"},
            {"craftMitra": "Illustrative mineral glaze & botanical lac finish concept", "massProduced": "Synthetic melamine coating"}
          ]
        }'::JSONB,
        '{
          "shape": "vase",
          "materialType": "ceramic",
          "patternMotif": "geometric",
          "primaryHex": "#F5F2EB",
          "secondaryHex": "#1E3A5F",
          "accentHex": "#B68932",
          "heightScale": 0.95,
          "widthScale": 1.05,
          "finishRoughness": 0.18
        }'::JSONB
      ),
      (
        'prod-madhubani-kohbar',
        'art-madhubani-mithila',
        'Mithila Kohbar Lotus Madhubani Painting',
        'Natural turmeric & vermilion ink on handmade paper (Demo)',
        'Paintings & Drawings',
        4200.00::NUMERIC(10,2),
        4,
        true,
        false,
        '56 cm × 38 cm (Archival Sheet)',
        190,
        'madhubani-painting',
        'Illustrative demo listing inspired by bamboo-nib Mithila linework and botanical-style pigment washes depicting traditional lotus geometry and peacocks.',
        8,
        '{
          "materials": ["Handmade Cotton Rag Paper", "Botanical Dyes", "Bamboo Twig Pens", "Natural Gum Binder"],
          "techniques": ["Double-Line Kachni Hatching", "Traditional Pigment Grinding", "Border Geometric Framing"],
          "origin": "Madhubani Craft Tradition (Illustrative Demo)",
          "laborHours": 24,
          "artisanSharePercent": 90,
          "sustainabilityNote": "Demo metadata: illustrates plant-derived ink traditions on cotton rag paper (not independently audited).",
          "massProducedContrast": [
            {"craftMitra": "Illustrative freehand bamboo-nib Mithila brushwork", "massProduced": "Mass digital reproduction printed on glossy cardstock"},
            {"craftMitra": "Illustrative demo payout target (90%); subject to verified onboarding", "massProduced": "Unattributed mass-market poster prints"}
          ]
        }'::JSONB,
        '{
          "shape": "canvas",
          "materialType": "terracotta",
          "patternMotif": "floral",
          "primaryHex": "#FAF3E3",
          "secondaryHex": "#C85A32",
          "accentHex": "#B8860B",
          "heightScale": 1.0,
          "widthScale": 1.0,
          "finishRoughness": 0.62
        }'::JSONB
      ),
      (
        'prod-upcycled-katran-bag',
        'art-kutch-ajrakh',
        'Kutch Katran Upcycled Textile Tote Bag',
        'Hand-quilted Ajrakh & Kutchi cotton offcut carryall (Demo)',
        'Trash into Art',
        1650.00::NUMERIC(10,2),
        15,
        true,
        true,
        '38 cm H × 34 cm W × 12 cm Gusset',
        410,
        'upcycled-textile-bag',
        'Illustrative demo listing inspired by patchwork totes assembled from block-printed katran fabric offcuts with running kantha-style stitching.',
        4,
        '{
          "materials": ["Upcycled Textile Offcuts", "Reclaimed Denim Lining", "Unbleached Cotton Thread", "Recycled Brass Rivets"],
          "techniques": ["Katran Patchwork Assembly", "Hand Quilting", "Braided Strap Weaving"],
          "origin": "Kutch Craft Tradition (Illustrative Demo)",
          "laborHours": 7,
          "artisanSharePercent": 89,
          "sustainabilityNote": "Demo metadata: illustrative sample estimate (~0.7 kg reclaimed tailoring offcuts; not independently verified).",
          "wasteDivertedKg": 0.7,
          "massProducedContrast": [
            {"craftMitra": "Illustrative upcycled cotton offcuts quilted by hand", "massProduced": "Virgin polyester canvas with PVC backing"},
            {"craftMitra": "Illustrative varied patchwork layout concept", "massProduced": "Uniform synthetic factory assembly"}
          ]
        }'::JSONB,
        '{
          "shape": "tote",
          "materialType": "wood",
          "patternMotif": "geometric",
          "primaryHex": "#1D3557",
          "secondaryHex": "#C85A32",
          "accentHex": "#B8860B",
          "heightScale": 1.0,
          "widthScale": 1.1,
          "finishRoughness": 0.78
        }'::JSONB
      )
  ) AS sp(
    id, artisan_seed_key, title, subtitle, category, price_inr, stock,
    customizable, is_trash_to_art, dimensions, weight_grams, artwork_key,
    description, lead_time_days, craft_dna, three_d_config
  )
  ON CONFLICT (id) DO NOTHING;
END $$;
