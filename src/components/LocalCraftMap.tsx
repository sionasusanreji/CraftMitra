import React, { useEffect, useMemo, useState } from 'react';
import { Compass, Loader2, MapPin, Navigation } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { INDIAN_CITY_COORDS } from '../data/seedData';
import { formatDistanceKm, getDistanceKm, type UserLocation } from '../utils/geolocation';
import { LocalMapCanvas, type LocalMapPin } from './LocalMapCanvas';
import type { Artisan } from '../types/craftmitra';

interface LocalCraftMapProps {
  artisans: Artisan[];
  userLocation: UserLocation;
  isRequestingGps: boolean;
  geoNotice: string | null;
  onSelectCity: (cityKey: string) => void;
  onRequestGps: () => void;
  onSelectArtisan: (artisan: Artisan) => void;
}

export const LocalCraftMap: React.FC<LocalCraftMapProps> = ({
  artisans,
  userLocation,
  isRequestingGps,
  geoNotice,
  onSelectCity,
  onRequestGps,
  onSelectArtisan,
}) => {
  const { t } = useTranslation();
  const [radiusFilter, setRadiusFilter] = useState<'all' | '800' | '300'>('all');
  const [focusedArtisanId, setFocusedArtisanId] = useState<string>(artisans[0]?.id ?? '');

  const rankedAllArtisans = useMemo(() => {
    const withDistance = artisans.map((artisan) => ({
      artisan,
      distanceKm: getDistanceKm(
        userLocation.lat,
        userLocation.lng,
        artisan.lat,
        artisan.lng,
      ),
    }));
    withDistance.sort((a, b) => a.distanceKm - b.distanceKm);
    return withDistance;
  }, [artisans, userLocation.lat, userLocation.lng]);

  // Automatically highlight the closest artisan on the map when userLocation changes
  useEffect(() => {
    if (rankedAllArtisans.length > 0) {
      setFocusedArtisanId(rankedAllArtisans[0].artisan.id);
    }
  }, [userLocation.lat, userLocation.lng, userLocation.isGpsActive, rankedAllArtisans]);

  const rankedArtisans = useMemo(() => {
    if (radiusFilter === '300') {
      return rankedAllArtisans.filter((item) => item.distanceKm <= 300);
    }
    if (radiusFilter === '800') {
      return rankedAllArtisans.filter((item) => item.distanceKm <= 800);
    }
    return rankedAllArtisans;
  }, [rankedAllArtisans, radiusFilter]);

  const mapPins: LocalMapPin[] = useMemo(
    () =>
      artisans.map((artisan) => ({
        id: artisan.id,
        label: artisan.city,
        sublabel: artisan.workshopName,
        lat: artisan.lat,
        lng: artisan.lng,
        kind: artisan.upcyclesWaste ? 'upcycled' : 'heritage',
      })),
    [artisans],
  );

  const originForMap = useMemo(
    () => ({
      lat: userLocation.lat,
      lng: userLocation.lng,
      label: userLocation.isGpsActive
        ? `${t('directory.liveGpsShort')} (${userLocation.lat.toFixed(2)}, ${userLocation.lng.toFixed(2)})`
        : INDIAN_CITY_COORDS[userLocation.city]?.label ?? userLocation.city,
      isGpsActive: userLocation.isGpsActive,
    }),
    [userLocation, t],
  );

  const radiusKm =
    radiusFilter === '300' ? 300 : radiusFilter === '800' ? 800 : null;
  const focusedArtisan = artisans.find((a) => a.id === focusedArtisanId) ?? artisans[0];

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
      {/* Left Column: Swappable Interactive Local Map View with Clickable Pins */}
      <div className="flex flex-col justify-between rounded-2xl border border-[#DFD3BF] bg-white p-6 lg:col-span-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE7D8] pb-4">
          <div>
            <p className="text-xs font-medium text-[#6C5E52]">
              {t('directory.mapActiveOrigin', { label: originForMap.label })}
            </p>
            <h3 className="font-display text-xl font-semibold text-[#3E342B]">
              {t('directory.mapTitle')}
            </h3>
          </div>
          {userLocation.isGpsActive && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2A6F68]/12 px-3 py-1 text-xs font-semibold text-[#2A6F68]">
              <Navigation className="h-3 w-3" />
              <span>{t('directory.gpsActive')}</span>
            </span>
          )}
        </div>

        <div className="my-5 flex flex-1 flex-col">
          <LocalMapCanvas
            origin={originForMap}
            pins={mapPins}
            selectedPinId={focusedArtisanId}
            radiusKm={radiusKm}
            onSelectPin={setFocusedArtisanId}
          />
        </div>

        {/* Selected Pin Quick Card */}
        {focusedArtisan && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DFD3BF] bg-[#F7F2E8] px-4 py-3 text-xs">
            <div>
              <p className="font-semibold text-[#3E342B]">
                {focusedArtisan.workshopName} · {focusedArtisan.city}
              </p>
              <p className="text-[#6C5E52]">{focusedArtisan.craftTradition}</p>
            </div>
            <button
              type="button"
              onClick={() => onSelectArtisan(focusedArtisan)}
              className="whitespace-nowrap font-semibold text-[#8B5E3C] hover:underline"
            >
              {t('directory.openStorefrontArrow')}
            </button>
          </div>
        )}
      </div>

      {/* Right Column: City Fallback + GPS Control + Sorted Nearby Studios List */}
      <div className="flex flex-col rounded-2xl border border-[#DFD3BF] bg-white p-6 lg:col-span-6">
        <div className="space-y-3 border-b border-[#EFE7D8] pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Compass className="h-4 w-4 text-[#A3A17A]" />
              <label htmlFor="city-selector" className="text-xs font-semibold text-[#6C5E52]">
                {t('directory.citySelectorLabel')}
              </label>
              <select
                id="city-selector"
                value={userLocation.isGpsActive ? 'Live' : userLocation.city}
                onChange={(e) => onSelectCity(e.target.value)}
                className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-1.5 text-xs font-semibold text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none sm:text-sm"
              >
                {userLocation.isGpsActive && (
                  <option value="Live">{t('directory.liveGpsCoords')}</option>
                )}
                {Object.keys(INDIAN_CITY_COORDS).map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={isRequestingGps}
                onClick={onRequestGps}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                  userLocation.isGpsActive
                    ? 'border-[#2A6F68] bg-[#2A6F68] text-white'
                    : 'border-[#DFD3BF] bg-[#F7F2E8] text-[#3E342B] hover:border-[#8B5E3C] hover:text-[#8B5E3C]'
                }`}
              >
                {isRequestingGps ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{t('directory.locating')}</span>
                  </>
                ) : (
                  <>
                    <Navigation className="h-3.5 w-3.5" />
                    <span>{t('directory.useMyGps')}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {geoNotice && (
            <p className="text-xs text-[#6C5E52]">{geoNotice}</p>
          )}

          <div className="flex max-w-full flex-wrap items-center gap-1 self-start rounded-lg bg-[#E9DDC8] p-1">
            {[
              { id: 'all', label: t('directory.radiusAll') },
              { id: '800', label: t('directory.radius800') },
              { id: '300', label: t('directory.radius300') },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRadiusFilter(tab.id as 'all' | '800' | '300')}
                className={`max-w-full rounded-md px-2.5 py-1 text-xs font-semibold transition-colors sm:px-3 sm:whitespace-nowrap ${
                  radiusFilter === tab.id
                    ? 'bg-white text-[#3E342B] shadow-sm'
                    : 'text-[#6C5E52] hover:text-[#3E342B]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Nearby Artisan Studios List (Sorted Closest First) */}
        <div className="mt-4 max-h-[450px] flex-1 space-y-3 overflow-y-auto pr-1">
          {rankedArtisans.length === 0 ? (
            <div className="rounded-xl border border-[#DFD3BF] bg-[#F7F2E8] p-8 text-center">
              <p className="text-sm font-medium text-[#3E342B]">
                {t('directory.noWorkshopsRadius', {
                  radius: radiusFilter,
                  origin: originForMap.label,
                })}
              </p>
              <button
                type="button"
                onClick={() => setRadiusFilter('all')}
                className="mt-3 text-xs font-semibold text-[#8B5E3C] underline"
              >
                {t('directory.showAllClusters')}
              </button>
            </div>
          ) : (
            rankedArtisans.map(({ artisan, distanceKm }) => {
              const isFocused = artisan.id === focusedArtisanId;
              return (
                <div
                  key={artisan.id}
                  onClick={() => setFocusedArtisanId(artisan.id)}
                  className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                    isFocused
                      ? 'border-[#8B5E3C] bg-[#F7F2E8]'
                      : 'border-[#DFD3BF] bg-white hover:bg-[#F7F2E8]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 sm:flex-nowrap sm:gap-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-[#6C5E52]">
                        {t(`common.galleryTypes.${artisan.galleryType}`, { defaultValue: artisan.galleryType })} · {artisan.city}, {artisan.state}
                      </p>
                      <h4 className="mt-0.5 font-display text-base font-semibold text-[#3E342B]">
                        {artisan.workshopName}
                      </h4>
                      <p className="mt-1 text-xs text-[#6C5E52]">
                        {artisan.name} · {artisan.visitingHours}
                      </p>
                    </div>
                    <div className="max-w-full text-left sm:shrink-0 sm:text-right">
                      <span className="inline-flex flex-wrap items-center gap-1 font-mono text-xs font-semibold tabular-nums text-[#8B5E3C]">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {formatDistanceKm(distanceKm, (distance) =>
                            t('directory.kmAway', { distance }),
                          )}
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Craft Tags + Storefront Action */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE7D8] pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {artisan.specialties.map((tag) => (
                        <span
                          key={tag}
                          className="rounded border border-[#DFD3BF] bg-[#F7F2E8] px-2 py-0.5 text-[11px] font-medium text-[#5E5C3E]"
                        >
                          {t(`common.categories.${tag}`, { defaultValue: tag })}
                        </span>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectArtisan(artisan);
                      }}
                      className="whitespace-nowrap text-xs font-semibold text-[#8B5E3C] hover:underline"
                    >
                      {t('common.viewStorefront')} →
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
