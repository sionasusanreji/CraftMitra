import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Lock,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { CraftArtwork } from './CraftArtwork';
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
  cardNumber: string;
  cardExpiry: string;
  cardCvv: string;
  selectedBank: string;
}>;

const CHECKOUT_PAYMENT_METHODS: PaymentMethod[] = [
  'UPI',
  'Card',
  'Net Banking',
  'Cash on Delivery',
];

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

function formatCardNumberDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiryDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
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
  const [step, setStep] = useState<'bag' | 'checkout' | 'receipt'>('bag');
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [upiId, setUpiId] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [selectedBank, setSelectedBank] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<CheckoutFieldErrors>({});
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const prevUserIdRef = useRef<string | null>(currentUser?.id ?? null);

  useEffect(() => {
    const nextUserId = currentUser?.id ?? null;
    const prevUserId = prevUserIdRef.current;
    prevUserIdRef.current = nextUserId;

    const saved = readStoredDelivery(currentUser);
    const switchedSignedInAccount = Boolean(prevUserId && prevUserId !== nextUserId);

    if (switchedSignedInAccount) {
      setBuyerName(currentUser?.name ?? '');
      setBuyerEmail(
        currentUser?.emailOrPhone.includes('@') ? currentUser.emailOrPhone : '',
      );
      setBuyerPhone(saved?.buyerPhone ?? '');
      setShippingAddress(saved?.shippingAddress ?? '');
      setCity(saved?.city ?? '');
      setPincode(saved?.pincode ?? '');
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
      if (currentUser.emailOrPhone.includes('@')) {
        setBuyerEmail((prev) => prev || currentUser.emailOrPhone);
      } else if (!saved?.buyerPhone) {
        const extracted = normalizeTenDigitIndianPhone(currentUser.emailOrPhone);
        if (extracted.length === 10) {
          setBuyerPhone((prev) => prev || extracted);
        }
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
    setError(null);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.upiId;
      delete next.cardNumber;
      delete next.cardExpiry;
      delete next.cardCvv;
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

    // 2. Conditional validation strictly for the active payment method
    if (paymentMethod === 'UPI') {
      const trimmedUpi = upiId.trim();
      if (!trimmedUpi) {
        errs.upiId = 'UPI ID is required (e.g. name@upi).';
      } else if (!/^[^\s@]+@[^\s@]+$/.test(trimmedUpi)) {
        errs.upiId = 'Enter a valid UPI ID containing @ (e.g. name@upi).';
      }
    } else if (paymentMethod === 'Card') {
      const cardDigits = cardNumber.replace(/\D/g, '');
      if (!cardDigits) {
        errs.cardNumber = '16-digit card number is required.';
      } else if (!/^\d{16}$/.test(cardDigits)) {
        errs.cardNumber = 'Enter a valid 16-digit card number.';
      }

      const trimmedExpiry = cardExpiry.trim();
      if (!trimmedExpiry) {
        errs.cardExpiry = 'Expiry (MM/YY) is required.';
      } else if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(trimmedExpiry)) {
        errs.cardExpiry = 'Use valid MM/YY format.';
      }

      const cvvDigits = cardCvv.replace(/\D/g, '');
      if (!cvvDigits) {
        errs.cardCvv = '3-digit CVV is required.';
      } else if (!/^\d{3}$/.test(cvvDigits)) {
        errs.cardCvv = 'Enter a 3-digit CVV.';
      }
    } else if (paymentMethod === 'Net Banking' || paymentMethod === 'NetBanking') {
      if (!selectedBank.trim()) {
        errs.selectedBank = 'Please select your bank for Net Banking.';
      }
    }

    return errs;
  };

  const buildMaskedPaymentDetail = (): string | undefined => {
    if (paymentMethod === 'UPI') {
      return `UPI: ${maskUpiId(upiId)}`;
    }
    if (paymentMethod === 'Card') {
      const digits = cardNumber.replace(/\D/g, '');
      return `Card: •••• ${digits.slice(-4)}`;
    }
    if (paymentMethod === 'Net Banking' || paymentMethod === 'NetBanking') {
      return `Bank: ${selectedBank}`;
    }
    return undefined;
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const errs = validateCheckoutFields();
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError('Please complete all required delivery and payment fields highlighted below.');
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

    setSubmitting(true);
    try {
      const order = await onPlaceOrder({
        buyerName: buyerName.trim(),
        buyerEmail: buyerEmail.trim(),
        buyerPhone: `+91 ${cleanPhone}`,
        shippingAddress: shippingAddress.trim(),
        city: city.trim(),
        pincode: cleanPin,
        paymentMethod,
        paymentDetail: buildMaskedPaymentDetail(),
      });
      setConfirmedOrder(order);
      setStep('receipt');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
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
                  ? 'Direct Artisan Checkout'
                  : 'Order Confirmed'}
            </h2>
            <p className="text-xs text-[#6C5E52]">
              Zero middlemen · Plastic-free honeycomb packaging
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (step === 'receipt') setStep('bag');
              onClose();
            }}
            aria-label="Close shopping bag"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:bg-[#E9DDC8]"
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
                  <p className="font-mono text-xs text-[#6C5E52]">{confirmedOrder.id}</p>
                  <h3 className="font-display text-xl font-semibold text-[#3E342B]">
                    {confirmedOrder.paymentStatus === 'Paid'
                      ? 'Payment Verified & Sent to Workshop'
                      : 'Order Confirmed (Cash on Delivery)'}
                  </h3>
                  <p className="mt-1 text-sm text-[#6C5E52]">{confirmedOrder.artisanNote}</p>
                </div>
              </div>

              <div className="space-y-2 border-y border-[#E9DDC8] py-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#6C5E52]">Tracking Reference</span>
                  <span className="font-mono font-medium text-[#3E342B]">
                    {confirmedOrder.trackingCode}
                  </span>
                </div>
                <div className="flex justify-between">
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
                <div className="flex justify-between">
                  <span className="text-[#6C5E52]">Estimated Delivery</span>
                  <span className="font-mono font-medium text-[#3E342B]">
                    {confirmedOrder.estimatedDelivery}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-[#6C5E52]">Payment Method</span>
                  <span className="text-right font-medium text-[#3E342B]">
                    {confirmedOrder.paymentMethod}
                    {confirmedOrder.paymentDetail ? ` (${confirmedOrder.paymentDetail})` : ''}
                  </span>
                </div>
                <div className="flex justify-between pt-2 font-semibold">
                  <span>Total Amount</span>
                  <span className="font-mono tabular-nums">
                    ₹{confirmedOrder.totalINR.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setStep('bag');
                  onClose();
                  onGoToOrders();
                }}
                className="w-full rounded-lg bg-[#8B5E3C] px-4 py-3 text-sm font-semibold text-white hover:bg-[#744C2F]"
              >
                Track Live Fulfillment Status
              </button>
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
          ) : (
            <form id="checkout-form" onSubmit={handleCheckoutSubmit} noValidate className="space-y-4">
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

              {/* 2. Payment Method with Conditional Per-Method Validation */}
              <div className="space-y-3 rounded-xl border border-[#DFD3BF] bg-white p-5">
                <h3 className="font-display text-base font-semibold text-[#3E342B]">
                  2. Payment Method
                </h3>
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
                  <div>
                    <label htmlFor="checkout-upi" className="block text-xs font-semibold text-[#3E342B]">
                      UPI ID (GPay / PhonePe / BHIM) *
                    </label>
                    <input
                      id="checkout-upi"
                      type="text"
                      placeholder="name@upi"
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
                      <label htmlFor="checkout-card-number" className="block text-xs font-semibold text-[#3E342B]">
                        Card Number (16 Digits) *
                      </label>
                      <input
                        id="checkout-card-number"
                        type="text"
                        inputMode="numeric"
                        maxLength={19}
                        placeholder="1234 5678 9012 3456"
                        value={cardNumber}
                        onChange={(e) => {
                          setCardNumber(formatCardNumberDisplay(e.target.value));
                          clearFieldError('cardNumber');
                        }}
                        className={`mt-1 w-full rounded-lg border bg-[#F7F2E8] px-3 py-2 font-mono text-sm text-[#3E342B] placeholder:text-[#8A7B6D] focus:outline-none ${
                          fieldErrors.cardNumber
                            ? 'border-red-600 focus:border-red-600'
                            : 'border-[#DFD3BF] focus:border-[#8B5E3C]'
                        }`}
                      />
                      {fieldErrors.cardNumber && (
                        <p className="mt-1 text-[11px] font-medium text-red-700">
                          {fieldErrors.cardNumber}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="checkout-card-expiry" className="block text-xs font-semibold text-[#3E342B]">
                          Expiry (MM/YY) *
                        </label>
                        <input
                          id="checkout-card-expiry"
                          type="text"
                          inputMode="numeric"
                          maxLength={5}
                          placeholder="08/28"
                          value={cardExpiry}
                          onChange={(e) => {
                            setCardExpiry(formatExpiryDisplay(e.target.value));
                            clearFieldError('cardExpiry');
                          }}
                          className={`mt-1 w-full rounded-lg border bg-[#F7F2E8] px-3 py-2 font-mono text-sm text-[#3E342B] placeholder:text-[#8A7B6D] focus:outline-none ${
                            fieldErrors.cardExpiry
                              ? 'border-red-600 focus:border-red-600'
                              : 'border-[#DFD3BF] focus:border-[#8B5E3C]'
                          }`}
                        />
                        {fieldErrors.cardExpiry && (
                          <p className="mt-1 text-[11px] font-medium text-red-700">
                            {fieldErrors.cardExpiry}
                          </p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="checkout-card-cvv" className="block text-xs font-semibold text-[#3E342B]">
                          CVV (3 Digits) *
                        </label>
                        <input
                          id="checkout-card-cvv"
                          type="password"
                          inputMode="numeric"
                          maxLength={3}
                          placeholder="•••"
                          value={cardCvv}
                          onChange={(e) => {
                            setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 3));
                            clearFieldError('cardCvv');
                          }}
                          className={`mt-1 w-full rounded-lg border bg-[#F7F2E8] px-3 py-2 font-mono text-sm text-[#3E342B] placeholder:text-[#8A7B6D] focus:outline-none ${
                            fieldErrors.cardCvv
                              ? 'border-red-600 focus:border-red-600'
                              : 'border-[#DFD3BF] focus:border-[#8B5E3C]'
                          }`}
                        />
                        {fieldErrors.cardCvv && (
                          <p className="mt-1 text-[11px] font-medium text-red-700">
                            {fieldErrors.cardCvv}
                          </p>
                        )}
                      </div>
                    </div>

                    <p className="flex items-center gap-1.5 text-[11px] text-[#6C5E52]">
                      <Lock className="h-3 w-3 shrink-0 text-[#5E5C3E]" />
                      <span>Encrypted RuPay / Visa / Mastercard checkout. Only the last 4 digits are saved.</span>
                    </p>
                  </div>
                )}

                {(paymentMethod === 'Net Banking' || paymentMethod === 'NetBanking') && (
                  <div>
                    <label htmlFor="checkout-bank" className="block text-xs font-semibold text-[#3E342B]">
                      Select Indian Bank *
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
                  </div>
                )}

                {paymentMethod === 'Cash on Delivery' && (
                  <p className="rounded-lg border border-[#E9DDC8] bg-[#F7F2E8] px-3 py-2.5 text-xs text-[#6C5E52]">
                    Pay ₹{total.toLocaleString('en-IN')} at delivery via UPI or cash after inspecting the craft seal. No advance payment details required.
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
            ) : (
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
                  disabled={submitting}
                  className="flex-1 rounded-lg bg-[#8B5E3C] px-5 py-3 text-sm font-semibold text-white hover:bg-[#744C2F] disabled:opacity-60"
                >
                  {submitting
                    ? 'Verifying Payment...'
                    : paymentMethod === 'Cash on Delivery'
                      ? `Confirm COD Order — ₹${total.toLocaleString('en-IN')}`
                      : `Pay ₹${total.toLocaleString('en-IN')} Now`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
