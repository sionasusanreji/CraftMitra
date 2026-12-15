import React, { useState } from 'react';
import {
  Check,
  ImagePlus,
  IndianRupee,
  Loader2,
  PackageCheck,
  PencilLine,
  PlusCircle,
  Sparkles,
  Store,
  Trash2,
  Truck,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ConceptBlueprintView } from './ConceptBlueprintView';
import { Craft3DViewer } from './Craft3DViewer';
import { CraftArtwork } from './CraftArtwork';
import { WorkshopSetupForm } from './WorkshopSetupForm';
import type { ArtisanRegistrationPayload } from '../lib/supabaseAuth';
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
  sellerUserId?: string;
  sellerName?: string;
  loadingSellerWorkspace?: boolean;
  onCompleteWorkshopSetup?: (payload: ArtisanRegistrationPayload) => Promise<void>;
  onCancelWorkshopSetup?: () => void;
  onUpdateWorkshopProfile?: (
    artisanId: string,
    payload: ArtisanRegistrationPayload,
  ) => Promise<void>;
  onUploadProduct: (payload: Partial<Product>) => Promise<Product>;
  onUpdateProduct: (id: string, updates: Partial<Product>) => Promise<void>;
  onDeleteProduct?: (id: string) => Promise<void>;
  onUpdateOrderStatus: (id: string, status: OrderStatus, artisanNote: string) => Promise<void>;
  onUpdateCustomRequest: (
    id: string,
    status: CustomOrderRequest['status'],
    price: number,
  ) => Promise<void>;
  onViewPublicStorefront: (artisan: Artisan) => void;
}

