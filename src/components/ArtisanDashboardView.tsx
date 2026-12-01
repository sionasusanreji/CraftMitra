import React, { useEffect, useState } from 'react';
import {
  Check,
  ImagePlus,
  IndianRupee,
  PackageCheck,
  PlusCircle,
  Sparkles,
  Store,
  Truck,
} from 'lucide-react';
import { CraftArtwork } from './CraftArtwork';
import type {
  Artisan,
  CraftCategory,
  CustomOrderRequest,
  Order,
  OrderStatus,
  Product,
  ThreeDMaterial,
  ThreeDMotif,
  ThreeDShape,
} from '../types/craftmitra';

interface ArtisanDashboardViewProps {
  artisans: Artisan[];
  products: Product[];
  orders: Order[];
  customRequests: CustomOrderRequest[];
  loggedInArtisanId?: string;
  isAuthenticatedSeller?: boolean;
  onUploadProduct: (payload: Partial<Product>) => Promise<Product>;
  onUpdateProduct: (id: string, updates: Partial<Product>) => Promise<void>;
  onUpdateOrderStatus: (id: string, status: OrderStatus, artisanNote: string) => Promise<void>;
  onUpdateCustomRequest: (
    id: string,
    status: CustomOrderRequest['status'],
    price: number,
  ) => Promise<void>;
  onViewPublicStorefront: (artisan: Artisan) => void;
}

const ONE_CLICK_ORDER_ACTIONS: Array<{
  label: string;
  status: OrderStatus;
  note: string;
}> = [
  {
    label: 'Accept Order',
    status: 'Paid',
    note: 'Order accepted by workshop. Raw materials allocated.',
  },
  {
    label: 'Mark Crafting',
    status: 'Crafting',
    note: 'Artisan actively handcrafting piece in studio.',
  },
  {
    label: 'Quality Check',
    status: 'Quality Check',
    note: 'Craft DNA inspection & natural finish check in progress.',
  },
  {
    label: 'Ready to Ship',
    status: 'Out for Delivery',
    note: 'Packed in plastic-free honeycomb crate & out for delivery.',
  },
];

