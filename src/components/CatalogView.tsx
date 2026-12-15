import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Heart,
  Mic,
  MicOff,
  Recycle,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { normalizeLanguageCode } from '../i18n/config';
import { useVoiceSearch } from '../hooks/useVoiceSearch';
import { CraftArtwork } from './CraftArtwork';
import { parsePriceINR } from '../utils/geolocation';
import {
  evaluateNaturalCraftSearch,
  localizeSearchCriteriaLabel,
  localizeSearchMatchTag,
} from '../utils/naturalCraftSearch';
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
  localizedProducts?: Product[];
  localizedArtisans?: Artisan[];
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

const CATEGORY_PILLS: Array<{ id: CatalogCategoryFilter; key: string }> = [
  { id: 'All', key: 'common.allCategories' },
  { id: 'Pottery', key: 'common.categories.Pottery' },
  { id: 'Paintings & Drawings', key: 'common.categories.Paintings' },
  { id: 'Wood & Brass', key: 'common.categories.Wood & Brass' },
  { id: 'Textiles', key: 'common.categories.Textiles' },
  { id: 'Gifts', key: 'common.categories.Gifts' },
  { id: 'Trash into Art', key: 'common.categories.Trash into Art' },
];

const PAGE_SIZE = 6;

export const CatalogView: React.FC<CatalogViewProps> = ({
  products,
  artisans,
  localizedProducts,
  localizedArtisans,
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
  const { t, i18n } = useTranslation();
  const currentLanguage = normalizeLanguageCode(i18n.resolvedLanguage || i18n.language) ?? 'en';
  const [categoryFilter, setCategoryFilter] =
    useState<CatalogCategoryFilter>(initialCategory);
  const [onlyUpcycled, setOnlyUpcycled] = useState(initialOnlyUpcycled);
  const [onlyCustomizable, setOnlyCustomizable] = useState(initialOnlyCustomizable);
  const [searchTerm, setSearchTerm] = useState(initialSearchQuery);
  const [sortBy, setSortBy] = useState<CatalogSortOption>('featured');
  const [visibleCount, setVisibleCount] = useState(initialVisibleCount);

  const catalogVoiceSearch = useVoiceSearch({
    language: currentLanguage,
    onTranscript: (text) => {
      setSearchTerm(text);
      updateVisibleCount(PAGE_SIZE);
    },
  });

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

  const displayProductById = useMemo(
    () => new Map((localizedProducts ?? products).map((p) => [p.id, p])),
    [localizedProducts, products],
  );

  const displayArtisanById = useMemo(
    () => new Map((localizedArtisans ?? artisans).map((a) => [a.id, a])),
    [localizedArtisans, artisans],
  );

  const searchEvaluation = useMemo(
    () => evaluateNaturalCraftSearch(searchTerm, products, artisans),
    [searchTerm, products, artisans],
  );

  const localizedSearchMatches = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q || !searchEvaluation.isZeroMatchFallback || (!localizedProducts && !localizedArtisans)) {
      return [];
    }
    const { maxPrice, minPrice } = searchEvaluation.parsed;
    return products.filter((p) => {
      if (maxPrice !== null && p.priceINR > maxPrice) return false;
      if (minPrice !== null && p.priceINR < minPrice) return false;
      const dp = displayProductById.get(p.id);
      const dm = displayArtisanById.get(p.artisanId);
      return Boolean(
        dp?.title.toLowerCase().includes(q) ||
          dp?.subtitle.toLowerCase().includes(q) ||
          dp?.description.toLowerCase().includes(q) ||
          dm?.name.toLowerCase().includes(q) ||
          dm?.workshopName.toLowerCase().includes(q) ||
          dm?.city.toLowerCase().includes(q) ||
          dm?.craftTradition.toLowerCase().includes(q),
      );
    });
  }, [
    searchTerm,
    searchEvaluation.isZeroMatchFallback,
    searchEvaluation.parsed,
    localizedProducts,
    localizedArtisans,
    products,
    displayProductById,
    displayArtisanById,
  ]);

  const isZeroMatchFallbackEffective =
    searchEvaluation.isZeroMatchFallback && localizedSearchMatches.length === 0;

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
      list =
        localizedSearchMatches.length > 0
          ? [...localizedSearchMatches]
          : searchEvaluation.isZeroMatchFallback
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
      list.sort((a, b) =>
        (displayProductById.get(a.id)?.title ?? a.title).localeCompare(
          displayProductById.get(b.id)?.title ?? b.title,
        ),
      );
    }

    return list;
  }, [
    products,
    categoryFilter,
    onlyUpcycled,
    onlyCustomizable,
    searchTerm,
    searchEvaluation,
    localizedSearchMatches,
    displayProductById,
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
            {t('catalog.eyebrow')}
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#3E342B]">
            {t('catalog.heading', { count: filteredAndSortedProducts.length })}
          </h1>
          <p className="mt-1 text-sm text-[#6C5E52]">
            {t('catalog.subheading')}
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToHome}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#DFD3BF] bg-white px-4 py-2.5 text-xs font-semibold text-[#3E342B] transition-colors hover:bg-[#E9DDC8]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t('common.backToHome')}</span>
        </button>
      </div>

      {/* Filter Pills, Search & Sort Bar */}
      <div className="space-y-4 rounded-2xl border border-[#DFD3BF] bg-white p-5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative min-w-0 w-full flex-1 sm:min-w-[240px]">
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
              placeholder={t('catalog.searchPlaceholder')}
              className="w-full min-w-0 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] py-2.5 pl-9 pr-20 text-sm text-[#3E342B] placeholder:text-[#8A7B6D] focus:border-[#8B5E3C] focus:outline-none"
            />
            <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    catalogVoiceSearch.clearError();
                    onClearAiSearch?.();
                    updateVisibleCount(PAGE_SIZE);
                  }}
                  aria-label={t('catalog.clearSearchAria')}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#8A7B6D] hover:bg-[#E9DDC8] hover:text-[#3E342B]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={catalogVoiceSearch.toggleListening}
                aria-label={
                  catalogVoiceSearch.isListening
                    ? t('search.voiceStopAria')
                    : t('search.voiceStartAria')
                }
                aria-pressed={catalogVoiceSearch.isListening}
                title={
                  catalogVoiceSearch.isListening
                    ? t('search.voiceStopAria')
                    : t('search.voiceStartTitle', { locale: catalogVoiceSearch.speechLocale })
                }
                className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded transition-colors ${
                  catalogVoiceSearch.isListening
                    ? 'bg-[#B83B2B]/15 text-[#B83B2B] animate-pulse'
                    : catalogVoiceSearch.isSupported
                      ? 'text-[#6C5E52] hover:bg-[#E9DDC8] hover:text-[#8B5E3C]'
                      : 'text-[#A89A8B] hover:bg-[#E9DDC8] hover:text-[#6C5E52]'
                }`}
              >
                {catalogVoiceSearch.isListening ? (
                  <MicOff className="h-3.5 w-3.5" />
                ) : (
                  <Mic className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="flex w-full min-w-0 max-w-full items-center gap-2 sm:w-auto">
            <ArrowUpDown className="h-4 w-4 shrink-0 text-[#6C5E52]" />
            <label htmlFor="catalog-sort" className="shrink-0 text-xs font-semibold text-[#6C5E52]">
              {t('catalog.sortByLabel')}
            </label>
            <select
              id="catalog-sort"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as CatalogSortOption);
                updateVisibleCount(PAGE_SIZE);
              }}
              className="min-w-0 flex-1 truncate rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs font-semibold text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none sm:max-w-[220px]"
            >
              <option value="featured">{t('catalog.sortFeatured')}</option>
              <option value="price-asc">{t('catalog.sortPriceAsc')}</option>
              <option value="price-desc">{t('catalog.sortPriceDesc')}</option>
              <option value="artisan-share">{t('catalog.sortArtisanShare')}</option>
              <option value="title-asc">{t('catalog.sortTitleAsc')}</option>
            </select>
          </div>
        </div>

        {(catalogVoiceSearch.isListening || catalogVoiceSearch.error) && (
          <div
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#DFD3BF] bg-[#FAF6F0] px-3 py-2 text-xs"
          >
            {catalogVoiceSearch.isListening ? (
              <div className="flex items-center gap-2 text-[#8B5E3C]">
                <span className="inline-block h-2 w-2 rounded-full bg-[#B83B2B] animate-ping" />
                <span className="font-medium">
                  {t('search.voiceListening', { locale: catalogVoiceSearch.speechLocale })}
                </span>
              </div>
            ) : (
              <span className="text-[#B83B2B]">{catalogVoiceSearch.error}</span>
            )}
            <button
              type="button"
              onClick={
                catalogVoiceSearch.isListening
                  ? catalogVoiceSearch.stopListening
                  : catalogVoiceSearch.clearError
              }
              className="font-semibold text-[#8B5E3C] underline"
            >
              {catalogVoiceSearch.isListening
                ? t('search.voiceStopAria')
                : t('common.dismiss')}
            </button>
          </div>
        )}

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
                {t(pill.key)}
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
              <span>{t('common.upcycled')}</span>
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
              <span>{t('common.customizable')}</span>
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
                  {t('home.aiSearchLabel')}{' '}
                  <span className="text-[#3E342B]">
                    &ldquo;{searchTerm.trim() || t('home.visualCraftMatch')}&rdquo;
                  </span>
                </span>
              </span>
              <span className="rounded-full border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#3E342B]">
                {searchEvaluation.isZeroMatchFallback && !isImageAiSearchActive
                  ? t('home.exactZeroMatchCount', { count: filteredAndSortedProducts.length })
                  : filteredAndSortedProducts.length === 1
                    ? t('home.resultSingle', { count: filteredAndSortedProducts.length })
                    : t('home.resultPlural', { count: filteredAndSortedProducts.length })}
              </span>
              {!isImageAiSearchActive &&
                searchEvaluation.parsed.criteriaLabels.map((lbl) => (
                  <span
                    key={lbl}
                    className="rounded-md bg-[#E9DDC8]/70 px-2 py-0.5 text-[11px] font-medium text-[#5E5C3E]"
                  >
                    {localizeSearchCriteriaLabel(lbl, t)}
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
              <span>{t('common.clear')}</span>
            </button>
          </div>
          {isImageAiSearchActive && aiSearchResult && (
            <p className="mt-2 text-xs text-[#6C5E52]">
              {aiSearchResult.explanation}
              {aiSearchResult.detectedMotifs.length > 0
                ? t('home.motifsSuffix', {
                    motifs: aiSearchResult.detectedMotifs.join(', '),
                  })
                : ''}
            </p>
          )}
        </div>
      )}

      {/* Zero-Match Fallback Banner + 3D Studio Handoff */}
      {isNaturalSearchActive &&
        !isImageAiSearchActive &&
        isZeroMatchFallbackEffective && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#A3A17A]/60 bg-[#FAF6EE] p-4">
            <div>
              <p className="font-display text-base font-semibold text-[#3E342B]">
                {t('home.zeroMatchTitle', { query: searchTerm.trim() })}
              </p>
              <p className="mt-0.5 text-xs text-[#6C5E52]">
                {t('home.zeroMatchBody')}
              </p>
            </div>
            {onCustomizeInStudio && (
              <button
                type="button"
                onClick={() => onCustomizeInStudio(searchTerm)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#8B5E3C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#744C2F]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{t('home.customizeInStudio')}</span>
              </button>
            )}
          </div>
        )}

      {/* Catalog Grid */}
      {visibleProducts.length === 0 ? (
        <div className="rounded-2xl border border-[#DFD3BF] bg-white p-12 text-center">
          <p className="font-display text-lg font-semibold text-[#3E342B]">
            {t('catalog.noMatchTitle')}
          </p>
          <p className="mt-1 text-sm text-[#6C5E52]">
            {t('catalog.noMatchBody')}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={resetAllFilters}
              className="rounded-lg bg-[#8B5E3C] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#744C2F]"
            >
              {t('catalog.resetFilters')}
            </button>
            {searchTerm.trim() && onCustomizeInStudio && (
              <button
                type="button"
                onClick={() => onCustomizeInStudio(searchTerm)}
                className="rounded-lg border border-[#8B5E3C] bg-[#F7F2E8] px-5 py-2.5 text-xs font-semibold text-[#8B5E3C] hover:bg-[#E9DDC8]"
              >
                {t('home.customizeInStudio')}
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
            {visibleProducts.map((product) => {
              const maker = artisans.find((a) => a.id === product.artisanId);
              const displayProduct = displayProductById.get(product.id) ?? product;
              const displayMaker = maker
                ? (displayArtisanById.get(maker.id) ?? maker)
                : undefined;
              const isUpcycled = Boolean(
                product.isTrashToArt || product.category === 'Trash into Art',
              );

              const isWishlisted = wishlistIds.includes(product.id);
              const isOwnListing = Boolean(
                loggedInArtisanId && product.artisanId === loggedInArtisanId,
              );
              const rawMatchTag = isAnySearchActive
                ? searchEvaluation.matchTagsByProductId[product.id]
                : undefined;
              const matchBadge = isAnySearchActive
                ? rawMatchTag
                  ? localizeSearchMatchTag(rawMatchTag, t)
                  : isImageAiSearchActive
                    ? t('home.matchesVisualAi')
                    : undefined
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
                      title={displayProduct.title}
                      imageDataUrl={product.imageDataUrl}
                    />
                    {isOwnListing && (
                      <span className="absolute top-3 left-3 z-10 rounded-full border border-[#8B5E3C]/35 bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-[#8B5E3C] shadow-sm backdrop-blur-sm">
                        {t('common.yourListing')}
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
                            ? t('common.removeProductFromWishlistAria', { title: displayProduct.title })
                            : t('common.addProductToWishlistAria', { title: displayProduct.title })
                        }
                        aria-pressed={isWishlisted}
                        title={isWishlisted ? t('common.removeFromWishlist') : t('common.addToWishlist')}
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
                        {displayProduct.title}
                      </h2>
                      <div className="mt-1">
                        {maker && displayMaker ? (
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
                            title={t('common.viewMakerStorefrontTitle', { name: displayMaker.name })}
                            className="group/artist inline-flex flex-wrap items-center gap-1 text-left text-xs font-medium text-[#6C5E52] transition-colors hover:text-[#8B5E3C] focus:outline-none focus-visible:text-[#8B5E3C]"
                          >
                            <span className="underline decoration-transparent underline-offset-2 transition-colors group-hover/artist:decoration-[#8B5E3C] group-focus-visible/artist:decoration-[#8B5E3C]">
                              {displayMaker.name}
                            </span>
                            <span className="text-[#8A7B6D] transition-colors group-hover/artist:text-[#8B5E3C]">
                              · {displayMaker.city}
                            </span>
                            <span className="ml-1 inline-flex items-center rounded bg-[#8B5E3C]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#8B5E3C] opacity-0 transition-opacity duration-150 group-hover/artist:opacity-100 group-focus-visible/artist:opacity-100">
                              {t('common.viewStorefrontArrow')}
                            </span>
                          </button>
                        ) : (
                          <p className="text-xs text-[#6C5E52]">{t('common.masterArtisanIndia')}</p>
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
                                {t('common.upcycled')}
                              </span>
                            )}
                            {product.customizable && (
                              <span className="rounded-full border border-[#8B5E3C]/25 bg-[#8B5E3C]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#8B5E3C]">
                                {t('common.customizable')}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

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
                                : t('common.addProductToCartAria', { title: displayProduct.title })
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

          {/* Pagination / Load More Controls */}
          <div className="flex flex-col items-center justify-center gap-3 border-t border-[#DFD3BF] pt-6">
            <p className="text-xs font-medium text-[#6C5E52]">
              {t('catalog.showingOf', {
                shown: visibleProducts.length,
                total: filteredAndSortedProducts.length,
              })}
            </p>
            {remainingCount > 0 && (
              <button
                type="button"
                onClick={() => updateVisibleCount(visibleCount + PAGE_SIZE)}
                className="rounded-lg border border-[#DFD3BF] bg-white px-6 py-2.5 text-xs font-semibold text-[#8B5E3C] transition-colors hover:bg-[#8B5E3C] hover:text-white"
              >
                {t('catalog.loadMore', { remaining: remainingCount })}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
