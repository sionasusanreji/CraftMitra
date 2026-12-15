import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, MapPin, Navigation, ShieldCheck, Star } from 'lucide-react';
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
import type { Artisan } from '../types/craftmitra';

export type MakerSpotlightSortOption = 'nearest' | 'rating' | 'name';

interface MeetTheMakerSpotlightProps {
  artisans: Artisan[];
  userLocation: UserLocation;
  onSelectArtisan: (artisan: Artisan) => void;
  onViewAllArtisans: () => void;
}

function getCircularOffset(index: number, activeIndex: number, total: number): number {
  if (total <= 1) return 0;
  let diff = (index - activeIndex) % total;
  if (diff < 0) diff += total;
  if (diff > total / 2) diff -= total;
  return diff;
}

export const MeetTheMakerSpotlight: React.FC<MeetTheMakerSpotlightProps> = ({
  artisans,
  userLocation,
  onSelectArtisan,
  onViewAllArtisans,
}) => {
  const { t } = useTranslation();
  const [cityFilter, setCityFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<MakerSpotlightSortOption>('nearest');
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [interactionPaused, setInteractionPaused] = useState(false);
  const resumeTimerRef = useRef<number | null>(null);

  const cityOptions = useMemo(() => {
    const merged = new Set<string>(ARTISAN_CITY_OPTIONS);
    artisans.forEach((a) => {
      if (a.city?.trim()) merged.add(a.city.trim());
    });
    return ['All', ...Array.from(merged)];
  }, [artisans]);

  const sortedAndFilteredArtisans = useMemo(() => {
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
      .filter(({ artisan }) => matchesArtisanCity(artisan, cityFilter));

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
  }, [artisans, cityFilter, sortBy, userLocation.lat, userLocation.lng]);

  const total = sortedAndFilteredArtisans.length;
  const safeActiveIndex = total > 0 ? activeIndex % total : 0;

  useEffect(() => {
    setActiveIndex(0);
  }, [cityFilter, sortBy, userLocation.lat, userLocation.lng]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (total <= 1 || isHovered || interactionPaused) return;
    const intervalId = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, 4500);
    return () => window.clearInterval(intervalId);
  }, [total, isHovered, interactionPaused]);

  const pauseBrieflyAfterInteraction = () => {
    setInteractionPaused(true);
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
    }
    resumeTimerRef.current = window.setTimeout(() => {
      setInteractionPaused(false);
      resumeTimerRef.current = null;
    }, 6000);
  };

  const handlePrev = () => {
    if (total <= 1) return;
    pauseBrieflyAfterInteraction();
    setActiveIndex((prev) => (prev - 1 + total) % total);
  };

  const handleNext = () => {
    if (total <= 1) return;
    pauseBrieflyAfterInteraction();
    setActiveIndex((prev) => (prev + 1) % total);
  };

  const handleSelectIndex = (index: number) => {
    if (index === safeActiveIndex) return;
    pauseBrieflyAfterInteraction();
    setActiveIndex(index);
  };

  if (artisans.length === 0) return null;

  return (
    <section id="meet-makers" className="border-t border-[#DFD3BF] bg-[#E9DDC8] py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Section Header + Compact City & Nearest Sort Controls */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#5E5C3E]">
              {t('directory.spotlightEyebrow')} ·{' '}
              {userLocation.isGpsActive
                ? t('directory.sortedFromGps')
                : t('directory.distancesFromCity', { city: userLocation.city })}
            </p>
            <h2 className="mt-1 font-display text-3xl font-semibold text-[#3E342B]">
              {t('directory.spotlightHeading')}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            

            <div className="flex items-center gap-1.5 rounded-lg border border-[#DFD3BF] bg-white px-2.5 py-1.5">
              <label htmlFor="spotlight-sort-by" className="text-[11px] font-semibold text-[#6C5E52]">
                {t('common.sortBy')}
              </label>
              <select
                id="spotlight-sort-by"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as MakerSpotlightSortOption)}
                className="bg-transparent text-xs font-semibold text-[#3E342B] focus:outline-none"
              >
                <option value="nearest">{t('directory.sortNearest')}</option>
                <option value="rating">{t('directory.sortRating')}</option>
                <option value="name">{t('directory.sortName')}</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onViewAllArtisans}
              className="whitespace-nowrap rounded-lg border border-[#DFD3BF] bg-white px-4 py-2 text-xs font-semibold text-[#8B5E3C] transition-colors hover:bg-[#8B5E3C] hover:text-white"
            >
              {t('directory.viewAllArtisans')}
            </button>
          </div>
        </div>

        {total === 0 ? (
          <div className="mt-8 rounded-2xl border border-[#DFD3BF] bg-white p-10 text-center">
            <p className="font-display text-lg font-semibold text-[#3E342B]">
              {t('directory.noWorkshopsInCity', { city: cityFilter })}
            </p>
            <p className="mt-1 text-xs text-[#6C5E52]">
              {t('directory.emptyBody', {
                location: userLocation.isGpsActive ? t('directory.yourLocation') : userLocation.city,
              })}
            </p>
            <button
              type="button"
              onClick={() => {
                setCityFilter('All');
                setSortBy('nearest');
              }}
              className="mt-4 rounded-lg bg-[#8B5E3C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#744C2F]"
            >
              {t('directory.showAllCities')}
            </button>
          </div>
        ) : (
          /* Centered Spotlight Stage */
          <div
            className="relative mt-10 overflow-hidden py-3"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            aria-roledescription="carousel"
            aria-label={t('directory.spotlightHeading')}
          >
            {/* Previous Arrow Button */}
            {total > 1 && (
              <button
                type="button"
                onClick={handlePrev}
                aria-label={t('directory.prevArtisanAria')}
                className="absolute left-1 top-1/2 z-30 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[#DFD3BF] bg-white/95 text-[#3E342B] shadow-md transition-colors hover:border-[#8B5E3C] hover:bg-[#8B5E3C] hover:text-white sm:left-4"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}

            {/* Next Arrow Button */}
            {total > 1 && (
              <button
                type="button"
                onClick={handleNext}
                aria-label={t('directory.nextArtisanAria')}
                className="absolute right-1 top-1/2 z-30 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-[#DFD3BF] bg-white/95 text-[#3E342B] shadow-md transition-colors hover:border-[#8B5E3C] hover:bg-[#8B5E3C] hover:text-white sm:right-4"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}

            {/* Relative Spotlight Track */}
            <div className="relative mx-auto flex h-[540px] max-w-6xl items-center justify-center sm:h-[550px]">
              {sortedAndFilteredArtisans.map(({ artisan, distanceKm, rating }, idx) => {
                const offset = getCircularOffset(idx, safeActiveIndex, total);
                const isCenter = offset === 0;
                const isLeft = offset === -1;
                const isRight = offset === 1;
                const isSide = isLeft || isRight;

                let transformStyle = 'translateX(0%) scale(0.75)';
                let cardClasses = 'pointer-events-none z-0 opacity-0';

                if (isCenter) {
                  transformStyle = 'translateX(0%) scale(1)';
                  cardClasses = 'z-20 opacity-100 shadow-lg ring-1 ring-[#DFD3BF]';
                } else if (isLeft) {
                  transformStyle = 'translateX(-88%) scale(0.86)';
                  cardClasses =
                    'z-10 cursor-pointer opacity-55 shadow-sm hover:opacity-75';
                } else if (isRight) {
                  transformStyle = 'translateX(88%) scale(0.86)';
                  cardClasses =
                    'z-10 cursor-pointer opacity-55 shadow-sm hover:opacity-75';
                } else if (offset < -1) {
                  transformStyle = 'translateX(-160%) scale(0.75)';
                } else {
                  transformStyle = 'translateX(160%) scale(0.75)';
                }

                return (
                  <article
                    key={artisan.id}
                    onClick={isSide ? () => handleSelectIndex(idx) : undefined}
                    aria-hidden={!isCenter && !isSide}
                    style={{ transform: transformStyle }}
                    className={`absolute top-1/2 w-[285px] -translate-y-1/2 overflow-hidden rounded-2xl border border-[#DFD3BF] bg-white transition-all duration-500 ease-out sm:w-[350px] md:w-[390px] ${cardClasses}`}
                  >
                    <CraftArtwork
                      artworkKey={artisan.portraitKey}
                      title={artisan.name}
                      aspectClass="aspect-[16/10]"
                    />

                    <div className="flex flex-col justify-between p-5 sm:p-6">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display text-xl font-semibold text-[#3E342B]">
                            {artisan.name}
                          </h3>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#A3A17A]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#5E5C3E]">
                            <Star className="h-3 w-3 fill-[#D4A017] text-[#D4A017]" />
                            {rating.toFixed(1)} · {t('directory.yearsShort', { years: artisan.yearsExperience })}
                          </span>
                        </div>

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

                        <p className="mt-1.5 text-xs font-semibold text-[#8B5E3C]">
                          {artisan.craftTradition}
                        </p>

                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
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
                                : 'bg-[#F7F2E8] text-[#8B5E3C]'
                            }`}
                          >
                            <Navigation className="h-2.5 w-2.5" />
                            {formatDistanceKm(distanceKm, (distance) =>
                              t('directory.kmAway', { distance }),
                            )}
                          </span>
                        </div>

                        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-[#6C5E52]">
                          {artisan.bio}
                        </p>
                      </div>

                      <div className="mt-5">
                        {isCenter ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectArtisan(artisan);
                            }}
                            className="w-full rounded-lg bg-[#8B5E3C] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#744C2F]"
                          >
                            {t('common.viewStorefront')}
                          </button>
                        ) : (
                          <span className="block w-full rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-4 py-2.5 text-center text-xs font-semibold text-[#6C5E52]">
                            {t('directory.focusArtisan')}
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Dot Indicators */}
            {total > 1 && (
              <div className="mt-5 flex items-center justify-center gap-2">
                {sortedAndFilteredArtisans.map(({ artisan }, idx) => {
                  const isActive = idx === safeActiveIndex;
                  return (
                    <button
                      key={artisan.id}
                      type="button"
                      onClick={() => handleSelectIndex(idx)}
                      aria-label={t('directory.showArtisanAria', { name: artisan.name })}
                      aria-current={isActive ? 'true' : undefined}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        isActive
                          ? 'w-7 bg-[#8B5E3C]'
                          : 'w-2 bg-[#A3A17A]/60 hover:bg-[#8B5E3C]/65'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

