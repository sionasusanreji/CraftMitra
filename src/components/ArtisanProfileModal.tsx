import React from 'react';
import { Award, Clock, MapPin, Recycle, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CraftArtwork } from './CraftArtwork';
import type { Artisan, Product } from '../types/craftmitra';

interface ArtisanProfileModalProps {
  artisan: Artisan;
  products: Product[];
  localizedArtisan?: Artisan;
  localizedProducts?: Product[];
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
}

export const ArtisanProfileModal: React.FC<ArtisanProfileModalProps> = ({
  artisan,
  products,
  localizedArtisan,
  localizedProducts,
  onClose,
  onSelectProduct,
}) => {
  const { t } = useTranslation();
  const displayArtisan = localizedArtisan ?? artisan;
  const displayProductById = new Map((localizedProducts ?? products).map((p) => [p.id, p]));
  const artisanProducts = products.filter((p) => p.artisanId === artisan.id);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="artisan-modal-title"
    >
      <div className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#DFD3BF] bg-[#F7F2E8] shadow-xl">
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-[#DFD3BF] bg-[#F7F2E8] px-6 py-4">
          <p className="text-xs text-[#6C5E52]">
            {t(`common.galleryTypes.${artisan.galleryType}`, { defaultValue: artisan.galleryType })} · {displayArtisan.city}, {displayArtisan.state}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('directory.closeProfileAria')}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#DFD3BF] bg-white text-[#3E342B] hover:bg-[#E9DDC8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12 md:items-stretch">
            <div className="overflow-hidden rounded-xl border border-[#DFD3BF] md:col-span-5">
              <CraftArtwork
                artworkKey={artisan.portraitKey}
                title={displayArtisan.name}
                aspectClass="aspect-[4/3] h-full"
              />
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[#DFD3BF] bg-white p-6 md:col-span-7">
              <div>
                <p className="text-xs font-medium text-[#8B5E3C]">
                  {displayArtisan.craftTradition}
                </p>
                <h2 id="artisan-modal-title" className="mt-1 font-display text-2xl font-semibold text-[#3E342B]">
                  {displayArtisan.name}
                </h2>
                <p className="text-sm font-medium text-[#6C5E52]">{displayArtisan.workshopName}</p>
                <p className="mt-4 text-sm leading-relaxed text-[#3E342B]">{displayArtisan.bio}</p>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[#E9DDC8] pt-4 text-xs">
                <div className="flex items-start gap-2">
                  <Award className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5E3C]" />
                  <div>
                    <p className="text-[#6C5E52]">{t('directory.experienceLabel')}</p>
                    <p className="font-mono font-medium tabular-nums text-[#3E342B]">
                      {t('directory.yearsCount', { count: artisan.yearsExperience })}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5E3C]" />
                  <div>
                    <p className="text-[#6C5E52]">{t('directory.studioVisitsLabel')}</p>
                    <p className="font-medium text-[#3E342B]">{displayArtisan.visitingHours}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#8B5E3C]" />
                  <div>
                    <p className="text-[#6C5E52]">{t('directory.clusterOriginLabel')}</p>
                    <p className="font-medium text-[#3E342B]">
                      {displayArtisan.city}, {displayArtisan.state}
                    </p>
                  </div>
                </div>
                {artisan.upcyclesWaste && (
                  <div className="flex items-start gap-2">
                    <Recycle className="mt-0.5 h-4 w-4 shrink-0 text-[#5E5C3E]" />
                    <div>
                      <p className="text-[#6C5E52]">{t('directory.circularStudioLabel')}</p>
                      <p className="font-medium text-[#3E342B]">{t('directory.trashCertifiedLabel')}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-8">
            <h3 className="font-display text-lg font-semibold text-[#3E342B]">
              {t('directory.worksByArtisan', { name: displayArtisan.name, count: artisanProducts.length })}
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3">
              {artisanProducts.map((product) => {
                const displayProduct = displayProductById.get(product.id) ?? product;
                return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectProduct(product);
                  }}
                  className="group overflow-hidden rounded-xl border border-[#DFD3BF] bg-white text-left transition-transform hover:-translate-y-0.5"
                >
                  <CraftArtwork
                    artworkKey={product.artworkKey}
                    title={displayProduct.title}
                    imageDataUrl={product.imageDataUrl}
                  />
                  <div className="p-4">
                    <p className="text-xs text-[#6C5E52]">
                      {product.category === 'Paintings & Drawings'
                        ? t('common.categories.Paintings')
                        : t(`common.categories.${product.category}`, { defaultValue: product.category })}
                    </p>
                    <p className="mt-0.5 font-display text-base font-semibold text-[#3E342B] group-hover:text-[#8B5E3C]">
                      {displayProduct.title}
                    </p>
                    <p className="mt-2 font-mono text-sm font-medium tabular-nums text-[#3E342B]">
                      ₹{product.priceINR.toLocaleString('en-IN')}
                    </p>
                  </div>
                </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
