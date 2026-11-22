CraftMitra — Supabase & PostgreSQL Backend Handoff Specification
For Antigravity: This document reflects the exact state of the CraftMitra codebase as currently implemented (analyzed read-only; no files were modified). Use this specification to replace the flat-file Express JSON store (data/craftmitra-db.json), client-side localStorage persistence, and simulated auth/payment/AI logic with Supabase Auth, PostgreSQL (+ Row-Level Security), Supabase Storage, and Supabase Edge Functions / server routes.
1. Tech Stack & File Map
Core Stack
LayerCurrent ImplementationNotes for Backend MigrationFramework & BuildReact  + TypeScript  + Vite  (@vitejs/plugin-react: ^6.1.1)SPA entry via index.html → src/main.tsx → src/App.tsx.RouterNone (State-based routing)src/App.tsx switches views via activePage: ActivePage state + scrollMemoryRef + scrollIntoView section anchors (#marketplace, #local-discovery, #meet-makers, #trash-to-art).State ManagementReact Hooks + LocalStorage + FetchuseState / useEffect / useMemo / useRef centralized in src/App.tsx. Global catalog/orders fetched from Express; user-scoped cart, wishlist, saved 3D designs, and delivery drafts stored in window.localStorage.Styling & UITailwind CSS v4 (@tailwindcss/vite: ^4.3.3), lucide-react: ^0.546.0, motion: ^12.23.24@import "tailwindcss"; in src/index.css with custom @theme tokens (#F7F2E8 Ivory, #E9DDC8 Sand, #A3A17A Olive, #8B5E3C Terracotta, #3E342B Charcoal) and Google Fonts (Fraunces, Plus Jakarta Sans, JetBrains Mono).3D ConfiguratorThree.js  (@types/three)Procedural meshes & canvas motif textures rendered client-side in src/components/Craft3DViewer.tsx.Current Prototype BackendExpress  (server.ts, run via tsx server.ts on port 3000)Persists state to flat JSON file data/craftmitra-db.json (bootstrapped from src/data/seedData.ts). Integrates @google/genai: ^3.6.1 (gemini-4-hydrogen) using process.env.GEMINI_API_KEY.
Project File Tree & Where Mock / Hardcoded Data Lives
Text
/
├── index.html                          # HTML root (fonts, title, meta)
├── metadata.json                       # Permissions (geolocation) & Gemini server capability flag
├── package.json                        # Scripts: dev ("tsx server.ts"), start ("node server.ts"), build, lint
├── server.ts                           # Prototype Express API + JSON file DB + Gemini proxy
├── vite.config.ts                      # Vite + Tailwind v4 + src/assets bundle copy hook
├── .env.example                        # Env var template (GEMINI_API_KEY)
├── data/
│   └── craftmitra-db.json              # Runtime JSON persistence (seeded from src/data/seedData.ts)
└── src/
    ├── main.tsx                        # React root mount
    ├── index.css                       # Tailwind v4 theme variables & font classes
    ├── App.tsx                         # Main shell, navbar, state router, home sections, auth/cart/wishlist/design orchestration
    ├── types/
    │   └── craftmitra.ts               # Canonical TypeScript interfaces & union types
    ├── data/
    │   └── seedData.ts                 # MOCK/SEED DATA: SEED_ARTISANS (7), SEED_PRODUCTS (10), SEED_ORDERS (2), SEED_CUSTOM_REQUESTS (1), INDIAN_CITY_COORDS (9)
    ├── utils/
    │   ├── geolocation.ts              # Haversine distance, browser GPS request, hardcoded ARTISAN_CITY_OPTIONS, SYNTHETIC getArtisanRating()
    │   ├── naturalCraftSearch.ts       # Client-side NLP search parser, synonym/category/price scorer, fallback 3D seed builder
    │   ├── craftConceptParser.ts       # Deterministic keyword→3DConfig/price/timeline/artisan matcher (used for live AI customizer simulation)
    │   └── designConfigKey.ts          # Deterministic JSON fingerprint for toggling SavedCustomDesign entries
    └── components/
        ├── AuthModal.tsx               # Primary login/register modal + 1-click demo buyer/artisan buttons (client-only mock auth)
        ├── LoginRegisterView.tsx       # Standalone auth page route (supports upgradeToArtisan UI, currently lacks password input)
        ├── CartCheckoutDrawer.tsx      # Slide-over shopping bag, compulsory delivery validation, 4 payment method forms, receipt step
        ├── OrderTrackingDrawer.tsx     # Slide-over 4-stage order tracker + custom request list (currently shows global orders)
        ├── SavedDesignsDrawer.tsx      # Slide-over 2-tab drawer: Wishlisted Crafts + Saved 3D Designs
        ├── CatalogView.tsx             # Full "All Handicrafts" browse/filter/sort/search page with pagination
        ├── ProductDetailView.tsx       # Product detail, Craft DNA breakdown, price transparency split, 3D viewer, simulated AI customizer & commission form
        ├── CustomStudioScratchView.tsx # 4-step 3D AI Custom Studio (5 templates, Three.js PBR controls, simulated AI presets, Production Brief sync, artisan matcher, commission form)
        ├── Craft3DViewer.tsx           # Three.js interactive 3D mesh & CanvasTexture motif renderer
        ├── CraftArtwork.tsx            # Inline SVG placeholder plates mapped by artworkKey/portraitKey (fallback when imageDataUrl is absent)
        ├── MeetTheMakerSpotlight.tsx   # Home page artisan carousel spotlight
        ├── LocalCraftMap.tsx           # "What's Around Me?" container (city selector, GPS trigger, radius filter 300/800/All, sorted studios list)
        ├── LocalMapCanvas.tsx          # Custom India SVG coordinate map placeholder (swappable for Leaflet/Mapbox/Google Maps)
        ├── ArtisanDirectoryView.tsx    # Full "Meet the Artisans" directory (search, city filter, craft type, sort by Nearest/Rating/Name)
        ├── ArtisanProfileView.tsx      # Public artisan storefront page & workshop product grid
        ├── ArtisanDashboardView.tsx    # Private seller portal (metrics, Add New Craft form, Order manager, Custom Request queue, Price/Stock quick-edit)
        ├── ArtisanProfileModal.tsx     # [LEGACY / UNUSED] Replaced by ArtisanProfileView.tsx
        ├── ProductDetailModal.tsx      # [LEGACY / UNUSED] Replaced by ProductDetailView.tsx
        ├── CustomStudioSection.tsx     # [LEGACY / UNUSED] Only imported by unused ProductDetailModal.tsx
        └── OrdersTrackingView.tsx      # [LEGACY / UNUSED] Replaced by OrderTrackingDrawer.tsx
2. Pages & User Flows
Routing Model
All pages are rendered conditionally in src/App.tsx via activePage, supplemented by slide-over drawers and modals. Note: there is currently no .
Screen / Drawer / ModalTrigger / Route (activePage or State)Allowed RolesKey Actions & FlowsNavbar & Global ChromePersistent (src/App.tsx)All (guest, buyer, artisan)• Smart AI Search: Text input + camera photo upload (searchImage), quick-clear, submits & scrolls to #marketplace.
• Section Links: Smooth-scroll to Explore (#marketplace), Around Me (#local-discovery), Artisans (#meet-makers), Trash into Art (#trash-to-art).
• Track Orders: Opens OrderTrackingDrawer.
• Cart (: Opens CartCheckoutDrawer.
• Auth / Profile Pill: Login / Register opens AuthModal. Buyer pill (AK • Ananya) opens My Orders, Saved & Wishlist, Logout. Artisan pill (RK • Artisan Studio) opens Artisan Dashboard, My Storefront, Saved & Wishlist, Logout.
1. • Bottom-Right Demo Badge: Instant toggle between Buyer (usr-demo-buyer) and Artisan (usr-demo-artisan).Home MarketplaceactivePage === 'home'guest, buyer, artisan
Hero: CTAs to scroll to #marketplace or open custom-studio.
2. Explore Crafts (: Quick-search chips, 7 filter tabs (All, Pottery, Paintings, Wood & Brass, Textiles, Trash into Art, Customizable), Sort (Featured, Price: Low/High), up to 6 curated cards with Wishlist heart toggle, clickable Artist · City (View Storefront →), Add to Cart (disabled with Your Listing badge if artisan owns it), zero-match fallback CTA (Customize in 3D Studio →).
3. Meet the Maker (: Carousel + View All Artisans.
4. What's Around Me? (: Interactive SVG map + city dropdown + Use GPS button + radius filter (All, 800 km, 300 km).
5. Trash into Art (: Circular craft grid highlighting wasteDivertedKg, Wishlist heart, storefront link, Craft DNA link, Add to Cart.All Crafts CatalogactivePage === 'catalog'guest, buyer, artisanFull inventory with category chips, Upcycled Only & Customizable Only checkboxes, natural-language search, sort (featured, price-asc, price-desc, artisan-share, title-asc), load-more pagination (PAGE_SIZE = 6), Wishlist heart, Add to Cart.Product Detail & CustomizeractivePage === 'product-detail'guest, buyer, artisanToggle Photo vs 3D view; inspect Craft DNA (materials, techniques, labor hours, sustainability note, mass-produced comparison table) and Price Transparency split (86–91% artisan share); add optional note & Add to Cart; open AI Customizer Drawer (prompt + reference image upload + 3D material/motif/color/height/width controls, Save Design, and Commission & Pay Now / Request Artisan Quote form gated by auth).3D AI Custom StudioactivePage === 'custom-studio'guest, buyer, artisanStep 1: Choose 1 of 5 templates (vase, lamp, textile, sculpture, tote).
Step 2: Adjust primary/accent colors (12 swatches + <input type="color">), 5 PBR surface finishes, 10 CanvasTexture motifs, pattern density slider, Small/Medium/Large sizes, plus bidirectional editable Production Brief (Sync Brief to 3D).
Step 3: AI presets / prompt auto-styler.
Step 4: Save Design (deterministic configKey toggle, auth-gated) or Match with an Artisan (distance + specialty pairing, GPS prompt, manual artisan switcher, dynamic quote, and auth-gated Request Custom Quote / Commission & Pay Now).Artisan DirectoryactivePage === 'all-artisans'guest, buyer, artisanSearch artisans by name/workshop/city/tradition; filter by City dropdown and Craft Type; sort by Nearest First (Haversine from userLocation), Rating, or Name; click card to open artisan-profile.Artisan Public StorefrontactivePage === 'artisan-profile'guest, buyer, artisanWorkshop bio, craft tradition, experience years, visiting hours, gallery type, upcycling badge, and filtered grid of that artisan's products (Add to Cart with own-listing guard).Artisan Seller DashboardactivePage === 'artisan-dashboard'artisan (gated if !hasSellerAccess)• 3 KPI Cards: Total Earnings (88% of item totals), Active Orders, Custom Requests.
• Add New Craft Form: Title, category, price, stock, dimensions, labor hours, Craft DNA fields, photo upload (base64) or fallback SVG plate, 3D shape/material/motif, flags.
• Order & Fulfillment Manager: 1-click progression buttons (Accept Order→Paid, Mark Crafting→Crafting, Quality Check, Ready to Ship→Out for Delivery) + custom artisanNote.
• Custom Design Requests Queue: Status toggles (Accepted, In Crafting, Completed).
• Your Listed Crafts Strip: Inline quick-edit of priceINR and stock.Auth Modal / Standalone LoginauthModalOpen (AuthModal) or activePage === 'login' (LoginRegisterView)guest (or buyer upgrading on login view)Login / Register tabs, role toggle (Buyer vs Artisan with Studio Name + Craft Specialty), and 1-click Demo Buyer / Demo Artisan buttons. Completing auth resumes pendingAuthActionRef (wishlist toggle, save design, checkout, submit custom brief, or open dashboard).Cart & Checkout DrawercartOpen (CartCheckoutDrawer)guest (Bag only), buyer/artisan (Checkout)Bag: Update qty, remove items, view subtotal/shipping (>= ₹2500 free else ₹180) & 88% artisan payout; Proceed to Checkout gates on currentUser.
Checkout: Compulsory Full Name, +91 10-digit mobile, Delivery Address, City, 6-digit PIN; conditional validation per method (UPI ID with @, Card 16 digits + MM/YY + 3-digit CVV, Net Banking bank dropdown, Cash on Delivery no extra fields).
Receipt: Displays order ID, tracking code, masked paymentDetail, CTA to Track Live Fulfillment Status.Order Tracking DrawertrackingOpen (OrderTrackingDrawer)Currently all users (needs scoping!)Displays orders with 4-stage visual progress bar (Order Placed → Artisan Crafting → Quality Check → Out for Delivery), artisan notes, tracking ID, address, and Custom AI Design Requests summary cards.Saved & Wishlist DrawersavedDesignsOpen (SavedDesignsDrawer)Logged-in buyer / artisanTab 1 (: View saved products, Move to Cart (with own-listing guard & wishlist removal), remove item.
Tab 2 (: View 3D snapshots, color chips, brief, estimated price, delete, or Load in 3D Studio.
3. Data Models & Mock Data Shapes
Core Persisted Entities (src/types/craftmitra.ts & src/data/seedData.ts)
1. 
Artisan (Seeded: 7 workshops in SEED_ARTISANS)
FieldTypeSample / Constraintsidstring'art-jaipur-pottery' (Generated: `art-${Date.now().toString(36)}`)namestring'Raghavendra Kumawat'workshopNamestring'Neelam Blue Pottery Karkhana'craftTraditionstring'Jaipur Quartz Blue Pottery'city / statestring'Jaipur' / 'Rajasthan'lat / lngnumber26.9124 / 75.7873yearsExperiencenumber28biostringMulti-sentence studio narrativegalleryType'Rural Workshop' | 'Artisan Collective' | 'Heritage Gallery''Rural Workshop'visitingHoursstring'Tue–Sun · 10:00 AM – 6:00 PM'specialtiesCraftCategory[]['Pottery', 'Gifts'] (CraftCategory: 'Pottery' | 'Paintings & Drawings' | 'Wood & Brass' | 'Textiles' | 'Gifts' | 'Trash into Art')portraitKeystring'artisan-potter' (SVG key in CraftArtwork.tsx; should add portraitUrl?: string)upcyclesWastebooleanfalseverifiedDirectbooleantrue
2. Product (Seeded: 10 crafts in SEED_PRODUCTS)
Nested value objects: CraftDNA and ThreeDConfig.
FieldTypeSample / Constraintsidstring'prod-jaipur-urn' (Generated: `prod-${Date.now().toString(36)}`)title / subtitlestring'Mehrab Cobalt Floral Urn' / 'Hand-painted quartz-dough ceramic vessel'categoryCraftCategory'Pottery'priceINRnumber3450artisanIdstringFK →  ('art-jaipur-pottery')stocknumber9 (0 displays 'Made to order')customizablebooleantrueisTrashToArtbooleanfalsedimensions / weightGramsstring / number'26 cm H × 16 cm Ø' / 1180artworkKeystring'blue-pottery-urn'imageDataUrlstring | undefinedOptional base64 Data URL uploaded from ArtisanDashboardViewdescriptionstringProduct detailsleadTimeDaysnumber6craftDnaCraftDNA{ materials: string[], techniques: string[], origin: string, laborHours: number, artisanSharePercent: number (86–91), sustainabilityNote: string, wasteDivertedKg?: number, massProducedContrast: Array<{ craftMitra: string, massProduced: string }> }threeDConfigThreeDConfig{ shape: ThreeDShape ('vase'|'lamp'|'bowl'|'sculpture'|'plate'|'tote'|'organizer'|'canvas'|'textile'|'concept'), materialType: ThreeDMaterial ('ceramic'|'brass'|'wood'|'recycled_glass'|'terracotta'), patternMotif: ThreeDMotif (14 values), primaryHex, secondaryHex, accentHex, heightScale, widthScale, finishRoughness, finishMetalness?, patternDensity?, surfaceFinish?, lampGlowEnabled? }
3. Order & OrderItem (Seeded: 2 orders in SEED_ORDERS)
FieldTypeSample / Constraintsidstring'CM-2026-4812' (Generated: `CM-2026-${rand4}`)createdAtstring (ISO-8601)'2026-11-12T10:15:00.000Z'buyerName / buyerEmail / buyerPhonestring'Ananya Deshmukh' / 'ananya.d@example.in' / '+91 98204 51129'shippingAddress / city / pincodestring'402 Gulmohar Residency...' / 'Pune' / '411001'paymentMethod'UPI' | 'Card' | 'Net Banking' | 'NetBanking' | 'Cash on Delivery''UPI' (Note duplicate 'Net Banking' vs 'NetBanking' naming!)paymentDetailstring | undefinedMasked display string e.g. 'UPI: an***@upi', 'Card: •••• 3456', 'Bank: HDFC Bank'paymentStatus'Paid' | 'COD Pending''Paid'statusOrderStatus'Placed' | 'Paid' | 'Crafting' | 'Quality Check' | 'Shipped' | 'Out for Delivery' | 'Delivered'itemsOrderItem[][{ productId, title, priceINR, quantity, artisanId, customNote?, threeDConfig? }]subtotalINR / shippingINR / totalINRnumber3450 / 0 / 3450 (shippingINR = subtotal >= 2500 ? 0 : 180)trackingCode / artisanNote / estimatedDeliverystring'IND-CRAFT-88412' / 'Mineral cobalt brushwork...' / '2026-11-24'isCustomOrderboolean | undefinedtrue when created from custom request
4. CustomOrderRequest (Seeded: 1 request in SEED_CUSTOM_REQUESTS)
FieldTypeSample / Constraintsidstring'REQ-2026-309'createdAtstring (ISO-8601)'2026-11-15T09:20:00.000Z'buyerName / buyerEmailstring'Rohan Kulkarni' / 'rohan.k@example.in'artisanIdstringFK → title / categorystring / CraftCategory'Custom Brass Temple Bell Lamp' / 'Wood & Brass'prompt / customNotes / dimensionsTextstringCustom brief text & '28 cm H × 16 cm Ø'estimatedPriceINRnumber5400threeDConfigThreeDConfigFull 3D snapshotstatus'Requested' | 'Accepted' | 'In Crafting' | 'Completed''Accepted'linkedOrderIdstring | undefinedFK →  when submitted with createOrderNow: true
Client-Only & Missing Entities (Currently in React State / localStorage / Synthesized)
EntityCurrent LocationExact Fields & TypesUserSessionReact state (App.tsx), unpersisted{ id: string, name: string, emailOrPhone: string, hasBuyerAccess: boolean, hasSellerAccess: boolean, activeMode: 'buyer' | 'artisan', artisanId?: string }CartItemlocalStorage: craftmitra_cart_guest, craftmitra_cart_${scope}{ product: Product (full snapshot!), quantity: number, customNote?: string }WishlistlocalStorage: craftmitra_wishlist_${scope}string[] (array of Product.id)SavedCustomDesignlocalStorage: craftmitra_saved_designs_${scope}{ id: string, configKey: string, title: string, craftType: StudioCraftId, craftLabel: string, category: CraftCategory, primaryColor: string, accentColor: string, finish: SurfaceFinishType, finishLabel: string, motif: ThreeDMotif, motifLabel: string, patternDensity: number, size: StudioSizeId, customDimensions: string, productionBrief: string, estimatedPriceINR: number, lampGlowEnabled?: boolean, artisanId?: string, savedAt: string }Checkout Delivery DraftlocalStorage: craftmitra_checkout_delivery_${scope}{ buyerPhone: string (10 digits), shippingAddress: string, city: string, pincode: string (6 digits) }UserLocationReact state (App.tsx){ city: string, lat: number, lng: number, isGpsActive: boolean } + reference dictionary INDIAN_CITY_COORDS (9 cities)Reviews & RatingsDoes NOT existgetArtisanRating() in src/utils/geolocation.ts synthesizes fake ratings (4.6–5.0) purely from yearsExperience and verifiedDirect. There are no product or artisan review records anywhere.
Recommended PostgreSQL Schema & Entity Relationships
Text
auth.users (Supabase Auth)
  └── 1:1 ── profiles (id PK/FK, full_name, email, phone, default_address, default_city, default_pincode, role: 'buyer'|'artisan'|'admin', has_seller_access)
                ├── 1:0..1 ── artisans (id PK, owner_user_id FK, name, workshop_name, craft_tradition, city, state, lat, lng, years_experience, bio, gallery_type, visiting_hours, specialties[], portrait_key, portrait_url, upcycles_waste, verified_direct)
                │               ├── 1:N ── products (id PK, artisan_id FK, title, subtitle, category, price_inr, stock, customizable, is_trash_to_art, dimensions, weight_grams, artwork_key, image_url, description, lead_time_days, craft_dna jsonb, three_d_config jsonb)
                │               └── 1:N ── reviews (missing today; product_id FK, artisan_id FK, buyer_id FK, rating 1..5, comment)
                ├── 1:N ── cart_items (user_id FK, product_id FK, quantity, custom_note, UNIQUE(user_id, product_id))
                ├── 1:N ── wishlist_items (user_id FK, product_id FK, created_at, PK(user_id, product_id))
                ├── 1:N ── saved_custom_designs (id PK, user_id FK, artisan_id FK?, config_key, ...studio fields, UNIQUE(user_id, config_key))
                ├── 1:N ── orders (id PK, buyer_user_id FK, buyer_name, buyer_email, buyer_phone, shipping_address, city, pincode, payment_method, payment_detail, payment_status, status, subtotal_inr, shipping_inr, total_inr, tracking_code, artisan_note, estimated_delivery, is_custom_order)
                │               └── 1:N ── order_items (id PK, order_id FK, product_id FK?, artisan_id FK, title, price_inr, quantity, custom_note, three_d_config jsonb)
                └── 1:N ── custom_order_requests (id PK, buyer_user_id FK, artisan_id FK, linked_order_id FK?, buyer_name, buyer_email, title, category, prompt, custom_notes, dimensions_text, estimated_price_inr, three_d_config jsonb, status)
(Note: Keep 
4. Backend Operations Needed (CRUD & Auth)
A. Authentication & Role Management (Supabase Auth)
Replace AuthModal.tsx, LoginRegisterView.tsx, and transient currentUser state with real Supabase Auth:
1. Session Hydration: Subscribe to supabase.auth.onAuthStateChange on app mount so refreshing the page preserves the session, loads the user's profiles row + optional artisans row, and synchronizes cart/wishlist/saved designs.
2. Sign Up (: supabase.auth.signUp() with email & password + trigger creating profiles row (role = 'buyer', has_seller_access = false).
3. Sign Up (: supabase.auth.signUp() + database transaction / RPC creating profiles (has_seller_access = true) AND artisans workshop row (owner_user_id = auth.uid(), capturing real city, state, lat/lng, bio, craftTradition rather than hardcoding Jaipur!).
4. Upgrade Buyer → Artisan: Authenticated RPC / mutation for existing buyers (LoginRegisterView.tsx's upgradeToArtisan path) to create an artisans row and flip profiles.has_seller_access = true.
5. Login / Logout: signInWithPassword (or OTP/OAuth if desired) and signOut(). On logout, clear in-memory cart, wishlistItems, savedDesigns, orders, and customRequests, and redirect away from artisan-dashboard.
6. Guest-to-Auth Cart Merge: Retain craftmitra_cart_guest in localStorage for unauthenticated browsing; on login, upsert guest items into PostgreSQL cart_items (skipping items where product.artisan_id === userArtisanId via server/RLS check) and clear craftmitra_cart_guest.
B. CRUD & API Migration Matrix
DomainCurrent Endpoint / Client ActionTarget Supabase / Edge Function Implementation & Security RulesBootstrap / CatalogGET /api/state (currently dumps ALL orders & requests publicly!)Split into public vs authenticated queries:
- Public
 SELECT on artisans and products.
- Authenticated
 SELECT on orders, order_items, custom_order_requests filtered by RLS (buyer_user_id = auth.uid() OR artisan.owner_user_id = auth.uid()).ArtisansPOST /api/artisansProtected INSERT/UPDATE on artisans where owner_user_id = auth.uid(). Keep verified_direct = false by default until admin approval (instead of auto true).ProductsPOST /api/products, PATCH /api/products/:idProtected by RLS (artisan_id belongs to auth.uid()). Support full CRUD: allow editing title, subtitle, description, category, dimensions, craft_dna, image_url, plus soft-delete/archive (is_active) in addition to price_inr, stock, customizable.Cart, Wishlist, Saved Designs & Delivery DraftslocalStorage (craftmitra_*)Authenticated CRUD on cart_items, wishlist_items, saved_custom_designs (enforcing UNIQUE(user_id, config_key)), and profiles (default_phone, default_address, default_city, default_pincode). Enforce own-listing guard in SQL trigger/RLS (cart_items cannot reference product owned by user's artisan_id).Orders & StockPOST /api/orders, PATCH /api/orders/:idTransactional PostgreSQL RPC (:
- Recalculate
 subtotal_inr, shipping_inr, total_inr, and price_inr server-side from products (do not trust client prices!).
- Reject ordering own studio's products.

- Atomically check & decrement
 products.stock (stock >= qty) to prevent race-condition overselling.
• PATCH restricted by RLS so only the participating artisan (order_items.artisan_id) can update status, artisan_note, tracking_code.Custom Requests & CommissionsPOST /api/custom-requests, PATCH /api/custom-requests/:id• INSERT sets buyer_user_id = auth.uid(). If createOrderNow = true, atomically create linked orders + order_items row.
• PATCH restricted to owning artisan (status, estimated_price_inr). Also sync linked_order_id status if updated.
C. File / Image Uploads (Supabase Storage)
Currently ArtisanDashboardView.tsx embeds base64 data: strings up to 15mb inside JSON (imageDataUrl), and ProductDetailView.tsx / App.tsx read FileReader base64 strings for AI reference images.
- Create Supabase Storage buckets:
  1. craft-images (public read, artisan-owner authenticated write/delete) → store product photos and save public URL in products.image_url.
  2. artisan-portraits (public read, artisan-owner write) → store workshop/artisan portraits.
  3. custom-references (private, user-owner & assigned-artisan signed URLs) → persist reference inspiration images uploaded in ProductDetailView alongside custom_order_requests.
D. Server-Side External Integrations (Edge Functions / Backend Routes)
Keep GEMINI_API_KEY and payment secrets strictly server-side (never expose VITE_ keys):
1. AI Multimodal Search (POST /api/ai/search → Supabase Edge Function ai-search): Keep @google/genai (gemini-4-hydrogen) for image-based catalog matching; optionally extend to hybrid PGVector semantic search (pgvector embeddings on products).
2. AI Custom Design Director (POST /api/ai/custom-design → Edge Function ai-custom-design): Endpoint already exists in server.ts (lines 498–617) but is currently unused by the frontend—wire ProductDetailView and CustomStudioScratchView to call it (including uploaded refImage) with craftConceptParser.ts as offline fallback.
3. Payment Gateway & Webhooks: Integrate Razorpay / Cashfree / Stripe Checkout. Orders paid online must be created as status = 'Placed', paymentStatus = 'Pending' until a signed webhook (payment.captured) verifies the transaction and flips paymentStatus = 'Paid'.
5. Unfinished / Placeholder Areas (Critical Audit for Antigravity)
1. Security, Auth & Multi-Tenant Isolation Bugs
- No Session Persistence or Credential Check: currentUser exists only in React memory; refreshing loses login. AuthModal.tsx accepts any non-empty email/password without checking hashes, and artisan login matches by fuzzy substring (a.name.toLowerCase().includes(...)) falling back to artisans[0]!
- Global Data Exposure in : Everyone (even logged-out guests) receives all buyers' names, phone numbers, addresses, and orders (CM-2026-4812, CM-2026-4790) via GET /api/state. Antigravity must add buyer_user_id ownership and strict Supabase RLS.
- Cross-Artisan Privilege Escalation in : The header includes a workshop switcher <select> (selectedArtisanId, lines 246–260) allowing a logged-in artisan to select any workshop in artisans and edit their prices/stock, publish products under them, or change their order statuses. Lock dashboard mutations strictly to auth.uid()'s own workshop.
- Unauthenticated Write Endpoints: All POST/PATCH routes in server.ts lack Authorization: Bearer <jwt> checks.
- Dev Demo Switcher in Production: Bottom-right "Demo: Switch to Artisan View / Buyer View" button (App.tsx:2393–2404) grants instant artisan dashboard access without credentials; remove or gate behind import.meta.env.DEV.
2. Incomplete / Simulated Flows & UI Mismatches
- Simulated AI Customizer & Ignored Reference Image:
  - ProductDetailView.tsx (handleGeneratePreview, lines 233–271) uses setTimeout(..., 1200) + local keyword parser parseCraftConceptFromPrompt; the uploaded refImage state is displayed in UI but never sent to .
  - CustomStudioScratchView.tsx Step 3 (applyAiPresetOrPrompt / handleApplyAiPrompt, lines 1054–1155) uses a 350ms setTimeout + if/else keyword matching instead of Gemini.
- Unvalidated Payment/Delivery in Custom Commission Forms:
  - CartCheckoutDrawer.tsx has full +91 10-digit phone, 6-digit PIN, and conditional UPI/Card/Net Banking validation, but the custom commission forms in CustomStudioScratchView.tsx (lines 2048–2139) and ProductDetailView.tsx (lines 1162–1254) have optional/unvalidated phone, merged "City & PIN" free-text inputs (city.split(' ')), and zero UPI ID / Card / Bank input fields when commissionMode === 'pay_now'. They also hardcode shippingINR: 0 in server.ts (line 359) and drop paymentDetail.
-  Type & Value Inconsistency: craftmitra.ts defines both 'Net Banking' (used by CartCheckoutDrawer.tsx) and 'NetBanking' (used by CustomStudioScratchView.tsx and ProductDetailView.tsx). Normalize to a single canonical enum value in PostgreSQL.
- Dead : App.tsx maintains upgradeToArtisan state for LoginRegisterView.tsx, but setUpgradeToArtisan(true) is never called anywhere, and LoginRegisterView.tsx has no password field and assigns random lat/lng (23.5 + (Math.random() - 0.5) * 6) on signup. AuthModal.tsx also hardcodes Jaipur, Rajasthan (26.9124, 75.7873) and yearsExperience: 8 on new artisan registration.
- Incomplete Artisan Dashboard CRUD:
  - Cannot edit product title, description, category, dimensions, craftDna, imageDataUrl, or delete/archive listings.
  - Cannot edit estimatedPriceINR on Custom Requests in UI (even though PATCH /api/custom-requests/:id supports it), and updating a Custom Request to 'Completed' / 'In Crafting' does not sync its linkedOrderId order status.
  - Custom 3D Order Items Have Synthetic : server.ts:349 sets items[0].productId = requestId (REQ-2026-...), which does not exist in products—ensure order_items.product_id is nullable when designing PostgreSQL FKs!
3. Placeholder Systems & Missing Features
- No Real Payment Processing: Online orders in server.ts immediately default to paymentStatus: 'Paid' and status: 'Paid'/'Crafting' without gateway verification.
- No Reviews / Ratings System: getArtisanRating() in src/utils/geolocation.ts fakes ratings (4.6–5.0) mathematically from yearsExperience. Add a reviews table and UI on ProductDetailView / ArtisanProfileView.
- No Admin Role / Workshop Verification Workflow: POST /api/artisans blindly sets verifiedDirect: true. An admin moderation flow is needed to verify workshops and handle Trash into Art sustainability claims (wasteDivertedKg).
- Placeholder Map & SVG Art: LocalMapCanvas.tsx is a static equirectangular SVG of India (designed via LocalMapCanvasProps to be swapped for Leaflet/Mapbox/Google Maps). CraftArtwork.tsx renders procedural inline SVGs whenever imageDataUrl is missing.
- 4 Legacy / Unused Components Still in Repo: ArtisanProfileModal.tsx, ProductDetailModal.tsx, CustomStudioSection.tsx, and OrdersTrackingView.tsx are orphaned and can be safely archived/deleted during cleanup.
