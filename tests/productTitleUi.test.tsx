import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import type { Request, Response } from 'express';
import { JSDOM } from 'jsdom';
import type { Artisan, CartItem, Order, Product } from '../src/types/craftmitra.ts';
import type { TargetTranslationLanguage } from '../src/utils/translationUtils.ts';

// Install JSDOM globals BEFORE loading i18n/config or React components
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost:3000/',
});

function installDomGlobals() {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  (globalThis as any).HTMLElement = dom.window.HTMLElement;
  (globalThis as any).SVGElement = dom.window.SVGElement;
  (globalThis as any).Element = dom.window.Element;
  (globalThis as any).Node = dom.window.Node;
  (globalThis as any).Event = dom.window.Event;
  (globalThis as any).CustomEvent = dom.window.CustomEvent;
  (globalThis as any).KeyboardEvent = dom.window.KeyboardEvent;
  (globalThis as any).MouseEvent = dom.window.MouseEvent;
  (globalThis as any).getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
  (globalThis as any).requestAnimationFrame = (cb: FrameRequestCallback) =>
    setTimeout(() => cb(Date.now()), 0) as unknown as number;
  (globalThis as any).cancelAnimationFrame = (id: number) => clearTimeout(id);
  dom.window.scrollTo = () => {};
  if (!dom.window.matchMedia) {
    dom.window.matchMedia = () =>
      ({
        matches: false,
        media: '',
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList;
  }
  const navDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  if (!navDesc || navDesc.writable || navDesc.configurable) {
    Object.defineProperty(globalThis, 'navigator', {
      value: dom.window.navigator,
      configurable: true,
      writable: true,
    });
  }
}

installDomGlobals();

const [
  ReactMod,
  ReactDomClient,
  ReactI18nextMod,
  i18nConfigMod,
  aiTranslateHandlerMod,
  translationServiceMod,
  translationUtilsMod,
  catalogViewMod,
  productDetailViewMod,
  savedDesignsDrawerMod,
  cartCheckoutDrawerMod,
  orderTrackingDrawerMod,
  artisanProfileViewMod,
  productDetailModalMod,
  artisanProfileModalMod,
] = await Promise.all([
  import('react'),
  import('react-dom/client'),
  import('react-i18next'),
  import('../src/i18n/config.ts'),
  import('../server/aiTranslateHandler.ts'),
  import('../src/lib/contentTranslationService.ts'),
  import('../src/utils/translationUtils.ts'),
  import('../src/components/CatalogView.tsx'),
  import('../src/components/ProductDetailView.tsx'),
  import('../src/components/SavedDesignsDrawer.tsx'),
  import('../src/components/CartCheckoutDrawer.tsx'),
  import('../src/components/OrderTrackingDrawer.tsx'),
  import('../src/components/ArtisanProfileView.tsx'),
  import('../src/components/ProductDetailModal.tsx'),
  import('../src/components/ArtisanProfileModal.tsx'),
]);

const React = ReactMod.default;
const { act, useEffect, useMemo, useState } = ReactMod;
const { createRoot } = ReactDomClient;
const { I18nextProvider, useTranslation } = ReactI18nextMod;
const i18n = i18nConfigMod.default;
const { normalizeLanguageCode } = i18nConfigMod;
const { createTranslateContentHandler } = aiTranslateHandlerMod;
const {
  ensureCatalogTranslations,
  getLocalizedArtisan,
  getLocalizedProduct,
  resetTranslationServiceStateForTesting,
} = translationServiceMod;
const { SUPPORTED_TARGET_LANGUAGES } = translationUtilsMod;
const { CatalogView } = catalogViewMod;
const { ProductDetailView } = productDetailViewMod;
const { SavedDesignsDrawer } = savedDesignsDrawerMod;
const { CartCheckoutDrawer } = cartCheckoutDrawerMod;
const { OrderTrackingDrawer } = orderTrackingDrawerMod;
const { ArtisanProfileView } = artisanProfileViewMod;
const { ProductDetailModal } = productDetailModalMod;
const { ArtisanProfileModal } = artisanProfileModalMod;

function makeProdMx7amjnu(): Product {
  return {
    id: 'prod-mx7amjnu',
    title: 'Handwoven Indigo Block Cotton Stole',
    subtitle: 'Natural Indigo · Ajrakh Resist Print',
    category: 'Textiles',
    artisanId: 'art-custom-1',
    priceINR: 2450,
    stock: 8,
    customizable: true,
    isTrashToArt: false,
    dimensions: '200cm × 55cm',
    weightGrams: 320,
    artworkKey: 'ajrakh-stole',
    leadTimeDays: 7,
    description:
      'Hand-loomed kala cotton stole printed with fermented natural indigo and carved teak blocks.',
    craftDna: {
      materials: ['Organic Kala Cotton', 'Natural Fermented Indigo'],
      techniques: ['16-step Ajrakh resist block printing'],
      origin: 'Bhuj, Kutch, Gujarat',
      laborHours: 18,
      artisanSharePercent: 80,
      sustainabilityNote: 'Dyed exclusively with rainwater-harvested botanical indigo.',
      massProducedContrast: [
        {
          craftMitra: 'Zero synthetic azo dyes with rainwater-harvested indigo',
          massProduced: 'Factory polyester scarves with synthetic dyes',
        },
      ],
    },
    threeDConfig: {
      shape: 'textile',
      materialType: 'wood',
      patternMotif: 'jaipuri',
      primaryHex: '#1E3A5F',
      secondaryHex: '#D4A373',
      accentHex: '#F7F2E8',
      heightScale: 1,
      widthScale: 1,
      finishRoughness: 0.78,
    },
  };
}

function makeArtisan(): Artisan {
  return {
    id: 'art-custom-1',
    name: 'Kiranbhai Khatri',
    workshopName: 'Indigo Heritage Looms',
    craftTradition: 'Natural Indigo Block Printing',
    city: 'Bhuj',
    state: 'Gujarat',
    lat: 23.242,
    lng: 69.6669,
    yearsExperience: 19,
    bio: 'Master block printer working with organic Kutch cotton and botanical dye vats.',
    galleryType: 'Rural Workshop',
    visitingHours: 'Mon–Sat · 10:00 AM – 6:00 PM',
    specialties: ['Textiles'],
    portraitKey: 'artisan-weaver',
    upcyclesWaste: false,
    verifiedDirect: true,
  };
}

function translateTestValue(val: unknown, lang: TargetTranslationLanguage): unknown {
  if (typeof val === 'string') return `[${lang}] ${val}`;
  if (Array.isArray(val)) return val.map((item) => translateTestValue(item, lang));
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = translateTestValue(v, lang);
    }
    return out;
  }
  return val;
}