export const ArtisanDashboardView: React.FC<ArtisanDashboardViewProps> = ({
  artisans,
  products,
  orders,
  customRequests,
  loggedInArtisanId,
  isAuthenticatedSeller = false,
  onUploadProduct,
  onUpdateProduct,
  onUpdateOrderStatus,
  onUpdateCustomRequest,
  onViewPublicStorefront,
}) => {
  const [selectedArtisanId, setSelectedArtisanId] = useState<string>(
    loggedInArtisanId || artisans[0]?.id || '',
  );

  useEffect(() => {
    if (loggedInArtisanId && artisans.some((a) => a.id === loggedInArtisanId)) {
      setSelectedArtisanId(loggedInArtisanId);
    }
  }, [loggedInArtisanId, artisans]);

  // Add New Craft form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CraftCategory>('Pottery');
  const [priceINR, setPriceINR] = useState(2400);
  const [stock, setStock] = useState(8);
  const [dimensions, setDimensions] = useState('22 cm H × 14 cm Ø');
  const [customizable, setCustomizable] = useState(true);
  const [isTrashToArt, setIsTrashToArt] = useState(false);
  const [materialsText, setMaterialsText] = useState('River Clay, Natural Mineral Oxide');
  const [techniquesText, setTechniquesText] = useState('Hand-Thrown Wheel, Wood-Kiln Firing');
  const [originText, setOriginText] = useState('');
  const [laborHours, setLaborHours] = useState(14);
  const [description, setDescription] = useState('');
  const [artworkKey, setArtworkKey] = useState('blue-pottery-urn');
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | undefined>(undefined);
  const [shape, setShape] = useState<ThreeDShape>('vase');
  const [materialType, setMaterialType] = useState<ThreeDMaterial>('ceramic');
  const [motif, setMotif] = useState<ThreeDMotif>('floral');
  const [publishing, setPublishing] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Inline edits & per-card feedback
  const [orderNotes, setOrderNotes] = useState<Record<string, string>>({});
  const [orderSavedId, setOrderSavedId] = useState<string | null>(null);
  const [orderErrors, setOrderErrors] = useState<Record<string, string>>({});
  const [customRequestSavedId, setCustomRequestSavedId] = useState<string | null>(null);
  const [customRequestErrors, setCustomRequestErrors] = useState<Record<string, string>>({});
  const [priceEdits, setPriceEdits] = useState<Record<string, number>>({});
  const [stockEdits, setStockEdits] = useState<Record<string, number>>({});
  const [catalogSavedId, setCatalogSavedId] = useState<string | null>(null);
  const [catalogErrors, setCatalogErrors] = useState<Record<string, string>>({});

  const activeArtisan = isAuthenticatedSeller
    ? (loggedInArtisanId ? artisans.find((a) => a.id === loggedInArtisanId) : undefined)
    : (artisans.find((a) => a.id === selectedArtisanId) ?? artisans[0]);
  const myProducts = activeArtisan
    ? products.filter((p) => p.artisanId === activeArtisan.id)
    : [];
  const myOrders = activeArtisan
    ? orders.filter((o) => o.items.some((item) => item.artisanId === activeArtisan.id))
    : [];
  const myCustomRequests = activeArtisan
    ? customRequests.filter((r) => r.artisanId === activeArtisan.id)
    : [];

  const activeOrdersCount = myOrders.filter((o) => o.status !== 'Delivered').length;
  const totalEarningsINR = myOrders.reduce((sum, o) => {
    const artisanItemsTotal = o.items
      .filter((i) => i.artisanId === activeArtisan?.id)
      .reduce((s, i) => s + i.priceINR * i.quantity, 0);
    return sum + Math.round(artisanItemsTotal * 0.88);
  }, 0);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setUploadedImageUrl(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeArtisan || !title.trim()) return;
    setPublishing(true);
    setUploadError(null);
    setUploadSuccess(null);
    try {
      const originValue =
        originText.trim() || `${activeArtisan.city}, ${activeArtisan.state}`;
      const created = await onUploadProduct({
        title,
        subtitle: `Direct from ${activeArtisan.workshopName}`,
        category,
        priceINR,
        stock,
        artisanId: activeArtisan.id,
        customizable,
        isTrashToArt,
        dimensions,
        artworkKey,
        imageDataUrl: uploadedImageUrl,
        description:
          description || `Handcrafted in ${originValue} using ${materialsText}.`,
        craftDna: {
          materials: materialsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          techniques: techniquesText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          origin: originValue,
          laborHours,
          artisanSharePercent: 88,
          sustainabilityNote: isTrashToArt
            ? 'Crafted using reclaimed and upcycled local materials.'
            : 'Small-batch handmade craft with zero factory synthetics.',
          wasteDivertedKg: isTrashToArt ? 1.4 : undefined,
          massProducedContrast: [
            {
              craftMitra: `Handcrafted in ${activeArtisan.workshopName} (${laborHours}h labor)`,
              massProduced: 'Automated factory replica with synthetic finish',
            },
          ],
        },
        threeDConfig: {
          shape,
          materialType,
          patternMotif: motif,
          primaryHex: '#F7F2E8',
          secondaryHex: '#8B5E3C',
          accentHex: '#A3A17A',
          heightScale: 1,
          widthScale: 1,
          finishRoughness: materialType === 'brass' ? 0.25 : 0.3,
        },
      });
      setUploadSuccess(`"${created.title}" is now live in the Buyer Marketplace.`);
      setTitle('');
      setDescription('');
      setUploadedImageUrl(undefined);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to publish craft listing.');
    } finally {
      setPublishing(false);
    }
  };

  const handleSaveOrder = async (
    order: Order,
    nextStatus: OrderStatus,
    defaultNote?: string,
  ) => {
    const note = orderNotes[order.id] ?? defaultNote ?? order.artisanNote;
    setOrderErrors((prev) => {
      const next = { ...prev };
      delete next[order.id];
      return next;
    });
    try {
      await onUpdateOrderStatus(order.id, nextStatus, note);
      setOrderSavedId(order.id);
      setTimeout(() => setOrderSavedId(null), 1600);
    } catch (err) {
      setOrderErrors((prev) => ({
        ...prev,
        [order.id]: err instanceof Error ? err.message : 'Unable to update order status.',
      }));
    }
  };

  const handleSaveCustomRequest = async (
    req: CustomOrderRequest,
    nextStatus: CustomOrderRequest['status'],
  ) => {
    setCustomRequestErrors((prev) => {
      const next = { ...prev };
      delete next[req.id];
      return next;
    });
    try {
      await onUpdateCustomRequest(req.id, nextStatus, req.estimatedPriceINR);
      setCustomRequestSavedId(req.id);
      setTimeout(() => setCustomRequestSavedId(null), 1600);
    } catch (err) {
      setCustomRequestErrors((prev) => ({
        ...prev,
        [req.id]: err instanceof Error ? err.message : 'Unable to update custom request.',
      }));
    }
  };

  const handleSaveCatalogItem = async (product: Product) => {
    setCatalogErrors((prev) => {
      const next = { ...prev };
      delete next[product.id];
      return next;
    });
    try {
      await onUpdateProduct(product.id, {
        priceINR: priceEdits[product.id] ?? product.priceINR,
        stock: stockEdits[product.id] ?? product.stock,
      });
      setCatalogSavedId(product.id);
      setTimeout(() => setCatalogSavedId(null), 1600);
    } catch (err) {
      setCatalogErrors((prev) => ({
        ...prev,
        [product.id]: err instanceof Error ? err.message : 'Unable to update craft listing.',
      }));
    }
  };

  if (isAuthenticatedSeller && !activeArtisan) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-2xl border border-[#DFD3BF] bg-white p-8">
          <Store className="mx-auto h-8 w-8 text-[#8B5E3C]" />
          <h1 className="mt-3 font-display text-2xl font-semibold text-[#3E342B]">
            Artisan Workshop Profile Pending Setup
          </h1>
          <p className="mt-2 text-sm text-[#6C5E52]">
            Your account has seller access enabled, but no linked workshop record was found in Supabase yet. Apply{' '}
            <code className="rounded bg-[#F7F2E8] px-1.5 py-0.5 text-xs">supabase/schema.sql</code>{' '}
            and complete workshop registration to manage listings and orders.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      {/* Private Seller Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DFD3BF] pb-6">
        <div>
          <p className="text-xs font-semibold text-[#5E5C3E]">
            Private Artisan Seller Dashboard
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#3E342B]">
            {activeArtisan?.workshopName ?? 'Artisan Studio'}
          </h1>
          <p className="mt-1 text-sm text-[#6C5E52]">
            {activeArtisan?.name} · {activeArtisan?.city}, {activeArtisan?.state}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isAuthenticatedSeller && activeArtisan ? (
            <div className="flex items-center gap-2 rounded-lg border border-[#DFD3BF] bg-white px-3 py-2">
              <Store className="h-4 w-4 text-[#8B5E3C]" />
              <span className="text-sm font-medium text-[#3E342B]">
                {activeArtisan.workshopName} ({activeArtisan.city})
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-[#DFD3BF] bg-white px-3 py-2">
              <Store className="h-4 w-4 text-[#8B5E3C]" />
              <select
                value={activeArtisan?.id ?? ''}
                onChange={(e) => setSelectedArtisanId(e.target.value)}
                aria-label="Switch studio workshop"
                className="bg-transparent text-sm font-medium text-[#3E342B] focus:outline-none"
              >
                {artisans.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.workshopName} ({a.city})
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeArtisan && (
            <button
              type="button"
              onClick={() => onViewPublicStorefront(activeArtisan)}
              className="whitespace-nowrap rounded-lg border border-[#DFD3BF] bg-white px-4 py-2 text-xs font-semibold text-[#3E342B] hover:bg-[#E9DDC8]"
            >
              Preview Public Storefront →
            </button>
          )}
        </div>
      </div>

      {/* 3 Low-Friction Overview Cards: Total Earnings, Active Orders, Custom Requests */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#DFD3BF] bg-white p-6">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6C5E52]">
            <span>Total Earnings</span>
            <IndianRupee className="h-4 w-4 text-[#5E5C3E]" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold tabular-nums text-[#3E342B]">
            ₹{totalEarningsINR.toLocaleString('en-IN')}
          </p>
          <p className="mt-1.5 text-xs text-[#6C5E52]">
            88%+ direct workshop payout · Zero middlemen
          </p>
        </div>

        <div className="rounded-2xl border border-[#DFD3BF] bg-white p-6">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6C5E52]">
            <span>Active Orders</span>
            <Truck className="h-4 w-4 text-[#8B5E3C]" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold tabular-nums text-[#3E342B]">
            {activeOrdersCount}
          </p>
          <p className="mt-1.5 text-xs text-[#6C5E52]">
            {myOrders.length} total orders · {myProducts.length} live crafts
          </p>
        </div>

        <div className="rounded-2xl border border-[#DFD3BF] bg-white p-6">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6C5E52]">
            <span>Custom Requests</span>
            <Sparkles className="h-4 w-4 text-[#8B5E3C]" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold tabular-nums text-[#3E342B]">
            {myCustomRequests.length}
          </p>
          <p className="mt-1.5 text-xs text-[#6C5E52]">
            Co-designed AI & 3D buyer briefs
          </p>
        </div>
      </div>

      {/* Main Workspace: Add New Craft + Order & Custom Request Manager */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left: Add New Craft Form */}
        <form
          onSubmit={handleUploadSubmit}
          className="space-y-4 rounded-2xl border border-[#DFD3BF] bg-white p-6 lg:col-span-5"
        >
          <div className="border-b border-[#E9DDC8] pb-3">
            <h2 className="font-display text-xl font-semibold text-[#3E342B]">Add New Craft</h2>
            <p className="mt-0.5 text-xs text-[#6C5E52]">
              Upload a craft with Craft DNA fields to publish directly to the marketplace.
            </p>
          </div>

          {uploadSuccess && (
            <div className="flex items-center justify-between rounded-lg border border-[#A3A17A] bg-[#F1F0E4] px-3 py-2 text-xs font-medium text-[#3E342B]">
              <span>{uploadSuccess}</span>
              <button type="button" onClick={() => setUploadSuccess(null)} className="underline">
                OK
              </button>
            </div>
          )}

          {uploadError && (
            <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              <span>{uploadError}</span>
              <button type="button" onClick={() => setUploadError(null)} className="underline">
                Dismiss
              </button>
            </div>
          )}

          <div>
            <label htmlFor="add-craft-title" className="block text-xs font-medium text-[#6C5E52]">
              Craft Title *
            </label>
            <input
              id="add-craft-title"
              type="text"
              required
              placeholder="E.g. Mithila Peacock Madhubani Scroll"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="add-craft-cat" className="block text-xs font-medium text-[#6C5E52]">
                Category
              </label>
              <select
                id="add-craft-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as CraftCategory)}
                className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm"
              >
                <option value="Pottery">Pottery</option>
                <option value="Paintings & Drawings">Paintings & Drawings</option>
                <option value="Wood & Brass">Wood & Brass</option>
                <option value="Textiles">Textiles</option>
                <option value="Gifts">Gifts</option>
                <option value="Trash into Art">Trash into Art</option>
              </select>
            </div>
            <div>
              <label htmlFor="add-craft-price" className="block text-xs font-medium text-[#6C5E52]">
                Price (₹) *
              </label>
              <input
                id="add-craft-price"
                type="number"
                min={100}
                required
                value={priceINR}
                onChange={(e) => setPriceINR(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="add-craft-stock" className="block text-xs font-medium text-[#6C5E52]">
                Stock
              </label>
              <input
                id="add-craft-stock"
                type="number"
                min={1}
                value={stock}
                onChange={(e) => setStock(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="add-craft-dim" className="block text-xs font-medium text-[#6C5E52]">
                Dimensions
              </label>
              <input
                id="add-craft-dim"
                type="text"
                value={dimensions}
                onChange={(e) => setDimensions(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="add-craft-hours" className="block text-xs font-medium text-[#6C5E52]">
                Crafting Hours
              </label>
              <input
                id="add-craft-hours"
                type="number"
                min={1}
                value={laborHours}
                onChange={(e) => setLaborHours(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          {/* Craft DNA Fields */}
          <div className="space-y-3 rounded-xl border border-[#DFD3BF] bg-[#F7F2E8] p-3.5">
            <p className="text-xs font-semibold text-[#5E5C3E]">Craft DNA Provenance Fields</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-medium text-[#6C5E52]">Materials</label>
                <input
                  type="text"
                  value={materialsText}
                  onChange={(e) => setMaterialsText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6C5E52]">
                  Traditional Technique
                </label>
                <input
                  type="text"
                  value={techniquesText}
                  onChange={(e) => setTechniquesText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#6C5E52]">
                Region / Origin (defaults to studio city)
              </label>
              <input
                type="text"
                placeholder={`${activeArtisan?.city ?? 'Jaipur'}, ${activeArtisan?.state ?? 'Rajasthan'}`}
                value={originText}
                onChange={(e) => setOriginText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#6C5E52]">Short Craft Story</label>
            <textarea
              rows={2}
              placeholder="Describe finish, heritage story, and care..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm"
            />
          </div>

          {/* Photo Upload + 3D Form Preset */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs font-medium text-[#3E342B] hover:bg-[#E9DDC8]">
              <ImagePlus className="h-4 w-4 text-[#8B5E3C]" />
              <span>{uploadedImageUrl ? 'Photo Attached' : 'Upload Photo'}</span>
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>

            <select
              value={artworkKey}
              onChange={(e) => {
                setUploadedImageUrl(undefined);
                setArtworkKey(e.target.value);
              }}
              aria-label="Fallback craft plate"
              className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-2 text-xs"
            >
              <option value="blue-pottery-urn">Plate: Blue Pottery</option>
              <option value="dhokra-brass-bull">Plate: Dhokra Brass</option>
              <option value="channapatna-bowls">Plate: Channapatna Wood</option>
              <option value="madhubani-painting">Plate: Madhubani Painting</option>
              <option value="upcycled-textile-bag">Plate: Upcycled Tote Bag</option>
              <option value="ajrakh-textile-stole">Plate: Ajrakh Textile</option>
              <option value="pattachitra-scroll">Plate: Pattachitra Art</option>
              <option value="trash-seaglass-lamp">Plate: Upcycled Lamp</option>
            </select>

            <select
              value={shape}
              onChange={(e) => setShape(e.target.value as ThreeDShape)}
              aria-label="3D shape"
              className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-2 text-xs"
            >
              <option value="vase">3D: Vase</option>
              <option value="lamp">3D: Lamp</option>
              <option value="bowl">3D: Bowl</option>
              <option value="sculpture">3D: Sculpture</option>
              <option value="plate">3D: Plaque / Art</option>
            </select>
          </div>

          <div className="flex flex-wrap gap-4 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={customizable}
                onChange={(e) => setCustomizable(e.target.checked)}
                className="accent-[#8B5E3C]"
              />
              <span>Customizable</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={isTrashToArt}
                onChange={(e) => setIsTrashToArt(e.target.checked)}
                className="accent-[#8B5E3C]"
              />
              <span>Upcycled (Trash into Art)</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={publishing}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#8B5E3C] px-4 py-3 text-sm font-semibold text-white hover:bg-[#744C2F] disabled:opacity-60"
          >
            <PlusCircle className="h-4 w-4" />
            <span>{publishing ? 'Publishing...' : 'Publish Craft to Marketplace'}</span>
          </button>
        </form>

        {/* Right: Order & Custom Request Manager */}
        <div className="space-y-6 lg:col-span-7">
          <div className="space-y-4 rounded-2xl border border-[#DFD3BF] bg-white p-6">
            <div className="border-b border-[#E9DDC8] pb-3">
              <h2 className="font-display text-xl font-semibold text-[#3E342B]">
                Order & Fulfillment Manager
              </h2>
              <p className="mt-0.5 text-xs text-[#6C5E52]">
                One-click status progression updates buyer tracking immediately.
              </p>
            </div>

            {myOrders.length === 0 ? (
              <p className="rounded-lg bg-[#F7F2E8] p-6 text-center text-sm text-[#6C5E52]">
                No incoming buyer orders for {activeArtisan?.workshopName} yet.
              </p>
            ) : (
              <div className="space-y-4">
                {myOrders.map((order) => (
                  <div
                    key={order.id}
                    className="space-y-3 rounded-xl border border-[#DFD3BF] bg-[#F7F2E8] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-xs text-[#6C5E52]">
                          {order.id} · {order.buyerName} ({order.city}) ·{' '}
                          <span className="font-semibold text-[#8B5E3C]">{order.status}</span> ·{' '}
                          <span className="text-[#5E5C3E]">{order.paymentStatus}</span>
                          {order.paymentReference ? ` · ${order.paymentReference}` : ''}
                        </p>
                        <h3 className="mt-0.5 font-display text-base font-semibold text-[#3E342B]">
                          {order.items.map((i) => `${i.title} ×${i.quantity}`).join(', ')}
                        </h3>
                      </div>
                      <span className="font-mono text-base font-semibold tabular-nums text-[#3E342B]">
                        ₹{order.totalINR.toLocaleString('en-IN')}
                      </span>
                    </div>

                    {/* One-Click Progression Buttons */}
                    <div className="flex flex-wrap gap-2">
                      {ONE_CLICK_ORDER_ACTIONS.map((action) => {
                        const isActive =
                          order.status === action.status ||
                          (action.status === 'Out for Delivery' && order.status === 'Shipped');
                        return (
                          <button
                            key={action.label}
                            type="button"
                            onClick={() => handleSaveOrder(order, action.status, action.note)}
                            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                              isActive
                                ? 'bg-[#8B5E3C] text-white'
                                : 'border border-[#DFD3BF] bg-white text-[#3E342B] hover:border-[#8B5E3C] hover:text-[#8B5E3C]'
                            }`}
                          >
                            {action.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        placeholder="Add progress note for buyer..."
                        value={orderNotes[order.id] ?? order.artisanNote}
                        onChange={(e) =>
                          setOrderNotes({ ...orderNotes, [order.id]: e.target.value })
                        }
                        className="min-w-[200px] flex-1 rounded-lg border border-[#DFD3BF] bg-white px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveOrder(order, order.status)}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#3E342B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3A3536]"
                      >
                        {orderSavedId === order.id ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>Saved</span>
                          </>
                        ) : (
                          <>
                            <PackageCheck className="h-3.5 w-3.5" />
                            <span>Update Note</span>
                          </>
                        )}
                      </button>
                    </div>
                    {orderErrors[order.id] && (
                      <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800">
                        {orderErrors[order.id]}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Custom Design Requests Queue */}
          <div className="space-y-3 rounded-2xl border border-[#DFD3BF] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#E9DDC8] pb-3">
              <h3 className="font-display text-lg font-semibold text-[#3E342B]">
                Custom Design Requests ({myCustomRequests.length})
              </h3>
              <span className="text-xs font-medium text-[#5E5C3E]">AI & 3D Co-Creation Briefs</span>
            </div>

            {myCustomRequests.length === 0 ? (
              <p className="rounded-lg bg-[#F7F2E8] p-5 text-center text-xs text-[#6C5E52]">
                No custom buyer requests for this workshop yet.
              </p>
            ) : (
              myCustomRequests.map((req) => (
                <div
                  key={req.id}
                  className="space-y-3 rounded-xl border border-[#DFD3BF] bg-[#F7F2E8] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs text-[#6C5E52]">
                        {req.id} · {req.buyerName} · {req.dimensionsText}
                      </p>
                      <p className="font-display text-base font-semibold text-[#3E342B]">
                        {req.title}
                      </p>
                      <p className="mt-1 text-xs text-[#6C5E52]">{req.prompt}</p>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#3E342B]">
                      ₹{req.estimatedPriceINR.toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        { label: 'Accept Request', value: 'Accepted' },
                        { label: 'Mark Crafting', value: 'In Crafting' },
                        { label: 'Ready to Ship', value: 'Completed' },
                      ] as const
                    ).map((btn) => (
                      <button
                        key={btn.value}
                        type="button"
                        onClick={() => void handleSaveCustomRequest(req, btn.value)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          req.status === btn.value
                            ? 'bg-[#8B5E3C] text-white'
                            : 'border border-[#DFD3BF] bg-white text-[#3E342B] hover:border-[#8B5E3C]'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                    {customRequestSavedId === req.id && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#5E5C3E]">
                        <Check className="h-3.5 w-3.5" />
                        <span>Saved</span>
                      </span>
                    )}
                  </div>
                  {customRequestErrors[req.id] && (
                    <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800">
                      {customRequestErrors[req.id]}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom Storefront Catalog Quick-Edit Strip */}
      <div className="space-y-4 rounded-2xl border border-[#DFD3BF] bg-white p-6">
        <h2 className="font-display text-xl font-semibold text-[#3E342B]">
          Your Listed Crafts ({myProducts.length})
        </h2>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {myProducts.map((product) => (
            <div
              key={product.id}
              className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#DFD3BF] bg-[#F7F2E8]"
            >
              <CraftArtwork
                artworkKey={product.artworkKey}
                title={product.title}
                imageDataUrl={product.imageDataUrl}
              />
              <div className="space-y-3 p-4">
                <div>
                  <p className="text-xs text-[#6C5E52]">{product.category}</p>
                  <h3 className="font-display text-base font-semibold text-[#3E342B]">
                    {product.title}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-[#DFD3BF] pt-3">
                  <label className="text-[11px] text-[#6C5E52]">₹</label>
                  <input
                    type="number"
                    min={100}
                    value={priceEdits[product.id] ?? product.priceINR}
                    onChange={(e) =>
                      setPriceEdits({ ...priceEdits, [product.id]: Number(e.target.value) })
                    }
                    className="w-20 rounded-md border border-[#DFD3BF] bg-white px-2 py-1 font-mono text-xs tabular-nums"
                  />
                  <label className="text-[11px] text-[#6C5E52]">Qty</label>
                  <input
                    type="number"
                    min={0}
                    value={stockEdits[product.id] ?? product.stock}
                    onChange={(e) =>
                      setStockEdits({ ...stockEdits, [product.id]: Number(e.target.value) })
                    }
                    className="w-14 rounded-md border border-[#DFD3BF] bg-white px-2 py-1 font-mono text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveCatalogItem(product)}
                    className="ml-auto inline-flex items-center gap-1 rounded-md bg-[#8B5E3C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#744C2F]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{catalogSavedId === product.id ? 'Saved' : 'Save'}</span>
                  </button>
                </div>
                {catalogErrors[product.id] && (
                  <p className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-800">
                    {catalogErrors[product.id]}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
