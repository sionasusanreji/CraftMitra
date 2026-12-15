import React from 'react';
import { CheckCircle2, MapPin, Package, Ruler, Sparkles, Truck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Artisan, CustomOrderRequest, Order, OrderStatus } from '../types/craftmitra';

export const REGULAR_TRACKING_STEPS = [
  { key: 'placed', label: 'Order Placed' },
  { key: 'crafting', label: 'Artisan Crafting' },
  { key: 'quality', label: 'Quality Check' },
  { key: 'delivery', label: 'Out for Delivery' },
] as const;

export const CUSTOM_TRACKING_STEPS = [
  { key: 'requested', label: 'Requested' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'crafting', label: 'In Crafting' },
  { key: 'completed', label: 'Ready to Ship' },
] as const;

export function mapOrderStatusToStepIndex(status: OrderStatus): number {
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

export function mapCustomStatusToStepIndex(status: CustomOrderRequest['status']): number {
  switch (status) {
    case 'Requested':
      return 0;
    case 'Accepted':
      return 1;
    case 'In Crafting':
      return 2;
    case 'Completed':
      return 3;
    default:
      return 0;
  }
}

export const OrderStatusBadge: React.FC<{
  status: OrderStatus | CustomOrderRequest['status'];
}> = ({ status }) => {
  const { t } = useTranslation();
  const isCompleted = status === 'Delivered' || status === 'Completed';
  const isInitial = status === 'Placed' || status === 'Requested';
  const toneClass = isCompleted
    ? 'border-[#C7C5A8] bg-[#F1EFE2] text-[#5E5C3E]'
    : isInitial
      ? 'border-[#DFD3BF] bg-[#F7F2E8] text-[#6C5E52]'
      : 'border-[#8B5E3C]/25 bg-[#8B5E3C]/10 text-[#8B5E3C]';

  const label =
    status === 'Requested' ||
    status === 'Accepted' ||
    status === 'In Crafting' ||
    status === 'Completed'
      ? t(`common.customStatuses.${status}`, { defaultValue: status })
      : t(`common.orderStatuses.${status}`, { defaultValue: status });

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${toneClass}`}
    >
      {label}
    </span>
  );
};

interface TrackingTimelineProps {
  steps: ReadonlyArray<{ key: string; label: string }>;
  activeStepIndex: number;
  isTerminalCompleted: boolean;
}

export const TrackingTimeline: React.FC<TrackingTimelineProps> = ({
  steps,
  activeStepIndex,
  isTerminalCompleted,
}) => (
  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
    {steps.map((step, idx) => {
      const completed = idx <= activeStepIndex;
      const isCurrent = idx === activeStepIndex && !isTerminalCompleted;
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
);

interface RegularOrderCardProps {
  order: Order;
  artisans: Artisan[];
}

export const RegularOrderCard: React.FC<RegularOrderCardProps> = ({ order, artisans }) => {
  const { t } = useTranslation();
  const activeStep = mapOrderStatusToStepIndex(order.status);
  const isDelivered = order.status === 'Delivered';
  const translatedSteps = REGULAR_TRACKING_STEPS.map((s) => ({
    key: s.key,
    label: t(`orders.regularSteps.${s.key}`, { defaultValue: s.label }),
  }));
  const localizedPaymentMethod = t(`common.paymentMethods.${order.paymentMethod}`, {
    defaultValue: order.paymentMethod,
  });
  const localizedPaymentStatus = t(`common.paymentStatuses.${order.paymentStatus}`, {
    defaultValue: order.paymentStatus,
  });

  return (
    <div className="space-y-4 rounded-xl border border-[#DFD3BF] bg-white p-5">
      {/* Order Header: Metadata Row + Aligned Product Name / Price Row */}
      <div className="space-y-2 border-b border-[#E9DDC8] pb-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6C5E52]">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-mono font-semibold text-[#3E342B]">{order.id}</span>
            <span aria-hidden="true">·</span>
            <span>{order.createdAt.slice(0, 10)}</span>
            <span aria-hidden="true">·</span>
            <span>
              {localizedPaymentMethod}
              {order.paymentDetail ? ` (${order.paymentDetail})` : ''} · {localizedPaymentStatus}
            </span>
            {order.paymentReference && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#8B5E3C]">{order.paymentReference}</span>
              </>
            )}
          </div>
          <OrderStatusBadge status={order.status} />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            {order.items.map((item, idx) => {
              const maker = artisans.find((a) => a.id === item.artisanId);
              const artistName = maker?.name || item.artisanName;
              const workshopName = maker?.workshopName || item.workshopName;
              return (
                <div key={`${item.productId}-${idx}`} className="min-w-0">
                  <h4 className="font-display text-base font-semibold leading-snug text-[#3E342B]">
                    {item.title} ×{item.quantity}
                  </h4>
                  {artistName && (
                    <p className="mt-0.5 text-xs font-medium text-[#6C5E52]">
                      {t('orders.by')} <span className="text-[#3E342B]">{artistName}</span>
                      {workshopName ? ` · ${workshopName}` : ''}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex shrink-0 items-baseline justify-between gap-3 sm:block sm:text-right">
            <p className="font-mono text-base font-semibold tabular-nums text-[#3E342B]">
              ₹{order.totalINR.toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] font-medium text-[#5E5C3E]">
              {isDelivered ? t('orders.delivered') : t('orders.eta', { date: order.estimatedDelivery })}
            </p>
          </div>
        </div>
      </div>

      {/* Step-by-Step 4-Stage Visual Tracker */}
      <TrackingTimeline
        steps={translatedSteps}
        activeStepIndex={activeStep}
        isTerminalCompleted={isDelivered}
      />

      {/* Workshop Note & Courier Info */}
      <div className="grid grid-cols-1 gap-3 rounded-lg bg-[#F7F2E8] p-3.5 text-xs sm:grid-cols-3">
        <div className="flex items-start gap-2 sm:col-span-2">
          <Package className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5E3C]" />
          <div className="min-w-0">
            <p className="font-semibold text-[#3E342B]">{t('orders.artisanUpdate')}</p>
            <p className="mt-0.5 text-[#6C5E52]">{order.artisanNote}</p>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <Truck className="mt-0.5 h-4 w-4 shrink-0 text-[#5E5C3E]" />
          <div className="min-w-0">
            <p className="font-semibold text-[#3E342B]">{t('orders.trackingId')}</p>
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
};

interface CustomOrderCardProps {
  request: CustomOrderRequest;
  artisans: Artisan[];
}

export const CustomOrderCard: React.FC<CustomOrderCardProps> = ({ request, artisans }) => {
  const { t } = useTranslation();
  const maker = artisans.find((a) => a.id === request.artisanId);
  const activeStep = mapCustomStatusToStepIndex(request.status);
  const isCompleted = request.status === 'Completed';
  const translatedCustomSteps = CUSTOM_TRACKING_STEPS.map((s) => ({
    key: s.key,
    label: t(`orders.customSteps.${s.key}`, { defaultValue: s.label }),
  }));
  const shapeLabel = request.threeDConfig?.shape?.replace(/_/g, ' ');
  const materialLabel = request.threeDConfig?.materialType?.replace(/_/g, ' ');
  const motifLabel =
    request.threeDConfig?.patternMotif && request.threeDConfig.patternMotif !== 'none'
      ? t('orders.motifSuffix', { motif: request.threeDConfig.patternMotif })
      : null;

  return (
    <div className="space-y-4 rounded-xl border border-[#DFD3BF] bg-white p-5">
      {/* Custom Order Header: Metadata Row + Aligned Title / Estimated Price Row */}
      <div className="space-y-2 border-b border-[#E9DDC8] pb-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6C5E52]">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-mono font-semibold text-[#3E342B]">{request.id}</span>
            <span aria-hidden="true">·</span>
            <span>{t('orders.requestedDate', { date: request.createdAt.slice(0, 10) })}</span>
            {request.category && (
              <>
                <span aria-hidden="true">·</span>
                <span>{t(`common.categories.${request.category}`, { defaultValue: request.category })}</span>
              </>
            )}
            {request.linkedOrderId && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#8B5E3C]">
                  {t('orders.linkedOrder', { id: request.linkedOrderId })}
                </span>
              </>
            )}
          </div>
          <OrderStatusBadge status={request.status} />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="min-w-0 flex-1">
            <h4 className="font-display text-base font-semibold leading-snug text-[#3E342B]">
              {request.title}
            </h4>
            <p className="mt-0.5 text-xs font-medium text-[#6C5E52]">
              {maker?.name ? (
                <>
                  {t('orders.by')} <span className="text-[#3E342B]">{maker.name}</span>
                  {maker.workshopName ? ` · ${maker.workshopName}` : ''}
                </>
              ) : (
                <span>{maker?.workshopName ?? t('orders.assignedWorkshop')}</span>
              )}
            </p>
          </div>

          <div className="flex shrink-0 items-baseline justify-between gap-3 sm:block sm:text-right">
            <p className="font-mono text-base font-semibold tabular-nums text-[#3E342B]">
              ₹{request.estimatedPriceINR.toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] font-medium text-[#5E5C3E]">
              {t('orders.estimatedPrice')}
            </p>
          </div>
        </div>
      </div>

      {/* Step-by-Step 4-Stage Custom Order Tracker */}
      <TrackingTimeline
        steps={translatedCustomSteps}
        activeStepIndex={activeStep}
        isTerminalCompleted={isCompleted}
      />

      {/* Design Description, Custom Notes & Dimensions */}
      <div className="grid grid-cols-1 gap-3 rounded-lg bg-[#F7F2E8] p-3.5 text-xs sm:grid-cols-3">
        <div className="flex items-start gap-2 sm:col-span-2">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5E3C]" />
          <div className="min-w-0">
            <p className="font-semibold text-[#3E342B]">{t('orders.designBriefStatus')}</p>
            {request.prompt && (
              <p className="mt-0.5 text-[#6C5E52]">{request.prompt}</p>
            )}
            {request.customNotes && (
              <p className="mt-1 text-[#3E342B]">
                <span className="font-medium">{t('orders.customNotesLabel')}</span> {request.customNotes}
              </p>
            )}
            <p className="mt-1 text-[11px] font-medium text-[#5E5C3E]">
              {t(`orders.customSummary.${request.status}`, {
                defaultValue: t('orders.customSummary.default'),
              })}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <Ruler className="mt-0.5 h-4 w-4 shrink-0 text-[#5E5C3E]" />
          <div className="min-w-0">
            <p className="font-semibold text-[#3E342B]">{t('orders.specifications')}</p>
            {request.dimensionsText && (
              <p className="mt-0.5 text-[#6C5E52]">{request.dimensionsText}</p>
            )}
            {request.threeDConfig?.designBlueprint?.suggestedMaterial && (
              <p className="mt-0.5 text-[#6C5E52]">
                {request.threeDConfig.designBlueprint.suggestedMaterial}
              </p>
            )}
            {(shapeLabel || materialLabel) && (
              <p className="mt-0.5 capitalize text-[#6C5E52]">
                {[shapeLabel, materialLabel, motifLabel].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
