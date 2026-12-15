import React from 'react';
import { Info, Layers, Palette, Ruler, Sparkles, Wrench } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { DesignBlueprint } from '../types/craftmitra';
import { hasDrawableSvgGeometry, sanitizeConceptSvg } from '../utils/designSpecSchema';

interface ConceptBlueprintViewProps {
  blueprint: DesignBlueprint;
  heightClass?: string;
}

export const ConceptBlueprintView: React.FC<ConceptBlueprintViewProps> = ({
  blueprint,
  heightClass = 'min-h-[420px]',
}) => {
  const { t } = useTranslation();
  const safeSvg = sanitizeConceptSvg(blueprint.conceptSvg);
  const validSvg = hasDrawableSvgGeometry(safeSvg) ? safeSvg : undefined;

  return (
    <div
      className={`flex flex-col justify-between overflow-hidden rounded-2xl border border-[#DFD3BF] bg-white ${heightClass}`}
    >
      {/* Explicit Illustration Disclaimer Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E9DDC8] bg-[#FAF6F0] px-4 py-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#8B5E3C]/30 bg-[#8B5E3C]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#8B5E3C]">
            <Sparkles className="h-3 w-3" />
            <span>{t('studio.conceptCardTitle')}</span>
          </span>
          <h3 className="mt-1 font-display text-base font-semibold text-[#3E342B]">
            {blueprint.title}
          </h3>
        </div>
        <span className="inline-flex items-center gap-1 rounded-md border border-[#DFD3BF] bg-white px-2.5 py-1 text-[11px] font-medium text-[#6C5E52]">
          <Info className="h-3.5 w-3.5 text-[#5E5C3E]" />
          <span>{t('studio.conceptDisclaimer')}</span>
        </span>
      </div>

      {/* Conceptual SVG Canvas */}
      <div className="flex flex-1 flex-col items-center justify-center bg-[#F7F2E8] p-4 sm:p-5">
        {validSvg ? (
          <div
            className="w-full max-w-lg rounded-xl border border-[#DFD3BF] bg-[#FCFBF8] p-3.5 shadow-inner sm:p-5 [&>svg]:mx-auto [&>svg]:block [&>svg]:h-auto [&>svg]:max-h-[360px] [&>svg]:w-full [&>svg]:max-w-full"
            dangerouslySetInnerHTML={{ __html: validSvg }}
          />
        ) : (
          <div className="flex w-full max-w-md flex-col items-center justify-center rounded-xl border border-dashed border-amber-300 bg-amber-50/70 p-6 text-center">
            <p className="font-display text-base font-semibold text-[#3E342B]">
              {t('studio.illustrationUnavailable')}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6C5E52]">
              {t('studio.illustrationUnavailableBody')}
            </p>
          </div>
        )}

        <p className="mt-3 max-w-xl text-center text-xs leading-relaxed text-[#6C5E52]">
          {blueprint.description}
        </p>
      </div>

      {/* Structured Blueprint Spec Grid */}
      <div className="space-y-3 border-t border-[#E9DDC8] bg-white p-4 text-xs">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <p className="flex items-center gap-1 text-[11px] font-medium text-[#6C5E52]">
              <Layers className="h-3 w-3" />
              <span>{t('studio.craftTypeLabel')}</span>
            </p>
            <p className="mt-0.5 font-semibold text-[#3E342B]">{blueprint.handicraftType}</p>
          </div>
          <div>
            <p className="flex items-center gap-1 text-[11px] font-medium text-[#6C5E52]">
              <Palette className="h-3 w-3" />
              <span>{t('studio.materialAndFinish')}</span>
            </p>
            <p className="mt-0.5 font-semibold text-[#3E342B]">
              {blueprint.suggestedMaterial} · {blueprint.finishAndTexture}
            </p>
          </div>
          <div>
            <p className="flex items-center gap-1 text-[11px] font-medium text-[#6C5E52]">
              <Ruler className="h-3 w-3" />
              <span>{t('product.dimensionsLabel')}</span>
            </p>
            <p className="mt-0.5 font-mono font-semibold text-[#3E342B]">
              {blueprint.dimensionsText}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium text-[#6C5E52]">{t('studio.colourPalette')}</p>
            <div className="mt-1 flex items-center gap-1.5">
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-full border border-[#DFD3BF]"
                style={{ backgroundColor: blueprint.primaryHex }}
              />
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-full border border-[#DFD3BF]"
                style={{ backgroundColor: blueprint.secondaryHex }}
              />
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-full border border-[#DFD3BF]"
                style={{ backgroundColor: blueprint.accentHex }}
              />
              <span className="truncate font-medium text-[#3E342B]">
                {blueprint.primaryColorName} / {blueprint.secondaryColorName}
              </span>
            </div>
          </div>
        </div>

        {blueprint.conceptSlots && blueprint.conceptSlots.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[#F1EAE0] pt-2.5">
            <span className="text-[11px] font-medium text-[#6C5E52]">{t('studio.regionsLabel')}</span>
            {blueprint.conceptSlots.map((slot) => (
              <span
                key={slot.slot}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD3BF] bg-[#FAF6F0] px-2.5 py-0.5 text-[11px] font-medium text-[#3E342B]"
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full border border-[#3E342B]/25"
                  style={{ backgroundColor: slot.hex }}
                />
                <span>{slot.label}</span>
              </span>
            ))}
          </div>
        )}

        {(blueprint.patternsAndDetails.length > 0 || blueprint.traditionalInfluences.length > 0) && (
          <div className="flex flex-wrap gap-1.5 border-t border-[#F1EAE0] pt-2.5">
            {blueprint.patternsAndDetails.map((detail) => (
              <span
                key={detail}
                className="rounded-full border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-0.5 text-[11px] font-medium text-[#3E342B]"
              >
                {detail}
              </span>
            ))}
            {blueprint.traditionalInfluences.map((inf) => (
              <span
                key={inf}
                className="rounded-full bg-[#A3A17A]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#5E5C3E]"
              >
                {inf}
              </span>
            ))}
          </div>
        )}

        <div className="rounded-lg bg-[#F7F2E8] p-3">
          <p className="flex items-center gap-1.5 font-semibold text-[#3E342B]">
            <Wrench className="h-3.5 w-3.5 text-[#8B5E3C]" />
            <span>{t('studio.manufacturingInstructions')}</span>
          </p>
          <p className="mt-1 leading-relaxed text-[#6C5E52]">{blueprint.artisanInstructions}</p>
        </div>
      </div>
    </div>
  );
};
