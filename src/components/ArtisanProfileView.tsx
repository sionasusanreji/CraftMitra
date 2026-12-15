import React from 'react';
import { ArrowLeft, Award, Clock, MapPin, Recycle, ShieldCheck, ShoppingBag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CraftArtwork } from './CraftArtwork';
import type { Artisan, Product } from '../types/craftmitra';

interface ArtisanProfileViewProps {
  artisan: Artisan;
  products: Product[];
  backLabel?: string;
  loggedInArtisanId?: string;
  onAddToCart?: (product: Product) => void;
  onBackToHome: () => void;
  onViewAllArtisans: () => void;
  onSelectProduct: (product: Product) => void;
}

export const ArtisanProfileView: React.FC<ArtisanProfileViewProps> = ({
  artisan,
  products,
  backLabel,
  loggedInArtisanId,
  onAddToCart,
  onBackToHome,
  onViewAllArtisans,
  onSelectProduct,
}) => {
  const { t } = useTranslation();
  const resolvedBackLabel = backLabel || t('common.back');
  const artisanProducts = products.filter((p) => p.artisanId === artisan.id);

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6">
      {/* Top Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DFD3BF] pb-5">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#DFD3BF] bg-white px-4 py-2 text-xs font-semibold text-[#3E342B] transition-colors hover:bg-[#E9DDC8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{resolvedBackLabel}</span>
          </button>
          <button
            type="button"
            onClick={onViewAllArtisans}
            className="whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold text-[#8B5E3C] hover:underline"
          >
            {t('directory.browseAllArtisans')}
          </button>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
            artisan.verifiedDirect ? 'text-[#5E5C3E]' : 'text-[#6C5E52]'
          }`}
        >
          {artisan.verifiedDirect && <ShieldCheck className="h-4 w-4" />}
          <span>
            {artisan.verifiedDirect
              ? t('directory.verifiedDirectWorkshop')
              : t('directory.directWorkshopPending')}{' '}
            · {t(`common.galleryTypes.${artisan.galleryType}`, { defaultValue: artisan.galleryType })}
          </span>
        </span>
      </div>

      {/* Artisan Story & Gallery Details */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
        <div className="overflow-hidden rounded-2xl border border-[#DFD3BF] bg-white lg:col-span-5">
          <CraftArtwork
            artworkKey={artisan.portraitKey}
            title={artisan.name}
            aspectClass="aspect-[4/3] lg:h-full"
          />
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#DFD3BF] bg-white p-8 lg:col-span-7">
          <div>
            <p className="text-xs font-semibold text-[#8B5E3C]">{artisan.craftTradition}</p>
            <h1 className="mt-1.5 font-display text-3xl font-semibold text-[#3E342B] sm:text-4xl">
              {artisan.name}
            </h1>
            <p className="mt-1 text-base font-medium text-[#6C5E52]">{artisan.workshopName}</p>
            <p className="mt-5 whitespace-pre-line text-base leading-relaxed text-[#3E342B]">{artisan.bio}</p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 border-t border-[#E9DDC8] pt-6 text-xs sm:grid-cols-3">
            <div className="flex items-start gap-2.5">
              <Award className="mt-0.5 h-4 w-4 shrink-0 text-[#5E5C3E]" />
              <div>
                <p className="text-[#6C5E52]">{t('directory.craftExperience')}</p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#3E342B]">
                  {t('directory.yearsCount', { count: artisan.yearsExperience })}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5E3C]" />
              <div>
                <p className="text-[#6C5E52]">{t('directory.studioLocation')}</p>
                <p className="mt-0.5 text-sm font-medium text-[#3E342B]">
                  {artisan.city}, {artisan.state}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5E3C]" />
              <div>
                <p className="text-[#6C5E52]">{t('directory.visitingHours')}</p>
                <p className="mt-0.5 text-sm font-medium text-[#3E342B]">{artisan.visitingHours}</p>
              </div>
            </div>
          </div>

          {artisan.upcyclesWaste && (
            <div className="mt-5 flex items-center gap-2 rounded-xl border border-[#C7C5A8] bg-[#F1EFE2] px-4 py-3 text-xs font-medium text-[#3E342B]">
              <Recycle className="h-4 w-4 shrink-0 text-[#5E5C3E]" />
              <span>{t('directory.circularStudioBanner')}</span>
            </div>
          )}
        </div>
      </div>

      {/* Filtered Artisan Catalog */}
      <div>
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DFD3BF] pb-4">
          <div>
            <p className="text-xs font-medium text-[#8B5E3C]">{t('directory.storefrontEyebrow')}</p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-[#3E342B]">
              {t('directory.worksByArtisan', { name: artisan.name, count: artisanProducts.length })}
            </h2>
          </div>
          <p className="text-xs text-[#6C5E52]">
            {t('directory.clickPieceHint')}
          </p>
        </div>

        {artisanProducts.length === 0 ? (
          <div className="mt-6 rounded-xl border border-[#DFD3BF] bg-white p-10 text-center">
            <p className="font-display text-lg font-semibold text-[#3E342B]">
              {t('directory.emptyStorefrontTitle')}
            </p>
            <p className="mt-1 text-sm text-[#6C5E52]">
              {t('directory.emptyStorefrontBody')}
            </p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
            {artisanProducts.map((product) => {
              const badgeKey = product.isTrashToArt
                ? 'upcycled'
                : product.customizable
                  ? 'customizable'
                  : null;
              const isOwnListing = Boolean(
                loggedInArtisanId && product.artisanId === loggedInArtisanId,
              );
              return (
                <div
                  key={product.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectProduct(product)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectProduct(product);
                    }
                  }}
                  className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-[#DFD3BF] bg-white text-left transition-transform duration-200 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5E3C]"
                >
                  <div className="relative w-full">
                    <CraftArtwork
                      artworkKey={product.artworkKey}
                      title={product.title}
                      imageDataUrl={product.imageDataUrl}
                    />
                    {isOwnListing && (
                      <span className="absolute top-3 left-3 z-10 rounded-full border border-[#8B5E3C]/35 bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-[#8B5E3C] shadow-sm backdrop-blur-sm">
                        {t('common.yourListing')}
                      </span>
                    )}
                    {badgeKey && (
                      <span
                        className={`absolute right-3 top-3 rounded-md px-2.5 py-1 text-[11px] font-semibold shadow-sm ${
                          badgeKey === 'upcycled'
                            ? 'bg-[#5E5C3E] text-white'
                            : 'border border-[#DFD3BF] bg-white/95 text-[#8B5E3C]'
                        }`}
                      >
                        {t(`common.${badgeKey}`)}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <h3 className="font-display text-lg font-semibold text-[#3E342B] group-hover:text-[#8B5E3C]">
                        {product.title}
                      </h3>
                      <p className="mt-1 text-xs text-[#6C5E52]">
                        {artisan.name} · {artisan.city}
                      </p>
                    </div>
                    <div className="mt-4 space-y-3">
                      <p className="font-mono text-base font-semibold tabular-nums text-[#3E342B]">
                        ₹{product.priceINR.toLocaleString('en-IN')}
                      </p>
                      {onAddToCart && (
                        <div className="flex items-center justify-between gap-2 border-t border-[#E9DDC8] pt-3">
                          {isOwnListing ? (
                            <span className="inline-flex items-center rounded-full border border-[#8B5E3C]/30 bg-[#F7F2E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#8B5E3C]">
                              {t('common.yourListing')}
                            </span>
                          ) : (
                            <span className="text-[11px] text-[#6C5E52]">
                              {product.stock > 0
                                ? t('common.inStockCount', { count: product.stock })
                                : t('common.madeToOrder')}
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={isOwnListing}
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddToCart(product);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.stopPropagation();
                              }
                            }}
                            title={
                              isOwnListing
                                ? t('common.cannotAddOwnListing')
                                : t('common.addProductToCartAria', { title: product.title })
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                              isOwnListing
                                ? 'cursor-not-allowed border border-[#DFD3BF] bg-[#F7F2E8] text-[#8A7B6D] opacity-65'
                                : 'border border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:border-[#8B5E3C] hover:bg-[#8B5E3C] hover:text-white'
                            }`}
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            <span>{t('common.addToCart')}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
