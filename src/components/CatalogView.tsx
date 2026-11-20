import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  MapPin,
  Recycle,
  Search,
  Sparkles,
} from 'lucide-react';
import { CraftArtwork } from './CraftArtwork';
import {
  formatDistanceKm,
  getDistanceKm,
  parsePriceINR,
  type UserLocation,
} from '../utils/geolocation';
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
  userLocation: UserLocation;
  initialCategory?: CatalogCategoryFilter;
  initialOnlyUpcycled?: boolean;
  initialOnlyCustomizable?: boolean;
  initialSearchQuery?: string;
  initialVisibleCount?: number;
  onVisibleCountChange?: (count: number) => void;
  aiSearchResult?: AISearchResponse | null;
  onClearAiSearch?: () => void;
  onBackToHome: () => void;
  onSelectProduct: (product: Product) => void;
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
  userLocation,
  initialCategory = 'All',
  initialOnlyUpcycled = false,
  initialOnlyCustomizable = false,
  initialSearchQuery = '',
  initialVisibleCount = PAGE_SIZE,
  onVisibleCountChange,
  aiSearchResult,
  onClearAiSearch,
  onBackToHome,
  onSelectProduct,
}) => {
  const [categoryFilter, setCategoryFilter] =
    useState<CatalogCategoryFilter>(initialCategory);
  const [onlyUpcycled, setOnlyUpcycled] = useState(initialOnlyUpcycled);
  const [onlyCustomizable, setOnlyCustomizable] = useState(initialOnlyCustomizable);
  const [locationScope, setLocationScope] = useState<'all' | 'near-me'>('all');
  const [searchTerm, setSearchTerm] = useState(initialSearchQuery);
  const [sortBy, setSortBy] = useState<CatalogSortOption>('featured');
  const [visibleCount, setVisibleCount] = useState(initialVisibleCount);

  useEffect(() => {
    setSearchTerm(initialSearchQuery);
  }, [initialSearchQuery]);

  const updateVisibleCount = (next: number) => {
    setVisibleCount(next);
    onVisibleCountChange?.(next);
  };

  const filteredAndSortedProducts = useMemo(() => {
    let list = [...products];

    if (aiSearchResult && aiSearchResult.matchedProductIds.length > 0) {
      const orderMap = new Map(
        aiSearchResult.matchedProductIds.map((id, index) => [id, index]),
      );
      list = list
        .filter((p) => orderMap.has(p.id))
        .sort((a, b) => (orderMap.get(a.id) ?? 99) - (orderMap.get(b.id) ?? 99));
    }

    const q = searchTerm.trim().toLowerCase();
    if (q) {
      list = list.filter((p) => {
        const maker = artisans.find((a) => a.id === p.artisanId);
        return (
          p.title.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.craftDna.origin.toLowerCase().includes(q) ||
          p.craftDna.materials.some((m) => m.toLowerCase().includes(q)) ||
          (maker?.name.toLowerCase().includes(q) ?? false) ||
          (maker?.city.toLowerCase().includes(q) ?? false)
        );
      });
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

    const getMakerDistance = (p: Product): number => {
      const maker = artisans.find((a) => a.id === p.artisanId);
      if (!maker) return Number.POSITIVE_INFINITY;
      return getDistanceKm(userLocation.lat, userLocation.lng, maker.lat, maker.lng);
    };

    if (locationScope === 'near-me') {
      list = list.filter((p) => {
        const maker = artisans.find((a) => a.id === p.artisanId);
        if (!maker) return false;
        const cityMatch =
          !userLocation.isGpsActive &&
          maker.city.toLowerCase() === userLocation.city.toLowerCase();
        const dist = getDistanceKm(userLocation.lat, userLocation.lng, maker.lat, maker.lng);
        return cityMatch || dist <= 250;
      });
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
    } else if (locationScope === 'near-me') {
      list.sort((a, b) => getMakerDistance(a) - getMakerDistance(b));
    }

    return list;
  }, [
    products,
    artisans,
    userLocation,
    categoryFilter,
    onlyUpcycled,
    onlyCustomizable,
    locationScope,
    searchTerm,
    sortBy,
    aiSearchResult,
  ]);

  const visibleProducts = filteredAndSortedProducts.slice(0, visibleCount);
  const remainingCount = Math.max(0, filteredAndSortedProducts.length - visibleCount);

  const resetAllFilters = () => {
    setCategoryFilter('All');
    setOnlyUpcycled(false);
    setOnlyCustomizable(false);
    setLocationScope('all');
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
                setSearchTerm(e.target.value);
                updateVisibleCount(PAGE_SIZE);
              }}
              placeholder="Filter crafts by title, material, city, or artisan..."
              className="w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] py-2.5 pl-9 pr-3 text-sm text-[#3E342B] placeholder:text-[#8A7B6D] focus:border-[#8B5E3C] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* All Locations vs Near Me toggle */}
            <div
              role="group"
              aria-label="Location filter"
              className="inline-flex items-center rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] p-1"
            >
              <button
                type="button"
                onClick={() => {
                  setLocationScope('all');
                  updateVisibleCount(PAGE_SIZE);
                }}
                aria-pressed={locationScope === 'all'}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  locationScope === 'all'
                    ? 'bg-white text-[#3E342B] shadow-sm'
                    : 'text-[#6C5E52] hover:text-[#3E342B]'
                }`}
              >
                All Locations
              </button>
              <button
                type="button"
                onClick={() => {
                  setLocationScope('near-me');
                  updateVisibleCount(PAGE_SIZE);
                }}
                aria-pressed={locationScope === 'near-me'}
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  locationScope === 'near-me'
                    ? 'bg-[#8B5E3C] text-white shadow-sm'
                    : 'text-[#6C5E52] hover:text-[#3E342B]'
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>Near Me ({userLocation.isGpsActive ? 'GPS' : userLocation.city})</span>
              </button>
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

      {/* Active AI Search Context Notice */}
      {aiSearchResult && (
        <div className="rounded-xl border border-[#8B5E3C]/30 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#8B5E3C]">
              AI Craft Match · {aiSearchResult.detectedMotifs.join(' · ')}
            </p>
            {onClearAiSearch && (
              <button
                type="button"
                onClick={onClearAiSearch}
                className="text-xs font-semibold text-[#6C5E52] underline"
              >
                Clear AI Filter
              </button>
            )}
          </div>
          <p className="mt-1 text-sm text-[#3E342B]">{aiSearchResult.explanation}</p>
        </div>
      )}

      {/* Catalog Grid */}
      {visibleProducts.length === 0 ? (
        <div className="rounded-2xl border border-[#DFD3BF] bg-white p-12 text-center">
          <p className="font-display text-lg font-semibold text-[#3E342B]">
            {locationScope === 'near-me'
              ? `No nearby crafts found within 250 km of ${userLocation.city}.`
              : 'No crafts match your active filters.'}
          </p>
          <p className="mt-1 text-sm text-[#6C5E52]">
            {locationScope === 'near-me'
              ? 'Switch back to All Locations to browse workshops across India, or adjust your category filter.'
              : 'Try clearing a category, upcycled, or customizable pill to view the full collection.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            {locationScope === 'near-me' && (
              <button
                type="button"
                onClick={() => {
                  setLocationScope('all');
                  updateVisibleCount(PAGE_SIZE);
                }}
                className="rounded-lg bg-[#8B5E3C] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#744C2F]"
              >
                Reset to All Locations
              </button>
            )}
            <button
              type="button"
              onClick={resetAllFilters}
              className={`rounded-lg px-5 py-2.5 text-xs font-semibold ${
                locationScope === 'near-me'
                  ? 'border border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:bg-[#E9DDC8]'
                  : 'bg-[#8B5E3C] text-white hover:bg-[#744C2F]'
              }`}
            >
              Reset Catalog Filters
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
            {visibleProducts.map((product) => {
              const maker = artisans.find((a) => a.id === product.artisanId);
              const distanceKm = maker
                ? getDistanceKm(userLocation.lat, userLocation.lng, maker.lat, maker.lng)
                : null;
              const isUpcycled = Boolean(
                product.isTrashToArt || product.category === 'Trash into Art',
              );

              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => onSelectProduct(product)}
                  className="group flex flex-col overflow-hidden rounded-xl border border-[#DFD3BF] bg-white text-left transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <CraftArtwork
                    artworkKey={product.artworkKey}
                    title={product.title}
                    imageDataUrl={product.imageDataUrl}
                  />

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-[#3E342B] group-hover:text-[#8B5E3C]">
                        {product.title}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-[#6C5E52]">
                          {maker?.name ?? 'Master Artisan'} · {maker?.city ?? 'India'}
                        </p>
                        {distanceKm !== null && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#DFD3BF] bg-[#F7F2E8] px-2 py-0.5 text-[11px] font-medium text-[#5E5C3E]">
                            <MapPin className="h-3 w-3 text-[#8B5E3C]" />
                            <span>{formatDistanceKm(distanceKm)}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2">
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
                  </div>
                </button>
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