function buildMockModelResponse(promptText: string): string {
  const m = /ISO code "([a-z]{2})"/.exec(promptText);
  const lang = (m?.[1] as TargetTranslationLanguage) || 'hi';
  const marker = 'Input JSON:\n';
  const inputs = JSON.parse(promptText.slice(promptText.indexOf(marker) + marker.length)) as Array<{
    key: string;
    fieldName: string;
    sourceValue: unknown;
  }>;
  return JSON.stringify({
    items: inputs.map((item) => {
      const translated = translateTestValue(item.sourceValue, lang);
      return {
        key: item.key,
        translatedJson:
          typeof translated === 'string' ? translated : JSON.stringify(translated),
        isTransliterated: item.fieldName === 'name' || item.fieldName === 'city',
      };
    }),
  });
}

function invokeHandler(
  handler: ReturnType<typeof createTranslateContentHandler>,
  body: unknown,
): Promise<{ status: number; json: any }> {
  return new Promise((resolve) => {
    let statusCode = 200;
    const req = { body, headers: {} } as unknown as Request;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        resolve({ status: statusCode, json: payload });
        return this;
      },
    } as unknown as Response;
    void handler(req, res);
  });
}

type ViewMode =
  | 'catalog'
  | 'search'
  | 'detail'
  | 'wishlist'
  | 'cart'
  | 'orders'
  | 'artisan-profile'
  | 'product-modal'
  | 'artisan-modal';

interface HarnessProps {
  products: Product[];
  artisans: Artisan[];
  viewMode: ViewMode;
  searchQuery?: string;
}

