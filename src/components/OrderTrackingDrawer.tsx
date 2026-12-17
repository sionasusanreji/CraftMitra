import React from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Artisan, CustomOrderRequest, Order, Product } from '../types/craftmitra';
import { CustomOrderCard, RegularOrderCard } from './OrderTrackingCards';

interface OrderTrackingDrawerProps {
  isOpen: boolean;
  orders: Order[];
  customRequests: CustomOrderRequest[];
  artisans: Artisan[];
  products?: Product[];
  onClose: () => void;
}

export const OrderTrackingDrawer: React.FC<OrderTrackingDrawerProps> = ({
  isOpen,
  orders,
  customRequests,
  artisans,
  products,
  onClose,
}) => {
  const { t } = useTranslation();
  if (!isOpen) return null;

  const totalCount = orders.length + customRequests.length;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-label={t('orders.drawerAria')}
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-[#DFD3BF] bg-[#F7F2E8] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#DFD3BF] bg-white px-6 py-4">
          <div>
            <p className="text-xs font-semibold text-[#5E5C3E]">
              {t('orders.directFulfillment')}
            </p>
            <h2 className="font-display text-xl font-semibold text-[#3E342B]">
              {t('orders.trackingHeadingCount', { count: totalCount })}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('orders.closeAria')}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:bg-[#E9DDC8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-8 overflow-y-auto p-6">
          {/* Section 1: Regular Orders */}
          <section aria-labelledby="tracking-regular-orders-heading" className="space-y-4">
            <div className="flex items-baseline justify-between border-b border-[#DFD3BF] pb-2">
              <h3
                id="tracking-regular-orders-heading"
                className="font-display text-lg font-semibold text-[#3E342B]"
              >
                {t('orders.regularOrdersCount', { count: orders.length })}
              </h3>
            </div>

            {orders.length === 0 ? (
              <div className="rounded-xl border border-[#DFD3BF] bg-white p-8 text-center">
                <p className="font-display text-base font-semibold text-[#3E342B]">
                  {t('orders.noRegularOrdersTitle')}
                </p>
                <p className="mt-1 text-sm text-[#6C5E52]">
                  {t('orders.noRegularOrdersBody')}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => (
                  <RegularOrderCard key={order.id} order={order} artisans={artisans} products={products} />
                ))}
              </div>
            )}
          </section>

          {/* Section 2: Custom Orders */}
          <section aria-labelledby="tracking-custom-orders-heading" className="space-y-4">
            <div className="flex items-baseline justify-between border-b border-[#DFD3BF] pb-2">
              <h3
                id="tracking-custom-orders-heading"
                className="font-display text-lg font-semibold text-[#3E342B]"
              >
                {t('orders.customOrdersCount', { count: customRequests.length })}
              </h3>
            </div>

            {customRequests.length === 0 ? (
              <div className="rounded-xl border border-[#DFD3BF] bg-white p-8 text-center">
                <p className="font-display text-base font-semibold text-[#3E342B]">
                  {t('orders.noCustomOrdersTitle')}
                </p>
                <p className="mt-1 text-sm text-[#6C5E52]">
                  {t('orders.noCustomOrdersBody')}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {customRequests.map((req) => (
                  <CustomOrderCard key={req.id} request={req} artisans={artisans} />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
