import React, { useMemo } from 'react';
import { CheckCircle2, Clock, MapPin, Package, Sparkles, Truck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Artisan, CustomOrderRequest, Order, OrderStatus, Product } from '../types/craftmitra';

const STATUS_STAGE_INDEX: Record<OrderStatus, number> = {
  Placed: 0,
  Paid: 0,
  Crafting: 1,
  'Quality Check': 2,
  Shipped: 3,
  'Out for Delivery': 3,
  Delivered: 3,
};

function getOrderBadgeStyle(status: OrderStatus): string {
  switch (status) {
    case 'Delivered':
      return 'border-emerald-300 bg-emerald-50 text-emerald-800';
    case 'Shipped':
    case 'Out for Delivery':
      return 'border-sky-300 bg-sky-50 text-sky-800';
    case 'Quality Check':
      return 'border-amber-300 bg-amber-50 text-amber-900';
    case 'Crafting':
      return 'border-[#D5BFA2] bg-[#FAF0E1] text-[#8B5E3C]';
    default:
      return 'border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B]';
  }
}

function getCustomBadgeStyle(status: CustomOrderRequest['status']): string {
  switch (status) {
    case 'Completed':
      return 'border-emerald-300 bg-emerald-50 text-emerald-800';
    case 'In Crafting':
      return 'border-[#D5BFA2] bg-[#FAF0E1] text-[#8B5E3C]';
    case 'Accepted':
      return 'border-sky-300 bg-sky-50 text-sky-800';
    default:
      return 'border-[#DFD3BF] bg-[#F7F2E8] text-[#6C5E52]';
  }
}