const ONE_CLICK_ORDER_ACTIONS: Array<{
  key: 'accept' | 'crafting' | 'quality' | 'ship';
  label: string;
  status: OrderStatus;
  note: string;
}> = [
  {
    key: 'accept',
    label: 'Accept Order',
    status: 'Paid',
    note: 'Order accepted by workshop. Raw materials allocated.',
  },
  {
    key: 'crafting',
    label: 'Mark Crafting',
    status: 'Crafting',
    note: 'Artisan actively handcrafting piece in studio.',
  },
  {
    key: 'quality',
    label: 'Quality Check',
    status: 'Quality Check',
    note: 'Craft DNA inspection & natural finish check in progress.',
  },
  {
    key: 'ship',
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
  sellerUserId = '',
  sellerName = '',
  loadingSellerWorkspace = false,
  onCompleteWorkshopSetup,
  onCancelWorkshopSetup,
  onUpdateWorkshopProfile,
  onUploadProduct,
  onUpdateProduct,
  onDeleteProduct,
  onUpdateOrderStatus,
  onUpdateCustomRequest,
  onViewPublicStorefront,
}) => {
  const { t } = useTranslation();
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
  const [expandedCustomRequestId, setExpandedCustomRequestId] = useState<string | null>(null);
  const [priceEdits, setPriceEdits] = useState<Record<string, number>>({});
  const [stockEdits, setStockEdits] = useState<Record<string, number>>({});
  const [catalogSavedId, setCatalogSavedId] = useState<string | null>(null);
  const [catalogErrors, setCatalogErrors] = useState<Record<string, string>>({});
  const [editingWorkshop, setEditingWorkshop] = useState(false);
  const [workshopSavedNotice, setWorkshopSavedNotice] = useState<string | null>(null);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const [deleteModalError, setDeleteModalError] = useState<string | null>(null);
  const [catalogActionNotice, setCatalogActionNotice] = useState<string | null>(null);

  const activeArtisan = isAuthenticatedSeller
    ? (loggedInArtisanId ? artisans.find((a) => a.id === loggedInArtisanId) : undefined)
    : ((loggedInArtisanId ? artisans.find((a) => a.id === loggedInArtisanId) : undefined) ??
      artisans[0]);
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
      setUploadSuccess(t('dashboard.publishSuccess', { title: created.title }));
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

  const handleConfirmDeleteProduct = async () => {
    if (!productToDelete || !onDeleteProduct || deletingProductId) return;
    const target = productToDelete;
    setDeleteModalError(null);
    setDeletingProductId(target.id);
    try {
      await onDeleteProduct(target.id);
      setProductToDelete(null);
      setCatalogActionNotice(t('dashboard.removedProductNotice', { title: target.title }));
      setCatalogErrors((prev) => {
        const next = { ...prev };
        delete next[target.id];
        return next;
      });
    } catch (err) {
      setDeleteModalError(
        err instanceof Error ? err.message : 'Unable to delete craft listing.',
      );
    } finally {
      setDeletingProductId(null);
    }
  };

  if (isAuthenticatedSeller && !activeArtisan) {
    if (loadingSellerWorkspace) {
      return (
        <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
          <div className="rounded-2xl border border-[#DFD3BF] bg-white p-8">
            <Store className="mx-auto h-8 w-8 animate-pulse text-[#8B5E3C]" />
            <h1 className="mt-3 font-display text-2xl font-semibold text-[#3E342B]">
              {t('dashboard.loadingTitle')}
            </h1>
            <p className="mt-2 text-sm text-[#6C5E52]">
              {t('dashboard.loadingBody')}
            </p>
          </div>
        </div>
      );
    }

    if (onCompleteWorkshopSetup) {
      return (
        <WorkshopSetupForm
          key={sellerUserId}
          ownerUserId={sellerUserId}
          initialMakerName={sellerName}
          onSubmit={onCompleteWorkshopSetup}
          onCancel={onCancelWorkshopSetup}
        />
      );
    }

    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-2xl border border-[#DFD3BF] bg-white p-8">
          <Store className="mx-auto h-8 w-8 text-[#8B5E3C]" />
          <h1 className="mt-3 font-display text-2xl font-semibold text-[#3E342B]">
            {t('dashboard.setupRequiredTitle')}
          </h1>
          <p className="mt-2 text-sm text-[#6C5E52]">
            {t('dashboard.setupRequiredBody')}
          </p>
        </div>
      </div>
    );
  }

  if (isAuthenticatedSeller && activeArtisan && editingWorkshop && onUpdateWorkshopProfile) {
    return (
      <WorkshopSetupForm
        key={`edit-${sellerUserId}-${activeArtisan.id}`}
        mode="edit"
        ownerUserId={sellerUserId}
        initialMakerName={activeArtisan.name}
        existingArtisan={activeArtisan}
        onSubmit={async (payload) => {
          await onUpdateWorkshopProfile(activeArtisan.id, payload);
          setEditingWorkshop(false);
          setWorkshopSavedNotice(t('dashboard.workshopUpdatedNotice'));
        }}
        onCancel={() => setEditingWorkshop(false)}
      />
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      {workshopSavedNotice && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          <span className="inline-flex items-center gap-2">
            <Check className="h-4 w-4 text-emerald-700" />
            <span>{workshopSavedNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setWorkshopSavedNotice(null)}
            className="font-semibold text-emerald-800 underline hover:no-underline"
          >
            {t('common.dismiss')}
          </button>
        </div>
      )}

      {/* Private Seller Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DFD3BF] pb-6">
        <div>
          <p className="text-xs font-semibold text-[#5E5C3E]">
            {t('dashboard.privateDashboardEyebrow')}
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#3E342B]">
            {activeArtisan?.workshopName ?? t('nav.artisanStudioSuffix')}
          </h1>
          <p className="mt-1 text-sm text-[#6C5E52]">
            {activeArtisan?.name} · {activeArtisan?.city}, {activeArtisan?.state}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {activeArtisan && (
            <div className="flex items-center gap-2 rounded-lg border border-[#DFD3BF] bg-white px-3 py-2">
              <Store className="h-4 w-4 text-[#8B5E3C]" />
              <span className="text-sm font-medium text-[#3E342B]">
                {activeArtisan.workshopName} ({activeArtisan.city})
              </span>
            </div>
          )}

          {isAuthenticatedSeller && activeArtisan && onUpdateWorkshopProfile && (
            <button
              type="button"
              onClick={() => {
                setWorkshopSavedNotice(null);
                setEditingWorkshop(true);
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#8B5E3C]/40 bg-[#FAF6F0] px-4 py-2 text-xs font-semibold text-[#8B5E3C] transition-colors hover:bg-[#8B5E3C] hover:text-white"
            >
              <PencilLine className="h-3.5 w-3.5" />
              <span>{t('dashboard.editWorkshopProfile')}</span>
            </button>
          )}

          {activeArtisan && (
            <button
              type="button"
              onClick={() => onViewPublicStorefront(activeArtisan)}
              className="whitespace-nowrap rounded-lg border border-[#DFD3BF] bg-white px-4 py-2 text-xs font-semibold text-[#3E342B] hover:bg-[#E9DDC8]"
            >
              {t('dashboard.previewPublicStorefront')}
            </button>
          )}
        </div>
      </div>

      {/* 3 Low-Friction Overview Cards: Total Earnings, Active Orders, Custom Requests */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#DFD3BF] bg-white p-6">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6C5E52]">
            <span>{t('dashboard.totalEarnings')}</span>
            <IndianRupee className="h-4 w-4 text-[#5E5C3E]" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold tabular-nums text-[#3E342B]">
            ₹{totalEarningsINR.toLocaleString('en-IN')}
          </p>
          <p className="mt-1.5 text-xs text-[#6C5E52]">
            {t('dashboard.payoutNote')}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DFD3BF] bg-white p-6">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6C5E52]">
            <span>{t('dashboard.activeOrders')}</span>
            <Truck className="h-4 w-4 text-[#8B5E3C]" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold tabular-nums text-[#3E342B]">
            {activeOrdersCount}
          </p>
          <p className="mt-1.5 text-xs text-[#6C5E52]">
            {t('dashboard.ordersLiveCraftsCount', { orders: myOrders.length, crafts: myProducts.length })}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DFD3BF] bg-white p-6">
          <div className="flex items-center justify-between text-xs font-semibold text-[#6C5E52]">
            <span>{t('dashboard.customRequests')}</span>
            <Sparkles className="h-4 w-4 text-[#8B5E3C]" />
          </div>
          <p className="mt-3 font-mono text-3xl font-semibold tabular-nums text-[#3E342B]">
            {myCustomRequests.length}
          </p>
          <p className="mt-1.5 text-xs text-[#6C5E52]">
            {t('dashboard.coDesignedBriefs')}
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
            <h2 className="font-display text-xl font-semibold text-[#3E342B]">{t('dashboard.addNewCraftTitle')}</h2>
            <p className="mt-0.5 text-xs text-[#6C5E52]">
              {t('dashboard.addNewCraftSub')}
            </p>
          </div>

          {uploadSuccess && (
            <div className="flex items-center justify-between rounded-lg border border-[#A3A17A] bg-[#F1F0E4] px-3 py-2 text-xs font-medium text-[#3E342B]">
              <span>{uploadSuccess}</span>
              <button type="button" onClick={() => setUploadSuccess(null)} className="underline">
                {t('common.ok')}
              </button>
            </div>
          )}

          {uploadError && (
            <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              <span>{uploadError}</span>
              <button type="button" onClick={() => setUploadError(null)} className="underline">
                {t('common.dismiss')}
              </button>
            </div>
          )}

          <div>
            <label htmlFor="add-craft-title" className="block text-xs font-medium text-[#6C5E52]">
              {t('dashboard.craftTitleRequired')}
            </label>
            <input
              id="add-craft-title"
              type="text"
              required
              placeholder={t('dashboard.craftTitlePlaceholder')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="add-craft-cat" className="block text-xs font-medium text-[#6C5E52]">
                {t('dashboard.categoryLabel')}
              </label>
              <select
                id="add-craft-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as CraftCategory)}
                className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm"
              >
                <option value="Pottery">{t('common.categories.Pottery')}</option>
                <option value="Paintings & Drawings">{t('common.categories.Paintings & Drawings')}</option>
                <option value="Wood & Brass">{t('common.categories.Wood & Brass')}</option>
                <option value="Textiles">{t('common.categories.Textiles')}</option>
                <option value="Gifts">{t('common.categories.Gifts')}</option>
                <option value="Trash into Art">{t('common.categories.Trash into Art')}</option>
              </select>
            </div>
            <div>
              <label htmlFor="add-craft-price" className="block text-xs font-medium text-[#6C5E52]">
                {t('dashboard.priceRequired')}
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="add-craft-stock" className="block text-xs font-medium text-[#6C5E52]">
                {t('dashboard.stockLabel')}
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
                {t('dashboard.dimensionsLabel')}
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
                {t('dashboard.craftingHoursLabel')}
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
            <p className="text-xs font-semibold text-[#5E5C3E]">{t('dashboard.craftDnaFieldsTitle')}</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-medium text-[#6C5E52]">{t('dashboard.materialsLabel')}</label>
                <input
                  type="text"
                  value={materialsText}
                  onChange={(e) => setMaterialsText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#6C5E52]">
                  {t('dashboard.traditionalTechniqueLabel')}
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
                {t('dashboard.regionOriginHint')}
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
            <label className="block text-xs font-medium text-[#6C5E52]">{t('dashboard.shortCraftStoryLabel')}</label>
            <textarea
              rows={2}
              placeholder={t('dashboard.shortCraftStoryPlaceholder')}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm"
            />
          </div>

          {/* Photo Upload + 3D Form Preset */}
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs font-medium text-[#3E342B] hover:bg-[#E9DDC8]">
              <ImagePlus className="h-4 w-4 text-[#8B5E3C]" />
              <span>{uploadedImageUrl ? t('dashboard.photoAttached') : t('dashboard.uploadPhoto')}</span>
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
              <option value="blue-pottery-urn">{t('dashboard.plateLabel.blue-pottery-urn')}</option>
              <option value="dhokra-brass-bull">{t('dashboard.plateLabel.dhokra-brass-bull')}</option>
              <option value="channapatna-bowls">{t('dashboard.plateLabel.channapatna-bowls')}</option>
              <option value="madhubani-painting">{t('dashboard.plateLabel.madhubani-painting')}</option>
              <option value="upcycled-textile-bag">{t('dashboard.plateLabel.upcycled-textile-bag')}</option>
              <option value="ajrakh-textile-stole">{t('dashboard.plateLabel.ajrakh-textile-stole')}</option>
              <option value="pattachitra-scroll">{t('dashboard.plateLabel.pattachitra-scroll')}</option>
              <option value="trash-seaglass-lamp">{t('dashboard.plateLabel.trash-seaglass-lamp')}</option>
            </select>

            <select
              value={shape}
              onChange={(e) => setShape(e.target.value as ThreeDShape)}
              aria-label="3D shape"
              className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-2 text-xs"
            >
              <option value="vase">{t('dashboard.shapeLabel.vase')}</option>
              <option value="lamp">{t('dashboard.shapeLabel.lamp')}</option>
              <option value="bowl">{t('dashboard.shapeLabel.bowl')}</option>
              <option value="sculpture">{t('dashboard.shapeLabel.sculpture')}</option>
              <option value="plate">{t('dashboard.shapeLabel.plate')}</option>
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
              <span>{t('common.customizable')}</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={isTrashToArt}
                onChange={(e) => setIsTrashToArt(e.target.checked)}
                className="accent-[#8B5E3C]"
              />
              <span>{t('dashboard.upcycledOption')}</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={publishing}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#8B5E3C] px-4 py-3 text-sm font-semibold text-white hover:bg-[#744C2F] disabled:opacity-60"
          >
            <PlusCircle className="h-4 w-4" />
            <span>{publishing ? t('dashboard.publishing') : t('dashboard.publishCraftBtn')}</span>
          </button>
        </form>

        {/* Right: Order & Custom Request Manager */}
        <div className="space-y-6 lg:col-span-7">
          <div className="space-y-4 rounded-2xl border border-[#DFD3BF] bg-white p-6">
            <div className="border-b border-[#E9DDC8] pb-3">
              <h2 className="font-display text-xl font-semibold text-[#3E342B]">
                {t('dashboard.orderManagerTitle')}
              </h2>
              <p className="mt-0.5 text-xs text-[#6C5E52]">
                {t('dashboard.orderManagerSub')}
              </p>
            </div>

            {myOrders.length === 0 ? (
              <p className="rounded-lg bg-[#F7F2E8] p-6 text-center text-sm text-[#6C5E52]">
                {t('dashboard.noOrdersForWorkshop', { workshop: activeArtisan?.workshopName ?? '' })}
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
                          <span className="font-semibold text-[#8B5E3C]">
                            {t(`common.orderStatuses.${order.status}`, { defaultValue: order.status })}
                          </span> ·{' '}
                          <span className="text-[#5E5C3E]">
                            {t(`common.paymentStatuses.${order.paymentStatus}`, { defaultValue: order.paymentStatus })}
                          </span>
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
                            key={action.key}
                            type="button"
                            onClick={() => handleSaveOrder(order, action.status, action.note)}
                            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                              isActive
                                ? 'bg-[#8B5E3C] text-white'
                                : 'border border-[#DFD3BF] bg-white text-[#3E342B] hover:border-[#8B5E3C] hover:text-[#8B5E3C]'
                            }`}
                          >
                            {t(`dashboard.orderActions.${action.key}`, { defaultValue: action.label })}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        placeholder={t('dashboard.progressNotePlaceholder')}
                        value={orderNotes[order.id] ?? order.artisanNote}
                        onChange={(e) =>
                          setOrderNotes({ ...orderNotes, [order.id]: e.target.value })
                        }
                        className="min-w-0 w-full flex-1 rounded-lg border border-[#DFD3BF] bg-white px-3 py-2 text-xs sm:min-w-[200px]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveOrder(order, order.status)}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#3E342B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3A3536]"
                      >
                        {orderSavedId === order.id ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>{t('common.saved')}</span>
                          </>
                        ) : (
                          <>
                            <PackageCheck className="h-3.5 w-3.5" />
                            <span>{t('dashboard.updateNoteBtn')}</span>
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
                {t('dashboard.customRequestsTitle', { count: myCustomRequests.length })}
              </h3>
              <span className="text-xs font-medium text-[#5E5C3E]">{t('dashboard.customRequestsSub')}</span>
            </div>

            {myCustomRequests.length === 0 ? (
              <p className="rounded-lg bg-[#F7F2E8] p-5 text-center text-xs text-[#6C5E52]">
                {t('dashboard.noCustomRequests')}
              </p>
            ) : (
              myCustomRequests.map((req) => {
                const blueprint = req.threeDConfig?.designBlueprint;
                const isExpanded = expandedCustomRequestId === req.id;
                const isConceptVisual = req.threeDConfig?.previewMode === 'concept_visual' && Boolean(blueprint);

                return (
                  <div
                    key={req.id}
                    className="space-y-3 rounded-xl border border-[#DFD3BF] bg-[#F7F2E8] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-xs text-[#6C5E52]">
                          {req.id} · {req.buyerName} · {req.dimensionsText}
                        </p>
                        <p className="font-display text-base font-semibold text-[#3E342B]">
                          {req.title}
                        </p>
                        <p className="mt-1 text-xs text-[#6C5E52]">{req.prompt}</p>
                        {req.customNotes && req.customNotes !== req.prompt && (
                          <p className="mt-1 text-xs text-[#3E342B]">
                            <span className="font-semibold">{t('dashboard.artisanInstructionsLabel')}</span> {req.customNotes}
                          </p>
                        )}
                        {blueprint && (
                          <p className="mt-1 text-[11px] font-medium text-[#5E5C3E]">
                            {blueprint.suggestedMaterial} · {blueprint.finishAndTexture}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1.5">
                        <span className="font-mono text-sm font-semibold tabular-nums text-[#3E342B]">
                          ₹{req.estimatedPriceINR.toLocaleString('en-IN')}
                        </span>
                        {req.threeDConfig && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCustomRequestId((prev) =>
                                prev === req.id ? null : req.id,
                              )
                            }
                            className="rounded-md border border-[#DFD3BF] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#8B5E3C] hover:border-[#8B5E3C]"
                          >
                            {isExpanded
                              ? t('dashboard.hideDesignVisual')
                              : isConceptVisual
                                ? t('dashboard.viewConceptBlueprint')
                                : t('dashboard.inspect3dDesign')}
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && req.threeDConfig && (
                      <div className="pt-1">
                        {isConceptVisual && blueprint ? (
                          <ConceptBlueprintView blueprint={blueprint} heightClass="min-h-[320px]" />
                        ) : (
                          <Craft3DViewer
                            config={req.threeDConfig}
                            title={req.title}
                            heightClass="h-[300px]"
                          />
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        [
                          { key: 'accept', label: 'Accept Request', value: 'Accepted' },
                          { key: 'crafting', label: 'Mark Crafting', value: 'In Crafting' },
                          { key: 'ready', label: 'Ready to Ship', value: 'Completed' },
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
                          {t(`dashboard.customActions.${btn.key}`, { defaultValue: btn.label })}
                        </button>
                      ))}
                      {customRequestSavedId === req.id && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#5E5C3E]">
                          <Check className="h-3.5 w-3.5" />
                          <span>{t('common.saved')}</span>
                        </span>
                      )}
                    </div>
                    {customRequestErrors[req.id] && (
                      <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800">
                        {customRequestErrors[req.id]}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Bottom Storefront Catalog Quick-Edit Strip */}
      <div className="space-y-4 rounded-2xl border border-[#DFD3BF] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-[#3E342B]">
            {t('dashboard.listedCraftsTitle', { count: myProducts.length })}
          </h2>
          {catalogActionNotice && (
            <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-900">
              <Check className="h-3.5 w-3.5 text-emerald-700" />
              <span>{catalogActionNotice}</span>
              <button
                type="button"
                onClick={() => setCatalogActionNotice(null)}
                className="font-semibold text-emerald-800 underline hover:no-underline"
              >
                {t('common.dismiss')}
              </button>
            </div>
          )}
        </div>

        {myProducts.length === 0 ? (
          <p className="rounded-xl bg-[#F7F2E8] p-6 text-center text-sm text-[#6C5E52]">
            {t('dashboard.noListedCrafts')}
          </p>
        ) : (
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
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-[#6C5E52]">
                        {t(`common.categories.${product.category}`, { defaultValue: product.category })}
                      </p>
                      <h3 className="font-display text-base font-semibold text-[#3E342B]">
                        {product.title}
                      </h3>
                    </div>
                    {isAuthenticatedSeller && onDeleteProduct && (
                      <button
                        type="button"
                        disabled={deletingProductId === product.id}
                        onClick={() => {
                          setDeleteModalError(null);
                          setProductToDelete(product);
                        }}
                        aria-label={`${t('common.delete')} ${product.title}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>{deletingProductId === product.id ? t('common.deleting') : t('common.delete')}</span>
                      </button>
                    )}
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
                    <label className="text-[11px] text-[#6C5E52]">{t('dashboard.qtyLabel')}</label>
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
                      <span>{catalogSavedId === product.id ? t('common.saved') : t('common.save')}</span>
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
        )}
      </div>

      {/* Delete Product Confirmation Dialog (Authenticated Artisans Only) */}
      {productToDelete && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-product-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#DFD3BF] bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3
                  id="delete-product-modal-title"
                  className="font-display text-lg font-semibold text-[#3E342B]"
                >
                  {t('dashboard.deleteDialogTitle', { title: productToDelete.title })}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#6C5E52]">
                  {t('dashboard.deleteDialogBody', { title: productToDelete.title })}
                </p>
              </div>
            </div>

            {deleteModalError && (
              <p
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
              >
                {deleteModalError}
              </p>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-2.5 border-t border-[#E9DDC8] pt-4">
              <button
                type="button"
                disabled={Boolean(deletingProductId)}
                onClick={() => {
                  setDeleteModalError(null);
                  setProductToDelete(null);
                }}
                className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-4 py-2 text-xs font-semibold text-[#3E342B] transition-colors hover:bg-[#E9DDC8] disabled:opacity-60"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={Boolean(deletingProductId)}
                onClick={() => void handleConfirmDeleteProduct()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deletingProductId ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{t('common.deleting')}</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{t('dashboard.confirmDeleteBtn')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
