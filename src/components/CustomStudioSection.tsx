import React, { useEffect, useState } from 'react';
import { CheckCircle2, ImagePlus, Loader2, Palette, Sliders, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Craft3DViewer } from './Craft3DViewer';
import type {
  AIDesignResponse,
  Artisan,
  CraftCategory,
  PaymentMethod,
  Product,
  ThreeDConfig,
  ThreeDMaterial,
  ThreeDMotif,
  ThreeDShape,
} from '../types/craftmitra';

interface CustomStudioSectionProps {
  artisans: Artisan[];
  seedProduct?: Product | null;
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

const DEFAULT_CONFIG: ThreeDConfig = {
  shape: 'vase',
  materialType: 'ceramic',
  patternMotif: 'floral',
  primaryHex: '#F7F5EE',
  secondaryHex: '#8B5E3C',
  accentHex: '#8B5E3C',
  heightScale: 1.1,
  widthScale: 1.0,
  finishRoughness: 0.2,
};

export const CustomStudioSection: React.FC<CustomStudioSectionProps> = ({
  artisans,
  seedProduct,
  onSubmitCustomOrder,
  onNavigateOrders,
}) => {
  const { t } = useTranslation();
  const [prompt, setPrompt] = useState(
    'Tall Jaipur cobalt and ivory floral vase with a burnished brass rim for a sunlit entryway console',
  );
  const [category, setCategory] = useState<CraftCategory>('Pottery');
  const [materialPref, setMaterialPref] = useState('Glazed Ceramic & Brass');
  const [refImage, setRefImage] = useState<{ base64: string; mimeType: string; preview: string } | null>(null);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiConcept, setAiConcept] = useState<AIDesignResponse | null>(null);

  const [config, setConfig] = useState<ThreeDConfig>(DEFAULT_CONFIG);
  const [designTitle, setDesignTitle] = useState('Custom Mehrab Cobalt Vessel');
  const [selectedArtisanId, setSelectedArtisanId] = useState<string>(artisans[0]?.id ?? '');
  const [customNotes, setCustomNotes] = useState('');
  const [estimatedPriceINR, setEstimatedPriceINR] = useState(3850);

