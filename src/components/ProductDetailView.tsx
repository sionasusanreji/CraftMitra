import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Box,
  Check,
  CheckCircle2,
  Clock,
  ImagePlus,
  Layers,
  Loader2,
  MapPin,
  Palette,
  Recycle,
  ShieldCheck,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CraftArtwork } from './CraftArtwork';
import { Craft3DViewer } from './Craft3DViewer';
import {
  computeCraftDimensions,
  parseCraftConceptFromPrompt,
} from '../utils/craftConceptParser';
import { computeDesignConfigKey } from '../utils/designConfigKey';
import type {
  Artisan,
  CraftCategory,
  PaymentMethod,
  Product,
  SavedCustomDesign,
  StudioCraftId,
  StudioSizeId,
  SurfaceFinishType,
  ThreeDConfig,
  ThreeDMaterial,
  ThreeDMotif,
  ThreeDShape,
  UserSession,
} from '../types/craftmitra';

interface ProductDetailViewProps {
  product: Product;
  artisan?: Artisan;
  artisans: Artisan[];
  localizedProduct?: Product;
  localizedArtisan?: Artisan;
  currentUser?: UserSession | null;
  initialOpenCustomizer?: boolean;
  backLabel?: string;
  onBackToMarketplace: () => void;
  onAddToCart: (product: Product, customNote?: string) => void;
  onViewArtisan: (artisan: Artisan) => void;
  onRequestAuth?: (
    prompt: string,
    onAuthenticated: (session: UserSession) => void,
  ) => void;
  onSaveDesign?: (
    design: Omit<SavedCustomDesign, 'id' | 'savedAt'>,
    sessionOverride?: UserSession,
  ) => void;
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
  onOpenOrderTracking: () => void;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  product,
  artisan,
  artisans,
  localizedProduct,
  localizedArtisan,
  currentUser = null,
  initialOpenCustomizer = false,
  backLabel,
  onBackToMarketplace,
  onAddToCart,
  onViewArtisan,
  onRequestAuth,
  onSaveDesign,
  onSubmitCustomOrder,
  onOpenOrderTracking,
}) => {
  const { t } = useTranslation();
  const displayProduct = localizedProduct ?? product;
  const displayArtisan = localizedArtisan ?? artisan;
  const resolvedBackLabel = backLabel || t('common.backToMarketplace');
  const [stageMode, setStageMode] = useState<'photo' | '3d'>('photo');
  const [customizerOpen, setCustomizerOpen] = useState(initialOpenCustomizer);
  const [customNote, setCustomNote] = useState('');
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [designSavedFeedback, setDesignSavedFeedback] = useState(false);

  // AI Customizer Drawer State
  const [aiPrompt, setAiPrompt] = useState(
    `Bespoke ${product.title} with warm terracotta and muted brass border accents`,
  );
  const [refImage, setRefImage] = useState<{
    base64: string;
    mimeType: string;
    preview: string;
  } | null>(null);
  const [config, setConfig] = useState<ThreeDConfig>(product.threeDConfig);
  const [designTitle, setDesignTitle] = useState(`Custom ${product.title}`);
  const [aiNarrative, setAiNarrative] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [estimatedCustomPrice, setEstimatedCustomPrice] = useState(
    Math.round(product.priceINR * 1.12),
  );
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [pincode, setPincode] = useState('400001');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [commissionMode, setCommissionMode] = useState<'pay_now' | 'quote'>('pay_now');
  const [submittingCustom, setSubmittingCustom] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);
  const [customSuccess, setCustomSuccess] = useState<string | null>(null);
  const [manualShapeOverride, setManualShapeOverride] = useState<ThreeDShape | null>(null);

  useEffect(() => {
    const initialPrompt = `Bespoke ${product.title} with custom artisan detailing`;
    const initialParsed = parseCraftConceptFromPrompt(initialPrompt, { product });
    setManualShapeOverride(null);
    setConfig({
      ...product.threeDConfig,
      shape: product.threeDConfig.shape || initialParsed.shape,
    });
    setDesignTitle(`Custom ${product.title}`);
    setAiPrompt(initialPrompt);
    setEstimatedCustomPrice(Math.round(product.priceINR * 1.12));
    setAiNarrative(null);
    setCustomSuccess(null);
    setCustomError(null);
  }, [product.id]);

  useEffect(() => {
    setCustomizerOpen(initialOpenCustomizer);
  }, [initialOpenCustomizer]);

  useEffect(() => {
    if (currentUser) {
      setBuyerName((prev) => prev || currentUser.name);
      if (currentUser.emailOrPhone.includes('@')) {
        setBuyerEmail((prev) => prev || currentUser.emailOrPhone);
      }
    }
  }, [currentUser]);

  const parsedConcept = useMemo(
    () =>
      parseCraftConceptFromPrompt(aiPrompt, {
        product,
        currentConfig: config,
        overrideShape: manualShapeOverride,
      }),
    [aiPrompt, product, config, manualShapeOverride],
  );

  const handlePromptChange = (nextPrompt: string) => {
    setManualShapeOverride(null);
    setAiPrompt(nextPrompt);
    const parsed = parseCraftConceptFromPrompt(nextPrompt, {
      product,
      currentConfig: config,
      overrideShape: null,
    });
    setConfig((prev) => ({
      ...prev,
      shape: parsed.shape,
      materialType: parsed.materialType,
      patternMotif: parsed.patternMotif,
      primaryHex: parsed.primaryHex,
      secondaryHex: parsed.secondaryHex,
      accentHex: parsed.accentHex,
      finishRoughness: parsed.finishRoughness,
    }));
    setDesignTitle(
      parsed.matchedSpecificShape ? `Custom ${parsed.itemType}` : 'Custom Craft Concept',
    );
    setEstimatedCustomPrice(parsed.estimatedPriceINR);
  };

  // Price transparency math
  const artisanSharePercent = product.craftDna.artisanSharePercent || 88;
  const artisanShareINR = Math.round((product.priceINR * artisanSharePercent) / 100);
  const packagingINR = Math.round(product.priceINR * 0.07);
  const platformINR = Math.max(0, product.priceINR - artisanShareINR - packagingINR);
  const retailEquivalentINR = Math.round(product.priceINR * 2.6);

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

  const handleRefImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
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

  const handleGeneratePreview = async () => {
    if (aiLoading) return;
    setAiLoading(true);
    setCustomError(null);
    try {
      await new Promise<void>((resolve) => setTimeout(resolve, 1200));

      const localParsed = parseCraftConceptFromPrompt(aiPrompt, {
        product,
        currentConfig: config,
        overrideShape: manualShapeOverride,
      });

      const simulatedConfig: ThreeDConfig = {
        ...config,
        shape: localParsed.shape,
        materialType: localParsed.materialType,
        patternMotif: localParsed.patternMotif,
        primaryHex: localParsed.primaryHex,
        secondaryHex: localParsed.secondaryHex,
        accentHex: localParsed.accentHex,
        finishRoughness: localParsed.finishRoughness,
      };
      setConfig(simulatedConfig);
      setDesignTitle(
        localParsed.matchedSpecificShape
          ? `Custom ${localParsed.itemType}`
          : 'Custom Craft Concept',
      );
      setAiNarrative(
        localParsed.matchedSpecificShape
          ? `Concept updated for ${artisan?.workshopName ?? 'our artisan studio'}: ${localParsed.itemType} in ${localParsed.suggestedCraftStyle} featuring ${localParsed.materialLabel} and ${localParsed.patternMotif} motifs.`
          : `Custom craft concept created from your prompt ("${aiPrompt.trim()}") with ${localParsed.colorTags.map((c) => c.name).join(', ')} tones and ${localParsed.materialLabel}.`,
      );
      setEstimatedCustomPrice(localParsed.estimatedPriceINR);
    } finally {
      setAiLoading(false);
    }
  };

  const computedDimensions = computeCraftDimensions(
    config.shape,
    config.heightScale,
    config.widthScale,
  );

  const mapShapeToCraftType = (shape: ThreeDShape): { id: StudioCraftId; label: string } => {
    if (shape === 'lamp') return { id: 'lamp', label: 'Table Lamp' };
    if (shape === 'textile') return { id: 'textile', label: 'Woven Rug' };
    if (shape === 'sculpture') return { id: 'sculpture', label: 'Brass / Wood Sculpture' };
    if (shape === 'tote') return { id: 'tote', label: 'Artisan Tote Bag' };
    return { id: 'vase', label: 'Pot / Vase' };
  };

  const mapMaterialToFinish = (): { id: SurfaceFinishType; label: string } => {
    if (config.surfaceFinish === 'matte_clay' || config.materialType === 'terracotta') {
      return { id: 'matte_clay', label: 'Matte Clay' };
    }
    if (config.surfaceFinish === 'hammered_brass' || config.materialType === 'brass') {
      return { id: 'hammered_brass', label: 'Hammered Brass' };
    }
    if (config.surfaceFinish === 'polished_rosewood' || config.materialType === 'wood') {
      return { id: 'polished_rosewood', label: 'Polished Rosewood' };
    }
    if (config.surfaceFinish === 'raw_handloom') {
      return { id: 'raw_handloom', label: 'Raw Handloom Weave' };
    }
    return { id: 'glazed_ceramic', label: 'Glazed Ceramic' };
  };

  const executeSaveDesign = (sessionOverride?: UserSession) => {
    if (!onSaveDesign) return;
    const craftMeta = mapShapeToCraftType(config.shape);
    const finishMeta = mapMaterialToFinish();
    const resolvedSize: StudioSizeId =
      config.heightScale < 0.92 ? 'Small' : config.heightScale > 1.12 ? 'Large' : 'Medium';
    const motifValue = config.patternMotif;
    const densityValue = config.patternDensity ?? 1.1;

    onSaveDesign(
      {
        configKey: computeDesignConfigKey({
          craftType: craftMeta.id,
          primaryColor: config.primaryHex,
          accentColor: config.accentHex,
          finish: finishMeta.id,
          motif: motifValue,
          patternDensity: densityValue,
          size: resolvedSize,
          customDimensions: computedDimensions,
          productionBrief: aiPrompt,
        }),
        title: designTitle,
        craftType: craftMeta.id,
        craftLabel: craftMeta.label,
        category: product.category,
        primaryColor: config.primaryHex,
        accentColor: config.accentHex,
        finish: finishMeta.id,
        finishLabel: finishMeta.label,
        motif: motifValue,
        motifLabel: motifValue.charAt(0).toUpperCase() + motifValue.slice(1),
        patternDensity: densityValue,
        size: resolvedSize,
        customDimensions: computedDimensions,
        productionBrief: aiPrompt,
        estimatedPriceINR: estimatedCustomPrice,
        lampGlowEnabled: config.lampGlowEnabled,
        artisanId: product.artisanId,
      },
      sessionOverride,
    );
    setDesignSavedFeedback(true);
    setTimeout(() => setDesignSavedFeedback(false), 2400);
  };

  const handleSaveDesignClick = () => {
    if (!currentUser && onRequestAuth) {
      onRequestAuth(t('product.signInToSaveDesign'), (session) => {
        executeSaveDesign(session);
      });
      return;
    }
    executeSaveDesign();
  };

  const executeCommissionSubmit = async (sessionOverride?: UserSession) => {
    setCustomError(null);
    const activeUser = sessionOverride ?? currentUser;
    const effectiveName = buyerName.trim() || activeUser?.name || '';
    const effectiveEmail =
      buyerEmail.trim() ||
      (activeUser?.emailOrPhone?.includes('@') ? activeUser.emailOrPhone : '');

    if (effectiveName && !buyerName.trim()) setBuyerName(effectiveName);
    if (effectiveEmail && !buyerEmail.trim()) setBuyerEmail(effectiveEmail);

    if (!effectiveName) {
      setCustomError(t('product.nameRequiredError'));
      return;
    }
    if (commissionMode === 'pay_now' && !shippingAddress.trim()) {
      setCustomError(t('product.addressRequiredError'));
      return;
    }
    setSubmittingCustom(true);
    try {
      const targetArtisanId = artisan?.id || artisans[0]?.id || product.artisanId;
      const result = await onSubmitCustomOrder({
        buyerName: effectiveName,
        buyerEmail: effectiveEmail,
        buyerPhone,
        shippingAddress,
        city,
        pincode,
        artisanId: targetArtisanId,
        title: designTitle,
        category: product.category,
        prompt: aiPrompt,
        customNotes: customNote || aiNarrative || aiPrompt,
        dimensionsText: computedDimensions,
        estimatedPriceINR: estimatedCustomPrice,
        threeDConfig: config,
        createOrderNow: commissionMode === 'pay_now',
        paymentMethod,
      });
      setCustomSuccess(
        result.orderId
          ? t('product.confirmOrderSuccess', {
              orderId: result.orderId,
              workshop: displayArtisan?.workshopName ?? t('product.workshopFallback'),
            })
          : t('product.sendRequestSuccess', {
              workshop: displayArtisan?.workshopName ?? t('product.workshopFallback'),
            }),
      );
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : t('product.submitFailedError'));
    } finally {
      setSubmittingCustom(false);
    }
  };

  const handleCommissionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser && onRequestAuth) {
      onRequestAuth(t('product.signInToSubmitBrief'), (session) => {
        void executeCommissionSubmit(session);
      });
      return;
    }
    await executeCommissionSubmit();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Top Breadcrumb & Back to Marketplace */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[#DFD3BF] pb-4">
        <button
          type="button"
          onClick={onBackToMarketplace}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#DFD3BF] bg-white px-4 py-2 text-xs font-semibold text-[#3E342B] transition-colors hover:bg-[#E9DDC8]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{resolvedBackLabel}</span>
        </button>

        <div className="flex items-center gap-2 text-xs text-[#6C5E52]">
          <span>{t(`common.categories.${product.category}`, { defaultValue: product.category })}</span>
          <span aria-hidden="true">·</span>
          <span>{displayProduct.craftDna.origin}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Toggleable Photo / 3D Model Preview + Craft DNA */}
        <div className="space-y-6 lg:col-span-7">
          {/* Visual Stage with Clean Toggle */}
          <div className="overflow-hidden rounded-2xl border border-[#DFD3BF] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E9DDC8] px-5 py-3">
              <div className="flex items-center gap-1 rounded-lg bg-[#E9DDC8] p-1">
                <button
                  type="button"
                  onClick={() => setStageMode('photo')}
                  className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    stageMode === 'photo'
                      ? 'bg-white text-[#3E342B] shadow-sm'
                      : 'text-[#6C5E52] hover:text-[#3E342B]'
                  }`}
                >
                  {t('product.craftPhoto')}
                </button>
                <button
                  type="button"
                  onClick={() => setStageMode('3d')}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    stageMode === '3d'
                      ? 'bg-white text-[#3E342B] shadow-sm'
                      : 'text-[#6C5E52] hover:text-[#3E342B]'
                  }`}
                >
                  <Box className="h-3.5 w-3.5 text-[#8B5E3C]" />
                  <span>{t('product.threeDModelPreview')}</span>
                </button>
              </div>

              <span className="text-xs font-medium text-[#6C5E52]">
                {stageMode === '3d' ? t('product.dragRotateZoom') : product.dimensions}
              </span>
            </div>

            {stageMode === '3d' ? (
              <Craft3DViewer config={config} title={displayProduct.title} heightClass="h-[440px]" />
            ) : (
              <CraftArtwork
                artworkKey={product.artworkKey}
                title={displayProduct.title}
                imageDataUrl={product.imageDataUrl}
                aspectClass="aspect-[4/3]"
              />
            )}
          </div>

          {/* Structured Craft DNA Card */}
          <div className="rounded-2xl border border-[#DFD3BF] bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E9DDC8] pb-4">
              <div>
                <p className="text-xs font-semibold text-[#5E5C3E]">
                  {t('product.verifiedCraftDna')}
                </p>
                <h2 className="mt-0.5 font-display text-xl font-semibold text-[#3E342B]">
                  {t('product.materialsTechniqueTitle')}
                </h2>
              </div>
              <span className="font-mono text-xs font-semibold tabular-nums text-[#8B5E3C]">
                {t('product.directToWorkshopPercent', { percent: artisanSharePercent })}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="rounded-xl bg-[#F7F2E8] p-4 border border-[#DFD3BF]">
                <p className="text-xs font-semibold text-[#3E342B]">{t('product.materialsUsed')}</p>
                <ul className="mt-2 space-y-1.5 text-sm text-[#6C5E52]">
                  {displayProduct.craftDna.materials.map((m) => (
                    <li key={m} className="flex items-start gap-2">
                      <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5E5C3E]" />
                      <span>{m}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl bg-[#F7F2E8] p-4 border border-[#DFD3BF]">
                <p className="text-xs font-semibold text-[#3E342B]">{t('product.traditionalTechniques')}</p>
                <ul className="mt-2 space-y-1.5 text-sm text-[#6C5E52]">
                  {displayProduct.craftDna.techniques.map((tech) => (
                    <li key={tech} className="flex items-start gap-2">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8B5E3C]" />
                      <span>{tech}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#E9DDC8] pt-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-[#6C5E52]">{t('product.regionOrigin')}</p>
                <p className="mt-0.5 flex items-center gap-1 text-sm font-medium text-[#3E342B]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8B5E3C]" />
                  <span>{displayProduct.craftDna.origin}</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-[#6C5E52]">{t('product.craftingHours')}</p>
                <p className="mt-0.5 flex items-center gap-1 font-mono text-sm font-semibold tabular-nums text-[#3E342B]">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-[#5E5C3E]" />
                  <span>{t('product.hoursByHand', { hours: product.craftDna.laborHours })}</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-[#6C5E52]">{t('product.dimensionsDispatch')}</p>
                <p className="mt-0.5 font-mono text-sm font-medium tabular-nums text-[#3E342B]">
                  {t('product.daysWeight', { days: product.leadTimeDays, grams: product.weightGrams })}
                </p>
              </div>
            </div>

            {product.isTrashToArt && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#C7C5A8] bg-[#F1EFE2] p-4 text-xs text-[#3E342B]">
                <Recycle className="mt-0.5 h-4 w-4 shrink-0 text-[#5E5C3E]" />
                <div>
                  <span className="font-semibold">{t('product.trashImpactLabel')} </span>
                  <span>
                    {displayProduct.craftDna.sustainabilityNote}
                    {product.craftDna.wasteDivertedKg
                      ? t('product.reclaimedKgParens', { kg: product.craftDna.wasteDivertedKg })
                      : ''}
                  </span>
                </div>
              </div>
            )}

            {/* Handmade vs Mass-Produced Value Table */}
            <div className="mt-5 border-t border-[#E9DDC8] pt-4">
              <p className="text-xs font-semibold text-[#3E342B]">
                {t('product.vsMassProducedTitle')}
              </p>
              <div className="mt-2.5 overflow-hidden rounded-xl border border-[#DFD3BF]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#E9DDC8] text-[#3E342B]">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold">{t('product.colHandmade')}</th>
                      <th className="px-3.5 py-2.5 font-semibold text-[#6C5E52]">
                        {t('product.colMassProduced')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9DDC8] bg-white">
                    {displayProduct.craftDna.massProducedContrast.map((row, idx) => (
                      <tr key={idx}>
                        <td className="px-3.5 py-2.5 font-medium text-[#3E342B]">
                          {row.craftMitra}
                        </td>
                        <td className="px-3.5 py-2.5 text-[#6C5E52]">{row.massProduced}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Purchase Module + Price Transparency Breakdown */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-[#DFD3BF] bg-white p-6">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#6C5E52]">
              <span>
                {product.stock > 0
                  ? t('product.readyInWorkshop', { count: product.stock })
                  : t('common.madeToOrder')}
              </span>
              {product.customizable && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#8B5E3C]">{t('common.customizable')}</span>
                </>
              )}
              {product.isTrashToArt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#5E5C3E]">{t('common.upcycled')}</span>
                </>
              )}
              {isOwnListing && (
                <span className="ml-auto rounded-full border border-[#8B5E3C]/35 bg-[#F7F2E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#8B5E3C]">
                  {t('common.yourListing')}
                </span>
              )}
            </div>

            <h1 className="mt-2 font-display text-3xl font-semibold leading-tight text-[#3E342B]">
              {displayProduct.title}
            </h1>
            <p className="mt-1 text-sm text-[#6C5E52]">{displayProduct.subtitle}</p>

            <div className="mt-4 flex items-baseline justify-between border-y border-[#E9DDC8] py-4">
              <span className="font-mono text-3xl font-semibold tabular-nums text-[#3E342B]">
                ₹{product.priceINR.toLocaleString('en-IN')}
              </span>
              <span className="text-xs text-[#6C5E52]">
                {t('product.freeShippingThreshold')}
              </span>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#3E342B]">{displayProduct.description}</p>

            {/* Price Transparency Breakdown */}
            <div className="mt-5 rounded-xl border border-[#DFD3BF] bg-[#F7F2E8] p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-[#3E342B]">
                <span>{t('product.priceBreakdownTitle')}</span>
                <span className="text-[#5E5C3E]">{t('product.zeroMiddlemen')}</span>
              </div>

              <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-[#DFD3BF]">
                <div
                  style={{ width: `${artisanSharePercent}%` }}
                  className="bg-[#8B5E3C]"
                  title={t('product.directArtisanPayout')}
                />
                <div
                  style={{ width: '7%' }}
                  className="bg-[#A3A17A]"
                  title={t('product.ecoPackagingTransit')}
                />
                <div
                  style={{ width: `${Math.max(2, 100 - artisanSharePercent - 7)}%` }}
                  className="bg-[#6C5E52]"
                  title={t('product.platformFee')}
                />
              </div>

              <div className="mt-3 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#3E342B]">
                    {t('product.artisanStudioMaterials', { percent: artisanSharePercent })}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[#8B5E3C]">
                    ₹{artisanShareINR.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between text-[#6C5E52]">
                  <span>{t('product.plasticFreePacking')}</span>
                  <span className="font-mono tabular-nums">
                    ₹{packagingINR.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between text-[#6C5E52]">
                  <span>{t('product.platformOps', { percent: 100 - artisanSharePercent - 7 })}</span>
                  <span className="font-mono tabular-nums">
                    ₹{platformINR.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#DFD3BF] pt-1.5 text-[11px] text-[#6C5E52]">
                  <span>{t('product.typicalRetail')}</span>
                  <span className="font-mono line-through tabular-nums">
                    ₹{retailEquivalentINR.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {/* Artisan Storefront Link Card */}
            {artisan && displayArtisan && (
              <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-[#DFD3BF] bg-white p-4">
                <div>
                  <p className="text-xs font-medium text-[#5E5C3E]">
                    {t(`common.galleryTypes.${artisan.galleryType}`, { defaultValue: artisan.galleryType })} · {artisan.yearsExperience} {t('product.yrsHeritage')}
                  </p>
                  <p className="font-display text-base font-semibold text-[#3E342B]">
                    {displayArtisan.name}
                  </p>
                  <p className="text-xs text-[#6C5E52]">
                    {displayArtisan.workshopName} · {displayArtisan.city}, {displayArtisan.state}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onViewArtisan(artisan)}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs font-semibold text-[#8B5E3C] hover:bg-[#8B5E3C] hover:text-white"
                >
                  <Store className="h-3.5 w-3.5" />
                  <span>{t('common.viewStorefront')}</span>
                </button>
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
                <input
                  id="pdp-custom-note"
                  type="text"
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
                title={
                  isOwnListing
                    ? t('common.cannotAddOwnListing')
                    : undefined
                }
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
                  <span>{t('product.addToBagPriceBtn', { price: product.priceINR.toLocaleString('en-IN') })}</span>
                )}
              </button>
              {isOwnListing && (
                <p className="text-center text-xs text-[#6C5E52]">
                  {t('product.ownStudioNotice')}
                </p>
              )}

              <button
                type="button"
                onClick={() => setCustomizerOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#A3A17A]/50 bg-[#F7F2E8] px-5 py-3 text-sm font-semibold text-[#3E342B] transition-colors hover:bg-[#E9DDC8]"
              >
                <Sparkles className="h-4 w-4 text-[#8B5E3C]" />
                <span>{t('product.openCustomizerDrawerBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* AI Customizer Slide-Over Drawer */}
      {customizerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45"
          role="dialog"
          aria-modal="true"
          aria-label={t('product.customizerDrawerAria')}
        >
          <div className="flex h-full w-full max-w-2xl flex-col border-l border-[#DFD3BF] bg-[#F7F2E8] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#DFD3BF] bg-white px-6 py-4">
              <div>
                <p className="text-xs font-semibold text-[#5E5C3E]">
                  {t('product.coDesignStudio', { name: displayArtisan?.name ?? t('common.masterArtisan') })}
                </p>
                <h2 className="font-display text-xl font-semibold text-[#3E342B]">
                  {t('product.customizerHeading')}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {onSaveDesign && (
                  <button
                    type="button"
                    onClick={handleSaveDesignClick}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      designSavedFeedback
                        ? 'border-[#5E5C3E] bg-[#5E5C3E] text-white'
                        : 'border-[#8B5E3C]/40 bg-white text-[#8B5E3C] hover:bg-[#8B5E3C] hover:text-white'
                    }`}
                  >
                    {designSavedFeedback ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Bookmark className="h-3.5 w-3.5" />
                    )}
                    <span>{designSavedFeedback ? t('common.saved') : t('product.saveDesign')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCustomizerOpen(false)}
                  aria-label={t('product.closeCustomizerAria')}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:bg-[#E9DDC8]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              {/* Live 3D Preview inside Drawer */}
              <div className="overflow-hidden rounded-xl border border-[#DFD3BF] bg-white">
                <Craft3DViewer config={config} title={designTitle} heightClass="h-[280px]" />

                {/* Fallback Generic Concept Banner when no specific shape keyword matched */}
                {!parsedConcept.matchedSpecificShape && (
                  <div className="border-t border-[#DFD3BF] bg-[#F7F2E8] px-4 py-3 text-xs">
                    <p className="font-semibold text-[#8B5E3C]">
                      {t('product.customCraftConceptPreview')}
                    </p>
                    <p className="mt-1 italic text-[#3E342B]">
                      “{aiPrompt.trim() || t('product.defaultConceptFallback', { defaultValue: 'Custom handmade piece' })}”
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {parsedConcept.colorTags.map((c) => (
                        <span
                          key={c.name}
                          className="inline-flex items-center gap-1 rounded-full border border-[#DFD3BF] bg-white px-2 py-0.5 text-[11px] font-medium text-[#3E342B]"
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-[#DFD3BF]"
                            style={{ backgroundColor: c.hex }}
                          />
                          {c.name}
                        </span>
                      ))}
                      {parsedConcept.materialTags.map((mat) => (
                        <span
                          key={mat}
                          className="rounded-full bg-[#A3A17A]/20 px-2 py-0.5 text-[11px] font-medium text-[#5E5C3E]"
                        >
                          {mat}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Dynamic Live Concept Summary Strip */}
              <div className="rounded-xl border border-[#DFD3BF] bg-white p-4">
                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div>
                    <p className="text-[11px] font-medium text-[#6C5E52]">{t('product.craftCategoryLabel')}</p>
                    <p className="mt-0.5 font-semibold text-[#3E342B]">
                      {parsedConcept.craftCategory === 'Paintings & Drawings'
                        ? t('common.categories.Paintings')
                        : t(`common.categories.${parsedConcept.craftCategory}`, {
                            defaultValue: parsedConcept.craftCategory,
                          })}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[#6C5E52]">{t('product.materialLabel')}</p>
                    <p className="mt-0.5 font-semibold text-[#5E5C3E]">
                      {parsedConcept.materialLabel}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[#6C5E52]">{t('product.dimensionsLabel')}</p>
                    <p className="mt-0.5 font-mono font-semibold text-[#3E342B]">
                      {computedDimensions}
                    </p>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-[11px] font-medium text-[#6C5E52]">{t('product.estimatedPriceLabel')}</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#8B5E3C]">
                      ₹{estimatedCustomPrice.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </div>

              {/* AI Prompt + Preview Generator */}
              <div className="space-y-4 rounded-xl border border-[#DFD3BF] bg-white p-5">
                <label
                  htmlFor="drawer-ai-prompt"
                  className="block text-xs font-semibold text-[#3E342B]"
                >
                  {t('product.describeCustomPromptLabel')}
                </label>
                <textarea
                  id="drawer-ai-prompt"
                  rows={2}
                  value={aiPrompt}
                  onChange={(e) => handlePromptChange(e.target.value)}
                  placeholder={t('product.describeCustomPromptPlaceholder')}
                  className="w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                />

                {/* Quick Craft-Type Prompt Presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[#6C5E52]">{t('product.tryPresetsLabel')}</span>
                  {[
                    {
                      key: 'tote',
                      prompt: 'Indigo cotton patchwork tote bag with floral Ajrakh pocket',
                    },
                    {
                      key: 'organizer',
                      prompt: 'Teak wood desk organizer box with antique brass drawer pull',
                    },
                    {
                      key: 'canvas',
                      prompt: 'Madhubani lotus painting in carved wood frame with terracotta and gold',
                    },
                    {
                      key: 'planter',
                      prompt: 'Hand-thrown terracotta planter pot with geometric sage border',
                    },
                  ].map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => handlePromptChange(preset.prompt)}
                      className="rounded-full border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-0.5 text-[11px] font-medium text-[#3E342B] transition-colors hover:border-[#8B5E3C] hover:text-[#8B5E3C]"
                    >
                      {t(`product.presets.${preset.key}.label`)}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs font-medium text-[#3E342B] hover:bg-[#E9DDC8]">
                    <ImagePlus className="h-3.5 w-3.5 text-[#8B5E3C]" />
                    <span>{refImage ? t('product.referenceAttached') : t('product.uploadInspirationPhoto')}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleRefImageSelect}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={handleGeneratePreview}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#8B5E3C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#744C2F] disabled:opacity-60"
                  >
                    {aiLoading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>{t('product.generatingPreview')}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{t('product.generateAiPreview')}</span>
                      </>
                    )}
                  </button>
                </div>

                {aiNarrative && (
                  <p className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] p-3 text-xs leading-relaxed text-[#3E342B]">
                    {aiNarrative}
                  </p>
                )}

                {/* Colors, Dimensions & Craft Controls */}
                <div className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-3">
                  <div className="min-w-0">
                    <label className="block text-[11px] text-[#6C5E52]">{t('product.formLabel')}</label>
                    <select
                      value={config.shape}
                      onChange={(e) => {
                        const nextShape = e.target.value as ThreeDShape;
                        setManualShapeOverride(nextShape);
                        setConfig({ ...config, shape: nextShape });
                      }}
                      className="mt-1 w-full min-w-0 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2 py-1.5 text-xs"
                    >
                      <option value="vase">{t('product.shapes.vase')}</option>
                      <option value="textile">{t('product.shapes.textile')}</option>
                      <option value="sculpture">{t('product.shapes.sculpture')}</option>
                      <option value="lamp">{t('product.shapes.lamp')}</option>
                      <option value="canvas">{t('product.shapes.canvas')}</option>
                      <option value="tote">{t('product.shapes.tote')}</option>
                      <option value="organizer">{t('product.shapes.organizer')}</option>
                      <option value="bowl">{t('product.shapes.bowl')}</option>
                      <option value="plate">{t('product.shapes.plate')}</option>
                      <option value="concept">{t('product.shapes.concept')}</option>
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
                      <option value="ceramic">{t('product.materials.ceramic')}</option>
                      <option value="brass">{t('product.materials.brass')}</option>
                      <option value="wood">{t('product.materials.wood')}</option>
                      <option value="recycled_glass">{t('product.materials.recycled_glass')}</option>
                      <option value="terracotta">{t('product.materials.terracotta')}</option>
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
                      <option value="floral">{t('product.motifs.floral')}</option>
                      <option value="geometric">{t('product.motifs.geometric')}</option>
                      <option value="tribal">{t('product.motifs.tribal')}</option>
                      <option value="wave">{t('product.motifs.wave')}</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <label className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[#DFD3BF] px-2.5 py-1.5 text-xs">
                    <span className="truncate">{t('product.baseColorLabel')}</span>
                    <input
                      type="color"
                      value={config.primaryHex}
                      onChange={(e) => setConfig({ ...config, primaryHex: e.target.value })}
                      className="h-5 w-7 shrink-0 cursor-pointer border-0 bg-transparent p-0"
                    />
                  </label>
                  <label className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[#DFD3BF] px-2.5 py-1.5 text-xs">
                    <span className="truncate">{t('product.motifColorLabel')}</span>
                    <input
                      type="color"
                      value={config.secondaryHex}
                      onChange={(e) => setConfig({ ...config, secondaryHex: e.target.value })}
                      className="h-5 w-7 shrink-0 cursor-pointer border-0 bg-transparent p-0"
                    />
                  </label>
                  <label className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-[#DFD3BF] px-2.5 py-1.5 text-xs">
                    <span className="truncate">{t('product.trimColorLabel')}</span>
                    <input
                      type="color"
                      value={config.accentHex}
                      onChange={(e) => setConfig({ ...config, accentHex: e.target.value })}
                      className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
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

              {/* Commission Order Submission */}
              <form
                onSubmit={handleCommissionSubmit}
                className="space-y-4 rounded-xl border border-[#DFD3BF] bg-white p-5"
              >
                <div className="flex items-center justify-between border-b border-[#E9DDC8] pb-3">
                  <div>
                    <p className="text-xs text-[#6C5E52]">{t('product.customSizeHeader', { dims: computedDimensions })}</p>
                    <h3 className="font-display text-lg font-semibold text-[#3E342B]">
                      {t('product.sendCustomBriefHeading')}
                    </h3>
                  </div>
                  <p className="font-mono text-xl font-semibold tabular-nums text-[#8B5E3C]">
                    ₹{estimatedCustomPrice.toLocaleString('en-IN')}
                  </p>
                </div>

                {customSuccess ? (
                  <div className="rounded-xl border border-[#A3A17A] bg-[#F1F0E4] p-4 text-xs text-[#3E342B]">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#5E5C3E]" />
                      <div>
                        <p className="font-semibold">{customSuccess}</p>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomizerOpen(false);
                            onOpenOrderTracking();
                          }}
                          className="mt-2 font-semibold text-[#8B5E3C] underline"
                        >
                          {t('product.openOrderTrackingArrow')}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        type="text"
                        required
                        placeholder={t('product.yourNameRequired')}
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs"
                      />
                      <input
                        type="email"
                        placeholder={t('product.emailPlaceholder')}
                        value={buyerEmail}
                        onChange={(e) => setBuyerEmail(e.target.value)}
                        className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs"
                      />
                      <input
                        type="tel"
                        placeholder={t('product.phonePlaceholder')}
                        value={buyerPhone}
                        onChange={(e) => setBuyerPhone(e.target.value)}
                        className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs"
                      />
                    </div>

                    <div className="flex gap-2 rounded-lg bg-[#E9DDC8] p-1 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setCommissionMode('pay_now')}
                        className={`flex-1 rounded-md px-3 py-1.5 ${
                          commissionMode === 'pay_now'
                            ? 'bg-white text-[#3E342B] shadow-sm'
                            : 'text-[#6C5E52]'
                        }`}
                      >
                        {t('product.commissionPayNow')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCommissionMode('quote')}
                        className={`flex-1 rounded-md px-3 py-1.5 ${
                          commissionMode === 'quote'
                            ? 'bg-white text-[#3E342B] shadow-sm'
                            : 'text-[#6C5E52]'
                        }`}
                      >
                        {t('product.requestArtisanQuote')}
                      </button>
                    </div>

                    {commissionMode === 'pay_now' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <input
                            type="text"
                            required
                            placeholder={t('product.streetAddressRequired')}
                            value={shippingAddress}
                            onChange={(e) => setShippingAddress(e.target.value)}
                            className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs sm:col-span-2"
                          />
                          <input
                            type="text"
                            placeholder={t('product.cityPinPlaceholder')}
                            value={`${city} ${pincode}`}
                            onChange={(e) => {
                              const parts = e.target.value.split(' ');
                              setCity(parts[0] || '');
                              if (parts[1]) setPincode(parts[1]);
                            }}
                            className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs"
                          />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {(['UPI', 'Card', 'NetBanking', 'Cash on Delivery'] as PaymentMethod[]).map(
                            (m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => setPaymentMethod(m)}
                                className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                                  paymentMethod === m
                                    ? 'border-[#8B5E3C] bg-[#8B5E3C] text-white'
                                    : 'border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B]'
                                }`}
                              >
                                {t(`common.paymentMethods.${m}`, { defaultValue: m })}
                              </button>
                            ),
                          )}
                        </div>
                      </div>
                    )}

                    {customError && <p className="text-xs text-red-700">{customError}</p>}

                    <button
                      type="submit"
                      disabled={submittingCustom}
                      onClick={(e) => {
                        if (!currentUser && onRequestAuth) {
                          e.preventDefault();
                          onRequestAuth(
                            t('product.signInToSubmitBrief'),
                            (session) => {
                              void executeCommissionSubmit(session);
                            },
                          );
                        }
                      }}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#8B5E3C] px-4 py-3 text-sm font-semibold text-white hover:bg-[#744C2F] disabled:opacity-60"
                    >
                      <Palette className="h-4 w-4" />
                      <span>
                        {submittingCustom
                          ? t('product.sendingBrief')
                          : commissionMode === 'pay_now'
                            ? t('product.payAndCommission', { price: estimatedCustomPrice.toLocaleString('en-IN') })
                            : t('product.sendCustomQuoteRequest')}
                      </span>
                    </button>
                  </>
                )}
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
