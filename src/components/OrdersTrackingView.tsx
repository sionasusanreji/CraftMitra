import React from 'react';
import type { Artisan, CustomOrderRequest, Order, Product } from '../types/craftmitra';
import { CustomOrderCard, RegularOrderCard } from './OrderTrackingCards';

interface OrdersTrackingViewProps {
  orders: Order[];
  customRequests: CustomOrderRequest[];
  artisans: Artisan[];
  products?: Product[];
  onBackToMarket: () => void;
}

export const OrdersTrackingView: React.FC<OrdersTrackingViewProps> = ({
  orders,
  customRequests,
  artisans,
  products,
  onBackToMarket,
}) => {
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

      {/* Section 1: Regular Orders */}
      <section aria-labelledby="view-regular-orders-heading" className="space-y-4">
        <div className="border-b border-[#DFD3BF] pb-2">
          <h2
            id="view-regular-orders-heading"
            className="font-display text-xl font-semibold text-[#3E342B]"
          >
            Regular Orders ({orders.length})
          </h2>
        </div>

        {orders.length === 0 ? (
          <div className="rounded-xl border border-[#DFD3BF] bg-white p-10 text-center">
            <p className="font-display text-lg font-semibold text-[#3E342B]">
              No regular orders placed yet
            </p>
            <p className="mt-1 text-sm text-[#6C5E52]">
              Once you purchase a piece, live workshop progress appears here.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {orders.map((order) => (
              <RegularOrderCard key={order.id} order={order} artisans={artisans} products={products} />
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Custom Orders */}
      <section aria-labelledby="view-custom-orders-heading" className="space-y-4 pt-2">
        <div className="border-b border-[#DFD3BF] pb-2">
          <h2
            id="view-custom-orders-heading"
            className="font-display text-xl font-semibold text-[#3E342B]"
          >
            Custom Orders ({customRequests.length})
          </h2>
        </div>

        {customRequests.length === 0 ? (
          <div className="rounded-xl border border-[#DFD3BF] bg-white p-10 text-center">
            <p className="font-display text-lg font-semibold text-[#3E342B]">
              No custom orders yet
            </p>
            <p className="mt-1 text-sm text-[#6C5E52]">
              Commission a custom 3D craft piece to track live workshop progress here.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {customRequests.map((req) => (
              <CustomOrderCard key={req.id} request={req} artisans={artisans} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
