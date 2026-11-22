import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Heart,
  Recycle,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { CraftArtwork } from './CraftArtwork';
import { parsePriceINR } from '../utils/geolocation';
import { evaluateNaturalCraftSearch } from '../utils/naturalCraftSearch';
import type { AISearchResponse, Artisan, CraftCategory, Product } from '../types/craftmitra';

export type CatalogCategoryFilter = 'All' | CraftCategory;

export type CatalogSortOption =
  | 'featured'
  | 'price-asc'
  | 'price-desc'
  | 'artisan-share'
  | 'title-asc';

interface CatalogViewProps {
  products: Product[];
  artisans: Artisan[];
  initialCategory?: CatalogCategoryFilter;
  initialOnlyUpcycled?: boolean;
  initialOnlyCustomizable?: boolean;
  initialSearchQuery?: string;
  initialVisibleCount?: number;
  onVisibleCountChange?: (count: number) => void;
  aiSearchResult?: AISearchResponse | null;
  onApplySearchQuery?: (query: string) => void;
  onCustomizeInStudio?: (query: string) => void;
  onClearAiSearch?: () => void;
  onBackToHome: () => void;
  onSelectProduct: (product: Product) => void;
  onSelectArtisan: (artisan: Artisan) => void;
  wishlistIds?: string[];
  onToggleWishlist?: (product: Product) => void;
  loggedInArtisanId?: string;
  onAddToCart?: (product: Product) => void;
}

const CATEGORY_PILLS: Array<{ id: CatalogCategoryFilter; label: string }> = [
  { id: 'All', label: 'All Categories' },
  { id: 'Pottery', label: 'Pottery' },
  { id: 'Paintings & Drawings', label: 'Paintings' },
  { id: 'Wood & Brass', label: 'Wood & Brass' },
  { id: 'Textiles', label: 'Textiles' },
  { id: 'Gifts', label: 'Gifts' },
  { id: 'Trash into Art', label: 'Trash into Art' },
];

const PAGE_SIZE = 6;

