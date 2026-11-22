import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Box,
  Heart,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { CraftArtwork } from './CraftArtwork';
import type { Artisan, Product, SavedCustomDesign } from '../types/craftmitra';

interface SavedDesignsDrawerProps {
  isOpen: boolean;
  initialTab?: 'wishlist' | 'designs';
  wishlistProducts: Product[];
  designs: SavedCustomDesign[];
  artisans: Artisan[];
  loggedInArtisanId?: string;
  onClose: () => void;
  onMoveToCart: (product: Product) => void;
  onRemoveWishlistItem: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onRemoveDesign: (designId: string) => void;
  onLoadDesignInStudio: (design: SavedCustomDesign) => void;
  onOpenStudio: () => void;
}

export const SavedDesignsDrawer: React.FC<SavedDesignsDrawerProps> = ({
  isOpen,
  initialTab = 'wishlist',
  wishlistProducts,
  designs,
  artisans,
  loggedInArtisanId,
  onClose,
  onMoveToCart,
  onRemoveWishlistItem,
  onSelectProduct,
  onRemoveDesign,
  onLoadDesignInStudio,
  onOpenStudio,
}) => {
  const [activeTab, setActiveTab] = useState<'wishlist' | 'designs'>(initialTab);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const totalCount = wishlistProducts.length + designs.length;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-label="Saved and Wishlist"
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[#DFD3BF] bg-[#F7F2E8] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#DFD3BF] bg-white px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#3E342B]">
              Saved & Wishlist ({totalCount})
            </h2>
            <p className="text-xs text-[#6C5E52]">
              Your curated handcrafted wishlist and 3D custom studio concepts
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved and wishlist drawer"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:bg-[#E9DDC8]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Two Clean Tabs */}
        <div className="border-b border-[#DFD3BF] bg-white px-6 py-3">
          <div className="flex gap-1.5 rounded-xl bg-[#E9DDC8] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('wishlist')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'wishlist'
                  ? 'bg-white text-[#3E342B] shadow-sm'
                  : 'text-[#6C5E52] hover:text-[#3E342B]'
              }`}
            >
              <Heart className="h-3.5 w-3.5 text-[#B83B2B]" />
              <span>Wishlisted Crafts ({wishlistProducts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('designs')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'designs'
                  ? 'bg-white text-[#3E342B] shadow-sm'
                  : 'text-[#6C5E52] hover:text-[#3E342B]'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5 text-[#8B5E3C]" />
              <span>Saved 3D Designs ({designs.length})</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'wishlist' ? (
            wishlistProducts.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#DFD3BF] bg-white">
                  <Heart className="h-5 w-5 text-[#B83B2B]" />
                </div>
                <p className="mt-3 font-display text-lg font-semibold text-[#3E342B]">
                  No wishlisted crafts yet
                </p>
                <p className="mt-1 max-w-xs text-sm text-[#6C5E52]">
                  Tap the heart icon on any handcrafted piece in Explore Crafts to save it here for later.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {wishlistProducts.map((product) => {
                  const maker = artisans.find((a) => a.id === product.artisanId);
                  const isOwnListing = Boolean(
                    loggedInArtisanId && product.artisanId === loggedInArtisanId,
                  );
                  return (
                    <div
                      key={product.id}
                      className="flex gap-4 rounded-xl border border-[#DFD3BF] bg-white p-4"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectProduct(product);
                        }}
                        className="w-24 shrink-0 overflow-hidden rounded-lg border border-[#E9DDC8] text-left"
                      >
                        <CraftArtwork
                          artworkKey={product.artworkKey}
                          title={product.title}
                          imageDataUrl={product.imageDataUrl}
                        />
                      </button>

                      <div className="flex flex-1 flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onSelectProduct(product);
                              }}
                              className="text-left font-display text-sm font-semibold text-[#3E342B] hover:text-[#8B5E3C]"
                            >
                              {product.title}
                            </button>
                            <p className="mt-0.5 text-xs text-[#6C5E52]">
                              {maker?.name ?? 'Master Artisan'} · {maker?.city ?? 'India'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveWishlistItem(product.id)}
                            aria-label={`Remove ${product.title} from wishlist`}
                            title="Remove from wishlist"
                            className="rounded p-1 text-[#6C5E52] hover:bg-[#F7F2E8] hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E9DDC8] pt-2.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-semibold tabular-nums text-[#3E342B]">
                              ₹{product.priceINR.toLocaleString('en-IN')}
                            </span>
                            {isOwnListing && (
                              <span className="rounded-full border border-[#8B5E3C]/30 bg-[#F7F2E8] px-2 py-0.5 text-[10px] font-semibold text-[#8B5E3C]">
                                Your Listing
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={isOwnListing}
                            onClick={() => onMoveToCart(product)}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                              isOwnListing
                                ? 'cursor-not-allowed border border-[#DFD3BF] bg-[#F7F2E8] text-[#8A7B6D] opacity-65'
                                : 'bg-[#8B5E3C] text-white hover:bg-[#744C2F]'
                            }`}
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            <span>Move to Cart</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : designs.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#DFD3BF] bg-white">
                <Bookmark className="h-5 w-5 text-[#8B5E3C]" />
              </div>
              <p className="mt-3 font-display text-lg font-semibold text-[#3E342B]">
                No saved 3D designs yet
              </p>
              <p className="mt-1 max-w-xs text-sm text-[#6C5E52]">
                Customize a craft in the 3D AI Custom Studio and click Save Design to restore it anytime.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenStudio();
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#8B5E3C] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#744C2F]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Open 3D AI Custom Studio</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {designs.map((design) => {
                const formattedDate = (() => {
                  try {
                    return new Date(design.savedAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                    });
                  } catch {
                    return '';
                  }
                })();

                return (
                  <div
                    key={design.id}
                    className="space-y-3 rounded-xl border border-[#DFD3BF] bg-white p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold text-[#5E5C3E]">
                          {design.craftLabel} · {design.size} · {design.customDimensions}
                          {formattedDate ? ` · Saved ${formattedDate}` : ''}
                        </p>
                        <h3 className="mt-0.5 font-display text-base font-semibold text-[#3E342B]">
                          {design.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveDesign(design.id)}
                        aria-label={`Delete ${design.title}`}
                        title="Delete saved design"
                        className="rounded p-1 text-[#6C5E52] hover:bg-[#F7F2E8] hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6C5E52]">
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DFD3BF] bg-[#F7F2E8] px-2 py-0.5 text-[11px]">
                        <span
                          className="inline-block h-3 w-3 rounded-full border border-[#DFD3BF]"
                          style={{ backgroundColor: design.primaryColor }}
                          title="Base color"
                        />
                        <span
                          className="inline-block h-3 w-3 rounded-full border border-[#DFD3BF]"
                          style={{ backgroundColor: design.accentColor }}
                          title="Accent color"
                        />
                        <span>{design.finishLabel}</span>
                      </span>
                      <span className="rounded-md border border-[#DFD3BF] bg-[#F7F2E8] px-2 py-0.5 text-[11px] font-medium text-[#3E342B]">
                        {design.motifLabel} Motif
                      </span>
                    </div>

                    <p className="line-clamp-2 text-xs leading-relaxed text-[#6C5E52]">
                      {design.productionBrief}
                    </p>

                    <div className="flex items-center justify-between gap-2 border-t border-[#E9DDC8] pt-2.5">
                      <span className="font-mono text-sm font-semibold tabular-nums text-[#3E342B]">
                        Est. ₹{design.estimatedPriceINR.toLocaleString('en-IN')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onLoadDesignInStudio(design);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B5E3C] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#744C2F]"
                      >
                        <Box className="h-3.5 w-3.5" />
                        <span>Load in 3D Studio</span>
                      </button>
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
