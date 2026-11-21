import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Camera, ChevronDown, Loader2, LogIn, LogOut, MapPin, Menu, Package, Recycle, Search, ShoppingBag, Sparkles, Store, User, X } from 'lucide-react';
import { ArtisanDashboardView } from './components/ArtisanDashboardView';
import { ArtisanDirectoryView } from './components/ArtisanDirectoryView';
import { ArtisanProfileView } from './components/ArtisanProfileView';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { CatalogView, type CatalogCategoryFilter } from './components/CatalogView';
import { CraftArtwork } from './components/CraftArtwork';
import { CustomStudioScratchView } from './components/CustomStudioScratchView';
import { LocalCraftMap } from './components/LocalCraftMap';
import { LoginRegisterView } from './components/LoginRegisterView';
import { MeetTheMakerSpotlight } from './components/MeetTheMakerSpotlight';
import { OrderTrackingDrawer } from './components/OrderTrackingDrawer';
import { ProductDetailView } from './components/ProductDetailView';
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
import type {
  ActivePage,
  AISearchResponse,
  Artisan,
  CartItem,
  CraftCategory,
  CustomOrderRequest,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  ThreeDConfig,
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
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [upgradeToArtisan, setUpgradeToArtisan] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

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
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const fetchState = async () => {
      try {
        const res = await fetch('/api/state');
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.artisans)) setArtisans(data.artisans);
          if (Array.isArray(data.products)) setProducts(data.products);
          if (Array.isArray(data.orders)) setOrders(data.orders);
          if (Array.isArray(data.customRequests)) setCustomRequests(data.customRequests);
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

  // Cart Actions
  const handleAddToCart = (product: Product, customNote?: string) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id
            ? { ...i, quantity: i.quantity + 1, customNote: customNote || i.customNote }
            : i,
        );
      }
      return [...prev, { product, quantity: 1, customNote }];
    });
  };

  const handleUpdateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, quantity: item.quantity + delta }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const handleRemoveCartItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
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

  const handleAISearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() && !searchImage) {
      setAiSearchResult(null);
      if (activePage !== 'catalog') jumpToSection('marketplace');
      return;
    }
    setAiSearching(true);
    setAiSearchError(null);
    try {
      const res = await fetch('/api/ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: searchQuery,
          imageBase64: searchImage?.base64,
          imageMimeType: searchImage?.mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI search unavailable; showing keyword matches.');
      }
      setAiSearchResult(data as AISearchResponse);
      setActiveFilter('All');
      if (activePage !== 'catalog') jumpToSection('marketplace');
    } catch (err) {
      setAiSearchError(
        err instanceof Error ? err.message : 'Showing local keyword matches.',
      );
      setActiveFilter('All');
      if (activePage !== 'catalog') jumpToSection('marketplace');
    } finally {
      setAiSearching(false);
    }
  };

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
    } else if (searchQuery.trim() && !aiSearchResult) {
      const q = searchQuery.toLowerCase();
      list = list.filter((p) => {
        const maker = artisans.find((a) => a.id === p.artisanId);
        return (
          p.title.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.craftDna.origin.toLowerCase().includes(q) ||
          p.craftDna.materials.some((m) => m.toLowerCase().includes(q)) ||
          (maker?.name.toLowerCase().includes(q) ?? false) ||
          (maker?.city.toLowerCase().includes(q) ?? false)
        );
      });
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
    artisans,
    activeFilter,
    exploreSortBy,
    searchQuery,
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
  }): Promise<Order> => {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        items: cart.map((c) => ({
          productId: c.product.id,
          title: c.product.title,
          priceINR: c.product.priceINR,
          quantity: c.quantity,
          artisanId: c.product.artisanId,
          customNote: c.customNote,
        })),
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not place order.');
    const order = data as Order;
    setOrders((prev) => [order, ...prev]);
    setProducts((prev) =>
      prev.map((p) => {
        const bought = cart.find((c) => c.product.id === p.id);
        return bought ? { ...p, stock: Math.max(0, p.stock - bought.quantity) } : p;
      }),
    );
    setCart([]);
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
    const res = await fetch(`/api/products/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (res.ok) {
      const updated = (await res.json()) as Product;
      setProducts((prev) => prev.map((p) => (p.id === id ? updated : p)));
    }
  };

  const handleUpdateOrderStatus = async (
    id: string,
    status: OrderStatus,
    artisanNote: string,
  ) => {
    const res = await fetch(`/api/orders/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, artisanNote }),
    });
    if (res.ok) {
      const updated = (await res.json()) as Order;
      setOrders((prev) => prev.map((o) => (o.id === id ? updated : o)));
    }
  };

  const handleUpdateCustomRequest = async (
    id: string,
    status: CustomOrderRequest['status'],
    estimatedPriceINR: number,
  ) => {
    const res = await fetch(`/api/custom-requests/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, estimatedPriceINR }),
    });
    if (res.ok) {
      const updated = (await res.json()) as CustomOrderRequest;
      setCustomRequests((prev) => prev.map((r) => (r.id === id ? updated : r)));
    }
  };

  // Unified role-based auth handlers
  const handleLoginSuccess = (session: UserSession) => {
    setCurrentUser(session);
    setUpgradeToArtisan(false);
    setProfileMenuOpen(false);
    if (session.hasSellerAccess && session.activeMode === 'artisan') {
      navigateTo('artisan-dashboard');
    } else {
      navigateTo('home');
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setUpgradeToArtisan(false);
    setProfileMenuOpen(false);
    if (activePage === 'artisan-dashboard') {
      navigateTo('home');
    }
  };

  const handleSwitchAccountMode = () => {
    if (!currentUser || !currentUser.hasSellerAccess) return;
    if (activePage === 'artisan-dashboard') {
      setCurrentUser({ ...currentUser, activeMode: 'buyer' });
      navigateTo('home');
    } else {
      setCurrentUser({ ...currentUser, activeMode: 'artisan' });
      navigateTo('artisan-dashboard');
    }
  };

  const handleStartArtisanUpgrade = () => {
    setProfileMenuOpen(false);
    setUpgradeToArtisan(true);
    setActivePage('login');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Quick Demo Switcher toggle (bottom-right badge)
  const isCurrentlyArtisanView =
    activePage === 'artisan-dashboard' ||
    Boolean(currentUser?.hasSellerAccess && currentUser?.activeMode === 'artisan');

  const handleQuickDemoToggle = () => {
    setProfileMenuOpen(false);
    setUpgradeToArtisan(false);
    if (isCurrentlyArtisanView) {
      setCurrentUser({
        id: 'usr-demo-buyer',
        name: 'Ananya Deshmukh',
        emailOrPhone: 'ananya.d@example.in',
        hasBuyerAccess: true,
        hasSellerAccess: false,
        activeMode: 'buyer',
      });
      navigateTo('home');
    } else {
      const demoArtisan = artisans[0];
      setCurrentUser({
        id: 'usr-demo-artisan',
        name: demoArtisan?.name ?? 'Raghavendra Kumawat',
        emailOrPhone: 'atelier@craftmitra.in',
        hasBuyerAccess: true,
        hasSellerAccess: true,
        activeMode: 'artisan',
        artisanId: demoArtisan?.id,
      });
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
                  setSearchQuery(e.target.value);
                  if (!e.target.value && !searchImage) setAiSearchResult(null);
                }}
                placeholder="AI search: 'cobalt pottery', 'upcycled bag'..."
                aria-label="Smart AI craft search"
                className="w-full bg-transparent text-xs text-[#3E342B] placeholder:text-[#8A7B6D] focus:outline-none"
              />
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

            {/* Login / Register OR Contextual Unified User Profile Menu */}
            {currentUser ? (
              <div className="flex items-center gap-2">
                {/* Contextual Mode Switcher ONLY for Artisan accounts */}
                {currentUser.hasSellerAccess && (
                  <button
                    type="button"
                    onClick={handleSwitchAccountMode}
                    className={`hidden items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:inline-flex ${
                      activePage === 'artisan-dashboard'
                        ? 'border border-[#DFD3BF] bg-white text-[#3E342B] hover:bg-[#E9DDC8]'
                        : 'bg-[#8B5E3C] text-white hover:opacity-90'
                    }`}
                  >
                    {activePage === 'artisan-dashboard' ? (
                      <>
                        <ShoppingBag className="h-3.5 w-3.5 text-[#8B5E3C]" />
                        <span>Switch to Buying</span>
                      </>
                    ) : (
                      <>
                        <Store className="h-3.5 w-3.5" />
                        <span>Switch to Seller Studio</span>
                      </>
                    )}
                  </button>
                )}

                {/* Unified Profile Dropdown */}
                <div className="relative" ref={profileMenuRef}>
                  <button
                    type="button"
                    onClick={() => setProfileMenuOpen((v) => !v)}
                    aria-expanded={profileMenuOpen}
                    aria-haspopup="menu"
                    className="inline-flex items-center gap-2 rounded-lg border border-[#DFD3BF] bg-white px-3 py-1.5 text-xs transition-colors hover:bg-[#E9DDC8]"
                  >
                    <User className="h-3.5 w-3.5 text-[#8B5E3C]" />
                    <div className="hidden text-left leading-tight sm:block">
                      <p className="max-w-[110px] truncate font-semibold text-[#3E342B]">
                        {currentUser.name}
                      </p>
                      <p className="text-[10px] text-[#5E5C3E]">
                        {currentUser.hasSellerAccess
                          ? activePage === 'artisan-dashboard'
                            ? 'Seller Mode'
                            : 'Artisan · Buying'
                          : 'Buyer Account'}
                      </p>
                    </div>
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
                        <p className="mt-1 text-[10px] font-semibold text-[#5E5C3E]">
                          {currentUser.hasSellerAccess
                            ? 'Unified Buyer + Seller Account'
                            : 'Buyer Access Active'}
                        </p>
                      </div>

                      <div className="mt-1.5 space-y-1">
                        {currentUser.hasSellerAccess ? (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={handleSwitchAccountMode}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#8B5E3C] hover:bg-[#F7F2E8]"
                          >
                            {activePage === 'artisan-dashboard' ? (
                              <>
                                <ShoppingBag className="h-3.5 w-3.5" />
                                <span>Switch to Buying</span>
                              </>
                            ) : (
                              <>
                                <Store className="h-3.5 w-3.5" />
                                <span>Switch to Seller Studio</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={handleStartArtisanUpgrade}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#8B5E3C] hover:bg-[#F7F2E8]"
                          >
                            <Store className="h-3.5 w-3.5" />
                            <span>Become an Artisan</span>
                          </button>
                        )}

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
                          <span>Track My Orders ({orders.length})</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleLogout}
                          className="flex w-full items-center gap-2 rounded-lg border-t border-[#E9DDC8] px-3 py-2 text-left text-xs font-medium text-[#6C5E52] hover:bg-[#F7F2E8] hover:text-[#3E342B]"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setUpgradeToArtisan(false);
                  navigateTo('login');
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#8B5E3C] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#744C2F]"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Login / Register</span>
              </button>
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
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="AI search crafts..."
                className="w-full bg-transparent text-xs focus:outline-none"
              />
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
          isRequestingGps={isRequestingGps}
          geoNotice={geoNotice}
          onRequestGps={handleRequestGps}
          onBackToHome={() => returnWithPreservedScroll('home')}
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
          initialSearchQuery={searchQuery}
          initialVisibleCount={catalogVisibleCount}
          onVisibleCountChange={setCatalogVisibleCount}
          aiSearchResult={aiSearchResult}
          onClearAiSearch={() => {
            setAiSearchResult(null);
            setSearchQuery('');
            setSearchImage(null);
          }}
          onBackToHome={() => returnWithPreservedScroll('home')}
          onSelectProduct={(prod) => openProductDetail(prod, false, 'catalog')}
          onSelectArtisan={openArtisanStorefront}
        />
      ) : activePage === 'product-detail' && selectedProduct ? (
        <ProductDetailView
          product={selectedProduct}
          artisan={artisans.find((a) => a.id === selectedProduct.artisanId)}
          artisans={artisans}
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
        />
      ) : activePage === 'artisan-dashboard' ? (
        currentUser?.hasSellerAccess ? (
          <ArtisanDashboardView
            artisans={artisans}
            products={products}
            orders={orders}
            customRequests={customRequests}
            loggedInArtisanId={currentUser.artisanId}
            onUploadProduct={handleUploadProduct}
            onUpdateProduct={handleUpdateProduct}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onUpdateCustomRequest={handleUpdateCustomRequest}
            onViewPublicStorefront={openArtisanStorefront}
          />
        ) : (
          <LoginRegisterView
            artisans={artisans}
            upgradeAccount={currentUser}
            onLoginSuccess={handleLoginSuccess}
            onRegisterArtisan={handleRegisterArtisan}
            onBackToMarket={() => navigateTo('home')}
          />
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
          <section id="marketplace" className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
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

            {/* Category Filter Bar + Featured / Price Sort */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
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

            {aiSearchResult && (
              <div className="mt-5 rounded-xl border border-[#8B5E3C]/30 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#8B5E3C]">
                    AI Craft Match · {aiSearchResult.detectedMotifs.join(' · ')}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setAiSearchResult(null);
                      setSearchQuery('');
                      setSearchImage(null);
                    }}
                    className="text-xs font-semibold text-[#6C5E52] underline"
                  >
                    Clear AI Filter
                  </button>
                </div>
                <p className="mt-1 text-sm text-[#3E342B]">{aiSearchResult.explanation}</p>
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
                  No crafts match your current filter or search.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveFilter('All');
                    setSearchQuery('');
                    setSearchImage(null);
                    setAiSearchResult(null);
                  }}
                  className="mt-3 rounded-lg bg-[#8B5E3C] px-4 py-2 text-xs font-semibold text-white"
                >
                  Show All Handicrafts
                </button>
              </div>
            ) : (
              <>
                <div className="mt-8 grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
                  {filteredProducts.slice(0, 6).map((product) => {
                    const maker = artisans.find((a) => a.id === product.artisanId);
                    const isUpcycled = Boolean(
                      product.isTrashToArt || product.category === 'Trash into Art',
                    );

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
                        <CraftArtwork
                          artworkKey={product.artworkKey}
                          title={product.title}
                          imageDataUrl={product.imageDataUrl}
                        />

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
                          </div>

                          <div className="mt-4 flex items-center justify-between gap-2">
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
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#DFD3BF] bg-white"
                    >
                      <CraftArtwork
                        artworkKey={item.artworkKey}
                        title={item.title}
                        imageDataUrl={item.imageDataUrl}
                      />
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
                        <div className="mt-4 flex items-center justify-between border-t border-[#E9DDC8] pt-3">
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
              onClick={() => navigateTo('login')}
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

      {/* Global Drawers */}
      <CartCheckoutDrawer
        isOpen={cartOpen}
        items={cart}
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
    </div>
  );
}
