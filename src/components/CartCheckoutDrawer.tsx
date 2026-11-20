import React, { useState } from 'react';
import { CheckCircle2, CreditCard, Minus, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { CraftArtwork } from './CraftArtwork';
import type { CartItem, Order, PaymentMethod } from '../types/craftmitra';

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  items: CartItem[];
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
  }) => Promise<Order>;
  onGoToOrders: () => void;
}

export const CartCheckoutDrawer: React.FC<CartCheckoutDrawerProps> = ({
  isOpen,
  items,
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
  const [city, setCity] = useState('Mumbai');
  const [pincode, setPincode] = useState('400001');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [upiId, setUpiId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  if (!isOpen) return null;

  const subtotal = items.reduce((sum, item) => sum + item.product.priceINR * item.quantity, 0);
  const shipping = subtotal >= 2500 || subtotal === 0 ? 0 : 180;
  const total = subtotal + shipping;
  const artisanPayout = Math.round(subtotal * 0.88);

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!buyerName.trim() || !shippingAddress.trim() || !pincode.trim()) {
      setError('Please complete your name, street address, and PIN code.');
      return;
    }
    if (paymentMethod === 'UPI' && !upiId.trim()) {
      setError('Please enter your UPI ID (e.g. name@okaxis) or choose another payment method.');
      return;
    }
    setSubmitting(true);
    try {
      const order = await onPlaceOrder({
        buyerName,
        buyerEmail,
        buyerPhone,
        shippingAddress,
        city,
        pincode,
        paymentMethod,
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
                  <span className="text-[#6C5E52]">Estimated Delivery</span>
                  <span className="font-mono font-medium text-[#3E342B]">
                    {confirmedOrder.estimatedDelivery}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6C5E52]">Payment Method</span>
                  <span className="font-medium text-[#3E342B]">{confirmedOrder.paymentMethod}</span>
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
            <form id="checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-4">
              <div className="rounded-xl border border-[#DFD3BF] bg-white p-5 space-y-3">
                <h3 className="font-display text-base font-semibold text-[#3E342B]">
                  1. Delivery Details
                </h3>
                <input
                  type="text"
                  required
                  placeholder="Full Name *"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className="w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="email"
                    placeholder="Email"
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
                <textarea
                  rows={2}
                  required
                  placeholder="Street Address, Building & Landmark *"
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  className="w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="City *"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    required
                    placeholder="PIN Code *"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[#DFD3BF] bg-white p-5 space-y-3">
                <h3 className="font-display text-base font-semibold text-[#3E342B]">
                  2. Online Payment Method
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {(['UPI', 'Card', 'NetBanking', 'Cash on Delivery'] as PaymentMethod[]).map(
                    (method) => (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setPaymentMethod(method)}
                        className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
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

                {paymentMethod === 'UPI' && (
                  <div>
                    <label className="block text-xs text-[#6C5E52]">
                      UPI ID (GPay / PhonePe / BHIM)
                    </label>
                    <input
                      type="text"
                      placeholder="yourname@okaxis"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-sm"
                    />
                  </div>
                )}

                {paymentMethod === 'Card' && (
                  <p className="text-xs text-[#6C5E52]">
                    Instant Razorpay/RuPay/Visa encrypted payment verification on confirmation.
                  </p>
                )}

                {paymentMethod === 'Cash on Delivery' && (
                  <p className="text-xs text-[#6C5E52]">
                    Pay ₹{total.toLocaleString('en-IN')} at delivery via UPI or cash after inspecting the craft seal.
                  </p>
                )}
              </div>

              {error && <p className="text-xs font-medium text-red-700">{error}</p>}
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
                onClick={() => setStep('checkout')}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#8B5E3C] px-5 py-3 text-sm font-semibold text-white hover:bg-[#744C2F]"
              >
                <CreditCard className="h-4 w-4" />
                <span>Proceed to Checkout</span>
              </button>
            ) : (
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  onClick={() => setStep('bag')}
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
