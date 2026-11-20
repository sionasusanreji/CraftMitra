import React, { useMemo, useState } from 'react';
import { Compass, MapPin, Navigation } from 'lucide-react';
import { INDIAN_CITY_COORDS } from '../data/seedData';
import { LocalMapCanvas, type LocalMapPin } from './LocalMapCanvas';
import type { Artisan } from '../types/craftmitra';

interface LocalCraftMapProps {
  artisans: Artisan[];
  onSelectArtisan: (artisan: Artisan) => void;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export const LocalCraftMap: React.FC<LocalCraftMapProps> = ({
  artisans,
  onSelectArtisan,
}) => {
  const [selectedCity, setSelectedCity] = useState<string>('Jaipur');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number; label: string }>(
    INDIAN_CITY_COORDS.Jaipur,
  );
  const [radiusFilter, setRadiusFilter] = useState<'all' | '800' | '300'>('all');
  const [focusedArtisanId, setFocusedArtisanId] = useState<string>(artisans[0]?.id ?? '');
  const [geoStatus, setGeoStatus] = useState<string | null>(null);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setGeoStatus('Geolocation is unavailable in this browser. Pick a city from the selector.');
      return;
    }
    setGeoStatus('Detecting your coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Your Live Location',
        });
        setSelectedCity('Live');
        setGeoStatus(null);
      },
      () => {
        setGeoStatus('Location access declined. Showing distances from selected city.');
      },
      { timeout: 6000 },
    );
  };

  const handleCityChange = (cityKey: string) => {
    setSelectedCity(cityKey);
    const coords = INDIAN_CITY_COORDS[cityKey];
    if (coords) {
      setUserCoords(coords);
      setGeoStatus(null);
    }
  };

  const rankedArtisans = useMemo(() => {
    const withDistance = artisans.map((artisan) => ({
      artisan,
      distanceKm: haversineKm(userCoords.lat, userCoords.lng, artisan.lat, artisan.lng),
    }));
    withDistance.sort((a, b) => a.distanceKm - b.distanceKm);
    if (radiusFilter === '300') {
      return withDistance.filter((item) => item.distanceKm <= 300);
    }
    if (radiusFilter === '800') {
      return withDistance.filter((item) => item.distanceKm <= 800);
    }
    return withDistance;
  }, [artisans, userCoords, radiusFilter]);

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
              Reference Origin · {userCoords.label}
            </p>
            <h3 className="font-display text-xl font-semibold text-[#3E342B]">
              Interactive Craft Cluster Map
            </h3>
          </div>
          <button
            type="button"
            onClick={handleUseMyLocation}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3.5 py-2 text-xs font-semibold text-[#3E342B] transition-colors hover:border-[#8B5E3C] hover:text-[#8B5E3C]"
          >
            <Navigation className="h-3.5 w-3.5 text-[#8B5E3C]" />
            <span>Use My Location</span>
          </button>
        </div>

        {geoStatus && <p className="mt-3 text-xs text-[#6C5E52]">{geoStatus}</p>}

        <div className="my-5 flex flex-1 flex-col">
          <LocalMapCanvas
            origin={userCoords}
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
              Open Storefront →
            </button>
          </div>
        )}
      </div>

      {/* Right Column: Scrollable List of Nearby Studios/Galleries with Distance (km) & Craft Tags */}
      <div className="flex flex-col rounded-2xl border border-[#DFD3BF] bg-white p-6 lg:col-span-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE7D8] pb-4">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-[#A3A17A]" />
            <label htmlFor="city-selector" className="text-xs font-semibold text-[#6C5E52]">
              City
            </label>
            <select
              id="city-selector"
              value={selectedCity}
              onChange={(e) => handleCityChange(e.target.value)}
              className="rounded-lg border border-[#DFD3BF] bg-[#F7F2E8] px-3 py-1.5 text-sm font-medium text-[#3E342B] focus:border-[#8B5E3C] focus:outline-none"
            >
              {selectedCity === 'Live' && <option value="Live">Live GPS Coordinates</option>}
              {Object.keys(INDIAN_CITY_COORDS).map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#E9DDC8] p-1">
            {[
              { id: 'all', label: 'All India' },
              { id: '800', label: '< 800 km' },
              { id: '300', label: '< 300 km' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRadiusFilter(tab.id as 'all' | '800' | '300')}
                className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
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

        {/* Scrollable Nearby Artisan Studios List */}
        <div className="mt-4 max-h-[450px] flex-1 space-y-3 overflow-y-auto pr-1">
          {rankedArtisans.length === 0 ? (
            <div className="rounded-xl border border-[#DFD3BF] bg-[#F7F2E8] p-8 text-center">
              <p className="text-sm font-medium text-[#3E342B]">
                No workshops within {radiusFilter} km of {userCoords.label}.
              </p>
              <button
                type="button"
                onClick={() => setRadiusFilter('all')}
                className="mt-3 text-xs font-semibold text-[#8B5E3C] underline"
              >
                Show all Indian craft clusters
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
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-[#6C5E52]">
                        {artisan.galleryType} · {artisan.city}, {artisan.state}
                      </p>
                      <h4 className="mt-0.5 font-display text-base font-semibold text-[#3E342B]">
                        {artisan.workshopName}
                      </h4>
                      <p className="mt-1 text-xs text-[#6C5E52]">
                        {artisan.name} · {artisan.visitingHours}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums text-[#8B5E3C]">
                        <MapPin className="h-3.5 w-3.5" />
                        {distanceKm.toLocaleString('en-IN')} km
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
                          {tag}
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
                      View Storefront →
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