const LocalizedProductUiHarness: React.FC<HarnessProps> = ({
  products,
  artisans,
  viewMode,
  searchQuery = '',
}) => {
  const { i18n: hookI18n } = useTranslation();
  const currentLanguage =
    normalizeLanguageCode(hookI18n.resolvedLanguage || hookI18n.language) ?? 'en';
  const [translationVersion, setTranslationVersion] = useState(0);

  useEffect(() => {
    void ensureCatalogTranslations({
      lang: currentLanguage,
      artisans,
      products,
      onUpdated: () => setTranslationVersion((v) => v + 1),
    });
  }, [currentLanguage, artisans, products]);

  const displayProducts = useMemo(
    () => products.map((p) => getLocalizedProduct(p, currentLanguage)),
    [products, currentLanguage, translationVersion],
  );
  const displayArtisans = useMemo(
    () => artisans.map((a) => getLocalizedArtisan(a, currentLanguage)),
    [artisans, currentLanguage, translationVersion],
  );
  const displayProductById = useMemo(
    () => new Map(displayProducts.map((p) => [p.id, p])),
    [displayProducts],
  );
  const displayArtisanById = useMemo(
    () => new Map(displayArtisans.map((a) => [a.id, a])),
    [displayArtisans],
  );

  const canonicalProduct = products[0];
  const canonicalArtisan = artisans[0];
  const localizedProduct = displayProductById.get(canonicalProduct.id) ?? canonicalProduct;
  const localizedArtisan = displayArtisanById.get(canonicalArtisan.id) ?? canonicalArtisan;

  const cartItems: CartItem[] = [
    {
      product: canonicalProduct,
      quantity: 2,
    },
  ];

  const orders: Order[] = [
    {
      id: 'ord-ui-test-1',
      buyerName: 'Ananya Sharma',
      buyerEmail: 'ananya@example.com',
      buyerPhone: '9876543210',
      shippingAddress: '14 Craft Lane',
      city: 'Bengaluru',
      pincode: '560001',
      items: [
        {
          productId: canonicalProduct.id,
          title: canonicalProduct.title,
          priceINR: canonicalProduct.priceINR,
          quantity: 1,
          artisanId: canonicalArtisan.id,
          artisanName: canonicalArtisan.name,
        },
      ],
      subtotalINR: canonicalProduct.priceINR,
      shippingINR: 0,
      totalINR: canonicalProduct.priceINR,
      paymentMethod: 'UPI',
      paymentStatus: 'Simulated Paid',
      status: 'Placed',
      trackingCode: 'CM-TEST-001',
      artisanNote: 'Packed cleanly',
      estimatedDelivery: '5–7 business days',
      createdAt: '2026-12-16T00:00:00.000Z',
    },
  ];

  return (
    <I18nextProvider i18n={i18n}>
      <div data-testid="harness" data-lang={currentLanguage}>
        {(viewMode === 'catalog' || viewMode === 'search') && (
          <CatalogView
            products={products}
            artisans={artisans}
            localizedProducts={displayProducts}
            localizedArtisans={displayArtisans}
            initialSearchQuery={viewMode === 'search' ? searchQuery : ''}
            onBackToHome={() => {}}
            onSelectProduct={() => {}}
            onSelectArtisan={() => {}}
          />
        )}

        {viewMode === 'detail' && (
          <ProductDetailView
            product={canonicalProduct}
            artisan={canonicalArtisan}
            artisans={artisans}
            localizedProduct={localizedProduct}
            localizedArtisan={localizedArtisan}
            onBackToMarketplace={() => {}}
            onAddToCart={() => {}}
            onViewArtisan={() => {}}
            onSubmitCustomOrder={async () => ({})}
            onOpenOrderTracking={() => {}}
          />
        )}

        {viewMode === 'wishlist' && (
          <SavedDesignsDrawer
            isOpen={true}
            initialTab="wishlist"
            wishlistProducts={displayProducts}
            designs={[]}
            artisans={displayArtisans}
            onClose={() => {}}
            onMoveToCart={() => {}}
            onRemoveWishlistItem={() => {}}
            onSelectProduct={() => {}}
            onRemoveDesign={() => {}}
            onLoadDesignInStudio={() => {}}
            onOpenStudio={() => {}}
          />
        )}

        {viewMode === 'cart' && (
          <CartCheckoutDrawer
            isOpen={true}
            items={cartItems}
            localizedProducts={displayProducts}
            currentUser={null}
            onRequireAuthForCheckout={() => {}}
            onClose={() => {}}
            onUpdateQty={() => {}}
            onRemoveItem={() => {}}
            onPlaceOrder={async () => orders[0]}
            onGoToOrders={() => {}}
          />
        )}

        {viewMode === 'orders' && (
          <OrderTrackingDrawer
            isOpen={true}
            orders={orders}
            customRequests={[]}
            artisans={displayArtisans}
            products={displayProducts}
            onClose={() => {}}
          />
        )}

        {viewMode === 'artisan-profile' && (
          <ArtisanProfileView
            artisan={localizedArtisan}
            products={displayProducts}
            onBackToHome={() => {}}
            onViewAllArtisans={() => {}}
            onSelectProduct={() => {}}
          />
        )}

        {viewMode === 'product-modal' && (
          <ProductDetailModal
            product={canonicalProduct}
            artisan={canonicalArtisan}
            localizedProduct={localizedProduct}
            localizedArtisan={localizedArtisan}
            artisans={artisans}
            onClose={() => {}}
            onAddToCart={() => {}}
            onViewArtisan={() => {}}
            onSubmitCustomOrder={async () => ({})}
            onNavigateOrders={() => {}}
          />
        )}

        {viewMode === 'artisan-modal' && (
          <ArtisanProfileModal
            artisan={canonicalArtisan}
            localizedArtisan={localizedArtisan}
            products={products}
            localizedProducts={displayProducts}
            onClose={() => {}}
            onSelectProduct={() => {}}
          />
        )}
      </div>
    </I18nextProvider>
  );
};

