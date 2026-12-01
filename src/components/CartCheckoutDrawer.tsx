import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Loader2,
  MapPin,
  Minus,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { CraftArtwork } from './CraftArtwork';
import { isSupabaseConfigured } from '../lib/supabase';
import { generateDemoPaymentReference } from '../lib/supabaseData';
import type { CartItem, Order, PaymentMethod, UserSession } from '../types/craftmitra';

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  currentUser: UserSession | null;
  checkoutStepSignal?: number;
  onRequireAuthForCheckout: () => void;
  onClose: () => void;
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onPlaceOrder: (payload: {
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
  }) => Promise<Order>;
  onGoToOrders: () => void;
}

interface StoredDeliveryDetails {
  buyerPhone: string;
  shippingAddress: string;
  city: string;
  pincode: string;
}

type CheckoutFieldErrors = Partial<{
  buyerName: string;
  buyerPhone: string;
  shippingAddress: string;
  city: string;
  pincode: string;
  upiId: string;
  cardLast4: string;
  selectedBank: string;
}>;

const CHECKOUT_PAYMENT_METHODS: PaymentMethod[] = [
  'UPI',
  'Card',
  'Net Banking',
  'Cash on Delivery',
];

const DEMO_UPI_PRESETS = ['demo.buyer@okicici', 'ananya.demo@okhdfcbank'];

const DEMO_CARD_PRESETS = [
  { id: 'visa-4242', label: 'Demo Visa', last4: '4242' },
  { id: 'rupay-1111', label: 'Demo RuPay', last4: '1111' },
  { id: 'mc-8888', label: 'Demo Mastercard', last4: '8888' },
] as const;

const INDIAN_BANKS = [
  'SBI',
  'HDFC Bank',
  'ICICI Bank',
  'Axis Bank',
  'Kotak Mahindra Bank',
];

function getDeliveryStorageKey(user: UserSession | null): string {
  const scope = user
    ? (user.emailOrPhone || user.id || 'user')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9@._-]/g, '_')
    : 'guest';
  return `craftmitra_checkout_delivery_${scope}`;
}

function normalizeTenDigitIndianPhone(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits.slice(0, 10);
}

function maskUpiId(rawUpi: string): string {
  const trimmed = rawUpi.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return trimmed;
  const userPart = trimmed.slice(0, atIndex);
  const handlePart = trimmed.slice(atIndex);
  const visiblePrefix = userPart.slice(0, Math.min(2, userPart.length));
  return `${visiblePrefix}***${handlePart}`;
}

