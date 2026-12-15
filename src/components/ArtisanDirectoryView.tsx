import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpDown, MapPin, Navigation, Search, ShieldCheck, Star, Store } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  ARTISAN_CITY_OPTIONS,
  formatDistanceKm,
  getArtisanRating,
  getDistanceKm,
  matchesArtisanCity,
  type UserLocation,
} from '../utils/geolocation';
import { CraftArtwork } from './CraftArtwork';
import type { Artisan, CraftCategory } from '../types/craftmitra';

export type ArtisanSortOption = 'nearest' | 'rating' | 'name';

interface ArtisanDirectoryViewProps {
  artisans: Artisan[];
  localizedArtisans?: Artisan[];
  userLocation: UserLocation;
  onBackToHome: () => void;
  onSelectArtisan: (artisan: Artisan) => void;
}

const CRAFT_TYPES: Array<CraftCategory | 'All'> = [
  'All',
  'Pottery',
  'Paintings & Drawings',
  'Wood & Brass',
  'Textiles',
  'Gifts',
  'Trash into Art',
];

export const ArtisanDirectoryView: React.FC<ArtisanDirectoryViewProps> = ({
  artisans,
  localizedArtisans,
  userLocation,
  onBackToHome,
  onSelectArtisan,
}) => {
  const { t } = useTranslation();
  const [searchTerm, setSearchTerm] = useState('');
  const [craftFilter, setCraftFilter] = useState<CraftCategory | 'All'>('All');
  const [cityFilter, setCityFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<ArtisanSortOption>('nearest');

  const displayArtisanById = useMemo(
    () => new Map((localizedArtisans ?? artisans).map((a) => [a.id, a])),
    [localizedArtisans, artisans],
  );

  const cityOptions = useMemo(() => {
    const merged = new Set<string>(ARTISAN_CITY_OPTIONS);
    artisans.forEach((a) => {
      if (a.city?.trim()) merged.add(a.city.trim());
    });
    return ['All', ...Array.from(merged)];
  }, [artisans]);

  const enrichedAndSortedArtisans = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = artisans
      .map((artisan) => ({
        artisan,
        displayArtisan: displayArtisanById.get(artisan.id) ?? artisan,
        distanceKm: getDistanceKm(
          userLocation.lat,
          userLocation.lng,
          artisan.lat,
          artisan.lng,
        ),
        rating: getArtisanRating(artisan),
      }))
      .filter(({ artisan, displayArtisan }) => {
        const matchesCraft =
          craftFilter === 'All' || artisan.specialties.includes(craftFilter);
        const matchesCity = matchesArtisanCity(artisan, cityFilter);
        const matchesSearch =
          !q ||
          artisan.name.toLowerCase().includes(q) ||
          artisan.workshopName.toLowerCase().includes(q) ||
          artisan.craftTradition.toLowerCase().includes(q) ||
          artisan.city.toLowerCase().includes(q) ||
          artisan.state.toLowerCase().includes(q) ||
          displayArtisan.name.toLowerCase().includes(q) ||
          displayArtisan.workshopName.toLowerCase().includes(q) ||
          displayArtisan.craftTradition.toLowerCase().includes(q) ||
          displayArtisan.city.toLowerCase().includes(q) ||
          displayArtisan.state.toLowerCase().includes(q);
        return matchesCraft && matchesCity && matchesSearch;
      });

    if (sortBy === 'nearest') {
      list.sort((a, b) => a.distanceKm - b.distanceKm);
    } else if (sortBy === 'rating') {
      list.sort(
        (a, b) =>
          b.rating - a.rating ||
          b.artisan.yearsExperience - a.artisan.yearsExperience,
      );
    } else {
      list.sort((a, b) => a.displayArtisan.name.localeCompare(b.displayArtisan.name));
    }

    return list;
  }, [
    artisans,
    displayArtisanById,
    craftFilter,
    cityFilter,
    searchTerm,
    sortBy,
    userLocation.lat,
    userLocation.lng,
  ]);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      {/* Directory Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DFD3BF] pb-6">
        <div>
          <p
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
              artisans.length > 0 && artisans.every((a) => a.verifiedDirect)
                ? 'text-[#5E5C3E]'
                : 'text-[#6C5E52]'
            }`}
          >
            {artisans.length > 0 && artisans.every((a) => a.verifiedDirect) ? (
              <ShieldCheck className="h-3.5 w-3.5" />
            ) : (
              <Store className="h-3.5 w-3.5" />
            )}
            <span>
              {artisans.length > 0 && artisans.every((a) => a.verifiedDirect)
                ? t('directory.verifiedWorkshops')
                : t('directory.indianWorkshops')}{' '}
              ·{' '}
              {userLocation.isGpsActive
                ? t('directory.distancesFromGps')
                : t('directory.distancesFromCity', { city: userLocation.city })}
            </span>
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#3E342B]">
            {t('directory.allArtisansHeading', { count: enrichedAndSortedArtisans.length })}
          </h1>
          <p className="mt-1 text-sm text-[#6C5E52]">
            {t('directory.subheading')}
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

      {/* Search + City Dropdown & Sort Selector + Craft Type Filters */}
      <div className="space-y-4 rounded-2xl border border-[#DFD3BF] bg-white p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-0 w-full flex-1 sm:min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C5E52]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t('directory.searchPlaceholder')}
              className="w-full min-w-0 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] py-2.5 pl-9 pr-3 text-sm text-[#3E342B] placeholder:text-[#8A7B6D] focus:border-[#8B5E3C] focus:outline-none"
            />
          </div>

          <div className="flex w-full min-w-0 max-w-full items-center gap-2 sm:w-auto">
            <MapPin className="h-4 w-4 shrink-0 text-[#8B5E3C]" />
            <label htmlFor="artisan-city-filter" className="shrink-0 text-xs font-semibold text-[#6C5E52]">
              {t('directory.cityLabel')}
            </label>
            <select
              id="artisan-city-filter"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="min-w-0 flex-1 truncate rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs font-semibold text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none sm:max-w-[200px]"
            >
              {cityOptions.map((city) => (
                <option key={city} value={city}>
                  {city === 'All' ? t('common.allCities') : city}
                </option>
              ))}
            </select>
          </div>

          <div className="flex w-full min-w-0 max-w-full items-center gap-2 sm:w-auto">
            <ArrowUpDown className="h-4 w-4 shrink-0 text-[#6C5E52]" />
            <label htmlFor="artisan-sort-by" className="shrink-0 text-xs font-semibold text-[#6C5E52]">
              {t('catalog.sortByLabel')}
            </label>
            <select
              id="artisan-sort-by"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ArtisanSortOption)}
              className="min-w-0 flex-1 truncate rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs font-semibold text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none sm:max-w-[220px]"
            >
              <option value="nearest">{t('directory.sortNearest')}</option>
              <option value="rating">{t('directory.sortRating')}</option>
              <option value="name">{t('directory.sortName')}</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E9DDC8] pt-3.5">
          <span className="mr-2 text-xs font-semibold text-[#6C5E52]">{t('directory.craftTypeLabel')}</span>
          {CRAFT_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setCraftFilter(type)}
              className={`max-w-full rounded-lg px-3 py-1.5 text-center text-xs font-semibold transition-colors sm:whitespace-nowrap ${
                craftFilter === type
                  ? 'bg-[#8B5E3C] text-white'
                  : 'bg-[#F7F2E8] text-[#6C5E52] hover:bg-[#E9DDC8] hover:text-[#3E342B]'
              }`}
            >
              {type === 'Paintings & Drawings'
                ? t('common.categories.Paintings')
                : t(`common.categories.${type}`, { defaultValue: type })}
            </button>
          ))}
        </div>
      </div>

      {/* Complete Artisan Grid */}
      {enrichedAndSortedArtisans.length === 0 ? (
        <div className="rounded-xl border border-[#DFD3BF] bg-white p-12 text-center">
          <p className="font-display text-lg font-semibold text-[#3E342B]">
            {t('directory.emptyTitle', {
              cityPart: cityFilter !== 'All' ? t('directory.emptyCityPrefix', { city: cityFilter }) : '',
            })}
          </p>
          <p className="mt-1 text-xs text-[#6C5E52]">
            {t('directory.emptyBody', {
              location: userLocation.isGpsActive ? t('directory.yourLocation') : userLocation.city,
            })}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchTerm('');
              setCraftFilter('All');
              setCityFilter('All');
              setSortBy('nearest');
            }}
            className="mt-4 rounded-lg bg-[#8B5E3C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#744C2F]"
          >
            {t('directory.resetFilters')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {enrichedAndSortedArtisans.map(({ artisan, displayArtisan, distanceKm, rating }) => (
            <article
              key={artisan.id}
              className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#DFD3BF] bg-white"
            >
              <CraftArtwork artworkKey={artisan.portraitKey} title={displayArtisan.name} />
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#5E5C3E]">
                      {displayArtisan.craftTradition}
                    </p>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F2E8] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#3E342B]">
                      <Star className="h-3 w-3 fill-[#D4A017] text-[#D4A017]" />
                      {rating.toFixed(1)}
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-xl font-semibold text-[#3E342B]">
                    {displayArtisan.name}
                  </h2>
                  <div className="mt-1.5">
                    {artisan.verifiedDirect ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#2A6F68]/25 bg-[#2A6F68]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#2A6F68]">
                        <ShieldCheck className="h-3 w-3 shrink-0" />
                        <span>{t('common.verifiedArtisan')}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-0.5 text-[11px] font-medium text-[#6C5E52]">
                        {t('common.verificationPending')}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1 text-xs text-[#6C5E52]">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8B5E3C]" />
                      <span>
                        {displayArtisan.city}, {displayArtisan.state}
                      </span>
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                        userLocation.isGpsActive
                          ? 'bg-[#2A6F68]/12 text-[#2A6F68]'
                          : 'bg-[#E9DDC8] text-[#8B5E3C]'
                      }`}
                    >
                      <Navigation className="h-2.5 w-2.5" />
                      {formatDistanceKm(distanceKm, (distance) =>
                        t('directory.kmAway', { distance }),
                      )}
                    </span>
                  </div>
                  <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-[#6C5E52]">
                    {displayArtisan.bio}
                  </p>
                </div>

                <div className="mt-5 border-t border-[#E9DDC8] pt-3.5">
                  <button
                    type="button"
                    onClick={() => onSelectArtisan(artisan)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-4 py-2.5 text-xs font-semibold text-[#3E342B] transition-colors hover:bg-[#8B5E3C] hover:text-white"
                  >
                    <Store className="h-3.5 w-3.5" />
                    <span>{t('common.viewStorefront')}</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

