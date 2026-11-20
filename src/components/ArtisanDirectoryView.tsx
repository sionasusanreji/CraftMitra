import React, { useMemo, useState } from 'react';
import { ArrowLeft, MapPin, Search, ShieldCheck, Store } from 'lucide-react';
import { CraftArtwork } from './CraftArtwork';
import type { Artisan, CraftCategory } from '../types/craftmitra';

interface ArtisanDirectoryViewProps {
  artisans: Artisan[];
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
  onBackToHome,
  onSelectArtisan,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [craftFilter, setCraftFilter] = useState<CraftCategory | 'All'>('All');
  const [regionFilter, setRegionFilter] = useState<string>('All');

  const regions = useMemo(() => {
    const uniqueStates = Array.from(new Set(artisans.map((a) => a.state))).sort();
    return ['All', ...uniqueStates];
  }, [artisans]);

  const filteredArtisans = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return artisans.filter((artisan) => {
      const matchesCraft =
        craftFilter === 'All' || artisan.specialties.includes(craftFilter);
      const matchesRegion =
        regionFilter === 'All' || artisan.state === regionFilter;
      const matchesSearch =
        !q ||
        artisan.name.toLowerCase().includes(q) ||
        artisan.workshopName.toLowerCase().includes(q) ||
        artisan.craftTradition.toLowerCase().includes(q) ||
        artisan.city.toLowerCase().includes(q) ||
        artisan.state.toLowerCase().includes(q);
      return matchesCraft && matchesRegion && matchesSearch;
    });
  }, [artisans, craftFilter, regionFilter, searchTerm]);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      {/* Directory Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DFD3BF] pb-6">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E5C3E]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Verified Indian Workshops & Heritage Galleries</span>
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#3E342B]">
            All CraftMitra Artisans ({filteredArtisans.length})
          </h1>
          <p className="mt-1 text-sm text-[#6C5E52]">
            Search by maker or filter by craft heritage and state to visit their direct storefront.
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

      {/* Search + Craft & Region Filters */}
      <div className="space-y-4 rounded-2xl border border-[#DFD3BF] bg-white p-5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative flex-1 min-w-[220px]">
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
            <label htmlFor="region-filter" className="text-xs font-semibold text-[#6C5E52]">
              Region:
            </label>
            <select
              id="region-filter"
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-2 text-xs font-medium text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
            >
              {regions.map((region) => (
                <option key={region} value={region}>
                  {region === 'All' ? 'All States' : region}
                </option>
              ))}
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
      {filteredArtisans.length === 0 ? (
        <div className="rounded-xl border border-[#DFD3BF] bg-white p-12 text-center">
          <p className="font-display text-lg font-semibold text-[#3E342B]">
            No artisans match your search or region filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchTerm('');
              setCraftFilter('All');
              setRegionFilter('All');
            }}
            className="mt-3 rounded-lg bg-[#8B5E3C] px-4 py-2 text-xs font-semibold text-white"
          >
            Reset Directory Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredArtisans.map((artisan) => (
            <article
              key={artisan.id}
              className="flex flex-col justify-between overflow-hidden rounded-xl border border-[#DFD3BF] bg-white"
            >
              <CraftArtwork artworkKey={artisan.portraitKey} title={artisan.name} />
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <p className="text-xs font-semibold text-[#5E5C3E]">{artisan.craftTradition}</p>
                  <h2 className="mt-1 font-display text-xl font-semibold text-[#3E342B]">
                    {artisan.name}
                  </h2>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-[#6C5E52]">
                    <MapPin className="h-3.5 w-3.5 text-[#8B5E3C]" />
                    <span>
                      {artisan.city}, {artisan.state} · {artisan.yearsExperience} yrs experience
                    </span>
                  </p>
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
