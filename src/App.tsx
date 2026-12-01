import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Camera, CheckCircle2, ChevronDown, Heart, LayoutDashboard, Loader2, LogIn, LogOut, MapPin, Menu, Package, Recycle, Search, ShoppingBag, Sparkles, Store, X } from 'lucide-react';
import { ArtisanDashboardView } from './components/ArtisanDashboardView';
import { ArtisanDirectoryView } from './components/ArtisanDirectoryView';
import { ArtisanProfileView } from './components/ArtisanProfileView';
import { AuthModal } from './components/AuthModal';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { CatalogView, type CatalogCategoryFilter } from './components/CatalogView';
import { CraftArtwork } from './components/CraftArtwork';
import { CustomStudioScratchView } from './components/CustomStudioScratchView';
import { LocalCraftMap } from './components/LocalCraftMap';
import { LoginRegisterView } from './components/LoginRegisterView';
import { MeetTheMakerSpotlight } from './components/MeetTheMakerSpotlight';
import { OrderTrackingDrawer } from './components/OrderTrackingDrawer';
import { ProductDetailView } from './components/ProductDetailView';
import { SavedDesignsDrawer } from './components/SavedDesignsDrawer';
import {
  SEED_ARTISANS,
  SEED_CUSTOM_REQUESTS,
  SEED_ORDERS,
  SEED_PRODUCTS,
} from './data/seedData';
import {
  DEFAULT_USER_LOCATION,
  locationFromCity,
  parsePriceINR,
  requestUserLocation,
  type UserLocation,
} from './utils/geolocation';
import {
  hydrateUserSession,
  subscribeToAuthChanges,
  supabaseSignOut,
} from './lib/supabaseAuth';
import { isSupabaseConfigured } from './lib/supabase';
import {
  fetchArtisans,
  fetchArtisanByOwner,
  fetchArtisanProducts,
  fetchProducts,
  fetchUserCart,
  saveUserCartItem,
  removeUserCartItem,
  clearUserCart,
  fetchUserWishlist,
  toggleUserWishlistItem,
  fetchUserSavedDesigns,
  saveUserCustomDesign,
  deleteUserSavedDesign,
  fetchBuyerOrders,
  fetchArtisanOrders,
  createOrder,
  updateOrderStatus,
  fetchBuyerCustomRequests,
  fetchArtisanCustomRequests,
  createCustomOrderRequest,
  updateCustomRequestStatus,
  createArtisanProduct,
  updateArtisanProduct,
} from './lib/supabaseData';
import { computeDesignConfigKey } from './utils/designConfigKey';
import {
  buildStudioDesignFromSearchQuery,
  evaluateNaturalCraftSearch,
} from './utils/naturalCraftSearch';
import type {
  ActivePage,
  AISearchResponse,
  Artisan,
  AuthRole,
  CartItem,
  CraftCategory,
  CustomOrderRequest,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  SavedCustomDesign,
  ThreeDConfig,
  UserRole,
  UserSession,
} from './types/craftmitra';

type FilterTab =
  | 'All'
  | 'Pottery'
  | 'Paintings'
  | 'Wood & Brass'
  | 'Textiles'
  | 'Trash into Art'
  | 'Customizable';

const FILTER_TABS: FilterTab[] = [
  'All',
  'Pottery',
  'Paintings',
  'Wood & Brass',
  'Textiles',
  'Trash into Art',
  'Customizable',
];

const AI_SEARCH_SUGGESTIONS = [
  'Cobalt pottery',
  'Brass under ₹5000',
  'Upcycled under ₹2500',
  'Madhubani lotus',
  'Gift under ₹2000',
];

function getUserStorageScope(session: UserSession): string {
  return (session.emailOrPhone || session.id || 'user')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9@._-]/g, '_');
}

function getWishlistStorageKey(session: UserSession): string {
  return `craftmitra_wishlist_${getUserStorageScope(session)}`;
}

function getSavedDesignsStorageKey(session: UserSession): string {
  return `craftmitra_saved_designs_${getUserStorageScope(session)}`;
}

