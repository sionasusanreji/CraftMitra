import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpDown, MapPin, Navigation, Search, ShieldCheck, Star, Store } from 'lucide-react';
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
  userLocation,
  onBackToHome,
  onSelectArtisan,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [craftFilter, setCraftFilter] = useState<CraftCategory | 'All'>('All');
  const [cityFilter, setCityFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<ArtisanSortOption>('nearest');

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
        distanceKm: getDistanceKm(
          userLocation.lat,
          userLocation.lng,
          artisan.lat,
          artisan.lng,
        ),
        rating: getArtisanRating(artisan),
      }))
      .filter(({ artisan }) => {
        const matchesCraft =
          craftFilter === 'All' || artisan.specialties.includes(craftFilter);
        const matchesCity = matchesArtisanCity(artisan, cityFilter);
        const matchesSearch =
          !q ||
          artisan.name.toLowerCase().includes(q) ||
          artisan.workshopName.toLowerCase().includes(q) ||
          artisan.craftTradition.toLowerCase().includes(q) ||
          artisan.city.toLowerCase().includes(q) ||
          artisan.state.toLowerCase().includes(q);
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
      list.sort((a, b) => a.artisan.name.localeCompare(b.artisan.name));
    }

    return list;
  }, [artisans, craftFilter, cityFilter, searchTerm, sortBy, userLocation.lat, userLocation.lng]);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      {/* Directory Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DFD3BF] pb-6">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E5C3E]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>
              Verified Indian Workshops ·{' '}
              {userLocation.isGpsActive
                ? 'Distances from Live GPS'
                : `Distances from ${userLocation.city}`}
            </span>
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#3E342B]">
            All CraftMitra Artisans ({enrichedAndSortedArtisans.length})
          </h1>
          <p className="mt-1 text-sm text-[#6C5E52]">
            Filter by city or craft heritage, and sort by nearest distance, rating, or name.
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

      {/* Search + City Dropdown & Sort Selector + Craft Type Filters */}
      <div className="space-y-4 rounded-2xl border border-[#DFD3BF] bg-white p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C5E52]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search artisan name, workshop, city, or craft tradition..."
              className="w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] py-2.5 pl-9 pr-3 text-sm text-[#3E342B] placeholder:text-[#8A7B6D] focus:border-[#8B5E3C] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#8B5E3C]" />
            <label htmlFor="artisan-city-filter" className="text-xs font-semibold text-[#6C5E52]">
              City:
            </label>
            <select
              id="artisan-city-filter"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs font-semibold text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
            >
              {cityOptions.map((city) => (
                <option key={city} value={city}>
                  {city === 'All' ? 'All Cities' : city}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <ArrowUpDown className="h-4 w-4 text-[#6C5E52]" />
            <label htmlFor="artisan-sort-by" className="text-xs font-semibold text-[#6C5E52]">
              Sort by:
            </label>
            <select
              id="artisan-sort-by"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ArtisanSortOption)}
              className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs font-semibold text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
            >
              <option value="nearest">Nearest First</option>
              <option value="rating">Rating</option>
              <option value="name">Name</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E9DDC8] pt-3.5">
          <span className="mr-2 text-xs font-semibold text-[#6C5E52]">Craft Type:</span>
          {CRAFT_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setCraftFilter(type)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                craftFilter === type
                  ? 'bg-[#8B5E3C] text-white'
                  : 'bg-[#F7F2E8] text-[#6C5E52] hover:bg-[#E9DDC8] hover:text-[#3E342B]'
              }`}
            >
              {type === 'Paintings & Drawings' ? 'Paintings' : type}
            </button>
          ))}
        </div>
      </div>

      {/* Complete Artisan Grid */}
      {enrichedAndSortedArtisans.length === 0 ? (
        <div className="rounded-xl border border-[#DFD3BF] bg-white p-12 text-center">
          <p className="font-display text-lg font-semibold text-[#3E342B]">
            No artisans match {cityFilter !== 'All' ? `${cityFilter} and ` : ''}your current filters.
          </p>
          <p className="mt-1 text-xs text-[#6C5E52]">
            Switch back to All Cities with Nearest First sorting to see the closest workshops to {userLocation.isGpsActive ? 'your location' : userLocation.city}.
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
            Reset Directory Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {enrichedAndSortedArtisans.map(({ artisan, distanceKm, rating }) => (
            <article
              key={artisan.id}
              className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#DFD3BF] bg-white"
            >
              <CraftArtwork artworkKey={artisan.portraitKey} title={artisan.name} />
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#5E5C3E]">
                      {artisan.craftTradition}
                    </p>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F7F2E8] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#3E342B]">
                      <Star className="h-3 w-3 fill-[#D4A017] text-[#D4A017]" />
                      {rating.toFixed(1)}
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-xl font-semibold text-[#3E342B]">
                    {artisan.name}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1 text-xs text-[#6C5E52]">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8B5E3C]" />
                      <span>
                        {artisan.city}, {artisan.state}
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
                      {formatDistanceKm(distanceKm)}
                    </span>
                  </div>
                  <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-[#6C5E52]">
                    {artisan.bio}
                  </p>
                </div>

                <div className="mt-5 border-t border-[#E9DDC8] pt-3.5">
                  <button
                    type="button"
                    onClick={() => onSelectArtisan(artisan)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-4 py-2.5 text-xs font-semibold text-[#3E342B] transition-colors hover:bg-[#8B5E3C] hover:text-white"
                  >
                    <Store className="h-3.5 w-3.5" />
                    <span>View Storefront</span>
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

