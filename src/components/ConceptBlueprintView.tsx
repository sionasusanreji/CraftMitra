import React from 'react';
import { Palette, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { DesignBlueprint } from '../types/craftmitra';
import { hasDrawableSvgGeometry, sanitizeConceptSvg } from '../utils/designSpecSchema';

interface ConceptBlueprintViewProps {
  blueprint: DesignBlueprint;
  heightClass?: string;
}

export const ConceptBlueprintView: React.FC<ConceptBlueprintViewProps> = ({
  blueprint,
  heightClass = 'min-h-[380px]',
}) => {
  const { t } = useTranslation();
  const safeSvg = sanitizeConceptSvg(blueprint.conceptSvg);
  const canRenderSvg = Boolean(safeSvg && hasDrawableSvgGeometry(safeSvg));

  return (
    <div
      className={`flex flex-col justify-between overflow-hidden rounded-2xl border border-[#DFD3BF] bg-[#FAF6EE] shadow-sm ${heightClass}`}
    >
      {/* Top Blueprint Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DAC7] bg-white px-4 py-3">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#8B5E3C]">
            <Sparkles className="h-3.5 w-3.5" />
            {t('studio.conceptIllustrationBadge')}
          </span>
          <h3 className="truncate font-display text-base font-semibold text-[#3E342B]">
            {blueprint.title}
          </h3>
        </div>
        <span className="rounded-md border border-[#DFD3BF] bg-[#F7F2E8] px-2.5 py-1 text-[11px] font-semibold text-[#5E5C3E]">
          {blueprint.dimensionsText}
        </span>
      </div>

      {/* SVG Canvas */}
      <div className="relative flex flex-1 items-center justify-center bg-[radial-gradient(circle_at_top,_#FFFFFF_0%,_#F3EBDD_100%)] p-5">
        {canRenderSvg && safeSvg ? (
          <div
            className="flex h-full max-h-[320px] w-full max-w-[360px] items-center justify-center [&>svg]:h-auto [&>svg]:max-h-[300px] [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: safeSvg }}
          />
        ) : (
          <div className="max-w-sm rounded-xl border border-dashed border-[#D3C3A8] bg-white/80 p-6 text-center">
            <Palette className="mx-auto h-7 w-7 text-[#8B5E3C]" />
            <p className="mt-2 font-display text-sm font-semibold text-[#3E342B]">
              {blueprint.handicraftType}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#6C5E52]">
              {blueprint.description}
            </p>
          </div>
        )}
      </div>

      {/* Material & Palette Footer */}
      <div className="border-t border-[#E5DAC7] bg-white px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#6C5E52]">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-[#3E342B]">
              {blueprint.suggestedMaterial} · {blueprint.finishAndTexture}
            </p>
            {blueprint.patternsAndDetails.length > 0 && (
              <p className="mt-0.5 truncate text-[11px] text-[#6C5E52]">
                {blueprint.patternsAndDetails.slice(0, 3).join(' · ')}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className="h-4 w-4 rounded-full border border-black/15"
              style={{ backgroundColor: blueprint.primaryHex }}
              title={blueprint.primaryColorName}
            />
            <span
              className="h-4 w-4 rounded-full border border-black/15"
              style={{ backgroundColor: blueprint.secondaryHex }}
              title={blueprint.secondaryColorName}
            />
            <span
              className="h-4 w-4 rounded-full border border-black/15"
              style={{ backgroundColor: blueprint.accentHex }}
              title={blueprint.accentHex}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