  // Order submission fields
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('Jaipur');
  const [pincode, setPincode] = useState('302001');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [checkoutMode, setCheckoutMode] = useState<'pay_now' | 'quote'>('pay_now');
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (seedProduct) {
      setConfig(seedProduct.threeDConfig);
      setDesignTitle(`Custom ${seedProduct.title}`);
      setSelectedArtisanId(seedProduct.artisanId);
      setCategory(seedProduct.category);
      setEstimatedPriceINR(Math.round(seedProduct.priceINR * 1.12));
      setPrompt(`Inspired by ${seedProduct.title}: ${seedProduct.description}`);
    }
  }, [seedProduct]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      if (commaIdx !== -1) {
        setRefImage({
          base64: result.slice(commaIdx + 1),
          mimeType: file.type || 'image/jpeg',
          preview: result,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateAIConcept = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/custom-design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          category,
          materialPreference: materialPref,
          imageBase64: refImage?.base64,
          imageMimeType: refImage?.mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate AI concept.');
      }
      const concept = data as AIDesignResponse;
      setAiConcept(concept);
      setDesignTitle(concept.title);
      setEstimatedPriceINR(concept.estimatedPriceINR || 4200);
      setCustomNotes(concept.artisanInstructions || '');
      if (artisans.some((a) => a.id === concept.recommendedArtisanId)) {
        setSelectedArtisanId(concept.recommendedArtisanId);
      }
      if (concept.threeDConfig) {
        setConfig(concept.threeDConfig);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI concept generation failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const computedDimensions = t('common.dimensionsCmFormat', {
    h: Math.round(22 * config.heightScale),
    w: Math.round(16 * config.widthScale),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!buyerName.trim() || (checkoutMode === 'pay_now' && !shippingAddress.trim())) {
      setSubmitError(t('product.customValidationRequired'));
      return;
    }
    setSubmitting(true);
    try {
      const result = await onSubmitCustomOrder({
        buyerName,
        buyerEmail,
        buyerPhone,
        shippingAddress,
        city,
        pincode,
        artisanId: selectedArtisanId,
        title: designTitle,
        category,
        prompt,
        customNotes,
        dimensionsText: computedDimensions,
        estimatedPriceINR,
        threeDConfig: config,
        createOrderNow: checkoutMode === 'pay_now',
        paymentMethod,
      });
      setSubmitSuccess(
        result.orderId
          ? t('product.commissionConfirmedPaid', { orderId: result.orderId })
          : t('product.customQuoteSentStudio'),
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : t('product.submitFailedError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left: AI Prompt + 3D Configurator Controls */}
        <div className="space-y-6 rounded-xl border border-[#DFD3BF] bg-white p-6 lg:col-span-5">
          <div>
            <p className="text-xs font-medium text-[#8B5E3C]">{t('product.coCreateWithMaster')}</p>
            <h3 className="mt-1 font-display text-xl font-semibold text-[#3E342B]">
              {t('product.customizerHeading')}
            </h3>
          </div>

          <div className="space-y-3 border-b border-[#E9DDC8] pb-5">
            <label htmlFor="ai-custom-prompt" className="block text-xs font-semibold text-[#3E342B]">
              {t('product.describeCustomPromptLabel')}
            </label>
            <textarea
              id="ai-custom-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={t('product.describeColorsMotifs')}
              className="w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="custom-category" className="block text-xs text-[#6C5E52]">
                  {t('product.craftCategoryLabel')}
                </label>
                <select
                  id="custom-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CraftCategory)}
                  className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-2 text-xs font-medium text-[#3E342B]"
                >
                  <option value="Pottery">{t('common.categories.Pottery')}</option>
                  <option value="Wood & Brass">{t('common.categories.Wood & Brass')}</option>
                  <option value="Paintings & Drawings">{t('common.categories.Paintings')}</option>
                  <option value="Textiles">{t('common.categories.Textiles')}</option>
                  <option value="Trash into Art">{t('common.categories.Trash into Art')}</option>
                  <option value="Gifts">{t('common.categories.Gifts')}</option>
                </select>
              </div>
              <div>
                <label htmlFor="custom-material-pref" className="block text-xs text-[#6C5E52]">
                  {t('product.materialLabel')}
                </label>
                <input
                  id="custom-material-pref"
                  type="text"
                  value={materialPref}
                  onChange={(e) => setMaterialPref(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-2 text-xs text-[#3E342B]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs font-medium text-[#3E342B] hover:bg-[#E9DDC8]">
                <ImagePlus className="h-3.5 w-3.5 text-[#8B5E3C]" />
                <span>
                  {refImage ? t('product.referenceAttached') : t('product.uploadInspirationPhoto')}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                disabled={aiLoading}
                onClick={handleGenerateAIConcept}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#8B5E3C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#744C2F] disabled:opacity-60"
              >
                {aiLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{t('product.designing3dConcept')}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{t('product.generateAiConcept')}</span>
                  </>
                )}
              </button>
            </div>

            {refImage && (
              <div className="flex items-center gap-3 rounded-lg bg-[#E9DDC8] p-2">
                <img
                  src={refImage.preview}
                  alt={t('product.referenceImageAttached')}
                  className="h-12 w-12 rounded object-cover"
                />
                <span className="flex-1 text-xs text-[#6C5E52]">
                  {t('product.referenceImageAttached')}
                </span>
                <button
                  type="button"
                  onClick={() => setRefImage(null)}
                  className="text-xs font-medium text-[#3E342B] underline"
                >
                  {t('common.clear')}
                </button>
              </div>
            )}

            {aiError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {aiError}
              </p>
            )}

            {aiConcept && (
              <div className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] p-3 text-xs">
                <p className="font-semibold text-[#3E342B]">
                  {aiConcept.title} · {aiConcept.craftTradition}
                </p>
                <p className="mt-1 leading-relaxed text-[#6C5E52]">{aiConcept.designNarrative}</p>
              </div>
            )}
          </div>

          {/* Direct 3D Parameters */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#3E342B]">
              <Sliders className="h-3.5 w-3.5 text-[#8B5E3C]" />
              <span>{t('product.fineTuneFormMaterialPalette')}</span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="min-w-0">
                <label className="block text-[11px] text-[#6C5E52]">{t('product.formLabel')}</label>
                <select
                  value={config.shape}
                  onChange={(e) => setConfig({ ...config, shape: e.target.value as ThreeDShape })}
                  className="mt-1 w-full min-w-0 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2 py-1.5 text-xs"
                >
                  <option value="vase">{t('product.studioShapes.vase')}</option>
                  <option value="lamp">{t('product.studioShapes.lamp')}</option>
                  <option value="bowl">{t('product.studioShapes.bowl')}</option>
                  <option value="sculpture">{t('product.studioShapes.sculpture')}</option>
                  <option value="plate">{t('product.studioShapes.plate')}</option>
                </select>
              </div>

              <div className="min-w-0">
                <label className="block text-[11px] text-[#6C5E52]">{t('product.materialLabel')}</label>
                <select
                  value={config.materialType}
                  onChange={(e) =>
                    setConfig({ ...config, materialType: e.target.value as ThreeDMaterial })
                  }
                  className="mt-1 w-full min-w-0 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2 py-1.5 text-xs"
                >
                  <option value="ceramic">{t('product.studioMaterials.ceramic')}</option>
                  <option value="brass">{t('product.studioMaterials.brass')}</option>
                  <option value="wood">{t('product.studioMaterials.wood')}</option>
                  <option value="recycled_glass">{t('product.studioMaterials.recycled_glass')}</option>
                  <option value="terracotta">{t('product.studioMaterials.terracotta')}</option>
                </select>
              </div>

              <div className="min-w-0">
                <label className="block text-[11px] text-[#6C5E52]">{t('product.motifLabel')}</label>
                <select
                  value={config.patternMotif}
                  onChange={(e) =>
                    setConfig({ ...config, patternMotif: e.target.value as ThreeDMotif })
                  }
                  className="mt-1 w-full min-w-0 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2 py-1.5 text-xs"
                >
                  <option value="floral">{t('product.studioMotifs.floral')}</option>
                  <option value="geometric">{t('product.studioMotifs.geometric')}</option>
                  <option value="tribal">{t('product.studioMotifs.tribal')}</option>
                  <option value="wave">{t('product.studioMotifs.wave')}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
              <label className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[#DFD3BF] px-2.5 py-1.5 text-xs">
                <span className="truncate">{t('product.bodyColorLabel')}</span>
                <input
                  type="color"
                  value={config.primaryHex}
                  onChange={(e) => setConfig({ ...config, primaryHex: e.target.value })}
                  className="h-5 w-7 shrink-0 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
              <label className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[#DFD3BF] px-2.5 py-1.5 text-xs">
                <span className="truncate">{t('product.motifLabel')}</span>
                <input
                  type="color"
                  value={config.secondaryHex}
                  onChange={(e) => setConfig({ ...config, secondaryHex: e.target.value })}
                  className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
              <label className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[#DFD3BF] px-2.5 py-1.5 text-xs">
                <span className="truncate">{t('product.trimLabel')}</span>
                <input
                  type="color"
                  value={config.accentHex}
                  onChange={(e) => setConfig({ ...config, accentHex: e.target.value })}
                  className="h-5 w-7 shrink-0 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-[11px] text-[#6C5E52]">
                  <span>{t('product.heightLabel')}</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(22 * config.heightScale)} {t('common.cmUnit')}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.35}
                  step={0.05}
                  value={config.heightScale}
                  onChange={(e) =>
                    setConfig({ ...config, heightScale: Number(e.target.value) })
                  }
                  className="mt-1 w-full accent-[#8B5E3C]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-[#6C5E52]">
                  <span>{t('product.widthLabel')}</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(16 * config.widthScale)} {t('common.cmUnit')}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.35}
                  step={0.05}
                  value={config.widthScale}
                  onChange={(e) =>
                    setConfig({ ...config, widthScale: Number(e.target.value) })
                  }
                  className="mt-1 w-full accent-[#8B5E3C]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right: Interactive 3D Viewport + Commission Form */}
        <div className="space-y-6 lg:col-span-7">
          <Craft3DViewer config={config} title={designTitle} heightClass="h-[420px]" />

          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-[#DFD3BF] bg-white p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E9DDC8] pb-4">
              <div>
                <p className="text-xs text-[#6C5E52]">
                  {t('product.customSizeHeader', { dims: computedDimensions })}
                </p>
                <h4 className="font-display text-lg font-semibold text-[#3E342B]">
                  {t('product.sendCustomBriefHeading')}
                </h4>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#6C5E52]">{t('product.directArtisanEstimate')}</p>
                <p className="font-mono text-xl font-semibold tabular-nums text-[#3E342B]">
                  ₹{estimatedPriceINR.toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            {submitSuccess ? (
              <div className="mt-5 rounded-lg border border-[#A3A17A] bg-[#F1F0E4] p-5">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#5E5C3E]" />
                  <div>
                    <p className="text-sm font-semibold text-[#3E342B]">{submitSuccess}</p>
                    <div className="mt-3 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={onNavigateOrders}
                        className="rounded-lg bg-[#8B5E3C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#744C2F]"
                      >
                        {t('product.openOrderTrackingArrow')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubmitSuccess(null)}
                        className="rounded-lg border border-[#DFD3BF] bg-white px-4 py-2 text-xs font-medium text-[#3E342B]"
                      >
                        {t('common.back')}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[#6C5E52]">
                      {t('product.pieceTitleLabel')}
                    </label>
                    <input
                      type="text"
                      value={designTitle}
                      onChange={(e) => setDesignTitle(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6C5E52]">
                      {t('product.craftCategoryLabel')}
                    </label>
                    <select
                      value={selectedArtisanId}
                      onChange={(e) => setSelectedArtisanId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B]"
                    >
                      {artisans.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.city})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#6C5E52]">
                    {t('product.personalizationNoteLabel')}
                  </label>
                  <input
                    type="text"
                    value={customNotes}
                    onChange={(e) => setCustomNotes(e.target.value)}
                    placeholder={t('product.specificBorderPlaceholder')}
                    className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    placeholder={t('product.yourFullNameRequired')}
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm"
                  />
                  <input
                    type="email"
                    placeholder={t('product.emailPlaceholder')}
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm"
                  />
                  <input
                    type="tel"
                    placeholder={t('product.phonePlaceholder')}
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 rounded-lg bg-[#E9DDC8] p-1">
                  <button
                    type="button"
                    onClick={() => setCheckoutMode('pay_now')}
                    className={`min-w-0 flex-1 rounded-md px-3 py-2 text-center text-xs font-semibold transition-colors sm:whitespace-nowrap ${
                      checkoutMode === 'pay_now'
                        ? 'bg-white text-[#3E342B] shadow-sm'
                        : 'text-[#6C5E52]'
                    }`}
                  >
                    {t('product.commissionPayNow')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCheckoutMode('quote')}
                    className={`min-w-0 flex-1 rounded-md px-3 py-2 text-center text-xs font-semibold transition-colors sm:whitespace-nowrap ${
                      checkoutMode === 'quote'
                        ? 'bg-white text-[#3E342B] shadow-sm'
                        : 'text-[#6C5E52]'
                    }`}
                  >
                    {t('product.requestArtisanQuote')}
                  </button>
                </div>

                {checkoutMode === 'pay_now' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      required
                      placeholder={t('product.deliveryStreetRequired')}
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm sm:col-span-2"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder={t('product.cityPlaceholder')}
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-2 text-sm"
                      />
                      <input
                        type="text"
                        placeholder={t('product.pinPlaceholder')}
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value)}
                        className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-2 text-sm font-mono"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <div className="flex flex-wrap gap-2">
                        {(['UPI', 'Card', 'NetBanking', 'Cash on Delivery'] as PaymentMethod[]).map(
                          (method) => (
                            <button
                              key={method}
                              type="button"
                              onClick={() => setPaymentMethod(method)}
                              className={`max-w-full rounded-lg border px-3 py-1.5 text-center text-xs font-medium sm:whitespace-nowrap ${
                                paymentMethod === method
                                  ? 'border-[#8B5E3C] bg-[#8B5E3C] text-white'
                                  : 'border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B]'
                              }`}
                            >
                              {t(`common.paymentMethods.${method}`, { defaultValue: method })}
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {submitError && (
                  <p className="text-xs font-medium text-red-700">{submitError}</p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8B5E3C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#744C2F] disabled:opacity-60"
                >
                  <Palette className="h-4 w-4" />
                  <span>
                    {submitting
                      ? t('product.sendingBrief')
                      : checkoutMode === 'pay_now'
                        ? t('product.payAndCommission', {
                            price: estimatedPriceINR.toLocaleString('en-IN'),
                          })
                        : t('product.sendCustomQuoteRequest')}
                  </span>
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};