function readUserWishlist(session: UserSession): string[] {
  try {
    const raw = window.localStorage.getItem(getWishlistStorageKey(session));
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function writeUserWishlist(session: UserSession, ids: string[]) {
  try {
    window.localStorage.setItem(getWishlistStorageKey(session), JSON.stringify(ids));
  } catch {
    // Ignore storage quota issues
  }
}

function readUserSavedDesigns(session: UserSession): SavedCustomDesign[] {
  try {
    const raw = window.localStorage.getItem(getSavedDesignsStorageKey(session));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedCustomDesign[];
    return parsed.map((d) => ({
      ...d,
      configKey: d.configKey || computeDesignConfigKey(d),
    }));
  } catch {
    return [];
  }
}

function writeUserSavedDesigns(session: UserSession, designs: SavedCustomDesign[]) {
  try {
    window.localStorage.setItem(getSavedDesignsStorageKey(session), JSON.stringify(designs));
  } catch {
    // Ignore storage quota issues
  }
}

const GUEST_CART_STORAGE_KEY = 'craftmitra_cart_guest';

function getCartStorageKey(session: UserSession | null): string {
  if (!session) return GUEST_CART_STORAGE_KEY;
  return `craftmitra_cart_${getUserStorageScope(session)}`;
}

function readCartForUser(session: UserSession | null): CartItem[] {
  try {
    const raw = window.localStorage.getItem(getCartStorageKey(session));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CartItem =>
        Boolean(
          item &&
            typeof item === 'object' &&
            'product' in item &&
            item.product &&
            typeof item.product.id === 'string' &&
            typeof item.quantity === 'number' &&
            item.quantity > 0,
        ),
    );
  } catch {
    return [];
  }
}

function writeCartForUser(session: UserSession | null, items: CartItem[]) {
  try {
    window.localStorage.setItem(getCartStorageKey(session), JSON.stringify(items));
  } catch {
    // Ignore storage quota issues
  }
}

function clearGuestCartStorage() {
  try {
    window.localStorage.removeItem(GUEST_CART_STORAGE_KEY);
  } catch {
    // Ignore storage quota issues
  }
}

const DEMO_ORDERS_STORAGE_KEY = 'craftmitra_demo_orders_fallback';

function readDemoOrdersFallback(): Order[] | null {
  try {
    const raw = window.localStorage.getItem(DEMO_ORDERS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as Order[]) : null;
  } catch {
    return null;
  }
}

function writeDemoOrdersFallback(ordersList: Order[]) {
  try {
    window.localStorage.setItem(DEMO_ORDERS_STORAGE_KEY, JSON.stringify(ordersList));
  } catch {
    // Ignore storage quota issues
  }
}

function mergeCartItems(baseItems: CartItem[], incomingItems: CartItem[]): CartItem[] {
  if (incomingItems.length === 0) return baseItems;
  const merged = [...baseItems];
  for (const incoming of incomingItems) {
    const idx = merged.findIndex((item) => item.product.id === incoming.product.id);
    if (idx >= 0) {
      merged[idx] = {
        ...merged[idx],
        quantity: merged[idx].quantity + incoming.quantity,
        customNote: merged[idx].customNote || incoming.customNote,
      };
    } else {
      merged.push(incoming);
    }
  }
  return merged;
}

function isOwnStudioListing(product: Product, session: UserSession | null): boolean {
  return Boolean(
    session?.hasSellerAccess &&
      session.artisanId &&
      product.artisanId === session.artisanId,
  );
}

function isAuthenticatedSupabaseUser(session: UserSession | null): session is UserSession {
  return Boolean(isSupabaseConfigured && session && !session.id.startsWith('usr-demo-'));
}

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>('home');
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);

  const [artisans, setArtisans] = useState<Artisan[]>(SEED_ARTISANS);
  const [products, setProducts] = useState<Product[]>(SEED_PRODUCTS);
  const [orders, setOrders] = useState<Order[]>(SEED_ORDERS);
  const [customRequests, setCustomRequests] = useState<CustomOrderRequest[]>(
    SEED_CUSTOM_REQUESTS,
  );
  const [loadingState, setLoadingState] = useState(true);

  // Filters & Smart AI Search
  const [activeFilter, setActiveFilter] = useState<FilterTab>('All');
  const [exploreSortBy, setExploreSortBy] = useState<'featured' | 'price-asc' | 'price-desc'>('featured');
  const [searchQuery, setSearchQuery] = useState('');
  const [submittedSearchQuery, setSubmittedSearchQuery] = useState('');
  const [searchImage, setSearchImage] = useState<{
    base64: string;
    mimeType: string;
    preview: string;
  } | null>(null);
  const [aiSearching, setAiSearching] = useState(false);
  const [aiSearchError, setAiSearchError] = useState<string | null>(null);
  const [aiSearchResult, setAiSearchResult] = useState<AISearchResponse | null>(null);

  // Selected Dynamic Entities & Drawers
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [productReturnPage, setProductReturnPage] = useState<'home' | 'catalog' | 'artisan-profile'>('home');
  const [artisanReturnPage, setArtisanReturnPage] = useState<'home' | 'all-artisans' | 'product-detail' | 'catalog'>('home');
  const [openCustomizerOnDetail, setOpenCustomizerOnDetail] = useState(false);
  const [selectedArtisan, setSelectedArtisan] = useState<Artisan | null>(null);
  const [catalogVisibleCount, setCatalogVisibleCount] = useState(6);
  const [catalogSeed, setCatalogSeed] = useState<{
    category: CatalogCategoryFilter;
    onlyUpcycled: boolean;
    onlyCustomizable: boolean;
    key: number;
  }>({ category: 'All', onlyUpcycled: false, onlyCustomizable: false, key: 0 });
  const scrollMemoryRef = useRef<Partial<Record<ActivePage, number>>>({});
  const [cart, setCart] = useState<CartItem[]>(() => readCartForUser(null));
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutStepSignal, setCheckoutStepSignal] = useState(0);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [savedDesignsOpen, setSavedDesignsOpen] = useState(false);
  const [savedDesignsInitialTab, setSavedDesignsInitialTab] = useState<'wishlist' | 'designs'>('wishlist');
  const [wishlistItems, setWishlistItems] = useState<string[]>([]);
  const [savedDesigns, setSavedDesigns] = useState<SavedCustomDesign[]>([]);
  const [designToLoadInStudio, setDesignToLoadInStudio] = useState<SavedCustomDesign | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [upgradeToArtisan, setUpgradeToArtisan] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  // Auth Modal & Smart Gating State
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register'>('login');
  const [authModalRole, setAuthModalRole] = useState<UserRole>('buyer');
  const [authGatePrompt, setAuthGatePrompt] = useState<string | null>(null);
  const pendingAuthActionRef = useRef<((session: UserSession) => void) | null>(null);

  const authRole: AuthRole = !currentUser
    ? 'guest'
    : currentUser.hasSellerAccess
      ? 'artisan'
      : 'buyer';

  // Shared Location State (GPS + Manual City Fallback — never auto-triggers browser GPS on mount)
  const [userLocation, setUserLocation] = useState<UserLocation>(DEFAULT_USER_LOCATION);
  const [isRequestingGps, setIsRequestingGps] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);

  const handleSelectCity = (cityKey: string) => {
    setGeoNotice(null);
    setUserLocation(locationFromCity(cityKey));
  };

  const handleRequestGps = async () => {
    if (isRequestingGps) return;
    setIsRequestingGps(true);
    setGeoNotice(null);
    try {
      const { location, notice } = await requestUserLocation(userLocation);
      setUserLocation(location);
      setGeoNotice(notice);
    } finally {
      setIsRequestingGps(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2600);
  };

  const refreshDemoState = async () => {
    try {
      const res = await fetch('/api/state');
      if (res.ok) {
        const data = await res.json();
        if (!isSupabaseConfigured) {
          if (Array.isArray(data.artisans)) setArtisans(data.artisans);
          if (Array.isArray(data.products)) setProducts(data.products);
        }
        if (Array.isArray(data.orders)) {
          setOrders(data.orders);
          writeDemoOrdersFallback(data.orders);
        }
        if (Array.isArray(data.customRequests)) {
          setCustomRequests(data.customRequests);
        }
        return;
      }
    } catch {
      // Fallback below if Express server is offline
    }
    const fallbackOrders = readDemoOrdersFallback();
    if (fallbackOrders && fallbackOrders.length > 0) {
      setOrders(fallbackOrders);
    }
  };

  useEffect(() => {
    const fetchState = async () => {
      try {
        if (isSupabaseConfigured) {
          const [loadedArtisans, loadedProducts] = await Promise.all([
            fetchArtisans(),
            fetchProducts(),
          ]);
          setArtisans(loadedArtisans);
          setProducts(loadedProducts);
        } else {
          await refreshDemoState();
        }
      } catch {
        // Seed data remains active if backend offline
      } finally {
        setLoadingState(false);
      }
    };
    fetchState();
  }, []);

  const saveCurrentScroll = () => {
    scrollMemoryRef.current[activePage] = window.scrollY;
  };

  const navigateTo = (page: ActivePage) => {
    setActivePage(page);
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
    if (page !== 'login') {
      setUpgradeToArtisan(false);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const returnWithPreservedScroll = (targetPage: ActivePage) => {
    const savedY = scrollMemoryRef.current[targetPage];
    setActivePage(targetPage);
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
    if (typeof savedY === 'number') {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.scrollTo({ top: savedY, behavior: 'smooth' });
        });
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openProductDetail = (
    product: Product,
    openCustomizer = false,
    fromPage: 'home' | 'catalog' | 'artisan-profile' = 'home',
  ) => {
    saveCurrentScroll();
    setSelectedProduct(product);
    setProductReturnPage(fromPage);
    setOpenCustomizerOnDetail(openCustomizer);
    navigateTo('product-detail');
  };

  const openScratchCustomStudio = () => {
    saveCurrentScroll();
    navigateTo('custom-studio');
  };

  const openFullCatalog = (useCurrentFilter = true) => {
    saveCurrentScroll();
    setCatalogVisibleCount(6);
    if (useCurrentFilter) {
      let category: CatalogCategoryFilter = 'All';
      let onlyUpcycled = false;
      let onlyCustomizable = false;
      if (activeFilter === 'Paintings') category = 'Paintings & Drawings';
      else if (activeFilter === 'Pottery' || activeFilter === 'Wood & Brass' || activeFilter === 'Textiles') {
        category = activeFilter;
      } else if (activeFilter === 'Trash into Art') {
        onlyUpcycled = true;
      } else if (activeFilter === 'Customizable') {
        onlyCustomizable = true;
      }
      setCatalogSeed((prev) => ({
        category,
        onlyUpcycled,
        onlyCustomizable,
        key: prev.key + 1,
      }));
    } else {
      setCatalogSeed((prev) => ({
        category: 'All',
        onlyUpcycled: false,
        onlyCustomizable: false,
        key: prev.key + 1,
      }));
    }
    navigateTo('catalog');
  };

  const openAllArtisans = () => {
    saveCurrentScroll();
    navigateTo('all-artisans');
  };

  const openArtisanStorefront = (artisan: Artisan) => {
    saveCurrentScroll();
    const origin: 'home' | 'all-artisans' | 'product-detail' | 'catalog' =
      activePage === 'all-artisans'
        ? 'all-artisans'
        : activePage === 'product-detail'
          ? 'product-detail'
          : activePage === 'catalog'
            ? 'catalog'
            : 'home';
    setArtisanReturnPage(origin);
    setSelectedArtisan(artisan);
    navigateTo('artisan-profile');
  };

  const jumpToSection = (sectionId: string) => {
    setActivePage('home');
    setMobileMenuOpen(false);
    setTimeout(() => {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const totalBagCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  // Cart Actions (isolated per logged-in account or guest)
  const handleAddToCart = (product: Product, customNote?: string): boolean => {
    if (isOwnStudioListing(product, currentUser)) {
      showToast('Your Listing — cannot order from your own studio');
      return false;
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      const next = existing
        ? prev.map((i) =>
            i.product.id === product.id
              ? { ...i, quantity: i.quantity + 1, customNote: customNote || i.customNote }
              : i,
          )
        : [...prev, { product, quantity: 1, customNote }];
      writeCartForUser(currentUser, next);
      if (isSupabaseConfigured && currentUser && !currentUser.id.startsWith('usr-demo-')) {
        const item = next.find((i) => i.product.id === product.id);
        if (item) {
          saveUserCartItem(currentUser.id, product.id, item.quantity, item.customNote).catch(() => {});
        }
      }
      return next;
    });
    return true;
  };

  const handleUpdateCartQty = (productId: string, delta: number) => {
    setCart((prev) => {
      const next = prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: item.quantity + delta }
            : item,
        )
        .filter((item) => item.quantity > 0);
      writeCartForUser(currentUser, next);
      if (isSupabaseConfigured && currentUser && !currentUser.id.startsWith('usr-demo-')) {
        const item = next.find((i) => i.product.id === productId);
        if (item) {
          saveUserCartItem(currentUser.id, productId, item.quantity, item.customNote).catch(() => {});
        } else {
          removeUserCartItem(currentUser.id, productId).catch(() => {});
        }
      }
      return next;
    });
  };

  const handleRemoveCartItem = (productId: string) => {
    setCart((prev) => {
      const next = prev.filter((item) => item.product.id !== productId);
      writeCartForUser(currentUser, next);
      if (isSupabaseConfigured && currentUser && !currentUser.id.startsWith('usr-demo-')) {
        removeUserCartItem(currentUser.id, productId).catch(() => {});
      }
      return next;
    });
  };

  // AI Search Actions
  const handleSearchImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      if (commaIdx !== -1) {
        setSearchImage({
          base64: result.slice(commaIdx + 1),
          mimeType: file.type || 'image/jpeg',
          preview: result,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const scrollToExploreSection = () => {
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
    if (activePage !== 'home') {
      setActivePage('home');
      setTimeout(() => {
        document.getElementById('marketplace')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 75);
    } else {
      requestAnimationFrame(() => {
        document.getElementById('marketplace')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    }
  };

  const clearActiveSearch = () => {
    setSearchQuery('');
    setSubmittedSearchQuery('');
    setSearchImage(null);
    setAiSearchResult(null);
    setAiSearchError(null);
  };

  const openStudioWithSearchSeed = (queryText: string) => {
    saveCurrentScroll();
    setDesignToLoadInStudio(buildStudioDesignFromSearchQuery(queryText));
    navigateTo('custom-studio');
  };

  const executeCraftSearch = async (rawTerm: string) => {
    const trimmed = rawTerm.trim();
    setSearchQuery(rawTerm);
    setAiSearchError(null);

    if (!trimmed && !searchImage) {
      setSubmittedSearchQuery('');
      setAiSearchResult(null);
      if (activePage !== 'catalog') scrollToExploreSection();
      return;
    }

    setSubmittedSearchQuery(trimmed);
    setActiveFilter('All');
    if (activePage !== 'catalog') {
      scrollToExploreSection();
    }

    if (!searchImage) {
      setAiSearchResult(null);
      return;
    }

    setAiSearching(true);
    try {
      const res = await fetch('/api/ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: trimmed,
          imageBase64: searchImage.base64,
          imageMimeType: searchImage.mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Visual match unavailable; showing text matches.');
      }
      setAiSearchResult(data as AISearchResponse);
    } catch {
      setAiSearchResult(null);
      if (!trimmed) {
        setAiSearchError(
          'Visual photo matching requires an AI key; add a craft keyword above to search instantly.',
        );
      }
    } finally {
      setAiSearching(false);
    }
  };

  const handleAISearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeCraftSearch(searchQuery);
  };

  const searchEvaluation = useMemo(
    () => evaluateNaturalCraftSearch(submittedSearchQuery, products, artisans),
    [submittedSearchQuery, products, artisans],
  );

  const isNaturalSearchActive = Boolean(submittedSearchQuery.trim());
  const isImageAiSearchActive = Boolean(
    aiSearchResult && aiSearchResult.matchedProductIds.length > 0,
  );
  const isAnySearchActive = isNaturalSearchActive || isImageAiSearchActive;

  // Filtered Products
  const filteredProducts = useMemo(() => {
    let list = products;
    if (aiSearchResult && aiSearchResult.matchedProductIds.length > 0) {
      const orderMap = new Map(
        aiSearchResult.matchedProductIds.map((id, index) => [id, index]),
      );
      list = products
        .filter((p) => orderMap.has(p.id))
        .sort((a, b) => (orderMap.get(a.id) ?? 99) - (orderMap.get(b.id) ?? 99));
    } else if (submittedSearchQuery.trim()) {
      list = searchEvaluation.isZeroMatchFallback
        ? searchEvaluation.fallbackMatches
        : searchEvaluation.exactMatches;
    }

    if (activeFilter === 'Paintings') {
      list = list.filter((p) => p.category === 'Paintings & Drawings');
    } else if (activeFilter === 'Trash into Art') {
      list = list.filter((p) => p.isTrashToArt || p.category === 'Trash into Art');
    } else if (activeFilter === 'Customizable') {
      list = list.filter((p) => p.customizable);
    } else if (activeFilter !== 'All') {
      list = list.filter((p) => p.category === activeFilter);
    }

    const sorted = [...list];
    if (exploreSortBy === 'price-asc') {
      sorted.sort((a, b) => parsePriceINR(a.priceINR) - parsePriceINR(b.priceINR));
    } else if (exploreSortBy === 'price-desc') {
      sorted.sort((a, b) => parsePriceINR(b.priceINR) - parsePriceINR(a.priceINR));
    }

    return sorted;
  }, [
    products,
    activeFilter,
    exploreSortBy,
    submittedSearchQuery,
    searchEvaluation,
    aiSearchResult,
  ]);

  const trashToArtProducts = useMemo(
    () => products.filter((p) => p.isTrashToArt || p.category === 'Trash into Art'),
    [products],
  );

  // Full-stack Mutations
  const handlePlaceOrder = async (payload: {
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
  }): Promise<Order> => {
    if (cart.length === 0) {
      throw new Error('Your shopping bag is empty.');
    }

    const orderItemsPayload = cart.map((c) => {
      const maker = artisans.find((a) => a.id === c.product.artisanId);
      return {
        productId: c.product.id,
        title: c.product.title,
        priceINR: c.product.priceINR,
        quantity: c.quantity,
        artisanId: c.product.artisanId,
        artisanName: maker?.name,
        workshopName: maker?.workshopName,
        customNote: c.customNote,
      };
    });

    let order: Order;

    if (isAuthenticatedSupabaseUser(currentUser)) {
      const { order: createdOrder, error } = await createOrder(
        {
          ...payload,
          items: orderItemsPayload,
        },
        currentUser.id,
      );

      if (error || !createdOrder) {
        throw new Error(error || 'Could not place order in Supabase.');
      }
      order = createdOrder;

      setCurrentUser((prev) =>
        prev && prev.id === currentUser.id
          ? {
              ...prev,
              phone: payload.buyerPhone,
              defaultAddress: payload.shippingAddress,
              defaultCity: payload.city,
              defaultPincode: payload.pincode,
            }
          : prev,
      );
    } else {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          items: orderItemsPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not place order.');

      const isCod = payload.paymentMethod === 'Cash on Delivery';
      order = {
        ...(data as Order),
        paymentStatus: isCod ? 'COD Pending' : 'Simulated Paid',
        paymentReference: (data as Order).paymentReference || payload.paymentReference,
      };
    }

    setOrders((prev) => {
      const nextOrders = [order, ...prev.filter((existing) => existing.id !== order.id)];
      if (!isAuthenticatedSupabaseUser(currentUser)) {
        writeDemoOrdersFallback(nextOrders);
      }
      return nextOrders;
    });
    setProducts((prev) =>
      prev.map((p) => {
        const bought = cart.find((c) => c.product.id === p.id);
        return bought ? { ...p, stock: Math.max(0, p.stock - bought.quantity) } : p;
      }),
    );
    setCart([]);
    if (!currentUser) {
      clearGuestCartStorage();
    } else {
      writeCartForUser(currentUser, []);
      if (isSupabaseConfigured && !currentUser.id.startsWith('usr-demo-')) {
        clearUserCart(currentUser.id).catch(() => {});
      }
    }
    showToast(
      order.paymentStatus === 'COD Pending'
        ? `Order ${order.id} confirmed (COD)`
        : `Simulated payment successful — Order ${order.id}`,
    );
    return order;
  };

  const handleSubmitCustomOrder = async (payload: {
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
  }) => {
    // If Supabase is configured and user is signed in as a real user, and not creating instant order:
    if (
      isSupabaseConfigured &&
      currentUser &&
      !currentUser.id.startsWith('usr-demo-') &&
      !payload.createOrderNow
    ) {
      try {
        const res = await createCustomOrderRequest(
          {
            buyerName: payload.buyerName,
            buyerEmail: payload.buyerEmail,
            buyerPhone: payload.buyerPhone,
            shippingAddress: payload.shippingAddress,
            city: payload.city,
            pincode: payload.pincode,
            artisanId: payload.artisanId,
            title: payload.title,
            category: payload.category,
            prompt: payload.prompt,
            customNotes: payload.customNotes,
            dimensionsText: payload.dimensionsText,
            estimatedPriceINR: payload.estimatedPriceINR,
            threeDConfig: payload.threeDConfig,
            createOrderNow: false,
          },
          currentUser.id,
        );
        if (res.customRequest) {
          setCustomRequests((prev) => [res.customRequest!, ...prev]);
          return { orderId: res.orderId };
        }
      } catch (err) {
        console.warn('[CraftMitra] Error submitting custom request to Supabase, falling back to server:', err);
      }
    }

    const res = await fetch('/api/custom-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Custom order submission failed.');
    if (data.customRequest) {
      setCustomRequests((prev) => [data.customRequest, ...prev]);
    }
    const stateRes = await fetch('/api/state');
    if (stateRes.ok) {
      const refreshed = await stateRes.json();
      setOrders(refreshed.orders);
    }
    return { orderId: data.orderId };
  };

  const handleRegisterArtisan = async (
    payload: Omit<Artisan, 'id' | 'verifiedDirect'>,
  ): Promise<Artisan> => {
    const res = await fetch('/api/artisans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Registration failed.');
    const created = data as Artisan;
    setArtisans((prev) => [created, ...prev]);
    return created;
  };

  const handleUploadProduct = async (payload: Partial<Product>): Promise<Product> => {
    if (!currentUser?.hasSellerAccess) {
      throw new Error('Artisan seller access is required to publish crafts.');
    }

    if (isAuthenticatedSupabaseUser(currentUser)) {
      const targetArtisanId = currentUser.artisanId;
      if (!targetArtisanId) {
        throw new Error(
          'Your artisan workshop profile is not linked yet. Please complete workshop registration or apply the Supabase schema.',
        );
      }

      const { product: created, error } = await createArtisanProduct({
        ...payload,
        artisanId: targetArtisanId,
      });

      if (error || !created) {
        const message = error || 'Failed to publish craft listing to Supabase.';
        showToast(message);
        throw new Error(message);
      }

      setProducts((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
      showToast('Craft listing published to marketplace');
      return created;
    }

    const res = await fetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed.');
    const created = data as Product;
    setProducts((prev) => [created, ...prev]);
    return created;
  };

  const handleUpdateProduct = async (id: string, updates: Partial<Product>) => {
    if (!currentUser?.hasSellerAccess) {
      throw new Error('Artisan seller access is required to update crafts.');
    }

    if (isAuthenticatedSupabaseUser(currentUser)) {
      const targetArtisanId = currentUser.artisanId;
      if (!targetArtisanId) {
        throw new Error('No artisan workshop is linked to your account.');
      }

      const existing = products.find((p) => p.id === id);
      if (existing && existing.artisanId !== targetArtisanId) {
        const msg = 'Unauthorized: You cannot edit listings belonging to another artisan.';
        showToast(msg);
        throw new Error(msg);
      }

      const { product: updated, error } = await updateArtisanProduct(
        id,
        updates,
        targetArtisanId,
      );

      if (error || !updated) {
        const message = error || 'Failed to update craft listing.';
        showToast(message);
        throw new Error(message);
      }

      setProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));
      showToast('Craft listing updated');
      return;
    }

    const res = await fetch(`/api/products/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Failed to update product.');
    }
    const updated = (await res.json()) as Product;
    setProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));
  };

  const handleUpdateOrderStatus = async (
    id: string,
    status: OrderStatus,
    artisanNote: string,
  ) => {
    if (!currentUser?.hasSellerAccess) {
      throw new Error('Artisan seller access is required to update orders.');
    }

    if (isAuthenticatedSupabaseUser(currentUser)) {
      const targetArtisanId = currentUser.artisanId;
      if (!targetArtisanId) {
        throw new Error('No artisan workshop is linked to your account.');
      }

      const existingOrder = orders.find((o) => o.id === id);
      if (existingOrder && !existingOrder.items.some((item) => item.artisanId === targetArtisanId)) {
        const msg = 'Unauthorized: You cannot update orders belonging to another seller.';
        showToast(msg);
        throw new Error(msg);
      }

      const { order: updated, error } = await updateOrderStatus(
        id,
        { status, artisanNote },
        targetArtisanId,
      );

      if (error || !updated) {
        const message = error || 'Failed to update order status.';
        showToast(message);
        throw new Error(message);
      }

      setOrders((prev) => prev.map((o) => (o.id === id ? updated : o)));
      showToast('Order status updated');
      return;
    }

    const res = await fetch(`/api/orders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, artisanNote }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Failed to update order.');
    }
    const updated = (await res.json()) as Order;
    setOrders((prev) => prev.map((o) => (o.id === id ? updated : o)));
  };

  const handleUpdateCustomRequest = async (
    id: string,
    status: CustomOrderRequest['status'],
    estimatedPriceINR: number,
  ) => {
    if (!currentUser?.hasSellerAccess) {
      throw new Error('Artisan seller access is required to update custom requests.');
    }

    if (isAuthenticatedSupabaseUser(currentUser)) {
      const targetArtisanId = currentUser.artisanId;
      if (!targetArtisanId) {
        throw new Error('No artisan workshop is linked to your account.');
      }

      const existingReq = customRequests.find((r) => r.id === id);
      if (existingReq && existingReq.artisanId !== targetArtisanId) {
        const msg = 'Unauthorized: You cannot update custom requests for another workshop.';
        showToast(msg);
        throw new Error(msg);
      }

      const { customRequest: updated, error } = await updateCustomRequestStatus(
        id,
        status,
        estimatedPriceINR,
        targetArtisanId,
      );

      if (error || !updated) {
        const message = error || 'Failed to update custom request.';
        showToast(message);
        throw new Error(message);
      }

      setCustomRequests((prev) => prev.map((r) => (r.id === id ? updated : r)));
      showToast('Custom request updated');
      return;
    }

    const res = await fetch(`/api/custom-requests/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, estimatedPriceINR }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Failed to update custom request.');
    }
    const updated = (await res.json()) as CustomOrderRequest;
    setCustomRequests((prev) => prev.map((r) => (r.id === id ? updated : r)));
  };

  const getInitials = (fullName: string) => {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'CM';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  };

  const getFirstName = (fullName: string) => {
    const first = fullName.trim().split(/\s+/)[0];
    return first || fullName.trim();
  };

  const openAuthModal = (options?: {
    tab?: 'login' | 'register';
    role?: UserRole;
    prompt?: string | null;
    onAuthenticated?: ((session: UserSession) => void) | null;
  }) => {
    setAuthModalTab(options?.tab ?? 'login');
    setAuthModalRole(options?.role ?? 'buyer');
    setAuthGatePrompt(options?.prompt ?? null);
    pendingAuthActionRef.current = options?.onAuthenticated ?? null;
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    setAuthModalOpen(true);
  };

  const requireAuth = (
    prompt: string,
    onAuthenticated: (session: UserSession) => void,
    options?: { requireArtisan?: boolean },
  ) => {
    if (options?.requireArtisan) {
      if (currentUser?.hasSellerAccess) {
        onAuthenticated(currentUser);
        return;
      }
      openAuthModal({
        tab: 'login',
        role: 'artisan',
        prompt,
        onAuthenticated: (session) => {
          if (session.hasSellerAccess) {
            onAuthenticated(session);
          }
        },
      });
      return;
    }

    if (currentUser) {
      onAuthenticated(currentUser);
      return;
    }

    openAuthModal({
      tab: 'login',
      role: 'buyer',
      prompt,
      onAuthenticated,
    });
  };

  const wishlistProducts = useMemo(
    () =>
      wishlistItems
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p)),
    [wishlistItems, products],
  );

  const savedAndWishlistCount = wishlistProducts.length + savedDesigns.length;

  const openSavedAndWishlistDrawer = (preferredTab?: 'wishlist' | 'designs') => {
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    if (preferredTab) {
      setSavedDesignsInitialTab(preferredTab);
    } else if (wishlistProducts.length === 0 && savedDesigns.length > 0) {
      setSavedDesignsInitialTab('designs');
    } else {
      setSavedDesignsInitialTab('wishlist');
    }
    setSavedDesignsOpen(true);
  };

  const handleToggleWishlist = (product: Product, sessionOverride?: UserSession) => {
    const activeUser = sessionOverride ?? currentUser;
    if (!activeUser) {
      requireAuth('Sign in to save crafts to your wishlist', (session) => {
        handleToggleWishlist(product, session);
      });
      return;
    }

    const existing = readUserWishlist(activeUser);
    const alreadySaved = existing.includes(product.id);
    if (sessionOverride && alreadySaved) {
      setWishlistItems(existing);
      showToast('Added to Wishlist');
      return;
    }

    const nextIds = alreadySaved
      ? existing.filter((id) => id !== product.id)
      : [product.id, ...existing];
    writeUserWishlist(activeUser, nextIds);
    setWishlistItems(nextIds);
    showToast(alreadySaved ? 'Removed from Wishlist' : 'Added to Wishlist');

    if (isSupabaseConfigured && !activeUser.id.startsWith('usr-demo-')) {
      toggleUserWishlistItem(activeUser.id, product.id, !alreadySaved).catch(() => {});
    }
  };

  const handleRemoveWishlistItem = (productId: string) => {
    if (!currentUser) return;
    const existing = readUserWishlist(currentUser);
    const nextIds = existing.filter((id) => id !== productId);
    writeUserWishlist(currentUser, nextIds);
    setWishlistItems(nextIds);
    showToast('Removed from Wishlist');

    if (isSupabaseConfigured && !currentUser.id.startsWith('usr-demo-')) {
      toggleUserWishlistItem(currentUser.id, productId, false).catch(() => {});
    }
  };

  const handleMoveWishlistToCart = (product: Product) => {
    if (!handleAddToCart(product)) return;
    if (currentUser) {
      const existing = readUserWishlist(currentUser);
      const nextIds = existing.filter((id) => id !== product.id);
      writeUserWishlist(currentUser, nextIds);
      setWishlistItems(nextIds);
      if (isSupabaseConfigured && !currentUser.id.startsWith('usr-demo-')) {
        toggleUserWishlistItem(currentUser.id, product.id, false).catch(() => {});
      }
    }
    showToast('Moved to Cart');
  };

  const handleSaveCustomDesign = (
    design: Omit<SavedCustomDesign, 'id' | 'savedAt'>,
    sessionOverride?: UserSession,
  ) => {
    const activeUser = sessionOverride ?? currentUser;
    if (!activeUser) {
      requireAuth('Sign in to save your custom craft design', (session) => {
        handleSaveCustomDesign(design, session);
      });
      return;
    }

    const existing = readUserSavedDesigns(activeUser);
    const alreadySaved = existing.some((d) => d.configKey === design.configKey);

    if (alreadySaved && !sessionOverride) {
      const removed = existing.find((d) => d.configKey === design.configKey);
      const next = existing.filter((d) => d.configKey !== design.configKey);
      writeUserSavedDesigns(activeUser, next);
      setSavedDesigns(next);
      showToast('Removed from Saved Designs');
      if (removed && isSupabaseConfigured && !activeUser.id.startsWith('usr-demo-')) {
        deleteUserSavedDesign(activeUser.id, removed.id).catch(() => {});
      }
      return;
    }

    if (alreadySaved && sessionOverride) {
      setSavedDesigns(existing);
      showToast('Design Saved!');
      return;
    }

    const created: SavedCustomDesign = {
      ...design,
      id: `dsn-${Date.now().toString(36)}`,
      savedAt: new Date().toISOString(),
    };
    const next = [created, ...existing.filter((d) => d.configKey !== design.configKey)];
    writeUserSavedDesigns(activeUser, next);
    setSavedDesigns(next);
    showToast('Design Saved!');
    if (isSupabaseConfigured && !activeUser.id.startsWith('usr-demo-')) {
      saveUserCustomDesign(activeUser.id, created).catch(() => {});
    }
  };

  const handleRemoveSavedDesign = (designId: string) => {
    if (!currentUser) return;
    const existing = readUserSavedDesigns(currentUser);
    const next = existing.filter((d) => d.id !== designId);
    writeUserSavedDesigns(currentUser, next);
    setSavedDesigns(next);
    showToast('Saved design deleted');
    if (isSupabaseConfigured && !currentUser.id.startsWith('usr-demo-')) {
      deleteUserSavedDesign(currentUser.id, designId).catch(() => {});
    }
  };

  const handleLoadDesignInStudio = (design: SavedCustomDesign) => {
    setDesignToLoadInStudio(design);
    navigateTo('custom-studio');
  };

  const openArtisanDashboard = () => {
    requireAuth(
      'Sign in as an Artisan to open the Artisan Dashboard',
      () => navigateTo('artisan-dashboard'),
      { requireArtisan: true },
    );
  };

  const activateCartForSession = async (
    prevUser: UserSession | null,
    nextSession: UserSession,
  ) => {
    const rawAccountItems = readCartForUser(nextSession);
    let accountItems = rawAccountItems.filter(
      (item) => !isOwnStudioListing(item.product, nextSession),
    );
    if (accountItems.length !== rawAccountItems.length) {
      writeCartForUser(nextSession, accountItems);
    }

    if (!prevUser) {
      const guestItems = readCartForUser(null).filter(
        (item) => !isOwnStudioListing(item.product, nextSession),
      );
      clearGuestCartStorage();
      if (guestItems.length > 0) {
        accountItems = mergeCartItems(accountItems, guestItems);
        writeCartForUser(nextSession, accountItems);
      }
    }

    if (isSupabaseConfigured && !nextSession.id.startsWith('usr-demo-')) {
      try {
        const remoteCart = await fetchUserCart(nextSession.id);
        const validRemoteCart = remoteCart.filter(
          (item) => !isOwnStudioListing(item.product, nextSession),
        );
        if (validRemoteCart.length > 0) {
          const merged = mergeCartItems(validRemoteCart, accountItems);
          writeCartForUser(nextSession, merged);
          setCart(merged);
          merged.forEach((item) => {
            saveUserCartItem(
              nextSession.id,
              item.product.id,
              item.quantity,
              item.customNote,
            ).catch(() => {});
          });
          return;
        } else if (accountItems.length > 0) {
          accountItems.forEach((item) => {
            saveUserCartItem(
              nextSession.id,
              item.product.id,
              item.quantity,
              item.customNote,
            ).catch(() => {});
          });
        }
      } catch (err) {
        console.warn('[CraftMitra Data] Error syncing remote cart on login:', err);
      }
    }

    setCart(accountItems);
  };

  const loadSellerWorkspaceData = async (session: UserSession) => {
    if (!isAuthenticatedSupabaseUser(session) || !session.hasSellerAccess) {
      return;
    }

    try {
      const ownerArtisan = await fetchArtisanByOwner(session.id);
      const resolvedArtisanId = ownerArtisan?.id || session.artisanId;

      if (ownerArtisan) {
        setArtisans((prev) => {
          const exists = prev.some((a) => a.id === ownerArtisan.id);
          return exists
            ? prev.map((a) => (a.id === ownerArtisan.id ? ownerArtisan : a))
            : [ownerArtisan, ...prev];
        });

        if (session.artisanId !== ownerArtisan.id) {
          setCurrentUser((prev) =>
            prev && prev.id === session.id ? { ...prev, artisanId: ownerArtisan.id } : prev,
          );
        }
      }

      if (!resolvedArtisanId) {
        setOrders([]);
        setCustomRequests([]);
        return;
      }

      const [sellerProductRes, artisanOrders, artisanReqs] = await Promise.all([
        fetchArtisanProducts(resolvedArtisanId),
        fetchArtisanOrders(resolvedArtisanId),
        fetchArtisanCustomRequests(resolvedArtisanId),
      ]);

      if (sellerProductRes.fromSupabase) {
        setProducts((prev) => [
          ...sellerProductRes.products,
          ...prev.filter((p) => p.artisanId !== resolvedArtisanId),
        ]);
      }

      setOrders(artisanOrders);
      setCustomRequests(artisanReqs);
    } catch (err) {
      console.warn('[CraftMitra Data] Error loading seller workspace data:', err);
    }
  };

  // Unified role-based auth handlers
  const handleLoginSuccess = (session: UserSession) => {
    activateCartForSession(currentUser, session);
    setCurrentUser(session);
    setUpgradeToArtisan(false);
    setProfileMenuOpen(false);
    setAuthModalOpen(false);
    setAuthGatePrompt(null);

    // Sync wishlist & saved designs with safe remote merge
    const localWishlist = readUserWishlist(session);
    const localDesigns = readUserSavedDesigns(session);
    setWishlistItems(localWishlist);
    setSavedDesigns(localDesigns);

    if (isSupabaseConfigured && !session.id.startsWith('usr-demo-')) {
      fetchUserWishlist(session.id)
        .then((remoteWishlist) => {
          const mergedWishlist = Array.from(new Set([...remoteWishlist, ...localWishlist]));
          writeUserWishlist(session, mergedWishlist);
          setWishlistItems(mergedWishlist);
          const toAdd = localWishlist.filter((id) => !remoteWishlist.includes(id));
          toAdd.forEach((id) => toggleUserWishlistItem(session.id, id, true).catch(() => {}));
        })
        .catch(() => {});

      fetchUserSavedDesigns(session.id)
        .then((remoteDesigns) => {
          const designMap = new Map<string, SavedCustomDesign>();
          remoteDesigns.forEach((d) => designMap.set(d.configKey, d));
          localDesigns.forEach((d) => {
            if (!designMap.has(d.configKey)) {
              designMap.set(d.configKey, d);
              saveUserCustomDesign(session.id, d).catch(() => {});
            }
          });
          const mergedDesigns = Array.from(designMap.values());
          writeUserSavedDesigns(session, mergedDesigns);
          setSavedDesigns(mergedDesigns);
        })
        .catch(() => {});

      // Fetch role-appropriate orders, products, & custom requests from Supabase
      if (session.hasSellerAccess && session.activeMode === 'artisan') {
        void loadSellerWorkspaceData(session);
      } else {
        fetchBuyerOrders(session.id)
          .then((buyerOrders) => setOrders(buyerOrders))
          .catch(() => {});
        fetchBuyerCustomRequests(session.id)
          .then((buyerReqs) => setCustomRequests(buyerReqs))
          .catch(() => {});
      }
    } else {
      // Reload persisted demo/local orders & requests so logout/login preserves order history
      void refreshDemoState();
    }

    const pendingAction = pendingAuthActionRef.current;
    pendingAuthActionRef.current = null;
    if (pendingAction) {
      pendingAction(session);
      return;
    }

    if (session.hasSellerAccess && session.activeMode === 'artisan') {
      navigateTo('artisan-dashboard');
    } else if (activePage === 'login') {
      navigateTo('home');
    }
  };

  const resetLocalUserState = () => {
    setCurrentUser(null);
    setCart([]);
    clearGuestCartStorage();
    setCartOpen(false);
    setWishlistItems([]);
    setSavedDesigns([]);
    setSavedDesignsOpen(false);
    setOrders(SEED_ORDERS);
    setCustomRequests(SEED_CUSTOM_REQUESTS);
    setUpgradeToArtisan(false);
    setProfileMenuOpen(false);
    pendingAuthActionRef.current = null;
    if (activePage === 'artisan-dashboard') {
      navigateTo('home');
    }
  };

  const handleLogout = () => {
    supabaseSignOut();
    resetLocalUserState();
  };

  // Supabase Auth Hydration & Real-time Session Listener
  useEffect(() => {
    let isMounted = true;

    // subscribeToAuthChanges receives INITIAL_SESSION automatically from Supabase on mount
    const { unsubscribe } = subscribeToAuthChanges((session) => {
      if (!isMounted) return;
      if (session) {
        handleLoginSuccess(session);
      } else {
        // If logged out from Supabase (and not currently running a local demo session), reset
        setCurrentUser((prev) => {
          if (prev && !prev.id.startsWith('usr-demo-')) {
            resetLocalUserState();
            return null;
          }
          return prev;
        });
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  // Refresh authenticated seller workspace data whenever entering the Artisan Dashboard
  useEffect(() => {
    if (
      activePage === 'artisan-dashboard' &&
      isAuthenticatedSupabaseUser(currentUser) &&
      currentUser.hasSellerAccess
    ) {
      void loadSellerWorkspaceData(currentUser);
    }
  }, [activePage, currentUser?.id, currentUser?.artisanId, currentUser?.hasSellerAccess]);

  // Quick Demo Switcher toggle (bottom-right badge)
  const isCurrentlyArtisanView =
    activePage === 'artisan-dashboard' ||
    Boolean(currentUser?.hasSellerAccess && currentUser?.activeMode === 'artisan');

  const handleQuickDemoToggle = () => {
    setProfileMenuOpen(false);
    setUpgradeToArtisan(false);
    if (isCurrentlyArtisanView) {
      const nextSession: UserSession = {
        id: 'usr-demo-buyer',
        name: 'Ananya Kulkarni',
        emailOrPhone: 'ananya.k@example.in',
        hasBuyerAccess: true,
        hasSellerAccess: false,
        activeMode: 'buyer',
      };
      activateCartForSession(currentUser, nextSession);
      setCurrentUser(nextSession);
      setWishlistItems(readUserWishlist(nextSession));
      setSavedDesigns(readUserSavedDesigns(nextSession));
      void refreshDemoState();
      navigateTo('home');
    } else {
      const demoArtisan = artisans[0];
      const nextSession: UserSession = {
        id: 'usr-demo-artisan',
        name: demoArtisan?.name ?? 'Raghavendra Kumawat',
        emailOrPhone: 'atelier@craftmitra.in',
        hasBuyerAccess: true,
        hasSellerAccess: true,
        activeMode: 'artisan',
        artisanId: demoArtisan?.id,
      };
      activateCartForSession(currentUser, nextSession);
      setCurrentUser(nextSession);
      setWishlistItems(readUserWishlist(nextSession));
      setSavedDesigns(readUserSavedDesigns(nextSession));
      void refreshDemoState();
      navigateTo('artisan-dashboard');
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F2E8] text-[#3E342B]">
      {/* Role-Aware Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-[#DFD3BF] bg-[#F7F2E8]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          {/* Logo */}
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="font-display text-2xl font-bold tracking-tight text-[#3E342B] whitespace-nowrap shrink-0"
          >
            CraftMitra
          </button>

          {/* Compact Smart AI Search Bar (Text + Camera/Image Upload) */}
          {activePage !== 'artisan-dashboard' ? (
            <form
              onSubmit={handleAISearch}
              className="hidden max-w-sm flex-1 items-center gap-1.5 rounded-lg border border-[#DFD3BF] bg-white px-2.5 py-1.5 md:flex"
            >
              <Search className="h-3.5 w-3.5 shrink-0 text-[#6C5E52]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  if (!val.trim() && !searchImage) {
                    setSubmittedSearchQuery('');
                    setAiSearchResult(null);
                    setAiSearchError(null);
                  }
                }}
                placeholder="AI search: 'brass under 5000', 'cobalt pottery'..."
                aria-label="Smart AI craft search"
                className="w-full bg-transparent text-xs text-[#3E342B] placeholder:text-[#8A7B6D] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={clearActiveSearch}
                  aria-label="Clear search query"
                  title="Clear search"
                  className="inline-flex items-center justify-center rounded p-0.5 text-[#8A7B6D] hover:bg-[#E9DDC8] hover:text-[#3E342B]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <label
                title="Upload craft photo for AI visual match"
                className="inline-flex cursor-pointer items-center justify-center rounded p-1 text-[#6C5E52] hover:bg-[#E9DDC8] hover:text-[#8B5E3C]"
              >
                <Camera className="h-3.5 w-3.5" />
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleSearchImageSelect}
                  className="hidden"
                />
              </label>
              <button
                type="submit"
                disabled={aiSearching}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-[#8B5E3C] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#744C2F] disabled:opacity-60"
              >
                {aiSearching ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                <span>AI</span>
              </button>
            </form>
          ) : null}

          {/* Smooth-Scroll Section Links */}
          <nav className="hidden items-center gap-5 text-xs font-semibold text-[#6C5E52] xl:flex">
            <button
              type="button"
              onClick={() => jumpToSection('marketplace')}
              className="whitespace-nowrap shrink-0 hover:text-[#3E342B] hover:underline underline-offset-4"
            >
              Explore
            </button>
            <button
              type="button"
              onClick={() => jumpToSection('local-discovery')}
              className="whitespace-nowrap shrink-0 hover:text-[#3E342B] hover:underline underline-offset-4"
            >
              Around Me
            </button>
            <button
              type="button"
              onClick={() => jumpToSection('meet-makers')}
              className="whitespace-nowrap shrink-0 hover:text-[#3E342B] hover:underline underline-offset-4"
            >
              Artisans
            </button>
            <button
              type="button"
              onClick={() => jumpToSection('trash-to-art')}
              className="whitespace-nowrap shrink-0 hover:text-[#3E342B] hover:underline underline-offset-4"
            >
              Trash into Art
            </button>
          </nav>

          {/* Right Action Controls: Orders, Cart, Login/Profile */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setTrackingOpen(true)}
              className="hidden items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#DFD3BF] bg-white px-3 py-2 text-xs font-semibold text-[#3E342B] hover:bg-[#E9DDC8] sm:inline-flex"
            >
              <Package className="h-3.5 w-3.5 text-[#5E5C3E]" />
              <span>Track Orders</span>
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="Open shopping cart"
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#DFD3BF] bg-white px-3 py-2 text-xs font-semibold text-[#3E342B] hover:bg-[#E9DDC8]"
            >
              <ShoppingBag className="h-3.5 w-3.5 text-[#8B5E3C]" />
              <span className="font-mono tabular-nums">Cart ({totalBagCount})</span>
            </button>

            {/* Dynamic Navbar Profile Pill (Replaces Login / Register when signed in) */}
            {authRole === 'guest' || !currentUser ? (
              <button
                type="button"
                onClick={() => openAuthModal({ tab: 'login', role: 'buyer' })}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#8B5E3C] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#744C2F]"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Login / Register</span>
              </button>
            ) : authRole === 'artisan' ? (
              <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#8B5E3C] bg-[#8B5E3C] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#744C2F]"
                >
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/20 text-[11px] font-bold text-white">
                    {getInitials(currentUser.name)}
                  </span>
                  <span>{getInitials(currentUser.name)} • Artisan Studio</span>
                  <ChevronDown className="h-3.5 w-3.5 text-white/90" />
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-60 rounded-xl border border-[#DFD3BF] bg-white p-2 shadow-xl"
                  >
                    <div className="border-b border-[#E9DDC8] px-3 py-2">
                      <p className="truncate text-xs font-semibold text-[#3E342B]">
                        {currentUser.name}
                      </p>
                      <p className="truncate text-[11px] text-[#6C5E52]">
                        {currentUser.emailOrPhone}
                      </p>
                    </div>

                    <div className="mt-1.5 space-y-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          navigateTo('artisan-dashboard');
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#8B5E3C] hover:bg-[#F7F2E8]"
                      >
                        <LayoutDashboard className="h-3.5 w-3.5" />
                        <span>Artisan Dashboard</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          const myStudio =
                            artisans.find((a) => a.id === currentUser.artisanId) ?? artisans[0];
                          if (myStudio) openArtisanStorefront(myStudio);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#3E342B] hover:bg-[#F7F2E8]"
                      >
                        <Store className="h-3.5 w-3.5 text-[#5E5C3E]" />
                        <span>My Storefront</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => openSavedAndWishlistDrawer()}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium text-[#3E342B] hover:bg-[#F7F2E8]"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Heart className="h-3.5 w-3.5 text-[#B83B2B]" />
                          <span>Saved & Wishlist</span>
                        </span>
                        {savedAndWishlistCount > 0 && (
                          <span className="rounded-full bg-[#E9DDC8] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#3E342B]">
                            {savedAndWishlistCount}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2 rounded-lg border-t border-[#E9DDC8] px-3 py-2 text-left text-xs font-medium text-[#6C5E52] hover:bg-[#F7F2E8] hover:text-[#3E342B]"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Logout</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#DFD3BF] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3E342B] transition-colors hover:border-[#8B5E3C] hover:bg-[#E9DDC8]/50"
                >
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#8B5E3C] text-[11px] font-bold text-white">
                    {getInitials(currentUser.name)}
                  </span>
                  <span>
                    {getInitials(currentUser.name)} • {getFirstName(currentUser.name)}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-[#6C5E52]" />
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-60 rounded-xl border border-[#DFD3BF] bg-white p-2 shadow-xl"
                  >
                    <div className="border-b border-[#E9DDC8] px-3 py-2">
                      <p className="truncate text-xs font-semibold text-[#3E342B]">
                        {currentUser.name}
                      </p>
                      <p className="truncate text-[11px] text-[#6C5E52]">
                        {currentUser.emailOrPhone}
                      </p>
                    </div>

                    <div className="mt-1.5 space-y-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          setTrackingOpen(true);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#3E342B] hover:bg-[#F7F2E8]"
                      >
                        <Package className="h-3.5 w-3.5 text-[#5E5C3E]" />
                        <span>My Orders ({orders.length})</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => openSavedAndWishlistDrawer()}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium text-[#3E342B] hover:bg-[#F7F2E8]"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Heart className="h-3.5 w-3.5 text-[#B83B2B]" />
                          <span>Saved & Wishlist</span>
                        </span>
                        {savedAndWishlistCount > 0 && (
                          <span className="rounded-full bg-[#E9DDC8] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#3E342B]">
                            {savedAndWishlistCount}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2 rounded-lg border-t border-[#E9DDC8] px-3 py-2 text-left text-xs font-medium text-[#6C5E52] hover:bg-[#F7F2E8] hover:text-[#3E342B]"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Logout</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle mobile menu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DFD3BF] bg-white xl:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Attached Visual Search Bar Notice */}
        {(searchImage || aiSearchError) && (
          <div className="border-t border-[#DFD3BF] bg-white px-4 py-2 sm:px-6">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 text-xs">
              {searchImage && (
                <div className="flex items-center gap-2.5">
                  <img
                    src={searchImage.preview}
                    alt="Uploaded craft reference"
                    className="h-8 w-8 rounded object-cover border border-[#DFD3BF]"
                  />
                  <span className="text-[#3E342B]">
                    Reference photo attached — click AI to match similar crafts.
                  </span>
                  <button
                    type="button"
                    onClick={() => setSearchImage(null)}
                    className="font-semibold text-[#8B5E3C] underline"
                  >
                    Remove
                  </button>
                </div>
              )}
              {aiSearchError && <span className="text-[#6C5E52]">{aiSearchError}</span>}
            </div>
          </div>
        )}

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[#DFD3BF] bg-white px-4 py-4 xl:hidden">
            <form
              onSubmit={handleAISearch}
              className="mb-3 flex items-center gap-1.5 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-1.5 md:hidden"
            >
              <Search className="h-3.5 w-3.5 text-[#6C5E52]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  if (!val.trim() && !searchImage) {
                    setSubmittedSearchQuery('');
                    setAiSearchResult(null);
                    setAiSearchError(null);
                  }
                }}
                placeholder="AI search: 'brass under 5000', 'pottery'..."
                className="w-full bg-transparent text-xs focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={clearActiveSearch}
                  aria-label="Clear search query"
                  className="p-0.5 text-[#8A7B6D] hover:text-[#3E342B]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <label className="cursor-pointer p-1 text-[#6C5E52]">
                <Camera className="h-3.5 w-3.5" />
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleSearchImageSelect}
                  className="hidden"
                />
              </label>
              <button
                type="submit"
                className="rounded bg-[#8B5E3C] px-2.5 py-1 text-[11px] font-semibold text-white"
              >
                Match
              </button>
            </form>
            <div className="flex flex-col gap-2.5 text-sm font-medium text-[#3E342B]">
              <button type="button" onClick={() => jumpToSection('marketplace')} className="text-left py-1">
                Explore Crafts
              </button>
              <button type="button" onClick={() => jumpToSection('local-discovery')} className="text-left py-1">
                Around Me
              </button>
              <button type="button" onClick={() => jumpToSection('meet-makers')} className="text-left py-1">
                Artisans
              </button>
              <button type="button" onClick={() => jumpToSection('trash-to-art')} className="text-left py-1">
                Trash into Art
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setTrackingOpen(true);
                }}
                className="text-left py-1 text-[#8B5E3C]"
              >
                Track Orders ({orders.length})
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Multi-View Client-Side Page Switcher */}
      {activePage === 'login' ? (
        <LoginRegisterView
          artisans={artisans}
          upgradeAccount={upgradeToArtisan ? currentUser : null}
          onLoginSuccess={handleLoginSuccess}
          onRegisterArtisan={handleRegisterArtisan}
          onBackToMarket={() => navigateTo('home')}
        />
      ) : activePage === 'custom-studio' ? (
        <CustomStudioScratchView
          artisans={artisans}
          userLocation={userLocation}
          currentUser={currentUser}
          savedDesigns={savedDesigns}
          designToLoad={designToLoadInStudio}
          isRequestingGps={isRequestingGps}
          geoNotice={geoNotice}
          onRequestGps={handleRequestGps}
          onBackToHome={() => returnWithPreservedScroll('home')}
          onRequestAuth={(prompt, onAuthenticated) =>
            openAuthModal({ tab: 'login', role: 'buyer', prompt, onAuthenticated })
          }
          onSaveDesign={handleSaveCustomDesign}
          onDesignLoaded={() => setDesignToLoadInStudio(null)}
          onSubmitCustomOrder={handleSubmitCustomOrder}
          onOpenOrderTracking={() => setTrackingOpen(true)}
        />
      ) : activePage === 'catalog' ? (
        <CatalogView
          key={catalogSeed.key}
          products={products}
          artisans={artisans}
          initialCategory={catalogSeed.category}
          initialOnlyUpcycled={catalogSeed.onlyUpcycled}
          initialOnlyCustomizable={catalogSeed.onlyCustomizable}
          initialSearchQuery={submittedSearchQuery || searchQuery}
          initialVisibleCount={catalogVisibleCount}
          onVisibleCountChange={setCatalogVisibleCount}
          aiSearchResult={aiSearchResult}
          onApplySearchQuery={(q) => void executeCraftSearch(q)}
          onCustomizeInStudio={openStudioWithSearchSeed}
          onClearAiSearch={clearActiveSearch}
          onBackToHome={() => returnWithPreservedScroll('home')}
          onSelectProduct={(prod) => openProductDetail(prod, false, 'catalog')}
          onSelectArtisan={openArtisanStorefront}
          wishlistIds={wishlistItems}
          onToggleWishlist={(prod) => handleToggleWishlist(prod)}
          loggedInArtisanId={
            currentUser?.hasSellerAccess ? currentUser.artisanId : undefined
          }
          onAddToCart={(prod) => {
            if (handleAddToCart(prod)) {
              showToast('Added to Cart');
            }
          }}
        />
      ) : activePage === 'product-detail' && selectedProduct ? (
        <ProductDetailView
          product={selectedProduct}
          artisan={artisans.find((a) => a.id === selectedProduct.artisanId)}
          artisans={artisans}
          currentUser={currentUser}
          initialOpenCustomizer={openCustomizerOnDetail}
          backLabel={
            productReturnPage === 'catalog'
              ? 'Back to Catalog'
              : productReturnPage === 'artisan-profile'
                ? 'Back to Storefront'
                : 'Back to Marketplace'
          }
          onBackToMarketplace={() => returnWithPreservedScroll(productReturnPage)}
          onAddToCart={handleAddToCart}
          onViewArtisan={openArtisanStorefront}
          onRequestAuth={(prompt, onAuthenticated) =>
            openAuthModal({ tab: 'login', role: 'buyer', prompt, onAuthenticated })
          }
          onSaveDesign={handleSaveCustomDesign}
          onSubmitCustomOrder={handleSubmitCustomOrder}
          onOpenOrderTracking={() => setTrackingOpen(true)}
        />
      ) : activePage === 'all-artisans' ? (
        <ArtisanDirectoryView
          artisans={artisans}
          userLocation={userLocation}
          onBackToHome={() => returnWithPreservedScroll('home')}
          onSelectArtisan={openArtisanStorefront}
        />
      ) : activePage === 'artisan-profile' && selectedArtisan ? (
        <ArtisanProfileView
          artisan={selectedArtisan}
          products={products}
          backLabel={
            artisanReturnPage === 'all-artisans'
              ? 'Back to Directory'
              : artisanReturnPage === 'product-detail'
                ? 'Back to Craft'
                : artisanReturnPage === 'catalog'
                  ? 'Back to Catalog'
                  : 'Back to Home'
          }
          onBackToHome={() => returnWithPreservedScroll(artisanReturnPage)}
          onViewAllArtisans={() => navigateTo('all-artisans')}
          onSelectProduct={(prod) => openProductDetail(prod, false, 'artisan-profile')}
          loggedInArtisanId={
            currentUser?.hasSellerAccess ? currentUser.artisanId : undefined
          }
          onAddToCart={(prod) => {
            if (handleAddToCart(prod)) {
              showToast('Added to Cart');
            }
          }}
        />
      ) : activePage === 'artisan-dashboard' ? (
        currentUser?.hasSellerAccess ? (
          <ArtisanDashboardView
            artisans={artisans}
            products={products}
            orders={orders}
            customRequests={customRequests}
            loggedInArtisanId={currentUser.artisanId}
            isAuthenticatedSeller={isAuthenticatedSupabaseUser(currentUser)}
            onUploadProduct={handleUploadProduct}
            onUpdateProduct={handleUpdateProduct}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onUpdateCustomRequest={handleUpdateCustomRequest}
            onViewPublicStorefront={openArtisanStorefront}
          />
        ) : (
          <div className="mx-auto max-w-xl px-4 py-16 text-center">
            <div className="rounded-2xl border border-[#DFD3BF] bg-white p-8">
              <Store className="mx-auto h-8 w-8 text-[#8B5E3C]" />
              <h2 className="mt-3 font-display text-2xl font-semibold text-[#3E342B]">
                Artisan Studio Access Required
              </h2>
              <p className="mt-2 text-sm text-[#6C5E52]">
                Sign in with an Artisan account or use the 1-Click Demo Artisan button to manage workshop orders and craft listings.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={openArtisanDashboard}
                  className="rounded-lg bg-[#8B5E3C] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#744C2F]"
                >
                  Sign In as Artisan
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('home')}
                  className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-5 py-2.5 text-xs font-semibold text-[#3E342B] hover:bg-[#E9DDC8]"
                >
                  Return to Marketplace
                </button>
              </div>
            </div>
          </div>
        )
      ) : (
        /* Buyer Marketplace Homepage (home view) */
        <main id="top">
          {/* 1. Split Hero Section */}
          <section className="mx-auto max-w-7xl px-4 pt-10 pb-8 sm:px-6">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
              <div className="flex flex-col justify-between rounded-2xl border border-[#DFD3BF] bg-white p-8 lg:col-span-6">
                <div>
                  <p className="text-xs font-semibold text-[#5E5C3E]">
                    Direct-From-Artisan Trade · 88%–91% Payout to Makers
                  </p>
                  <h1 className="mt-3 font-display text-4xl font-semibold leading-tight text-[#3E342B] text-balance sm:text-5xl">
                    Authentic Indian craft, direct from rural studios to your home.
                  </h1>
                  <p className="mt-4 max-w-xl text-base leading-relaxed text-[#6C5E52]">
                    Explore Jaipur Blue Pottery, Bastar Dhokra brass, Mithila Madhubani art, and circular upcycled pieces with verified Craft DNA—or co-design custom work in 3D.
                  </p>
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => jumpToSection('marketplace')}
                    className="whitespace-nowrap rounded-lg bg-[#8B5E3C] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#744C2F]"
                  >
                    Explore Crafts
                  </button>
                  <button
                    type="button"
                    onClick={openScratchCustomStudio}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#A3A17A]/50 bg-[#F7F2E8] px-5 py-3 text-sm font-semibold text-[#3E342B] transition-colors hover:bg-[#E9DDC8]"
                  >
                    <Sparkles className="h-4 w-4 text-[#8B5E3C]" />
                    <span>AI Custom Studio</span>
                  </button>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#DFD3BF] bg-white lg:col-span-6">
                <CraftArtwork
                  artworkKey="hero-atelier"
                  title="Jaipur Blue Pottery Master Atelier"
                  aspectClass="aspect-[16/10] lg:h-full"
                />
              </div>
            </div>
          </section>

          {/* 2. Curated Featured Crafts Showcase + Browse All Crafts */}
          <section id="marketplace" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-12 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DFD3BF] pb-5">
              <div>
                <p className="text-xs font-semibold text-[#5E5C3E]">Curated Direct Catalog</p>
                <h2 className="mt-1 font-display text-3xl font-semibold text-[#3E342B]">
                  Featured Handcrafted Collections
                </h2>
                <p className="mt-1 text-xs text-[#6C5E52]">
                  Showing a curated selection — click any craft for Craft DNA, 3D preview & AI customizer.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openFullCatalog(true)}
                className="whitespace-nowrap rounded-lg border border-[#DFD3BF] bg-white px-4 py-2.5 text-xs font-semibold text-[#8B5E3C] transition-colors hover:bg-[#8B5E3C] hover:text-white"
              >
                Browse All Crafts →
              </button>
            </div>

            {/* Quick-Suggestion AI Search Chips */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5E5C3E]">
                <Sparkles className="h-3 w-3 text-[#8B5E3C]" />
                <span>Try AI Search:</span>
              </span>
              {AI_SEARCH_SUGGESTIONS.map((chip) => {
                const isSelected =
                  submittedSearchQuery.trim().toLowerCase() === chip.toLowerCase();
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => void executeCraftSearch(chip)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      isSelected
                        ? 'border-[#8B5E3C] bg-[#8B5E3C] text-white'
                        : 'border-[#DFD3BF] bg-white text-[#3E342B] hover:border-[#8B5E3C] hover:bg-[#F7F2E8]'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>

            {/* Category Filter Bar + Featured / Price Sort */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#E9DDC8] p-1.5">
                {FILTER_TABS.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveFilter(tab)}
                    className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                      activeFilter === tab
                        ? 'border border-[#A3A17A]/60 bg-white text-[#3E342B] shadow-sm'
                        : 'text-[#6C5E52] hover:text-[#3E342B]'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              {/* Sort by dropdown */}
              <div className="flex items-center gap-2 rounded-xl border border-[#DFD3BF] bg-white px-3 py-2">
                <ArrowUpDown className="h-3.5 w-3.5 text-[#8B5E3C]" />
                <label htmlFor="explore-sort" className="text-xs font-semibold text-[#6C5E52]">
                  Sort by
                </label>
                <select
                  id="explore-sort"
                  value={exploreSortBy}
                  onChange={(e) =>
                    setExploreSortBy(e.target.value as 'featured' | 'price-asc' | 'price-desc')
                  }
                  className="bg-transparent text-xs font-semibold text-[#3E342B] focus:outline-none"
                >
                  <option value="featured">Featured</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                </select>
              </div>
            </div>

            {/* Active AI Search Summary Bar */}
            {isAnySearchActive && (
              <div className="mt-5 rounded-xl border border-[#8B5E3C]/35 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B5E3C]">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        AI Search:{' '}
                        <span className="text-[#3E342B]">
                          &ldquo;{submittedSearchQuery || 'Visual Craft Match'}&rdquo;
                        </span>
                      </span>
                    </span>
                    <span className="rounded-full border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#3E342B]">
                      {searchEvaluation.isZeroMatchFallback && !isImageAiSearchActive
                        ? `0 exact matches · showing ${filteredProducts.length} closest`
                        : `${filteredProducts.length} ${
                            filteredProducts.length === 1 ? 'result' : 'results'
                          }`}
                    </span>
                    {!isImageAiSearchActive &&
                      searchEvaluation.parsed.criteriaLabels.map((lbl) => (
                        <span
                          key={lbl}
                          className="rounded-md bg-[#E9DDC8]/70 px-2 py-0.5 text-[11px] font-medium text-[#5E5C3E]"
                        >
                          {lbl}
                        </span>
                      ))}
                  </div>
                  <button
                    type="button"
                    onClick={clearActiveSearch}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-1.5 text-xs font-semibold text-[#3E342B] transition-colors hover:border-[#8B5E3C] hover:text-[#8B5E3C]"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Clear</span>
                  </button>
                </div>

                {isImageAiSearchActive && aiSearchResult && (
                  <p className="mt-2 text-xs text-[#6C5E52]">
                    {aiSearchResult.explanation}
                    {aiSearchResult.detectedMotifs.length > 0
                      ? ` · Motifs: ${aiSearchResult.detectedMotifs.join(', ')}`
                      : ''}
                  </p>
                )}
              </div>
            )}

            {/* Zero-Match Fallback Banner + 3D Studio Handoff */}
            {isNaturalSearchActive &&
              !isImageAiSearchActive &&
              searchEvaluation.isZeroMatchFallback && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#A3A17A]/60 bg-[#FAF6EE] p-4">
                  <div>
                    <p className="font-display text-base font-semibold text-[#3E342B]">
                      No exact crafts matched all criteria in &ldquo;{submittedSearchQuery}&rdquo;
                    </p>
                    <p className="mt-0.5 text-xs text-[#6C5E52]">
                      We found the closest related handcrafted pieces below—or co-design this exact concept in our interactive 3D Studio.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openStudioWithSearchSeed(submittedSearchQuery)}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#8B5E3C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#744C2F]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Customize in 3D Studio →</span>
                  </button>
                </div>
              )}

            {/* Minimal Product Grid */}
            {loadingState ? (
              <div className="mt-8 grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-88 animate-pulse rounded-xl border border-[#DFD3BF] bg-[#E9DDC8]"
                  />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="mt-8 rounded-xl border border-[#DFD3BF] bg-white p-10 text-center">
                <p className="font-display text-lg font-semibold text-[#3E342B]">
                  No crafts match this category tab for your current search.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFilter('All');
                      clearActiveSearch();
                    }}
                    className="rounded-lg bg-[#8B5E3C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#744C2F]"
                  >
                    Show All Handicrafts
                  </button>
                  {submittedSearchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => openStudioWithSearchSeed(submittedSearchQuery)}
                      className="rounded-lg border border-[#8B5E3C] bg-[#F7F2E8] px-4 py-2 text-xs font-semibold text-[#8B5E3C] hover:bg-[#E9DDC8]"
                    >
                      Customize in 3D Studio →
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="mt-8 grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
                  {filteredProducts.slice(0, 6).map((product) => {
                    const maker = artisans.find((a) => a.id === product.artisanId);
                    const isUpcycled = Boolean(
                      product.isTrashToArt || product.category === 'Trash into Art',
                    );
                    const isOwnListing = isOwnStudioListing(product, currentUser);
                    const matchBadge = isAnySearchActive
                      ? searchEvaluation.matchTagsByProductId[product.id] ??
                        (isImageAiSearchActive ? 'Matches: Visual AI' : undefined)
                      : undefined;

                    return (
                      <div
                        key={product.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => openProductDetail(product, false, 'home')}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openProductDetail(product, false, 'home');
                          }
                        }}
                        className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-[#DFD3BF] bg-white text-left transition-transform duration-200 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C]"
                      >
                        <div className="relative">
                          <CraftArtwork
                            artworkKey={product.artworkKey}
                            title={product.title}
                            imageDataUrl={product.imageDataUrl}
                          />
                          {isOwnListing && (
                            <span className="absolute top-3 left-3 z-10 rounded-full border border-[#8B5E3C]/35 bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-[#8B5E3C] shadow-sm backdrop-blur-sm">
                              Your Listing
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleWishlist(product);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.stopPropagation();
                              }
                            }}
                            aria-label={
                              wishlistItems.includes(product.id)
                                ? `Remove ${product.title} from wishlist`
                                : `Add ${product.title} to wishlist`
                            }
                            aria-pressed={wishlistItems.includes(product.id)}
                            title={
                              wishlistItems.includes(product.id)
                                ? 'Remove from Wishlist'
                                : 'Add to Wishlist'
                            }
                            className={`absolute top-3 right-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-sm transition-all ${
                              wishlistItems.includes(product.id)
                                ? 'border-[#B83B2B]/40 bg-white/95 text-[#B83B2B] shadow-sm'
                                : 'border-[#DFD3BF] bg-white/90 text-[#6C5E52] hover:border-[#B83B2B]/40 hover:text-[#B83B2B]'
                            }`}
                          >
                            <Heart
                              className={`h-4 w-4 ${
                                wishlistItems.includes(product.id) ? 'fill-current' : ''
                              }`}
                            />
                          </button>
                        </div>

                        <div className="flex flex-1 flex-col justify-between p-5">
                          <div>
                            <h3 className="font-display text-lg font-semibold text-[#3E342B] group-hover:text-[#8B5E3C]">
                              {product.title}
                            </h3>
                            <div className="mt-1">
                              {maker ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openArtisanStorefront(maker);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.stopPropagation();
                                    }
                                  }}
                                  title={`View ${maker.name}'s Storefront`}
                                  className="group/artist inline-flex flex-wrap items-center gap-1 text-left text-xs font-medium text-[#6C5E52] transition-colors hover:text-[#8B5E3C] focus:outline-none focus-visible:text-[#8B5E3C]"
                                >
                                  <span className="underline decoration-transparent underline-offset-2 transition-colors group-hover/artist:decoration-[#8B5E3C] group-focus-visible/artist:decoration-[#8B5E3C]">
                                    {maker.name}
                                  </span>
                                  <span className="text-[#8A7B6D] transition-colors group-hover/artist:text-[#8B5E3C]">
                                    · {maker.city}
                                  </span>
                                  <span className="ml-1 inline-flex items-center rounded bg-[#8B5E3C]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#8B5E3C] opacity-0 transition-opacity duration-150 group-hover/artist:opacity-100 group-focus-visible/artist:opacity-100">
                                    View Storefront →
                                  </span>
                                </button>
                              ) : (
                                <p className="text-xs text-[#6C5E52]">Master Artisan · India</p>
                              )}
                            </div>
                            {matchBadge && (
                              <p className="mt-2 inline-flex items-center gap-1 rounded-md border border-[#A3A17A]/50 bg-[#F7F2E8] px-2 py-0.5 text-[11px] font-medium text-[#5E5C3E]">
                                <Sparkles className="h-3 w-3 shrink-0 text-[#8B5E3C]" />
                                <span>{matchBadge}</span>
                              </p>
                            )}
                          </div>

                          <div className="mt-4 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-base font-semibold tabular-nums text-[#3E342B]">
                                ₹{product.priceINR.toLocaleString('en-IN')}
                              </span>
                              {(isUpcycled || product.customizable) && (
                                <div className="flex flex-wrap items-center justify-end gap-1.5">
                                  {isUpcycled && (
                                    <span className="rounded-full border border-[#A3A17A]/50 bg-[#A3A17A]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#3E342B]">
                                      Upcycled
                                    </span>
                                  )}
                                  {product.customizable && (
                                    <span className="rounded-full border border-[#8B5E3C]/25 bg-[#8B5E3C]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#8B5E3C]">
                                      Customizable
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center justify-between gap-2 border-t border-[#E9DDC8] pt-3">
                              {isOwnListing ? (
                                <span className="inline-flex items-center rounded-full border border-[#8B5E3C]/30 bg-[#F7F2E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#8B5E3C]">
                                  Your Listing
                                </span>
                              ) : (
                                <span className="text-[11px] text-[#6C5E52]">
                                  {product.stock > 0 ? `${product.stock} in stock` : 'Made to order'}
                                </span>
                              )}
                              <button
                                type="button"
                                disabled={isOwnListing}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (handleAddToCart(product)) {
                                    showToast('Added to Cart');
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.stopPropagation();
                                  }
                                }}
                                title={
                                  isOwnListing
                                    ? 'You cannot add your own studio listing to cart'
                                    : `Add ${product.title} to cart`
                                }
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                                  isOwnListing
                                    ? 'cursor-not-allowed border border-[#DFD3BF] bg-[#F7F2E8] text-[#8A7B6D] opacity-65'
                                    : 'border border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:border-[#8B5E3C] hover:bg-[#8B5E3C] hover:text-white'
                                }`}
                              >
                                <ShoppingBag className="h-3.5 w-3.5" />
                                <span>Add to Cart</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#DFD3BF] pt-6">
                  <p className="text-xs font-medium text-[#6C5E52]">
                    Showing {Math.min(6, filteredProducts.length)} curated crafts
                    {filteredProducts.length > 6
                      ? ` out of ${filteredProducts.length} matching pieces`
                      : ''}
                  </p>
                  <button
                    type="button"
                    onClick={() => openFullCatalog(true)}
                    className="whitespace-nowrap rounded-lg bg-[#8B5E3C] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#744C2F]"
                  >
                    Browse All Crafts →
                  </button>
                </div>
              </>
            )}
          </section>

          {/* 3. Meet the Maker Centered Spotlight Carousel + View All Artisans */}
          <MeetTheMakerSpotlight
            artisans={artisans}
            userLocation={userLocation}
            onSelectArtisan={openArtisanStorefront}
            onViewAllArtisans={openAllArtisans}
          />

          {/* 4. What's Around Me? (2-Column Local Map + Scrollable Distance Studio List) */}
          <section id="local-discovery" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B5E3C]">
                  <MapPin className="h-3.5 w-3.5" />
                  <span>What's Around Me?</span>
                </p>
                <h2 className="mt-1 font-display text-3xl font-semibold text-[#3E342B]">
                  Nearby Artisan Studios & Heritage Galleries
                </h2>
              </div>
              <p className="max-w-md text-sm text-[#6C5E52]">
                Explore clickable regional pins on the left or scroll nearby craft clusters sorted by distance in km on the right.
              </p>
            </div>

            <LocalCraftMap
              artisans={artisans}
              userLocation={userLocation}
              isRequestingGps={isRequestingGps}
              geoNotice={geoNotice}
              onSelectCity={handleSelectCity}
              onRequestGps={handleRequestGps}
              onSelectArtisan={openArtisanStorefront}
            />
          </section>

          {/* 5. Trash into Art (Circular Upcycled Handicrafts) */}
          <section id="trash-to-art" className="border-t border-[#DFD3BF] bg-[#E9DDC8] py-16">
            <div className="mx-auto max-w-7xl px-4 sm:px-6">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DFD3BF] pb-6">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E5C3E]">
                    <Recycle className="h-3.5 w-3.5" />
                    <span>Circular Material Revival</span>
                  </p>
                  <h2 className="mt-1 font-display text-3xl font-semibold text-[#3E342B]">
                    Trash into Art
                  </h2>
                </div>
                <p className="max-w-lg text-sm text-[#6C5E52]">
                  Handcrafted luminaires, upcycled textile totes, and salvaged copper sculptures crafted from discarded materials.
                </p>
              </div>

              <div className="mt-8 grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-4">
                {trashToArtProducts.map((item) => {
                  const maker = artisans.find((a) => a.id === item.artisanId);
                  const isOwnListing = isOwnStudioListing(item, currentUser);
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#DFD3BF] bg-white"
                    >
                      <div className="relative">
                        <CraftArtwork
                          artworkKey={item.artworkKey}
                          title={item.title}
                          imageDataUrl={item.imageDataUrl}
                        />
                        {isOwnListing && (
                          <span className="absolute top-3 left-3 z-10 rounded-full border border-[#8B5E3C]/35 bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-[#8B5E3C] shadow-sm backdrop-blur-sm">
                            Your Listing
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleWishlist(item);
                          }}
                          aria-label={
                            wishlistItems.includes(item.id)
                              ? `Remove ${item.title} from wishlist`
                              : `Add ${item.title} to wishlist`
                          }
                          aria-pressed={wishlistItems.includes(item.id)}
                          title={
                            wishlistItems.includes(item.id)
                              ? 'Remove from Wishlist'
                              : 'Add to Wishlist'
                          }
                          className={`absolute top-3 right-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-sm transition-all ${
                            wishlistItems.includes(item.id)
                              ? 'border-[#B83B2B]/40 bg-white/95 text-[#B83B2B] shadow-sm'
                              : 'border-[#DFD3BF] bg-white/90 text-[#6C5E52] hover:border-[#B83B2B]/40 hover:text-[#B83B2B]'
                          }`}
                        >
                          <Heart
                            className={`h-4 w-4 ${
                              wishlistItems.includes(item.id) ? 'fill-current' : ''
                            }`}
                          />
                        </button>
                      </div>
                      <div className="flex flex-1 flex-col justify-between p-5">
                        <div>
                          <p className="font-mono text-xs font-medium text-[#5E5C3E]">
                            {item.craftDna.wasteDivertedKg
                              ? `${item.craftDna.wasteDivertedKg} kg waste reclaimed`
                              : '100% Upcycled Materials'}
                          </p>
                          <h3 className="mt-1 font-display text-lg font-semibold text-[#3E342B]">
                            {item.title}
                          </h3>
                          {maker && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openArtisanStorefront(maker);
                              }}
                              title={`View ${maker.name}'s Storefront`}
                              className="group/artist mt-1 inline-flex flex-wrap items-center gap-1 text-left text-xs font-medium text-[#6C5E52] transition-colors hover:text-[#8B5E3C] focus:outline-none focus-visible:text-[#8B5E3C]"
                            >
                              <span className="underline decoration-transparent underline-offset-2 transition-colors group-hover/artist:decoration-[#8B5E3C] group-focus-visible/artist:decoration-[#8B5E3C]">
                                {maker.name}
                              </span>
                              <span className="text-[#8A7B6D] transition-colors group-hover/artist:text-[#8B5E3C]">
                                · {maker.city}
                              </span>
                              <span className="ml-1 inline-flex items-center rounded bg-[#8B5E3C]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#8B5E3C] opacity-0 transition-opacity duration-150 group-hover/artist:opacity-100 group-focus-visible/artist:opacity-100">
                                View Storefront →
                              </span>
                            </button>
                          )}
                          <p className="mt-1.5 text-xs leading-relaxed text-[#6C5E52]">
                            {item.craftDna.sustainabilityNote}
                          </p>
                        </div>
                        <div className="mt-4 space-y-2.5 border-t border-[#E9DDC8] pt-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-base font-semibold tabular-nums text-[#3E342B]">
                              ₹{item.priceINR.toLocaleString('en-IN')}
                            </span>
                            <button
                              type="button"
                              onClick={() => openProductDetail(item, false)}
                              className="text-xs font-semibold text-[#8B5E3C] hover:underline"
                            >
                              Inspect Craft DNA →
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            {isOwnListing ? (
                              <span className="inline-flex items-center rounded-full border border-[#8B5E3C]/30 bg-[#F7F2E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#8B5E3C]">
                                Your Listing
                              </span>
                            ) : (
                              <span />
                            )}
                            <button
                              type="button"
                              disabled={isOwnListing}
                              onClick={() => {
                                if (handleAddToCart(item)) {
                                  showToast('Added to Cart');
                                }
                              }}
                              title={
                                isOwnListing
                                  ? 'You cannot add your own studio listing to cart'
                                  : `Add ${item.title} to cart`
                              }
                              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                                isOwnListing
                                  ? 'cursor-not-allowed border border-[#DFD3BF] bg-[#F7F2E8] text-[#8A7B6D] opacity-65'
                                  : 'border border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:border-[#8B5E3C] hover:bg-[#8B5E3C] hover:text-white'
                              }`}
                            >
                              <ShoppingBag className="h-3.5 w-3.5" />
                              <span>Add to Cart</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </main>
      )}

      {/* Clean Editorial Footer */}
      <footer className="border-t border-[#DFD3BF] bg-[#F7F2E8] pb-16 sm:pb-10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-xs text-[#6C5E52] sm:px-6">
          <div>
            <span className="font-display text-base font-semibold text-[#3E342B]">
              CraftMitra
            </span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Direct Indian Handicrafts & Circular Craft Exchange</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => openFullCatalog(false)}
              className="font-medium text-[#3E342B] hover:underline"
            >
              All Crafts
            </button>
            <button
              type="button"
              onClick={() => navigateTo('all-artisans')}
              className="font-medium text-[#3E342B] hover:underline"
            >
              Artisan Directory
            </button>
            <button
              type="button"
              onClick={() => setTrackingOpen(true)}
              className="font-medium text-[#3E342B] hover:underline"
            >
              Track Orders ({orders.length})
            </button>
            <button
              type="button"
              onClick={openArtisanDashboard}
              className="font-medium text-[#3E342B] hover:underline"
            >
              Artisan Dashboard
            </button>
            <button
              type="button"
              onClick={() => openAuthModal({ tab: 'login', role: 'buyer' })}
              className="font-medium text-[#8B5E3C] hover:underline"
            >
              Login / Register
            </button>
          </div>
        </div>
      </footer>

      {/* Subtle Quick Demo Switcher Badge (Bottom-Right Corner) */}
      <div className="fixed bottom-4 right-4 z-40">
        <button
          type="button"
          onClick={handleQuickDemoToggle}
          title="One-click evaluator toggle between Buyer Marketplace and Private Artisan Dashboard"
          className="inline-flex items-center gap-2 rounded-full border border-[#DFD3BF] bg-white/95 px-3.5 py-2 text-xs font-semibold text-[#3E342B] shadow-lg backdrop-blur-sm transition-colors hover:border-[#8B5E3C]"
        >
          <span className="text-[11px] text-[#6C5E52]">Demo:</span>
          <span className="text-[#8B5E3C]">
            {isCurrentlyArtisanView ? 'Switch to Buyer View' : 'Switch to Artisan View'}
          </span>
        </button>
      </div>

      {/* Global Drawers & Auth Modal */}
      <CartCheckoutDrawer
        isOpen={cartOpen}
        items={cart}
        currentUser={currentUser}
        checkoutStepSignal={checkoutStepSignal}
        onRequireAuthForCheckout={() =>
          requireAuth('Sign in to complete checkout', () => {
            setCartOpen(true);
            setCheckoutStepSignal((n) => n + 1);
          })
        }
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onPlaceOrder={handlePlaceOrder}
        onGoToOrders={() => setTrackingOpen(true)}
      />

      <OrderTrackingDrawer
        isOpen={trackingOpen}
        orders={orders}
        customRequests={customRequests}
        artisans={artisans}
        onClose={() => setTrackingOpen(false)}
      />

      <SavedDesignsDrawer
        isOpen={savedDesignsOpen}
        initialTab={savedDesignsInitialTab}
        wishlistProducts={wishlistProducts}
        designs={savedDesigns}
        artisans={artisans}
        loggedInArtisanId={
          currentUser?.hasSellerAccess ? currentUser.artisanId : undefined
        }
        onClose={() => setSavedDesignsOpen(false)}
        onMoveToCart={handleMoveWishlistToCart}
        onRemoveWishlistItem={handleRemoveWishlistItem}
        onSelectProduct={(prod) => openProductDetail(prod, false, 'home')}
        onRemoveDesign={handleRemoveSavedDesign}
        onLoadDesignInStudio={handleLoadDesignInStudio}
        onOpenStudio={openScratchCustomStudio}
      />

      <AuthModal
        isOpen={authModalOpen}
        artisans={artisans}
        initialTab={authModalTab}
        initialRole={authModalRole}
        gatePrompt={authGatePrompt}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthGatePrompt(null);
          pendingAuthActionRef.current = null;
        }}
        onAuthSuccess={handleLoginSuccess}
        onRegisterArtisan={handleRegisterArtisan}
      />

      {/* Non-blocking Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#DFD3BF] bg-[#3E342B] px-4 py-2 text-xs font-semibold text-[#FAF6F0] shadow-xl"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#D4A017]" />
            <span>{toastMessage}</span>
          </span>
        </div>
      )}
    </div>
  );
}