async function flushAsyncRender(cycles = 4) {
  for (let i = 0; i < cycles; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
}

describe('Localized product title UI rendering across CraftMitra views', () => {
  let tmpDir: string;
  let cacheFilePath: string;
  let originalFetch: typeof globalThis.fetch;
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  before(async () => {
    await i18n.changeLanguage('en');
  });

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craftmitra-ui-translate-'));
    cacheFilePath = path.join(tmpDir, 'translations.json');
    originalFetch = globalThis.fetch;
    dom.window.localStorage.clear();
    resetTranslationServiceStateForTesting({ clearLocalStorage: true });
    await i18n.changeLanguage('en');

    container = dom.window.document.createElement('div');
    dom.window.document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    resetTranslationServiceStateForTesting({ clearLocalStorage: true });
    globalThis.fetch = originalFetch;
    await i18n.changeLanguage('en');
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  after(() => {
    dom.window.close();
  });

  it('re-renders React UI automatically when async translations finish after language switch', async () => {
    const prod = makeProdMx7amjnu();
    const artisan = makeArtisan();

    const handler = createTranslateContentHandler({
      getConfiguredModel: () => 'gemini-3.1-flash-lite',
      timeoutMs: 10_000,
      publicCacheFilePath: cacheFilePath,
      generateWithModel: async ({ parts }) => ({
        text: buildMockModelResponse((parts[0] as { text: string }).text),
      }),
    });

    let resolveTranslateRequest: (() => void) | null = null;
    const translateGate = new Promise<void>((resolve) => {
      resolveTranslateRequest = resolve;
    });

    globalThis.fetch = (async (_url, init) => {
      await translateGate;
      const body = JSON.parse(String(init?.body ?? '{}'));
      const { status, json } = await invokeHandler(handler, body);
      return new Response(JSON.stringify(json), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    await act(async () => {
      root.render(
        <LocalizedProductUiHarness
          products={[prod]}
          artisans={[artisan]}
          viewMode="catalog"
        />,
      );
    });

    // Initially renders canonical English title in catalog card heading
    assert.equal(container.querySelector('[role="button"] h2')?.textContent?.trim(), prod.title);

    // Switch language while /api/ai/translate is still pending
    await act(async () => {
      await i18n.changeLanguage('hi');
    });
    assert.equal(container.querySelector('[role="button"] h2')?.textContent?.trim(), prod.title);

    // Resolve async translation response -> onUpdated must trigger automatic React re-render
    resolveTranslateRequest!();
    await flushAsyncRender();

    assert.equal(
      container.querySelector('[role="button"] h2')?.textContent?.trim(),
      `[hi] ${prod.title}`,
    );
  });

  it('renders translated prod-mx7amjnu title across all 6 languages in catalog, search, detail, wishlist, cart, orders, artisan profile, and modals', async () => {
    const prod = makeProdMx7amjnu();
    const artisan = makeArtisan();
    const snapshot = structuredClone(prod);

    const handler = createTranslateContentHandler({
      getConfiguredModel: () => 'gemini-3.1-flash-lite',
      timeoutMs: 10_000,
      publicCacheFilePath: cacheFilePath,
      generateWithModel: async ({ parts }) => ({
        text: buildMockModelResponse((parts[0] as { text: string }).text),
      }),
    });

    globalThis.fetch = (async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      const { status, json } = await invokeHandler(handler, body);
      return new Response(JSON.stringify(json), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const renderView = async (viewMode: ViewMode, searchQuery = '') => {
      await act(async () => {
        root.render(
          <LocalizedProductUiHarness
            products={[prod]}
            artisans={[artisan]}
            viewMode={viewMode}
            searchQuery={searchQuery}
          />,
        );
      });
      await flushAsyncRender();
    };

    for (const lang of SUPPORTED_TARGET_LANGUAGES) {
      await act(async () => {
        await i18n.changeLanguage(lang);
      });
      await renderView('catalog');

      const expectedTitle = getLocalizedProduct(prod, lang).title;
      assert.equal(expectedTitle, `[${lang}] Handwoven Indigo Block Cotton Stole`);

      // 1. Catalog card heading
      assert.equal(
        container.querySelector('[role="button"] h2')?.textContent?.trim(),
        expectedTitle,
        `Catalog card title mismatch for ${lang}`,
      );

      // 2. Search results matching localized title
      await renderView('search', `[${lang}] Handwoven Indigo`);
      assert.equal(
        container.querySelector('[role="button"] h2')?.textContent?.trim(),
        expectedTitle,
        `Search result title mismatch for ${lang}`,
      );

      // 3. Product detail view heading + subtitle
      await renderView('detail');
      assert.equal(
        container.querySelector('h1')?.textContent?.trim(),
        expectedTitle,
        `Product detail h1 mismatch for ${lang}`,
      );
      assert.ok(
        container.textContent?.includes(`[${lang}] ${prod.subtitle}`),
        `Product detail subtitle mismatch for ${lang}`,
      );

      // 4. Wishlist drawer item title button
      await renderView('wishlist');
      assert.equal(
        container.querySelector('[role="dialog"] button.font-display')?.textContent?.trim(),
        expectedTitle,
        `Wishlist drawer title mismatch for ${lang}`,
      );

      // 5. Cart drawer heading
      await renderView('cart');
      assert.equal(
        container.querySelector('[role="dialog"] h4')?.textContent?.trim(),
        expectedTitle,
        `Cart drawer title mismatch for ${lang}`,
      );

      // 6. Order tracking drawer ordered item title
      await renderView('orders');
      assert.ok(
        container.querySelector('[role="dialog"]')?.textContent?.includes(expectedTitle),
        `Order tracking drawer title mismatch for ${lang}`,
      );

      // 7. Artisan profile catalog card heading
      await renderView('artisan-profile');
      assert.equal(
        container.querySelector('h3')?.textContent?.trim(),
        expectedTitle,
        `Artisan profile product title mismatch for ${lang}`,
      );

      // 8. Product detail modal & Artisan profile modal
      await renderView('product-modal');
      assert.equal(
        container.querySelector('#pdp-title')?.textContent?.trim(),
        expectedTitle,
        `ProductDetailModal title mismatch for ${lang}`,
      );

      await renderView('artisan-modal');
      assert.equal(
        container.querySelector('[role="dialog"] button p.font-display')?.textContent?.trim(),
        expectedTitle,
        `ArtisanProfileModal product title mismatch for ${lang}`,
      );
    }

    // Switching back to English restores canonical English title cleanly
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    await renderView('catalog');
    assert.equal(container.querySelector('[role="button"] h2')?.textContent?.trim(), snapshot.title);

    // Canonical English object remains unmutated
    assert.deepEqual(prod, snapshot);
  });
});