export const CatalogView: React.FC<CatalogViewProps> = ({
  products,
  artisans,
  initialCategory = 'All',
  initialOnlyUpcycled = false,
  initialOnlyCustomizable = false,
  initialSearchQuery = '',
  initialVisibleCount = PAGE_SIZE,
  onVisibleCountChange,
  aiSearchResult,
  onApplySearchQuery,
  onCustomizeInStudio,
  onClearAiSearch,
  onBackToHome,
  onSelectProduct,
  onSelectArtisan,
  wishlistIds = [],
  onToggleWishlist,
  loggedInArtisanId,
  onAddToCart,
}) => {
  const [categoryFilter, setCategoryFilter] =
    useState<CatalogCategoryFilter>(initialCategory);
  const [onlyUpcycled, setOnlyUpcycled] = useState(initialOnlyUpcycled);
  const [onlyCustomizable, setOnlyCustomizable] = useState(initialOnlyCustomizable);
  const [searchTerm, setSearchTerm] = useState(initialSearchQuery);
  const [sortBy, setSortBy] = useState<CatalogSortOption>('featured');
  const [visibleCount, setVisibleCount] = useState(initialVisibleCount);

  useEffect(() => {
    setSearchTerm(initialSearchQuery);
    if (initialSearchQuery.trim()) {
      setCategoryFilter('All');
      setOnlyUpcycled(false);
      setOnlyCustomizable(false);
    }
  }, [initialSearchQuery]);

  const updateVisibleCount = (next: number) => {
    setVisibleCount(next);
    onVisibleCountChange?.(next);
  };

  const searchEvaluation = useMemo(
    () => evaluateNaturalCraftSearch(searchTerm, products, artisans),
    [searchTerm, products, artisans],
  );

  const isNaturalSearchActive = Boolean(searchTerm.trim());
  const isImageAiSearchActive = Boolean(
    aiSearchResult && aiSearchResult.matchedProductIds.length > 0,
  );
  const isAnySearchActive = isNaturalSearchActive || isImageAiSearchActive;

  const filteredAndSortedProducts = useMemo(() => {
    let list = [...products];

    if (aiSearchResult && aiSearchResult.matchedProductIds.length > 0) {
      const orderMap = new Map(
        aiSearchResult.matchedProductIds.map((id, index) => [id, index]),
      );
      list = list
        .filter((p) => orderMap.has(p.id))
        .sort((a, b) => (orderMap.get(a.id) ?? 99) - (orderMap.get(b.id) ?? 99));
    } else if (searchTerm.trim()) {
      list = searchEvaluation.isZeroMatchFallback
        ? [...searchEvaluation.fallbackMatches]
        : [...searchEvaluation.exactMatches];
    }

    if (categoryFilter !== 'All') {
      if (categoryFilter === 'Trash into Art') {
        list = list.filter((p) => p.isTrashToArt || p.category === 'Trash into Art');
      } else {
        list = list.filter((p) => p.category === categoryFilter);
      }
    }

    if (onlyUpcycled) {
      list = list.filter((p) => p.isTrashToArt || p.category === 'Trash into Art');
    }

    if (onlyCustomizable) {
      list = list.filter((p) => p.customizable);
    }

    if (sortBy === 'price-asc') {
      list.sort((a, b) => parsePriceINR(a.priceINR) - parsePriceINR(b.priceINR));
    } else if (sortBy === 'price-desc') {
      list.sort((a, b) => parsePriceINR(b.priceINR) - parsePriceINR(a.priceINR));
    } else if (sortBy === 'artisan-share') {
      list.sort(
        (a, b) => b.craftDna.artisanSharePercent - a.craftDna.artisanSharePercent,
      );
    } else if (sortBy === 'title-asc') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    }

    return list;
  }, [
    products,
    categoryFilter,
    onlyUpcycled,
    onlyCustomizable,
    searchTerm,
    searchEvaluation,
    sortBy,
    aiSearchResult,
  ]);

  const visibleProducts = filteredAndSortedProducts.slice(0, visibleCount);
  const remainingCount = Math.max(0, filteredAndSortedProducts.length - visibleCount);

  const resetAllFilters = () => {
    setCategoryFilter('All');
    setOnlyUpcycled(false);
    setOnlyCustomizable(false);
    setSearchTerm('');
    setSortBy('featured');
    updateVisibleCount(PAGE_SIZE);
    onClearAiSearch?.();
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      {/* Catalog Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DFD3BF] pb-6">
        <div>
          <p className="text-xs font-semibold text-[#5E5C3E]">
            Complete Handmade Marketplace Inventory
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#3E342B]">
            All Handicrafts ({filteredAndSortedProducts.length})
          </h1>
          <p className="mt-1 text-sm text-[#6C5E52]">
            Filter by craft category, circular upcycled collections, or customizability—every piece ships directly from the artisan workshop.
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToHome}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#DFD3BF] bg-white px-4 py-2.5 text-xs font-semibold text-[#3E342B] transition-colors hover:bg-[#E9DDC8]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Home</span>
        </button>
      </div>

      {/* Filter Pills, Search & Sort Bar */}
      <div className="space-y-4 rounded-2xl border border-[#DFD3BF] bg-white p-5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C5E52]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                const val = e.target.value;
                setSearchTerm(val);
                if (!val.trim()) onClearAiSearch?.();
                updateVisibleCount(PAGE_SIZE);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onApplySearchQuery?.(searchTerm);
                }
              }}
              placeholder="Natural search: 'brass under 5000', 'cobalt pottery', 'upcycled bag'..."
              className="w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] py-2.5 pl-9 pr-8 text-sm text-[#3E342B] placeholder:text-[#8A7B6D] focus:border-[#8B5E3C] focus:outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  onClearAiSearch?.();
                  updateVisibleCount(PAGE_SIZE);
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#8A7B6D] hover:text-[#3E342B]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <ArrowUpDown className="h-4 w-4 text-[#6C5E52]" />
            <label htmlFor="catalog-sort" className="text-xs font-semibold text-[#6C5E52]">
              Sort by:
            </label>
            <select
              id="catalog-sort"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as CatalogSortOption);
                updateVisibleCount(PAGE_SIZE);
              }}
              className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs font-semibold text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
            >
              <option value="featured">Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="artisan-share">Highest Artisan Share %</option>
              <option value="title-asc">Name: A to Z</option>
            </select>
          </div>
        </div>

        {/* Category + Attribute Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E9DDC8] pt-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORY_PILLS.map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  setCategoryFilter(pill.id);
                  updateVisibleCount(PAGE_SIZE);
                }}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  categoryFilter === pill.id
                    ? 'bg-[#8B5E3C] text-white'
                    : 'bg-[#F7F2E8] text-[#6C5E52] hover:bg-[#E9DDC8] hover:text-[#3E342B]'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setOnlyUpcycled((v) => !v);
                updateVisibleCount(PAGE_SIZE);
              }}
              aria-pressed={onlyUpcycled}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                onlyUpcycled
                  ? 'border-[#5E5C3E] bg-[#A3A17A]/30 text-[#3E342B]'
                  : 'border-[#DFD3BF] bg-white text-[#6C5E52] hover:bg-[#F7F2E8]'
              }`}
            >
              <Recycle className="h-3.5 w-3.5 text-[#5E5C3E]" />
              <span>Upcycled</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOnlyCustomizable((v) => !v);
                updateVisibleCount(PAGE_SIZE);
              }}
              aria-pressed={onlyCustomizable}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                onlyCustomizable
                  ? 'border-[#8B5E3C] bg-[#8B5E3C]/15 text-[#8B5E3C]'
                  : 'border-[#DFD3BF] bg-white text-[#6C5E52] hover:bg-[#F7F2E8]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[#8B5E3C]" />
              <span>Customizable</span>
            </button>
          </div>
        </div>
      </div>

      {/* Active AI Search Context Summary Bar */}
      {isAnySearchActive && (
        <div className="rounded-xl border border-[#8B5E3C]/35 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B5E3C]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  AI Search:{' '}
                  <span className="text-[#3E342B]">
                    &ldquo;{searchTerm.trim() || 'Visual Craft Match'}&rdquo;
                  </span>
                </span>
              </span>
              <span className="rounded-full border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#3E342B]">
                {searchEvaluation.isZeroMatchFallback && !isImageAiSearchActive
                  ? `0 exact matches · showing ${filteredAndSortedProducts.length} closest`
                  : `${filteredAndSortedProducts.length} ${
                      filteredAndSortedProducts.length === 1 ? 'result' : 'results'
                    }`}
              </span>
              {!isImageAiSearchActive &&
                searchEvaluation.parsed.criteriaLabels.map((lbl) => (
                  <span
                    key={lbl}
                    className="rounded-md bg-[#E9DDC8]/70 px-2 py-0.5 text-[11px] font-medium text-[#5E5C3E]"
                  >
                    {lbl}
                  </span>
                ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                onClearAiSearch?.();
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-1.5 text-xs font-semibold text-[#3E342B] transition-colors hover:border-[#8B5E3C] hover:text-[#8B5E3C]"
            >
              <X className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          </div>
          {isImageAiSearchActive && aiSearchResult && (
            <p className="mt-2 text-xs text-[#6C5E52]">
              {aiSearchResult.explanation}
              {aiSearchResult.detectedMotifs.length > 0
                ? ` · Motifs: ${aiSearchResult.detectedMotifs.join(', ')}`
                : ''}
            </p>
          )}
        </div>
      )}

      {/* Zero-Match Fallback Banner + 3D Studio Handoff */}
      {isNaturalSearchActive &&
        !isImageAiSearchActive &&
        searchEvaluation.isZeroMatchFallback && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#A3A17A]/60 bg-[#FAF6EE] p-4">
            <div>
              <p className="font-display text-base font-semibold text-[#3E342B]">
                No exact crafts matched all criteria in &ldquo;{searchTerm.trim()}&rdquo;
              </p>
              <p className="mt-0.5 text-xs text-[#6C5E52]">
                Showing the closest related handcrafted pieces below—or customize this exact idea in our 3D Studio.
              </p>
            </div>
            {onCustomizeInStudio && (
              <button
                type="button"
                onClick={() => onCustomizeInStudio(searchTerm)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#8B5E3C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#744C2F]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Customize in 3D Studio →</span>
              </button>
            )}
          </div>
        )}

      {/* Catalog Grid */}
      {visibleProducts.length === 0 ? (
        <div className="rounded-2xl border border-[#DFD3BF] bg-white p-12 text-center">
          <p className="font-display text-lg font-semibold text-[#3E342B]">
            No crafts match your active filters.
          </p>
          <p className="mt-1 text-sm text-[#6C5E52]">
            Try clearing a category, upcycled, or customizable pill to view the full collection.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={resetAllFilters}
              className="rounded-lg bg-[#8B5E3C] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#744C2F]"
            >
              Reset Catalog Filters
            </button>
            {searchTerm.trim() && onCustomizeInStudio && (
              <button
                type="button"
                onClick={() => onCustomizeInStudio(searchTerm)}
                className="rounded-lg border border-[#8B5E3C] bg-[#F7F2E8] px-5 py-2.5 text-xs font-semibold text-[#8B5E3C] hover:bg-[#E9DDC8]"
              >
                Customize in 3D Studio →
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
            {visibleProducts.map((product) => {
              const maker = artisans.find((a) => a.id === product.artisanId);
              const isUpcycled = Boolean(
                product.isTrashToArt || product.category === 'Trash into Art',
              );

              const isWishlisted = wishlistIds.includes(product.id);
              const isOwnListing = Boolean(
                loggedInArtisanId && product.artisanId === loggedInArtisanId,
              );
              const matchBadge = isAnySearchActive
                ? searchEvaluation.matchTagsByProductId[product.id] ??
                  (isImageAiSearchActive ? 'Matches: Visual AI' : undefined)
                : undefined;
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
                  <div className="relative">
                    <CraftArtwork
                      artworkKey={product.artworkKey}
                      title={product.title}
                      imageDataUrl={product.imageDataUrl}
                    />
                    {isOwnListing && (
                      <span className="absolute top-3 left-3 z-10 rounded-full border border-[#8B5E3C]/35 bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-[#8B5E3C] shadow-sm backdrop-blur-sm">
                        Your Listing
                      </span>
                    )}
                    {onToggleWishlist && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleWishlist(product);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.stopPropagation();
                          }
                        }}
                        aria-label={
                          isWishlisted
                            ? `Remove ${product.title} from wishlist`
                            : `Add ${product.title} to wishlist`
                        }
                        aria-pressed={isWishlisted}
                        title={isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'}
                        className={`absolute top-3 right-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-sm transition-all ${
                          isWishlisted
                            ? 'border-[#B83B2B]/40 bg-white/95 text-[#B83B2B] shadow-sm'
                            : 'border-[#DFD3BF] bg-white/90 text-[#6C5E52] hover:border-[#B83B2B]/40 hover:text-[#B83B2B]'
                        }`}
                      >
                        <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-current' : ''}`} />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-[#3E342B] group-hover:text-[#8B5E3C]">
                        {product.title}
                      </h2>
                      <div className="mt-1">
                        {maker ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectArtisan(maker);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.stopPropagation();
                              }
                            }}
                            title={`View ${maker.name}'s Storefront`}
                            className="group/artist inline-flex flex-wrap items-center gap-1 text-left text-xs font-medium text-[#6C5E52] transition-colors hover:text-[#8B5E3C] focus:outline-none focus-visible:text-[#8B5E3C]"
                          >
                            <span className="underline decoration-transparent underline-offset-2 transition-colors group-hover/artist:decoration-[#8B5E3C] group-focus-visible/artist:decoration-[#8B5E3C]">
                              {maker.name}
                            </span>
                            <span className="text-[#8A7B6D] transition-colors group-hover/artist:text-[#8B5E3C]">
                              · {maker.city}
                            </span>
                            <span className="ml-1 inline-flex items-center rounded bg-[#8B5E3C]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#8B5E3C] opacity-0 transition-opacity duration-150 group-hover/artist:opacity-100 group-focus-visible/artist:opacity-100">
                              View Storefront →
                            </span>
                          </button>
                        ) : (
                          <p className="text-xs text-[#6C5E52]">Master Artisan · India</p>
                        )}
                      </div>
                      {matchBadge && (
                        <p className="mt-2 inline-flex items-center gap-1 rounded-md border border-[#A3A17A]/50 bg-[#F7F2E8] px-2 py-0.5 text-[11px] font-medium text-[#5E5C3E]">
                          <Sparkles className="h-3 w-3 shrink-0 text-[#8B5E3C]" />
                          <span>{matchBadge}</span>
                        </p>
                      )}
                    </div>

                    <div className="mt-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-base font-semibold tabular-nums text-[#3E342B]">
                          ₹{product.priceINR.toLocaleString('en-IN')}
                        </span>
                        {(isUpcycled || product.customizable) && (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {isUpcycled && (
                              <span className="rounded-full border border-[#A3A17A]/50 bg-[#A3A17A]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#3E342B]">
                                Upcycled
                              </span>
                            )}
                            {product.customizable && (
                              <span className="rounded-full border border-[#8B5E3C]/25 bg-[#8B5E3C]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#8B5E3C]">
                                Customizable
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {onAddToCart && (
                        <div className="flex items-center justify-between gap-2 border-t border-[#E9DDC8] pt-3">
                          {isOwnListing ? (
                            <span className="inline-flex items-center rounded-full border border-[#8B5E3C]/30 bg-[#F7F2E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#8B5E3C]">
                              Your Listing
                            </span>
                          ) : (
                            <span className="text-[11px] text-[#6C5E52]">
                              {product.stock > 0 ? `${product.stock} in stock` : 'Made to order'}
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
                                ? 'You cannot add your own studio listing to cart'
                                : `Add ${product.title} to cart`
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                              isOwnListing
                                ? 'cursor-not-allowed border border-[#DFD3BF] bg-[#F7F2E8] text-[#8A7B6D] opacity-65'
                                : 'border border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:border-[#8B5E3C] hover:bg-[#8B5E3C] hover:text-white'
                            }`}
                          >
                            <ShoppingBag className="h-3.5 w-3.5" />
                            <span>Add to Cart</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination / Load More Controls */}
          <div className="flex flex-col items-center justify-center gap-3 border-t border-[#DFD3BF] pt-6">
            <p className="text-xs font-medium text-[#6C5E52]">
              Showing {visibleProducts.length} of {filteredAndSortedProducts.length} handcrafted items
            </p>
            {remainingCount > 0 && (
              <button
                type="button"
                onClick={() => updateVisibleCount(visibleCount + PAGE_SIZE)}
                className="rounded-lg border border-[#DFD3BF] bg-white px-6 py-2.5 text-xs font-semibold text-[#8B5E3C] transition-colors hover:bg-[#8B5E3C] hover:text-white"
              >
                Load More Crafts ({remainingCount} remaining)
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
