import React from 'react';
import { CheckCircle2, MapPin, Package, Truck } from 'lucide-react';
import type { Artisan, CustomOrderRequest, Order, OrderStatus } from '../types/craftmitra';

interface OrdersTrackingViewProps {
  orders: Order[];
  customRequests: CustomOrderRequest[];
  artisans: Artisan[];
  onBackToMarket: () => void;
}

const STAGES: OrderStatus[] = [
  'Placed',
  'Paid',
  'Crafting',
  'Quality Check',
  'Shipped',
  'Delivered',
];

export const OrdersTrackingView: React.FC<OrdersTrackingViewProps> = ({
  orders,
  customRequests,
  artisans,
  onBackToMarket,
}) => {
  const getStageIndex = (status: OrderStatus) => {
    const idx = STAGES.indexOf(status);
    return idx === -1 ? 0 : idx;
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DFD3BF] pb-6">
        <div>
          <p className="text-xs font-medium text-[#8B5E3C]">End-to-End Fulfillment & Provenance</p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#3E342B]">
            My Orders & Delivery Tracking
          </h1>
        </div>
        <button
          type="button"
          onClick={onBackToMarket}
          className="rounded-lg border border-[#DFD3BF] bg-white px-4 py-2 text-sm font-medium text-[#3E342B] hover:bg-[#E9DDC8]"
        >
          ← Back to Marketplace
        </button>
      </div>

      {/* Placed & Paid Orders */}
      <div className="space-y-5">
        {orders.length === 0 ? (
          <div className="rounded-xl border border-[#DFD3BF] bg-white p-10 text-center">
            <p className="font-display text-lg font-semibold text-[#3E342B]">
              No orders placed yet
            </p>
            <p className="mt-1 text-sm text-[#6C5E52]">
              Once you purchase a piece or commission a custom 3D design, live workshop progress appears here.
            </p>
          </div>
        ) : (
          orders.map((order) => {
            const activeIdx = getStageIndex(order.status);
            return (
              <div
                key={order.id}
                className="rounded-xl border border-[#DFD3BF] bg-white p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E9DDC8] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6C5E52]">
                      <span className="font-mono font-semibold text-[#3E342B]">{order.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>Placed {order.createdAt.slice(0, 10)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {order.paymentMethod} ({order.paymentStatus})
                      </span>
                    </div>
                    <h2 className="mt-1 font-display text-lg font-semibold text-[#3E342B]">
                      {order.items.map((i) => `${i.title} ×${i.quantity}`).join(', ')}
                    </h2>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-lg font-semibold tabular-nums text-[#3E342B]">
                      ₹{order.totalINR.toLocaleString('en-IN')}
                    </p>
                    <p className="text-xs text-[#6C5E52]">
                      Est. Delivery: <span className="font-mono">{order.estimatedDelivery}</span>
                    </p>
                  </div>
                </div>

                {/* 6-Stage Fulfillment Stepper */}
                <div className="my-6">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
                    {STAGES.map((stage, idx) => {
                      const completed = idx <= activeIdx;
                      const current = idx === activeIdx;
                      return (
                        <div
                          key={stage}
                          className={`rounded-lg border p-3 text-xs ${
                            current
                              ? 'border-[#8B5E3C] bg-[#8B5E3C] text-white'
                              : completed
                                ? 'border-[#C7C5A8] bg-[#F1EFE2] text-[#3E342B]'
                                : 'border-[#E9DDC8] bg-[#F7F2E8] text-[#8A7B6D]'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[11px]">0{idx + 1}</span>
                            {completed && <CheckCircle2 className="h-3.5 w-3.5" />}
                          </div>
                          <p className="mt-1.5 font-semibold">{stage}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Workshop Update & Tracking */}
                <div className="grid grid-cols-1 gap-4 rounded-lg bg-[#F7F2E8] p-4 text-xs sm:grid-cols-3">
                  <div className="flex items-start gap-2.5 sm:col-span-2">
                    <Package className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5E3C]" />
                    <div>
                      <p className="font-semibold text-[#3E342B]">Latest Workshop Note</p>
                      <p className="mt-0.5 text-[#6C5E52]">{order.artisanNote}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5E3C]" />
                    <div>
                      <p className="font-semibold text-[#3E342B]">Dispatch Tracking</p>
                      <p className="mt-0.5 font-mono text-[#6C5E52]">{order.trackingCode}</p>
                      <p className="mt-1 flex items-center gap-1 text-[#6C5E52]">
                        <MapPin className="h-3 w-3" />
                        <span>
                          {order.city}, {order.pincode}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Custom Quote Requests */}
      {customRequests.length > 0 && (
        <div className="space-y-4 pt-4">
          <h2 className="font-display text-xl font-semibold text-[#3E342B]">
            Custom 3D Commission Requests ({customRequests.length})
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {customRequests.map((req) => {
              const artisan = artisans.find((a) => a.id === req.artisanId);
              return (
                <div
                  key={req.id}
                  className="rounded-xl border border-[#DFD3BF] bg-white p-5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs text-[#6C5E52]">
                        {req.id} · {req.status}
                      </p>
                      <h3 className="mt-0.5 font-display text-base font-semibold text-[#3E342B]">
                        {req.title}
                      </h3>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#3E342B]">
                      ₹{req.estimatedPriceINR.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[#6C5E52]">
                    Workshop: {artisan?.workshopName ?? 'Assigned Atelier'} · {req.dimensionsText}
                  </p>
                  <p className="mt-2 text-xs text-[#3E342B]">
                    3D Spec: {req.threeDConfig.shape} in {req.threeDConfig.materialType} ({req.threeDConfig.patternMotif} motif)
                  </p>
                  {req.linkedOrderId && (
                    <p className="mt-2 font-mono text-xs font-medium text-[#8B5E3C]">
                      Linked Paid Order: {req.linkedOrderId}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