function createIdempotencyKey(): string {
  return `idem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readStoredDelivery(user: UserSession | null): StoredDeliveryDetails | null {
  try {
    const raw = window.localStorage.getItem(getDeliveryStorageKey(user));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDeliveryDetails>;
    return {
      buyerPhone: normalizeTenDigitIndianPhone(parsed.buyerPhone ?? ''),
      shippingAddress: parsed.shippingAddress ?? '',
      city: parsed.city ?? '',
      pincode: (parsed.pincode ?? '').replace(/\D/g, '').slice(0, 6),
    };
  } catch {
    return null;
  }
}

function writeStoredDelivery(user: UserSession | null, details: StoredDeliveryDetails): void {
  try {
    window.localStorage.setItem(getDeliveryStorageKey(user), JSON.stringify(details));
  } catch {
    // Ignore storage quota issues
  }
}

export const CartCheckoutDrawer: React.FC<CartCheckoutDrawerProps> = ({
  isOpen,
  items,
  currentUser,
  checkoutStepSignal = 0,
  onRequireAuthForCheckout,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onPlaceOrder,
  onGoToOrders,
}) => {
  const [step, setStep] = useState<'bag' | 'checkout' | 'confirm' | 'receipt'>('bag');
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [upiId, setUpiId] = useState('');
  const [selectedDemoCardId, setSelectedDemoCardId] = useState<string>(DEMO_CARD_PRESETS[0].id);
  const [cardLast4, setCardLast4] = useState<string>(DEMO_CARD_PRESETS[0].last4);
  const [cardHolderName, setCardHolderName] = useState('');
  const [selectedBank, setSelectedBank] = useState('');

  const [simulateOutcome, setSimulateOutcome] = useState<'success' | 'failure'>('success');
  const [submitting, setSubmitting] = useState(false);
  const [processingMessage, setProcessingMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<CheckoutFieldErrors>({});
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(createIdempotencyKey());
  const prevUserIdRef = useRef<string | null>(currentUser?.id ?? null);

  const isSupabaseLiveMode = Boolean(
    isSupabaseConfigured && currentUser && !currentUser.id.startsWith('usr-demo-'),
  );

  const cartSignature = items
    .map((item) => `${item.product.id}:${item.quantity}:${item.customNote || ''}`)
    .join('|');

  useEffect(() => {
    idempotencyKeyRef.current = createIdempotencyKey();
    setStep((prev) => (prev === 'confirm' ? 'bag' : prev));
  }, [cartSignature]);

  useEffect(() => {
    if (!isOpen && step !== 'receipt') {
      setError(null);
      if (items.length === 0) {
        setStep('bag');
      }
    }
  }, [isOpen, items.length, step]);

  useEffect(() => {
    const nextUserId = currentUser?.id ?? null;
    const prevUserId = prevUserIdRef.current;
    prevUserIdRef.current = nextUserId;

    const saved = readStoredDelivery(currentUser);
    const profilePhone = normalizeTenDigitIndianPhone(currentUser?.phone ?? '');
    const profileAddress = currentUser?.defaultAddress?.trim() ?? '';
    const profileCity = currentUser?.defaultCity?.trim() ?? '';
    const profilePin = (currentUser?.defaultPincode ?? '').replace(/\D/g, '').slice(0, 6);
    const switchedSignedInAccount = Boolean(prevUserId && prevUserId !== nextUserId);

    if (switchedSignedInAccount) {
      setBuyerName(currentUser?.name ?? '');
      setBuyerEmail(
        currentUser?.emailOrPhone.includes('@') ? currentUser.emailOrPhone : '',
      );
      setBuyerPhone(saved?.buyerPhone || profilePhone || '');
      setShippingAddress(saved?.shippingAddress || profileAddress || '');
      setCity(saved?.city || profileCity || '');
      setPincode(saved?.pincode || profilePin || '');
      setCardHolderName(currentUser?.name ?? '');
      setFieldErrors({});
      setError(null);
      return;
    }

    if (saved) {
      if (saved.buyerPhone) setBuyerPhone(saved.buyerPhone);
      if (saved.shippingAddress) setShippingAddress(saved.shippingAddress);
      if (saved.city) setCity(saved.city);
      if (saved.pincode) setPincode(saved.pincode);
    }

    if (currentUser) {
      setBuyerName((prev) => prev || currentUser.name);
      setCardHolderName((prev) => prev || currentUser.name);
      if (currentUser.emailOrPhone.includes('@')) {
        setBuyerEmail((prev) => prev || currentUser.emailOrPhone);
      }
      if (!saved?.buyerPhone) {
        const extracted =
          profilePhone.length === 10
            ? profilePhone
            : normalizeTenDigitIndianPhone(currentUser.emailOrPhone);
        if (extracted.length === 10) {
          setBuyerPhone((prev) => prev || extracted);
        }
      }
      if (!saved?.shippingAddress && profileAddress) {
        setShippingAddress((prev) => prev || profileAddress);
      }
      if (!saved?.city && profileCity) {
        setCity((prev) => prev || profileCity);
      }
      if (!saved?.pincode && profilePin.length === 6) {
        setPincode((prev) => prev || profilePin);
      }
    }
  }, [currentUser]);

  useEffect(() => {
    if (checkoutStepSignal > 0 && currentUser && items.length > 0) {
      setStep('checkout');
    }
  }, [checkoutStepSignal, currentUser, items.length]);

  if (!isOpen) return null;

  const subtotal = items.reduce((sum, item) => sum + item.product.priceINR * item.quantity, 0);
  const shipping = subtotal >= 2500 || subtotal === 0 ? 0 : 180;
  const total = subtotal + shipping;
  const artisanPayout = Math.round(subtotal * 0.88);

  const persistDeliveryDraft = (overrides?: Partial<StoredDeliveryDetails>) => {
    writeStoredDelivery(currentUser, {
      buyerPhone: overrides?.buyerPhone ?? buyerPhone,
      shippingAddress: overrides?.shippingAddress ?? shippingAddress,
      city: overrides?.city ?? city,
      pincode: overrides?.pincode ?? pincode,
    });
  };

  const clearFieldError = (field: keyof CheckoutFieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (error) setError(null);
  };

  const handleSelectPaymentMethod = (method: PaymentMethod) => {
    setPaymentMethod(method);
    setSimulateOutcome('success');
    setError(null);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.upiId;
      delete next.cardLast4;
      delete next.selectedBank;
      return next;
    });
  };

  const validateCheckoutFields = (): CheckoutFieldErrors => {
    const errs: CheckoutFieldErrors = {};

    // 1. Compulsory Delivery Details (all payment methods)
    if (!buyerName.trim()) {
      errs.buyerName = 'Full name is required.';
    }
    const cleanPhone = normalizeTenDigitIndianPhone(buyerPhone);
    if (!cleanPhone) {
      errs.buyerPhone = 'Mobile number is required.';
    } else if (!/^\d{10}$/.test(cleanPhone)) {
      errs.buyerPhone = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (!shippingAddress.trim()) {
      errs.shippingAddress = 'Delivery address is required.';
    }
    if (!city.trim()) {
      errs.city = 'City is required.';
    }
    const cleanPin = pincode.replace(/\D/g, '');
    if (!cleanPin) {
      errs.pincode = 'PIN code is required.';
    } else if (!/^\d{6}$/.test(cleanPin)) {
      errs.pincode = 'Enter a valid 6-digit PIN code.';
    }

    // 2. Conditional validation strictly for simulated payment selection
    if (paymentMethod === 'UPI') {
      const trimmedUpi = upiId.trim();
      if (!trimmedUpi) {
        errs.upiId = 'Simulated UPI handle is required (e.g. demo.buyer@okicici).';
      } else if (!/^[^\s@]+@[^\s@]+$/.test(trimmedUpi)) {
        errs.upiId = 'Enter a valid simulated UPI handle containing @ (e.g. demo.buyer@upi).';
      }
    } else if (paymentMethod === 'Card') {
      const digits = cardLast4.replace(/\D/g, '');
      if (!/^\d{4}$/.test(digits)) {
        errs.cardLast4 = 'Select a demo test card or enter 4 simulated test digits.';
      }
    } else if (paymentMethod === 'Net Banking' || paymentMethod === 'NetBanking') {
      if (!selectedBank.trim()) {
        errs.selectedBank = 'Please select a bank for simulated Net Banking.';
      }
    }

    return errs;
  };

  const buildMaskedPaymentDetail = (): string | undefined => {
    if (paymentMethod === 'UPI') {
      return `Simulated UPI: ${maskUpiId(upiId)}`;
    }
    if (paymentMethod === 'Card') {
      const preset = DEMO_CARD_PRESETS.find((p) => p.id === selectedDemoCardId);
      const label = preset ? preset.label : 'Demo Card';
      const digits = cardLast4.replace(/\D/g, '').slice(-4) || '4242';
      return `${label} •••• ${digits}`;
    }
    if (paymentMethod === 'Net Banking' || paymentMethod === 'NetBanking') {
      return `Simulated Bank: ${selectedBank}`;
    }
    return undefined;
  };

  const handleReviewBeforePay = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const errs = validateCheckoutFields();
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError('Please complete all required delivery and simulated payment fields below.');
      return;
    }

    const cleanPhone = normalizeTenDigitIndianPhone(buyerPhone);
    const cleanPin = pincode.replace(/\D/g, '').slice(0, 6);
    persistDeliveryDraft({
      buyerPhone: cleanPhone,
      shippingAddress: shippingAddress.trim(),
      city: city.trim(),
      pincode: cleanPin,
    });

    setSimulateOutcome('success');
    setStep('confirm');
  };

  const executeSimulatedPaymentAndOrder = async (forceSuccess = false) => {
    if (submittingRef.current || items.length === 0) return;

    const cleanPhone = normalizeTenDigitIndianPhone(buyerPhone);
    const cleanPin = pincode.replace(/\D/g, '').slice(0, 6);
    const isCod = paymentMethod === 'Cash on Delivery';

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    setProcessingMessage(
      isCod
        ? 'Confirming Cash on Delivery order...'
        : 'Simulating demo payment authorization (no real charge)...',
    );

    try {
      // Short realistic delay to demonstrate simulated payment authorization
      await sleep(isCod ? 450 : 1100);

      if (!isCod && !forceSuccess && simulateOutcome === 'failure') {
        setError(
          'Simulated payment declined in test mode. No order was created and your bag items are preserved — you can switch to "Simulate Payment Success" and retry safely.',
        );
        return;
      }

      setProcessingMessage('Saving order to database...');
      const paymentReference = generateDemoPaymentReference(paymentMethod);

      const order = await onPlaceOrder({
        buyerName: buyerName.trim(),
        buyerEmail: buyerEmail.trim(),
        buyerPhone: `+91 ${cleanPhone}`,
        shippingAddress: shippingAddress.trim(),
        city: city.trim(),
        pincode: cleanPin,
        paymentMethod,
        paymentDetail: buildMaskedPaymentDetail(),
        paymentReference,
        idempotencyKey: idempotencyKeyRef.current,
      });

      setConfirmedOrder(order);
      idempotencyKeyRef.current = createIdempotencyKey();
      setSimulateOutcome('success');
      setStep('receipt');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed. Please retry.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
      setProcessingMessage(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45" role="dialog" aria-modal="true">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[#DFD3BF] bg-[#F7F2E8] shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-[#DFD3BF] bg-white px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#3E342B]">
              {step === 'bag'
                ? `Shopping Bag (${items.reduce((s, i) => s + i.quantity, 0)})`
                : step === 'checkout'
                  ? 'Delivery & Simulated Payment'
                  : step === 'confirm'
                    ? 'Confirm Order & Pay'
                    : confirmedOrder?.paymentStatus === 'COD Pending'
                      ? 'Order Confirmed (COD)'
                      : 'Payment Successful (Simulated)'}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <p className="text-xs text-[#6C5E52]">
                Zero middlemen · Plastic-free honeycomb packaging
              </p>
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  isSupabaseLiveMode
                    ? 'border border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border border-[#DFD3BF] bg-[#F7F2E8] text-[#5E5C3E]'
                }`}
              >
                {isSupabaseLiveMode ? 'Supabase Live · Simulated Pay' : 'Demo Local Mode · Simulated Pay'}
              </span>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              if (step === 'receipt') {
                setStep('bag');
                setConfirmedOrder(null);
              }
              onClose();
            }}
            aria-label="Close shopping bag"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:bg-[#E9DDC8] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {step === 'receipt' && confirmedOrder ? (
            <div className="space-y-5 rounded-xl border border-[#DFD3BF] bg-white p-6">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#5E5C3E]" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#3E342B]">
                      {confirmedOrder.id}
                    </span>
                    <span className="rounded-full border border-[#A3A17A]/60 bg-[#F1F0E4] px-2 py-0.5 text-[10px] font-semibold text-[#5E5C3E]">
                      {confirmedOrder.paymentStatus}
                    </span>
                  </div>
                  <h3 className="mt-1 font-display text-xl font-semibold text-[#3E342B]">
                    {confirmedOrder.paymentStatus === 'COD Pending'
                      ? 'Order Confirmed (Cash on Delivery)'
                      : 'Payment Successful (Demo Mode)'}
                  </h3>
                  <p className="mt-1 text-sm text-[#6C5E52]">{confirmedOrder.artisanNote}</p>
                </div>
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-[11px] font-medium text-amber-900">
                Simulated payment for academic demonstration — no real money was charged.
              </div>

              <div className="space-y-2 border-y border-[#E9DDC8] py-4 text-sm">
                <div className="flex justify-between gap-4">
                  <span className="text-[#6C5E52]">Order ID</span>
                  <span className="font-mono font-semibold text-[#3E342B]">
                    {confirmedOrder.id}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#6C5E52]">Demo Transaction Ref</span>
                  <span className="font-mono font-semibold text-[#8B5E3C]">
                    {confirmedOrder.paymentReference || confirmedOrder.trackingCode}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#6C5E52]">Date & Time</span>
                  <span className="text-right font-mono text-xs text-[#3E342B]">
                    {new Date(confirmedOrder.createdAt).toLocaleString('en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#6C5E52]">Payment Method</span>
                  <span className="text-right font-medium text-[#3E342B]">
                    {confirmedOrder.paymentMethod}
                    {confirmedOrder.paymentDetail ? ` (${confirmedOrder.paymentDetail})` : ''}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#6C5E52]">Tracking Code</span>
                  <span className="font-mono font-medium text-[#3E342B]">
                    {confirmedOrder.trackingCode}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#6C5E52]">Deliver To</span>
                  <span className="text-right font-medium text-[#3E342B]">
                    {confirmedOrder.buyerName} · {confirmedOrder.buyerPhone}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="shrink-0 text-[#6C5E52]">Shipping Address</span>
                  <span className="text-right text-xs text-[#3E342B]">
                    {confirmedOrder.shippingAddress}, {confirmedOrder.city} – {confirmedOrder.pincode}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#6C5E52]">Estimated Delivery</span>
                  <span className="font-mono font-medium text-[#3E342B]">
                    {confirmedOrder.estimatedDelivery}
                  </span>
                </div>
              </div>

              {/* Items Purchased */}
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#6C5E52]">
                  Items Purchased ({confirmedOrder.items.reduce((sum, item) => sum + item.quantity, 0)})
                </p>
                <div className="space-y-1.5 rounded-lg bg-[#F7F2E8] p-3 text-xs">
                  {confirmedOrder.items.map((item, idx) => (
                    <div key={`${item.productId}-${idx}`} className="flex justify-between gap-3">
                      <span className="text-[#3E342B]">
                        {item.title} × {item.quantity}
                        {item.artisanName && (
                          <span className="block text-[11px] text-[#6C5E52]">
                            by {item.artisanName}
                            {item.workshopName ? ` · ${item.workshopName}` : ''}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 font-mono font-semibold tabular-nums text-[#3E342B]">
                        ₹{(item.priceINR * item.quantity).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                  <div className="flex justify-between border-t border-[#DFD3BF] pt-2 text-sm font-semibold text-[#3E342B]">
                    <span>
                      {confirmedOrder.paymentStatus === 'COD Pending'
                        ? 'Amount Due on Delivery'
                        : 'Amount Paid (Simulated)'}
                    </span>
                    <span className="font-mono tabular-nums">
                      ₹{confirmedOrder.totalINR.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep('bag');
                    setConfirmedOrder(null);
                    onClose();
                    onGoToOrders();
                  }}
                  className="w-full rounded-lg bg-[#8B5E3C] px-4 py-3 text-sm font-semibold text-white hover:bg-[#744C2F]"
                >
                  Track Order
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep('bag');
                    setConfirmedOrder(null);
                    onClose();
                  }}
                  className="w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-4 py-3 text-sm font-semibold text-[#3E342B] hover:bg-[#E9DDC8]"
                >
                  Continue Shopping
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="font-display text-lg font-semibold text-[#3E342B]">
                Your shopping bag is empty
              </p>
              <p className="mt-1 max-w-xs text-sm text-[#6C5E52]">
                Explore handmade pottery, reclaimed-art luminaires, and direct craft from Indian ateliers.
              </p>
            </div>
          ) : step === 'bag' ? (
            <div className="space-y-4">
              {items.map((item) => (
                <div
                  key={item.product.id}
                  className="flex gap-4 rounded-xl border border-[#DFD3BF] bg-white p-4"
                >
                  <div className="w-24 shrink-0 overflow-hidden rounded-lg">
                    <CraftArtwork
                      artworkKey={item.product.artworkKey}
                      title={item.product.title}
                      imageDataUrl={item.product.imageDataUrl}
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs text-[#6C5E52]">{item.product.category}</p>
                        <h4 className="font-display text-sm font-semibold text-[#3E342B]">
                          {item.product.title}
                        </h4>
                        {item.customNote && (
                          <p className="mt-1 text-xs text-[#8B5E3C]">Note: {item.customNote}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.product.id)}
                        aria-label={`Remove ${item.product.title}`}
                        className="text-[#6C5E52] hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-lg border border-[#DFD3BF] bg-[#F7F2E8]">
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.product.id, -1)}
                          aria-label="Decrease quantity"
                          className="px-2.5 py-1 text-[#3E342B] hover:bg-[#E9DDC8]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="px-2.5 font-mono text-xs font-medium tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQty(item.product.id, 1)}
                          aria-label="Increase quantity"
                          className="px-2.5 py-1 text-[#3E342B] hover:bg-[#E9DDC8]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="font-mono text-sm font-semibold tabular-nums text-[#3E342B]">
                        ₹{(item.product.priceINR * item.quantity).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : step === 'confirm' ? (
            <div className="space-y-4">
              {/* Clear Demo / Simulated Payment Banner */}
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <p className="font-semibold">Simulated Payment Confirmation (Demo Mode)</p>
                  <p className="mt-0.5 text-[11px] text-amber-900">
                    No real payment gateway is used and no real money is charged. Confirm your order details below to simulate payment and save this order to{' '}
                    {isSupabaseLiveMode ? 'Supabase' : 'the local demo database'}.
                  </p>
                </div>
              </div>

              {/* Order Items Review */}
              <div className="space-y-2.5 rounded-xl border border-[#DFD3BF] bg-white p-5">
                <h3 className="font-display text-base font-semibold text-[#3E342B]">
                  Order Summary ({items.reduce((sum, item) => sum + item.quantity, 0)} items)
                </h3>
                <div className="space-y-2 divide-y divide-[#E9DDC8] text-xs">
                  {items.map((item) => (
                    <div key={item.product.id} className="flex items-start justify-between gap-3 pt-2 first:pt-0">
                      <div>
                        <p className="font-semibold text-[#3E342B]">
                          {item.product.title} × {item.quantity}
                        </p>
                        {item.customNote && (
                          <p className="mt-0.5 text-[11px] text-[#8B5E3C]">Note: {item.customNote}</p>
                        )}
                      </div>
                      <span className="shrink-0 font-mono font-semibold tabular-nums text-[#3E342B]">
                        ₹{(item.product.priceINR * item.quantity).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Shipping & Payment Review */}
              <div className="space-y-2 rounded-xl border border-[#DFD3BF] bg-white p-5 text-xs">
                <h3 className="font-display text-base font-semibold text-[#3E342B]">
                  Delivery & Payment Details
                </h3>
                <div className="flex justify-between gap-4 pt-1">
                  <span className="text-[#6C5E52]">Recipient</span>
                  <span className="text-right font-medium text-[#3E342B]">
                    {buyerName.trim()} · +91 {normalizeTenDigitIndianPhone(buyerPhone)}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="shrink-0 text-[#6C5E52]">Address</span>
                  <span className="text-right text-[#3E342B]">
                    {shippingAddress.trim()}, {city.trim()} – {pincode.replace(/\D/g, '').slice(0, 6)}
                  </span>
                </div>
                <div className="flex justify-between gap-4 border-t border-[#E9DDC8] pt-2">
                  <span className="text-[#6C5E52]">Payment Method</span>
                  <span className="text-right font-semibold text-[#3E342B]">
                    {paymentMethod}
                    {buildMaskedPaymentDetail() ? ` (${buildMaskedPaymentDetail()})` : ''}
                  </span>
                </div>
              </div>

              {/* Optional Demo Testing Scenario Selector (Online Payments Only) */}
              {paymentMethod !== 'Cash on Delivery' && (
                <div className="space-y-2 rounded-xl border border-[#DFD3BF] bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5E5C3E]">
                    Demo Payment Scenario (For Testing)
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setSimulateOutcome('success');
                        setError(null);
                      }}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        simulateOutcome === 'success'
                          ? 'border-[#5E5C3E] bg-[#F1F0E4] text-[#3E342B]'
                          : 'border-[#DFD3BF] bg-[#F7F2E8] text-[#6C5E52]'
                      }`}
                    >
                      Simulate Success
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setSimulateOutcome('failure');
                        setError(null);
                      }}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        simulateOutcome === 'failure'
                          ? 'border-red-400 bg-red-50 text-red-800'
                          : 'border-[#DFD3BF] bg-[#F7F2E8] text-[#6C5E52]'
                      }`}
                    >
                      Simulate Failure (Retry)
                    </button>
                  </div>
                </div>
              )}

              {submitting && processingMessage && (
                <div
                  role="status"
                  className="flex items-center gap-3 rounded-xl border border-[#8B5E3C]/40 bg-white px-4 py-3 text-xs font-semibold text-[#8B5E3C]"
                >
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  <span>{processingMessage}</span>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="space-y-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
                >
                  <div className="flex items-start gap-2 font-medium">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>{error}</span>
                  </div>
                  {paymentMethod !== 'Cash on Delivery' && simulateOutcome === 'failure' && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setSimulateOutcome('success');
                        void executeSimulatedPaymentAndOrder(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B5E3C] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#744C2F]"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Switch to Success & Retry Payment</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handleReviewBeforePay} noValidate className="space-y-4">
              {/* 1. Compulsory Delivery Details */}
              <div className="space-y-3 rounded-xl border border-[#DFD3BF] bg-white p-5">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 font-display text-base font-semibold text-[#3E342B]">
                    <MapPin className="h-4 w-4 text-[#8B5E3C]" />
                    <span>1. Delivery Details</span>
                  </h3>
                  <span className="text-[11px] font-medium text-[#6C5E52]">* Required</span>
                </div>

                {/* Full Name */}
                <div>
                  <label htmlFor="checkout-name" className="block text-xs font-semibold text-[#3E342B]">
                    Full Name *
                  </label>
                  <input
                    id="checkout-name"
                    type="text"
                    required
                    placeholder="e.g. Ananya Kulkarni"
                    value={buyerName}
                    onChange={(e) => {
                      setBuyerName(e.target.value);
                      clearFieldError('buyerName');
                    }}
                    className={`mt-1 w-full rounded-lg border bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:outline-none ${
                      fieldErrors.buyerName
                        ? 'border-red-600 focus:border-red-600'
                        : 'border-[#DFD3BF] focus:border-[#8B5E3C]'
                    }`}
                  />
                  {fieldErrors.buyerName && (
                    <p className="mt-1 text-[11px] font-medium text-red-700">
                      {fieldErrors.buyerName}
                    </p>
                  )}
                </div>

                {/* Compulsory +91 10-Digit Mobile & Optional Email */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="checkout-phone"
                      className="flex items-center gap-1 text-xs font-semibold text-[#3E342B]"
                    >
                      <Phone className="h-3 w-3 text-[#8B5E3C]" />
                      <span>Mobile Number (+91) *</span>
                    </label>
                    <div
                      className={`mt-1 flex overflow-hidden rounded-lg border bg-[#F7F2E8] ${
                        fieldErrors.buyerPhone
                          ? 'border-red-600 focus-within:border-red-600'
                          : 'border-[#DFD3BF] focus-within:border-[#8B5E3C]'
                      }`}
                    >
                      <span className="inline-flex shrink-0 items-center border-r border-[#DFD3BF] bg-[#E9DDC8]/70 px-2.5 font-mono text-xs font-semibold text-[#3E342B]">
                        +91
                      </span>
                      <input
                        id="checkout-phone"
                        type="tel"
                        inputMode="numeric"
                        required
                        maxLength={10}
                        placeholder="10-digit number"
                        value={buyerPhone}
                        onChange={(e) => {
                          const next = normalizeTenDigitIndianPhone(e.target.value);
                          setBuyerPhone(next);
                          persistDeliveryDraft({ buyerPhone: next });
                          clearFieldError('buyerPhone');
                        }}
                        className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-sm text-[#3E342B] placeholder:font-sans placeholder:text-[#8A7B6D] focus:outline-none"
                      />
                    </div>
                    {fieldErrors.buyerPhone ? (
                      <p className="mt-1 text-[11px] font-medium text-red-700">
                        {fieldErrors.buyerPhone}
                      </p>
                    ) : (
                      <p className="mt-1 text-[10px] text-[#6C5E52]">
                        Required for courier & artisan dispatch alerts ({buyerPhone.length}/10)
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="checkout-email" className="block text-xs font-semibold text-[#3E342B]">
                      Email (Optional)
                    </label>
                    <input
                      id="checkout-email"
                      type="email"
                      placeholder="you@example.in"
                      value={buyerEmail}
                      onChange={(e) => setBuyerEmail(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Street Address */}
                <div>
                  <label htmlFor="checkout-address" className="block text-xs font-semibold text-[#3E342B]">
                    Delivery Address *
                  </label>
                  <textarea
                    id="checkout-address"
                    rows={2}
                    required
                    placeholder="House / Flat No., Street, Locality & Landmark"
                    value={shippingAddress}
                    onChange={(e) => {
                      const next = e.target.value;
                      setShippingAddress(next);
                      persistDeliveryDraft({ shippingAddress: next });
                      clearFieldError('shippingAddress');
                    }}
                    className={`mt-1 w-full rounded-lg border bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:outline-none ${
                      fieldErrors.shippingAddress
                        ? 'border-red-600 focus:border-red-600'
                        : 'border-[#DFD3BF] focus:border-[#8B5E3C]'
                    }`}
                  />
                  {fieldErrors.shippingAddress && (
                    <p className="mt-1 text-[11px] font-medium text-red-700">
                      {fieldErrors.shippingAddress}
                    </p>
                  )}
                </div>

                {/* City & Compulsory 6-Digit PIN Code */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="checkout-city" className="block text-xs font-semibold text-[#3E342B]">
                      City *
                    </label>
                    <input
                      id="checkout-city"
                      type="text"
                      required
                      placeholder="e.g. Bengaluru"
                      value={city}
                      onChange={(e) => {
                        const next = e.target.value;
                        setCity(next);
                        persistDeliveryDraft({ city: next });
                        clearFieldError('city');
                      }}
                      className={`mt-1 w-full rounded-lg border bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:outline-none ${
                        fieldErrors.city
                          ? 'border-red-600 focus:border-red-600'
                          : 'border-[#DFD3BF] focus:border-[#8B5E3C]'
                      }`}
                    />
                    {fieldErrors.city && (
                      <p className="mt-1 text-[11px] font-medium text-red-700">
                        {fieldErrors.city}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="checkout-pincode" className="block text-xs font-semibold text-[#3E342B]">
                      6-Digit PIN Code *
                    </label>
                    <input
                      id="checkout-pincode"
                      type="text"
                      inputMode="numeric"
                      required
                      maxLength={6}
                      placeholder="e.g. 560001"
                      value={pincode}
                      onChange={(e) => {
                        const next = e.target.value.replace(/\D/g, '').slice(0, 6);
                        setPincode(next);
                        persistDeliveryDraft({ pincode: next });
                        clearFieldError('pincode');
                      }}
                      className={`mt-1 w-full rounded-lg border bg-[#F7F2E8] px-3 py-2 font-mono text-sm text-[#3E342B] placeholder:font-sans placeholder:text-[#8A7B6D] focus:outline-none ${
                        fieldErrors.pincode
                          ? 'border-red-600 focus:border-red-600'
                          : 'border-[#DFD3BF] focus:border-[#8B5E3C]'
                      }`}
                    />
                    {fieldErrors.pincode && (
                      <p className="mt-1 text-[11px] font-medium text-red-700">
                        {fieldErrors.pincode}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* 2. Simulated Payment Method (Demo Only — No Real Card/PIN/OTP) */}
              <div className="space-y-3 rounded-xl border border-[#DFD3BF] bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-semibold text-[#3E342B]">
                    2. Payment Method
                  </h3>
                  <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                    Demo / Simulated Only
                  </span>
                </div>

                <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
                  Simulated demo checkout — no real money is charged. Never enter real card numbers, CVVs, OTPs, or UPI PINs.
                </p>

                <div className="grid grid-cols-2 gap-2">
                  {CHECKOUT_PAYMENT_METHODS.map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => handleSelectPaymentMethod(method)}
                      className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                        paymentMethod === method
                          ? 'border-[#8B5E3C] bg-[#8B5E3C] text-white'
                          : 'border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:border-[#8B5E3C]/50'
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>

                {paymentMethod === 'UPI' && (
                  <div className="space-y-2">
                    <label htmlFor="checkout-upi" className="block text-xs font-semibold text-[#3E342B]">
                      Simulated UPI Handle (No UPI PIN required) *
                    </label>
                    <input
                      id="checkout-upi"
                      type="text"
                      placeholder="demo.buyer@okicici"
                      value={upiId}
                      onChange={(e) => {
                        setUpiId(e.target.value);
                        clearFieldError('upiId');
                      }}
                      className={`mt-1 w-full rounded-lg border bg-[#F7F2E8] px-3 py-2 text-sm text-[#3E342B] focus:outline-none ${
                        fieldErrors.upiId
                          ? 'border-red-600 focus:border-red-600'
                          : 'border-[#DFD3BF] focus:border-[#8B5E3C]'
                      }`}
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-medium text-[#6C5E52]">Quick Demo UPI:</span>
                      {DEMO_UPI_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setUpiId(preset);
                            clearFieldError('upiId');
                          }}
                          className="rounded-md border border-[#DFD3BF] bg-[#F7F2E8] px-2 py-0.5 font-mono text-[10px] text-[#3E342B] hover:border-[#8B5E3C]"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    {fieldErrors.upiId && (
                      <p className="mt-1 text-[11px] font-medium text-red-700">
                        {fieldErrors.upiId}
                      </p>
                    )}
                  </div>
                )}

                {paymentMethod === 'Card' && (
                  <div className="space-y-3 pt-1">
                    <div>
                      <p className="block text-xs font-semibold text-[#3E342B]">
                        Choose a Simulated Test Card *
                      </p>
                      <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                        {DEMO_CARD_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setSelectedDemoCardId(preset.id);
                              setCardLast4(preset.last4);
                              clearFieldError('cardLast4');
                            }}
                            className={`rounded-lg border px-2.5 py-2 text-left text-[11px] font-semibold transition-colors ${
                              selectedDemoCardId === preset.id && cardLast4 === preset.last4
                                ? 'border-[#8B5E3C] bg-[#8B5E3C]/10 text-[#8B5E3C]'
                                : 'border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:border-[#8B5E3C]/50'
                            }`}
                          >
                            {preset.label} •••• {preset.last4}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="checkout-card-holder" className="block text-xs font-semibold text-[#3E342B]">
                          Simulated Cardholder
                        </label>
                        <input
                          id="checkout-card-holder"
                          type="text"
                          placeholder="Demo Cardholder"
                          value={cardHolderName}
                          onChange={(e) => setCardHolderName(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label htmlFor="checkout-card-last4" className="block text-xs font-semibold text-[#3E342B]">
                          Test Card Last 4 Digits *
                        </label>
                        <input
                          id="checkout-card-last4"
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          placeholder="4242"
                          value={cardLast4}
                          onChange={(e) => {
                            setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4));
                            clearFieldError('cardLast4');
                          }}
                          className={`mt-1 w-full rounded-lg border bg-[#F7F2E8] px-3 py-2 font-mono text-sm text-[#3E342B] focus:outline-none ${
                            fieldErrors.cardLast4
                              ? 'border-red-600 focus:border-red-600'
                              : 'border-[#DFD3BF] focus:border-[#8B5E3C]'
                          }`}
                        />
                        {fieldErrors.cardLast4 && (
                          <p className="mt-1 text-[11px] font-medium text-red-700">
                            {fieldErrors.cardLast4}
                          </p>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] text-[#6C5E52]">
                      Demo test card simulation only — no real card numbers, CVVs, or OTPs are collected or stored.
                    </p>
                  </div>
                )}

                {(paymentMethod === 'Net Banking' || paymentMethod === 'NetBanking') && (
                  <div>
                    <label htmlFor="checkout-bank" className="block text-xs font-semibold text-[#3E342B]">
                      Select Bank for Simulated Authorization *
                    </label>
                    <select
                      id="checkout-bank"
                      value={selectedBank}
                      onChange={(e) => {
                        setSelectedBank(e.target.value);
                        clearFieldError('selectedBank');
                      }}
                      className={`mt-1 w-full rounded-lg border bg-[#F7F2E8] px-3 py-2 text-xs font-medium text-[#3E342B] focus:outline-none ${
                        fieldErrors.selectedBank
                          ? 'border-red-600 focus:border-red-600'
                          : 'border-[#DFD3BF] focus:border-[#8B5E3C]'
                      }`}
                    >
                      <option value="">-- Choose a bank --</option>
                      {INDIAN_BANKS.map((bank) => (
                        <option key={bank} value={bank}>
                          {bank}
                        </option>
                      ))}
                    </select>
                    {fieldErrors.selectedBank && (
                      <p className="mt-1 text-[11px] font-medium text-red-700">
                        {fieldErrors.selectedBank}
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-[#6C5E52]">
                      Simulated Net Banking selection — no bank passwords or OTPs required.
                    </p>
                  </div>
                )}

                {paymentMethod === 'Cash on Delivery' && (
                  <p className="rounded-lg border border-[#E9DDC8] bg-[#F7F2E8] px-3 py-2.5 text-xs text-[#6C5E52]">
                    Pay ₹{total.toLocaleString('en-IN')} at delivery (recorded as COD Pending). No advance payment details required.
                  </p>
                )}
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
                >
                  {error}
                </div>
              )}
            </form>
          )}
        </div>

        {/* Drawer Footer */}
        {items.length > 0 && step !== 'receipt' && (
          <div className="border-t border-[#DFD3BF] bg-white p-6">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#6C5E52]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">₹{subtotal.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between text-[#6C5E52]">
                <span>Eco-Safe Shipping</span>
                <span className="font-mono tabular-nums">
                  {shipping === 0 ? 'Free' : `₹${shipping}`}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 text-xs text-[#5E5C3E]">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Direct Payout to Artisans
                </span>
                <span className="font-mono tabular-nums">
                  ₹{artisanPayout.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E9DDC8] pt-2.5 text-base font-semibold text-[#3E342B]">
                <span>Total</span>
                <span className="font-mono tabular-nums">₹{total.toLocaleString('en-IN')}</span>
              </div>
            </div>

            {step === 'bag' ? (
              <button
                type="button"
                onClick={() => {
                  if (!currentUser) {
                    onRequireAuthForCheckout();
                    return;
                  }
                  setStep('checkout');
                }}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#8B5E3C] px-5 py-3 text-sm font-semibold text-white hover:bg-[#744C2F]"
              >
                <CreditCard className="h-4 w-4" />
                <span>Proceed to Checkout</span>
              </button>
            ) : step === 'checkout' ? (
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setFieldErrors({});
                    setStep('bag');
                  }}
                  className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-4 py-3 text-sm font-medium text-[#3E342B]"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  className="flex-1 rounded-lg bg-[#8B5E3C] px-5 py-3 text-sm font-semibold text-white hover:bg-[#744C2F]"
                >
                  Review & Confirm Order →
                </button>
              </div>
            ) : (
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setError(null);
                    setStep('checkout');
                  }}
                  className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-4 py-3 text-sm font-medium text-[#3E342B] disabled:opacity-50"
                >
                  Edit Details
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void executeSimulatedPaymentAndOrder(false)}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#8B5E3C] px-5 py-3 text-sm font-semibold text-white hover:bg-[#744C2F] disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    {submitting
                      ? paymentMethod === 'Cash on Delivery'
                        ? 'Confirming COD Order...'
                        : 'Processing Simulated Payment...'
                      : paymentMethod === 'Cash on Delivery'
                        ? `Confirm COD Order — ₹${total.toLocaleString('en-IN')}`
                        : `Pay ₹${total.toLocaleString('en-IN')} Now (Simulated)`}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
