import React, { useEffect, useState } from 'react';
import { CheckCircle2, ImagePlus, Loader2, Palette, Sliders, Sparkles } from 'lucide-react';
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

  const computedDimensions = `${Math.round(22 * config.heightScale)} cm H × ${Math.round(
    16 * config.widthScale,
  )} cm Ø`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!buyerName.trim() || (checkoutMode === 'pay_now' && !shippingAddress.trim())) {
      setSubmitError('Please fill in your name and delivery address to commission this piece.');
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
          ? `Commission confirmed and paid (${result.orderId}). Sent directly to workshop.`
          : 'Custom quote request sent directly to the artisan studio.',
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Submission failed.');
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
            <p className="text-xs font-medium text-[#8B5E3C]">Co-Create With an Indian Master Artisan</p>
            <h3 className="mt-1 font-display text-xl font-semibold text-[#3E342B]">
              AI Concept & Customizer
            </h3>
          </div>

          <div className="space-y-3 border-b border-[#E9DDC8] pb-5">
            <label htmlFor="ai-custom-prompt" className="block text-xs font-semibold text-[#3E342B]">
              Describe Your Idea or Upload Reference Sketch
            </label>
            <textarea
              id="ai-custom-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe colors, motifs, room aesthetic, or upcycled material preference..."
              className="w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="custom-category" className="block text-xs text-[#6C5E52]">
                  Craft Category
                </label>
                <select
                  id="custom-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CraftCategory)}
                  className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-2 text-xs font-medium text-[#3E342B]"
                >
                  <option value="Pottery">Pottery</option>
                  <option value="Wood & Brass">Wood & Brass</option>
                  <option value="Paintings & Drawings">Paintings & Drawings</option>
                  <option value="Textiles">Textiles</option>
                  <option value="Trash into Art">Trash into Art</option>
                  <option value="Gifts">Gifts</option>
                </select>
              </div>
              <div>
                <label htmlFor="custom-material-pref" className="block text-xs text-[#6C5E52]">
                  Preferred Material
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
                <span>{refImage ? 'Change Reference Image' : 'Add Reference Image'}</span>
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
                    <span>Designing 3D Concept...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Generate AI Concept</span>
                  </>
                )}
              </button>
            </div>

            {refImage && (
              <div className="flex items-center gap-3 rounded-lg bg-[#E9DDC8] p-2">
                <img
                  src={refImage.preview}
                  alt="Custom reference"
                  className="h-12 w-12 rounded object-cover"
                />
                <span className="flex-1 text-xs text-[#6C5E52]">Reference image attached</span>
                <button
                  type="button"
                  onClick={() => setRefImage(null)}
                  className="text-xs font-medium text-[#3E342B] underline"
                >
                  Remove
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
              <span>Fine-Tune 3D Form, Material & Palette</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-[#6C5E52]">Form</label>
                <select
                  value={config.shape}
                  onChange={(e) => setConfig({ ...config, shape: e.target.value as ThreeDShape })}
                  className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2 py-1.5 text-xs"
                >
                  <option value="vase">Vase / Urn</option>
                  <option value="lamp">Luminaire</option>
                  <option value="bowl">Turned Bowl</option>
                  <option value="sculpture">Sculpture</option>
                  <option value="plate">Medallion</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[#6C5E52]">Material</label>
                <select
                  value={config.materialType}
                  onChange={(e) =>
                    setConfig({ ...config, materialType: e.target.value as ThreeDMaterial })
                  }
                  className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2 py-1.5 text-xs"
                >
                  <option value="ceramic">Blue Ceramic</option>
                  <option value="brass">Dhokra Brass</option>
                  <option value="wood">Lacquer Wood</option>
                  <option value="recycled_glass">Sea-Glass</option>
                  <option value="terracotta">Terracotta</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[#6C5E52]">Motif</label>
                <select
                  value={config.patternMotif}
                  onChange={(e) =>
                    setConfig({ ...config, patternMotif: e.target.value as ThreeDMotif })
                  }
                  className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2 py-1.5 text-xs"
                >
                  <option value="floral">Jaipur Floral</option>
                  <option value="geometric">Ajrakh Star</option>
                  <option value="tribal">Bastar Tribal</option>
                  <option value="wave">Coastal Wave</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <label className="flex items-center justify-between rounded-lg border border-[#DFD3BF] px-2.5 py-1.5 text-xs">
                <span>Body</span>
                <input
                  type="color"
                  value={config.primaryHex}
                  onChange={(e) => setConfig({ ...config, primaryHex: e.target.value })}
                  className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-[#DFD3BF] px-2.5 py-1.5 text-xs">
                <span>Motif</span>
                <input
                  type="color"
                  value={config.secondaryHex}
                  onChange={(e) => setConfig({ ...config, secondaryHex: e.target.value })}
                  className="h-5 w-7 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-[#DFD3BF] px-2.5 py-1.5 text-xs">
                <span>Trim</span>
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
                  <span>Height Scale</span>
                  <span className="font-mono tabular-nums">{Math.round(22 * config.heightScale)} cm</span>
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
                  <span>Width Scale</span>
                  <span className="font-mono tabular-nums">{Math.round(16 * config.widthScale)} cm</span>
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
                  Dimensions: <span className="font-mono">{computedDimensions}</span>
                </p>
                <h4 className="font-display text-lg font-semibold text-[#3E342B]">
                  Commission This Custom Piece
                </h4>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#6C5E52]">Direct Artisan Estimate</p>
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
                        Track in My Orders
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubmitSuccess(null)}
                        className="rounded-lg border border-[#DFD3BF] bg-white px-4 py-2 text-xs font-medium text-[#3E342B]"
                      >
                        Create Another Design
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[#6C5E52]">Piece Title</label>
                    <input
                      type="text"
                      value={designTitle}
                      onChange={(e) => setDesignTitle(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6C5E52]">
                      Assigned Artisan Workshop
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
                    Personalization & Inscription Brief
                  </label>
                  <input
                    type="text"
                    value={customNotes}
                    onChange={(e) => setCustomNotes(e.target.value)}
                    placeholder="Specific border pattern, matte vs gloss glaze, gift engraving..."
                    className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    placeholder="Your Full Name *"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm"
                  />
                  <input
                    type="email"
                    placeholder="Email Address"
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm"
                  />
                  <input
                    type="tel"
                    placeholder="Phone (+91)"
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 rounded-lg bg-[#E9DDC8] p-1">
                  <button
                    type="button"
                    onClick={() => setCheckoutMode('pay_now')}
                    className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                      checkoutMode === 'pay_now'
                        ? 'bg-white text-[#3E342B] shadow-sm'
                        : 'text-[#6C5E52]'
                    }`}
                  >
                    Commission & Pay Now (Starts Crafting Immediately)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCheckoutMode('quote')}
                    className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                      checkoutMode === 'quote'
                        ? 'bg-white text-[#3E342B] shadow-sm'
                        : 'text-[#6C5E52]'
                    }`}
                  >
                    Request Artisan Quote First
                  </button>
                </div>

                {checkoutMode === 'pay_now' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      required
                      placeholder="Delivery Street Address *"
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm sm:col-span-2"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="City"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-2 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="PIN"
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
                              className={`whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium ${
                                paymentMethod === method
                                  ? 'border-[#8B5E3C] bg-[#8B5E3C] text-white'
                                  : 'border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B]'
                              }`}
                            >
                              {method}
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
                      ? 'Sending Blueprint to Workshop...'
                      : checkoutMode === 'pay_now'
                        ? `Pay ₹${estimatedPriceINR.toLocaleString('en-IN')} & Start Custom Order`
                        : 'Send 3D Blueprint & Request Artisan Quote'}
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
