import React, { useEffect, useState } from 'react';
import {
  Box,
  Check,
  Layers,
  MapPin,
  Recycle,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CraftArtwork } from './CraftArtwork';
import { Craft3DViewer } from './Craft3DViewer';
import { CustomStudioSection } from './CustomStudioSection';
import type {
  Artisan,
  CraftCategory,
  PaymentMethod,
  Product,
  ThreeDConfig,
  UserSession,
} from '../types/craftmitra';

export type ProductDetailTab = 'overview' | '3d' | 'custom-ai';

interface ProductDetailModalProps {
  product: Product;
  artisan?: Artisan;
  localizedProduct?: Product;
  localizedArtisan?: Artisan;
  artisans: Artisan[];
  currentUser?: UserSession | null;
  initialTab?: ProductDetailTab;
  onClose: () => void;
  onAddToCart: (product: Product, customNote?: string) => void;
  onViewArtisan: (artisan: Artisan) => void;
  onSubmitCustomOrder: (payload: {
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
  }) => Promise<{ orderId?: string }>;
  onNavigateOrders: () => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  artisan,
  localizedProduct,
  localizedArtisan,
  artisans,
  currentUser = null,
  initialTab = 'overview',
  onClose,
  onAddToCart,
  onViewArtisan,
  onSubmitCustomOrder,
  onNavigateOrders,
}) => {
  const { t } = useTranslation();
  const displayProduct = localizedProduct ?? product;
  const displayArtisan = localizedArtisan ?? artisan;
  const [activeTab, setActiveTab] = useState<ProductDetailTab>(initialTab);
  const [customNote, setCustomNote] = useState('');
  const [addedFeedback, setAddedFeedback] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, product.id]);

  const isOwnListing = Boolean(
    currentUser?.hasSellerAccess &&
      currentUser.artisanId &&
      product.artisanId === currentUser.artisanId,
  );

  const handleAdd = () => {
    if (isOwnListing) return;
    onAddToCart(product, customNote.trim() || undefined);
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
    >
      <div className="relative max-h-[92vh] w-full max-w-6xl overflow-y-auto rounded-2xl border border-[#DFD3BF] bg-[#F7F2E8] shadow-xl">
        {/* Sticky Modal Top Header with Interactive Tabs */}
        <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4 border-b border-[#DFD3BF] bg-[#F7F2E8] px-4 py-4 sm:px-6">
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1 rounded-lg bg-[#E9DDC8] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`max-w-full rounded-md px-3.5 py-1.5 text-center text-xs font-semibold transition-colors sm:whitespace-nowrap ${
                activeTab === 'overview'
                  ? 'bg-white text-[#3E342B] shadow-sm'
                  : 'text-[#6C5E52] hover:text-[#3E342B]'
              }`}
            >
              {t('product.overviewCraftDnaTab')}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('3d')}
              className={`inline-flex max-w-full items-center gap-1.5 rounded-md px-3.5 py-1.5 text-center text-xs font-semibold transition-colors sm:whitespace-nowrap ${
                activeTab === '3d'
                  ? 'bg-white text-[#3E342B] shadow-sm'
                  : 'text-[#6C5E52] hover:text-[#3E342B]'
              }`}
            >
              <Box className="h-3.5 w-3.5 shrink-0" />
              <span>{t('product.threeDModelPreview')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('custom-ai')}
              className={`inline-flex max-w-full items-center gap-1.5 rounded-md px-3.5 py-1.5 text-center text-xs font-semibold transition-colors sm:whitespace-nowrap ${
                activeTab === 'custom-ai'
                  ? 'bg-white text-[#3E342B] shadow-sm'
                  : 'text-[#6C5E52] hover:text-[#3E342B]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>{t('product.aiCustomDesignTab')}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('product.closeProductModalAria')}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#DFD3BF] bg-white text-[#3E342B] hover:bg-[#E9DDC8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab 3: Dedicated AI Custom Design & 3D Co-Creation Studio inside Detail View */}
        {activeTab === 'custom-ai' ? (
          <div className="p-6">
            <CustomStudioSection
              artisans={artisans}
              seedProduct={product}
              onSubmitCustomOrder={onSubmitCustomOrder}
              onNavigateOrders={() => {
                onClose();
                onNavigateOrders();
              }}
            />
          </div>
        ) : (
          /* Tabs 1 & 2: Two-Column Product Detail + Craft DNA / 3D Viewer + Purchase Module */
          <div className="grid grid-cols-1 gap-8 p-4 sm:p-6 lg:grid-cols-12">
            {/* Left Column: Gallery or 3D Model + Craft DNA Breakdown */}
            <div className="min-w-0 space-y-6 lg:col-span-7">
              <div className="overflow-hidden rounded-xl border border-[#DFD3BF] bg-white">
                {activeTab === '3d' ? (
                  <Craft3DViewer
                    config={product.threeDConfig}
                    title={displayProduct.title}
                    heightClass="h-[420px]"
                  />
                ) : (
                  <CraftArtwork
                    artworkKey={product.artworkKey}
                    title={displayProduct.title}
                    imageDataUrl={product.imageDataUrl}
                    aspectClass="aspect-[4/3]"
                  />
                )}
              </div>

              {/* Craft DNA Provenance Ledger */}
              <div className="rounded-xl border border-[#DFD3BF] bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E9DDC8] pb-4">
                  <div>
                    <p className="text-xs font-medium text-[#6C5E52]">
                      {t('product.verifiedProvenanceLedger')}
                    </p>
                    <h3 className="font-display text-xl font-semibold text-[#3E342B]">
                      {t('product.verifiedCraftDna')}
                    </h3>
                  </div>
                  <span className="font-mono text-xs font-medium tabular-nums text-[#8B5E3C]">
                    {t('product.directToWorkshopPercent', {
                      percent: product.craftDna.artisanSharePercent,
                    })}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold text-[#3E342B]">
                      {t('product.rawMaterialsLabel')}
                    </p>
                    <ul className="mt-1.5 space-y-1 text-sm text-[#6C5E52]">
                      {displayProduct.craftDna.materials.map((m) => (
                        <li key={m} className="flex items-start gap-2">
                          <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8B5E3C]" />
                          <span>{m}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-[#3E342B]">
                      {t('product.traditionalTechniques')}
                    </p>
                    <ul className="mt-1.5 space-y-1 text-sm text-[#6C5E52]">
                      {displayProduct.craftDna.techniques.map((tech) => (
                        <li key={tech} className="flex items-start gap-2">
                          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8B5E3C]" />
                          <span>{tech}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[#E9DDC8] pt-4 sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-[#6C5E52]">{t('product.craftingTimeLabel')}</p>
                    <p className="mt-0.5 font-mono text-sm font-medium tabular-nums text-[#3E342B]">
                      {t('product.hoursByHand', { hours: product.craftDna.laborHours })}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#6C5E52]">{t('product.dimensionsShortLabel')}</p>
                    <p className="mt-0.5 font-mono text-sm font-medium tabular-nums text-[#3E342B]">
                      {product.dimensions}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#6C5E52]">{t('product.dispatchWindowLabel')}</p>
                    <p className="mt-0.5 font-mono text-sm font-medium tabular-nums text-[#3E342B]">
                      {t('product.daysWeight', {
                        days: product.leadTimeDays,
                        grams: product.weightGrams,
                      })}
                    </p>
                  </div>
                </div>

                {product.isTrashToArt && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-lg bg-[#E9DDC8] p-3 text-xs text-[#3E342B]">
                    <Recycle className="mt-0.5 h-4 w-4 shrink-0 text-[#5E5C3E]" />
                    <div>
                      <span className="font-semibold">{t('product.trashImpactLabel')} </span>
                      <span>
                        {displayProduct.craftDna.sustainabilityNote}
                        {product.craftDna.wasteDivertedKg
                          ? t('product.reclaimedKgParens', {
                              kg: product.craftDna.wasteDivertedKg,
                            })
                          : ''}
                      </span>
                    </div>
                  </div>
                )}

                <div className="mt-5 border-t border-[#E9DDC8] pt-4">
                  <p className="text-xs font-semibold text-[#3E342B]">
                    {t('product.whyHandmadeOutlasts')}
                  </p>
                  <div className="mt-2.5 overflow-hidden rounded-lg border border-[#DFD3BF]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#E9DDC8] text-[#3E342B]">
                        <tr>
                          <th className="px-3 py-2 font-semibold">
                            {t('product.craftMitraDirectColumn')}
                          </th>
                          <th className="px-3 py-2 font-semibold text-[#6C5E52]">
                            {t('product.colMassProduced')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E9DDC8] bg-white">
                        {displayProduct.craftDna.massProducedContrast.map((row, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-2.5 font-medium text-[#3E342B]">
                              {row.craftMitra}
                            </td>
                            <td className="px-3 py-2.5 text-[#6C5E52]">{row.massProduced}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Contiguous Purchase Module */}
            <div className="space-y-6 lg:col-span-5">
              <div className="sticky top-24 rounded-xl border border-[#DFD3BF] bg-white p-6">
                <p className="text-xs font-medium text-[#6C5E52]">
                  {product.stock > 0
                    ? t('product.readyInWorkshop', { count: product.stock })
                    : t('common.madeToOrder')}
                  {product.customizable ? ` · ${t('common.customizable')}` : ''}
                </p>

                <h2
                  id="pdp-title"
                  className="mt-1.5 font-display text-2xl font-semibold text-[#3E342B]"
                >
                  {displayProduct.title}
                </h2>
                <p className="mt-1 text-sm text-[#6C5E52]">{displayProduct.subtitle}</p>

                <div className="mt-4 flex items-baseline justify-between border-y border-[#E9DDC8] py-4">
                  <span className="font-mono text-2xl font-semibold tabular-nums text-[#3E342B]">
                    ₹{product.priceINR.toLocaleString('en-IN')}
                  </span>
                  <span className="text-xs text-[#6C5E52]">
                    {t('product.freeShippingThreshold')}
                  </span>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-[#3E342B]">
                  {displayProduct.description}
                </p>

                {artisan && displayArtisan && (
                  <div className="mt-5 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-[#6C5E52]">
                          {t(`common.galleryTypes.${artisan.galleryType}`, {
                            defaultValue: artisan.galleryType,
                          })}
                        </p>
                        <p className="font-display text-base font-semibold text-[#3E342B]">
                          {displayArtisan.name}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-[#6C5E52]">
                          <MapPin className="h-3.5 w-3.5" />
                          <span>
                            {displayArtisan.workshopName} · {displayArtisan.city}, {displayArtisan.state}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onViewArtisan(artisan)}
                        className="whitespace-nowrap text-xs font-semibold text-[#8B5E3C] hover:underline"
                      >
                        {t('common.viewStorefront')}
                      </button>
                    </div>
                  </div>
                )}

                {product.customizable && (
                  <div className="mt-5">
                    <label
                      htmlFor="pdp-custom-note"
                      className="block text-xs font-semibold text-[#3E342B]"
                    >
                      {t('product.personalizationNoteLabel')}
                    </label>
                    <textarea
                      id="pdp-custom-note"
                      rows={2}
                      value={customNote}
                      onChange={(e) => setCustomNote(e.target.value)}
                      placeholder={t('product.personalizationPlaceholder')}
                      className="mt-1.5 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] placeholder:text-[#8A7B6D] focus:border-[#8B5E3C] focus:outline-none"
                    />
                  </div>
                )}

                <div className="mt-6 space-y-3">
                  <button
                    type="button"
                    disabled={isOwnListing}
                    onClick={handleAdd}
                    className={`flex w-full items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold transition-colors ${
                      isOwnListing
                        ? 'cursor-not-allowed border border-[#DFD3BF] bg-[#E9DDC8] text-[#6C5E52] opacity-75'
                        : 'bg-[#8B5E3C] text-white hover:bg-[#744C2F]'
                    }`}
                  >
                    {isOwnListing ? (
                      <span>{t('product.ownListingDisabledBtn')}</span>
                    ) : addedFeedback ? (
                      <>
                        <Check className="h-4 w-4" />
                        <span>{t('product.addedToBagBtn')}</span>
                      </>
                    ) : (
                      <span>
                        {t('product.addToBagPriceBtn', {
                          price: product.priceINR.toLocaleString('en-IN'),
                        })}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('custom-ai')}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-5 py-2.5 text-sm font-medium text-[#3E342B] transition-colors hover:bg-[#E9DDC8]"
                  >
                    <Sparkles className="h-4 w-4 text-[#8B5E3C]" />
                    <span>{t('product.openCustomizerDrawerBtn')}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
