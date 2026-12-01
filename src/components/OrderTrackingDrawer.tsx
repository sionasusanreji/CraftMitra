import React from 'react';
import { CheckCircle2, MapPin, Package, Truck, X } from 'lucide-react';
import type { Artisan, CustomOrderRequest, Order, OrderStatus } from '../types/craftmitra';

interface OrderTrackingDrawerProps {
  isOpen: boolean;
  orders: Order[];
  customRequests: CustomOrderRequest[];
  artisans: Artisan[];
  onClose: () => void;
}

const TRACKING_STEPS = [
  { key: 'placed', label: 'Order Placed' },
  { key: 'crafting', label: 'Artisan Crafting' },
  { key: 'quality', label: 'Quality Check' },
  { key: 'delivery', label: 'Out for Delivery' },
] as const;

function mapStatusToStepIndex(status: OrderStatus): number {
  switch (status) {
    case 'Placed':
    case 'Paid':
      return 0;
    case 'Crafting':
      return 1;
    case 'Quality Check':
      return 2;
    case 'Shipped':
    case 'Out for Delivery':
    case 'Delivered':
      return 3;
    default:
      return 0;
  }
}

export const OrderTrackingDrawer: React.FC<OrderTrackingDrawerProps> = ({
  isOpen,
  orders,
  customRequests,
  artisans,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-label="Order Tracking Drawer"
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-[#DFD3BF] bg-[#F7F2E8] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#DFD3BF] bg-white px-6 py-4">
          <div>
            <p className="text-xs font-semibold text-[#5E5C3E]">
              Direct Workshop Fulfillment
            </p>
            <h2 className="font-display text-xl font-semibold text-[#3E342B]">
              Order & Delivery Tracking ({orders.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order tracking"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:bg-[#E9DDC8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {orders.length === 0 ? (
            <div className="rounded-xl border border-[#DFD3BF] bg-white p-10 text-center">
              <p className="font-display text-lg font-semibold text-[#3E342B]">
                No orders placed yet
              </p>
              <p className="mt-1 text-sm text-[#6C5E52]">
                Purchase a handmade craft or commission a custom 3D piece to track live workshop progress here.
              </p>
            </div>
          ) : (
            orders.map((order) => {
              const activeStep = mapStatusToStepIndex(order.status);
              const isDelivered = order.status === 'Delivered';

              return (
                <div
                  key={order.id}
                  className="rounded-xl border border-[#DFD3BF] bg-white p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E9DDC8] pb-3.5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6C5E52]">
                        <span className="font-mono font-semibold text-[#3E342B]">{order.id}</span>
                        <span aria-hidden="true">·</span>
                        <span>{order.createdAt.slice(0, 10)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {order.paymentMethod}
                          {order.paymentDetail ? ` (${order.paymentDetail})` : ''} ·{' '}
                          {order.paymentStatus}
                        </span>
                        {order.paymentReference && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#8B5E3C]">{order.paymentReference}</span>
                          </>
                        )}
                      </div>
                      <div className="mt-1 space-y-1">
                        {order.items.map((item, idx) => {
                          const maker = artisans.find((a) => a.id === item.artisanId);
                          const artistName = maker?.name || item.artisanName;
                          const workshopName = maker?.workshopName || item.workshopName;
                          return (
                            <div
                              key={`${item.productId}-${idx}`}
                              className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5"
                            >
                              <h3 className="font-display text-base font-semibold text-[#3E342B]">
                                {item.title} ×{item.quantity}
                              </h3>
                              {artistName && (
                                <span className="text-xs font-medium text-[#6C5E52]">
                                  by <span className="text-[#3E342B]">{artistName}</span>
                                  {workshopName ? ` · ${workshopName}` : ''}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="font-mono text-base font-semibold tabular-nums text-[#3E342B]">
                        ₹{order.totalINR.toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] font-medium text-[#5E5C3E]">
                        {isDelivered ? 'Delivered' : `ETA ${order.estimatedDelivery}`}
                      </p>
                    </div>
                  </div>

                  {/* Step-by-Step 4-Stage Visual Tracker */}
                  <div>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {TRACKING_STEPS.map((step, idx) => {
                        const completed = idx <= activeStep;
                        const isCurrent = idx === activeStep && !isDelivered;
                        return (
                          <div
                            key={step.key}
                            className={`rounded-lg border p-3 text-xs transition-colors ${
                              isCurrent
                                ? 'border-[#8B5E3C] bg-[#8B5E3C] text-white'
                                : completed
                                  ? 'border-[#C7C5A8] bg-[#F1EFE2] text-[#3E342B]'
                                  : 'border-[#DFD3BF] bg-[#F7F2E8] text-[#8A7B6D]'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-[11px]">0{idx + 1}</span>
                              {completed && <CheckCircle2 className="h-3.5 w-3.5" />}
                            </div>
                            <p className="mt-1.5 font-semibold">{step.label}</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Workshop Note & Courier Info */}
                  <div className="grid grid-cols-1 gap-3 rounded-lg bg-[#F7F2E8] p-3.5 text-xs sm:grid-cols-3">
                    <div className="flex items-start gap-2 sm:col-span-2">
                      <Package className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5E3C]" />
                      <div>
                        <p className="font-semibold text-[#3E342B]">Artisan Update</p>
                        <p className="mt-0.5 text-[#6C5E52]">{order.artisanNote}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[#5E5C3E]" />
                      <div>
                        <p className="font-semibold text-[#3E342B]">Tracking ID</p>
                        <p className="mt-0.5 font-mono text-[#6C5E52]">{order.trackingCode}</p>
                        <p className="mt-0.5 flex items-start gap-1 text-[#6C5E52]">
                          <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>
                            {order.shippingAddress ? `${order.shippingAddress}, ` : ''}
                            {order.city}
                            {order.pincode ? ` – ${order.pincode}` : ''}
                          </span>
                        </p>
                        {order.buyerPhone && (
                          <p className="mt-0.5 font-mono text-[11px] text-[#6C5E52]">
                            {order.buyerPhone}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {/* Custom Design Requests */}
          {customRequests.length > 0 && (
            <div className="space-y-3 pt-2">
              <h3 className="font-display text-lg font-semibold text-[#3E342B]">
                Custom AI Design Requests ({customRequests.length})
              </h3>
              {customRequests.map((req) => {
                const maker = artisans.find((a) => a.id === req.artisanId);
                return (
                  <div
                    key={req.id}
                    className="rounded-xl border border-[#DFD3BF] bg-white p-4 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-[#6C5E52]">
                          {req.id} · {req.status}
                        </p>
                        <p className="mt-0.5 font-display text-sm font-semibold text-[#3E342B]">
                          {req.title}
                        </p>
                        <p className="mt-1 text-[#6C5E52]">
                          {maker?.workshopName ?? 'Assigned Studio'} · {req.dimensionsText}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold tabular-nums text-[#3E342B]">
                        ₹{req.estimatedPriceINR.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