export const RegularOrderCard: React.FC<{
  order: Order;
  artisans: Artisan[];
  products?: Product[];
}> = ({ order, artisans, products }) => {
  const { t } = useTranslation();
  const productById = useMemo(
    () => new Map((products ?? []).map((p) => [p.id, p])),
    [products],
  );
  const activeStage = STATUS_STAGE_INDEX[order.status] ?? 0;
  const primaryArtisanId = order.items[0]?.artisanId;
  const artisan = artisans.find((a) => a.id === primaryArtisanId);
  const stageLabels = [
    t('common.orderStatuses.Placed', { defaultValue: 'Placed' }),
    t('common.orderStatuses.Crafting', { defaultValue: 'Crafting' }),
    t('common.orderStatuses.Quality Check', { defaultValue: 'Quality Check' }),
    t('common.orderStatuses.Shipped', { defaultValue: 'Shipped' }),
  ];

  return (
    <article className="rounded-xl border border-[#DFD3BF] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFE7D8] pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-[#3E342B]">{order.id}</span>
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getOrderBadgeStyle(
                order.status,
              )}`}
            >
              {t(`common.orderStatuses.${order.status}`, { defaultValue: order.status })}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#6C5E52]">
            {new Date(order.createdAt).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
            {artisan ? ` · ${artisan.workshopName} (${artisan.city})` : ''}
          </p>
        </div>

        <div className="text-right">
          <p className="font-display text-lg font-bold text-[#3E342B]">
            ₹{order.totalINR.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-[#6C5E52]">
            {t(`common.paymentMethods.${order.paymentMethod}`, {
              defaultValue: order.paymentMethod,
            })}{' '}
            ·{' '}
            {t(`common.paymentStatuses.${order.paymentStatus}`, {
              defaultValue: order.paymentStatus,
            })}
          </p>
        </div>
      </div>

      {/* 4-Stage Fulfillment Progress */}
      <div className="mt-4 grid grid-cols-4 gap-2">
        {stageLabels.map((label, idx) => {
          const completed = idx <= activeStage;
          return (
            <div key={label} className="space-y-1">
              <div
                className={`h-1.5 rounded-full ${
                  completed ? 'bg-[#5E5C3E]' : 'bg-[#E9DDC8]'
                }`}
              />
              <p
                className={`truncate text-[11px] font-medium ${
                  completed ? 'text-[#3E342B]' : 'text-[#8C7E70]'
                }`}
              >
                {label}
              </p>
            </div>
          );
        })}
      </div>

      {/* Ordered Items */}
      <ul className="mt-4 space-y-2 border-t border-[#EFE7D8] pt-3">
        {order.items.map((item, idx) => {
          const displayTitle = productById.get(item.productId)?.title ?? item.title;
          return (
          <li
            key={`${order.id}-${item.productId}-${idx}`}
            className="flex items-start justify-between gap-3 text-xs"
          >
            <div className="min-w-0">
              <p className="font-semibold text-[#3E342B]">
                {displayTitle} × {item.quantity}
              </p>
              {item.customNote && (
                <p className="mt-0.5 text-[11px] italic text-[#6C5E52]">
                  “{item.customNote}”
                </p>
              )}
            </div>
            <span className="shrink-0 font-semibold text-[#3E342B]">
              ₹{(item.priceINR * item.quantity).toLocaleString('en-IN')}
            </span>
          </li>
          );
        })}
      </ul>

      {/* Fulfillment Notes & Tracking */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E9DDC8] bg-[#FAF6EE] px-3 py-2.5 text-xs text-[#6C5E52]">
        <span className="inline-flex items-center gap-1.5">
          <Truck className="h-3.5 w-3.5 text-[#5E5C3E]" />
          <span className="font-medium text-[#3E342B]">{order.trackingCode}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 text-[#8B5E3C]" />
          <span>
            {order.city}, {order.pincode}
          </span>
        </span>
      </div>

      {order.artisanNote && (
        <p className="mt-3 text-xs leading-relaxed text-[#5E5C3E]">
          <CheckCircle2 className="mr-1 inline h-3.5 w-3.5 align-text-bottom" />
          {order.artisanNote}
        </p>
      )}
    </article>
  );
};

export const CustomOrderCard: React.FC<{
  request: CustomOrderRequest;
  artisans: Artisan[];
}> = ({ request, artisans }) => {
  const { t } = useTranslation();
  const artisan = artisans.find((a) => a.id === request.artisanId);

  return (
    <article className="rounded-xl border border-[#DFD3BF] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFE7D8] pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#8B5E3C]">
              <Sparkles className="h-3.5 w-3.5" />
              {request.id}
            </span>
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getCustomBadgeStyle(
                request.status,
              )}`}
            >
              {request.status}
            </span>
            <span className="rounded-md border border-[#DFD3BF] bg-[#FAF6EE] px-2 py-0.5 text-[11px] font-medium text-[#5E5C3E]">
              {t(`common.categories.${request.category}`, { defaultValue: request.category })}
            </span>
          </div>
          <h4 className="mt-1.5 font-display text-base font-semibold text-[#3E342B]">
            {request.title}
          </h4>
          {artisan && (
            <p className="text-xs text-[#6C5E52]">
              {artisan.workshopName} · {artisan.city}
            </p>
          )}
        </div>

        <div className="text-right">
          <p className="font-display text-lg font-bold text-[#3E342B]">
            ₹{request.estimatedPriceINR.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-[#6C5E52]">{request.dimensionsText}</p>
        </div>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-[#3E342B]">{request.prompt}</p>
      {request.customNotes && (
        <p className="mt-2 rounded-lg border border-[#E9DDC8] bg-[#FAF6EE] px-3 py-2 text-xs text-[#6C5E52]">
          {request.customNotes}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6C5E52]">
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5 text-[#8B5E3C]" />
          {new Date(request.createdAt).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })}
        </span>
        {request.linkedOrderId && (
          <span className="inline-flex items-center gap-1 font-semibold text-[#5E5C3E]">
            <Package className="h-3.5 w-3.5" />
            {request.linkedOrderId}
          </span>
        )}
      </div>
    </article>
  );
};
