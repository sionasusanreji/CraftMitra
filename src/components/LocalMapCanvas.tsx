import React from 'react';
import { useTranslation } from 'react-i18next';

export interface LocalMapPin {
  id: string;
  label: string;
  sublabel: string;
  lat: number;
  lng: number;
  kind: 'upcycled' | 'heritage';
}

export interface LocalMapCanvasProps {
  origin: { lat: number; lng: number; label: string; isGpsActive?: boolean };
  pins: LocalMapPin[];
  selectedPinId: string;
  radiusKm: number | null;
  onSelectPin: (pinId: string) => void;
}

function projectIndia(lat: number, lng: number): { x: number; y: number } {
  const minLng = 67.5;
  const maxLng = 97.5;
  const minLat = 7.5;
  const maxLat = 36.5;
  const x = ((lng - minLng) / (maxLng - minLng)) * 340 + 40;
  const y = 420 - ((lat - minLat) / (maxLat - minLat)) * 380;
  return { x, y };
}

/**
 * Self-contained interactive local map renderer backed by sample workshop coordinates.
 * Implements `LocalMapCanvasProps` so it can be swapped directly for a live map SDK
 * (e.g., Google Maps / Leaflet / Mapbox) without altering `LocalCraftMap`.
 */
export const LocalMapCanvas: React.FC<LocalMapCanvasProps> = ({
  origin,
  pins,
  selectedPinId,
  radiusKm,
  onSelectPin,
}) => {
  const { t } = useTranslation();
  const originPoint = projectIndia(origin.lat, origin.lng);
  const ringRadius =
    radiusKm === null ? null : radiusKm <= 300 ? 42 : 95;

  return (
    <div className="relative flex flex-1 flex-col items-center justify-center rounded-xl bg-[#F7F2E8] p-4">
      <svg
        viewBox="0 0 420 460"
        className="max-h-[410px] w-full select-none outline-none focus:outline-none"
        role="img"
        aria-label={t('directory.mapAria')}
      >
        {[100, 180, 260, 340].map((y) => (
          <line
            key={`h-${y}`}
            x1="25"
            y1={y}
            x2="395"
            y2={y}
            stroke="#E5DAC7"
            strokeWidth="1"
            strokeDasharray="3 4"
          />
        ))}
        {[100, 180, 260, 340].map((x) => (
          <line
            key={`v-${x}`}
            x1={x}
            y1="25"
            x2={x}
            y2="435"
            stroke="#E5DAC7"
            strokeWidth="1"
            strokeDasharray="3 4"
          />
        ))}

        {/* Geographic Silhouette of India */}
        <path
          d="M170,38 L206,52 L212,86 L252,118 L294,132 L348,128 L374,148 L352,184 L318,176 L300,206 L284,242 L248,278 L216,332 L182,418 L156,412 L134,344 L112,286 L92,254 L66,232 L92,202 L106,162 L136,112 L144,68 Z"
          fill="#E9DDC8"
          stroke="#C9BCA6"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Distance Radius Ring */}
        {ringRadius !== null && (
          <circle
            cx={originPoint.x}
            cy={originPoint.y}
            r={ringRadius}
            fill="#8B5E3C"
            fillOpacity="0.08"
            stroke="#8B5E3C"
            strokeOpacity="0.45"
            strokeDasharray="4 4"
          />
        )}

        {/* Reference Origin Marker (Active GPS or Selected City) */}
        <g transform={`translate(${originPoint.x}, ${originPoint.y})`}>
          <circle
            r="15"
            fill={origin.isGpsActive ? '#2A6F68' : '#3E342B'}
            fillOpacity="0.16"
          />
          <circle
            r="10"
            fill="none"
            stroke={origin.isGpsActive ? '#2A6F68' : '#3E342B'}
            strokeWidth="1.5"
            strokeOpacity="0.65"
          />
          <circle
            r="5"
            fill={origin.isGpsActive ? '#2A6F68' : '#3E342B'}
            stroke="#FFFFFF"
            strokeWidth="1.8"
          />
          <text
            x="0"
            y="-18"
            textAnchor="middle"
            className={`text-[10px] font-bold ${
              origin.isGpsActive ? 'fill-[#2A6F68]' : 'fill-[#3E342B]'
            }`}
          >
            {origin.isGpsActive ? t('directory.liveGpsShort') : origin.label.split(',')[0]}
          </text>
        </g>

        {/* Clickable Artisan & Gallery Pins */}
        {pins.map((pin) => {
          const pt = projectIndia(pin.lat, pin.lng);
          const isSelected = pin.id === selectedPinId;
          return (
            <g
              key={pin.id}
              transform={`translate(${pt.x}, ${pt.y})`}
              className="cursor-pointer outline-none focus:outline-none focus-visible:outline-none"
              style={{ outline: 'none' }}
              onClick={() => onSelectPin(pin.id)}
              onMouseDown={(e) => e.preventDefault()}
              role="button"
              tabIndex={0}
              aria-label={t('directory.focusPinAria', {
                workshop: pin.sublabel,
                city: pin.label,
              })}
              aria-pressed={isSelected}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectPin(pin.id);
                }
              }}
            >
              {isSelected && (
                <>
                  <circle r="17" fill="#C85A32" fillOpacity="0.18" />
                  <circle
                    r="13"
                    fill="none"
                    stroke="#C85A32"
                    strokeWidth="1.5"
                    strokeOpacity="0.7"
                  />
                </>
              )}
              <circle
                r={isSelected ? 10 : 7}
                fill={pin.kind === 'upcycled' ? '#A3A17A' : '#8B5E3C'}
                stroke={isSelected ? '#C85A32' : '#FFFFFF'}
                strokeWidth={isSelected ? '2.5' : '2'}
                className="transition-all duration-200"
              />
              <text
                x="14"
                y="4"
                className={`text-[10.5px] transition-colors duration-200 ${
                  isSelected ? 'fill-[#3E342B] font-bold' : 'fill-[#6C5E52] font-semibold'
                }`}
                style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}
              >
                {pin.label}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Clean Map Pin Legend */}
      <div className="mt-2 flex flex-wrap items-center justify-center gap-4 text-[11px] font-medium text-[#6C5E52]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#8B5E3C]" />
          {t('directory.heritageStudioLegend')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#A3A17A]" />
          {t('directory.upcyclingWorkshopLegend')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#3E342B]" />
          {t('directory.yourOriginLegend')}
        </span>
      </div>
    </div>
  );
};
