import type { ConceptColorSlot } from '../types/craftmitra';

export interface SvgColorOverride {
  targetSlot?: string;
  fromHex?: string;
  toHex: string;
  updatedLabel?: string;
}

export interface SvgRegionProfile {
  slot: string;
  label: string;
  colors: string[];
}

export interface SvgColorProfile {
  regions: SvgRegionProfile[];
  allHexColors: string[];
}

/**
 * Normalizes a 3-digit or 6-digit hex literal to uppercase #RRGGBB, or returns null.
 */
export function normalizeHex6(raw: string): string | null {
  const t = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(t)) return t.toUpperCase();
  const short = t.match(/^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/);
  if (short) {
    return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`.toUpperCase();
  }
  return null;
}

const COLOR_ATTR_REGEX =
  /\b(fill|stroke|stop-color)\s*=\s*(?:"(#[0-9a-fA-F]{3,6})"|'(#[0-9a-fA-F]{3,6})')/gi;

const STYLE_COLOR_REGEX =
  /(\b(?:fill|stroke|stop-color)\s*:\s*)(#[0-9a-fA-F]{3,6})/gi;

function collectHexesFromSnippet(snippet: string): string[] {
  const found = new Set<string>();
  let m: RegExpExecArray | null;

  COLOR_ATTR_REGEX.lastIndex = 0;
  while ((m = COLOR_ATTR_REGEX.exec(snippet)) !== null) {
    const hex = normalizeHex6(m[2] || m[3] || '');
    if (hex) found.add(hex);
  }

  STYLE_COLOR_REGEX.lastIndex = 0;
  while ((m = STYLE_COLOR_REGEX.exec(snippet)) !== null) {
    const hex = normalizeHex6(m[2] || '');
    if (hex) found.add(hex);
  }

  return Array.from(found);
}

interface GroupBlockSpan {
  slot: string;
  startIndex: number;
  endIndex: number;
}

/**
 * Finds outermost or nested <g ... data-slot="..." | id="...">...</g> blocks safely
 * by counting <g> open and </g> close tags.
 */
function findTaggedGroupSpans(svg: string): GroupBlockSpan[] {
  const spans: GroupBlockSpan[] = [];
  const openTagRegex = /<g\b([^>]*)>/gi;
  let openMatch: RegExpExecArray | null;

  while ((openMatch = openTagRegex.exec(svg)) !== null) {
    const attrs = openMatch[1] || '';
    const slotMatch = attrs.match(/\bdata-slot\s*=\s*["']([^"']+)["']/i);
    const idMatch = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
    const slotName = (slotMatch?.[1] || idMatch?.[1] || '').trim();
    if (!slotName) continue;

    // Walk forward matching nested <g> / </g>
    const tagTokenRegex = /<\/?g\b[^>]*>/gi;
    tagTokenRegex.lastIndex = openMatch.index;
    let depth = 0;
    let closeEnd = -1;
    let token: RegExpExecArray | null;
    while ((token = tagTokenRegex.exec(svg)) !== null) {
      const tagStr = token[0];
      if (tagStr.startsWith('</')) {
        depth -= 1;
        if (depth === 0) {
          closeEnd = token.index + tagStr.length;
          break;
        }
      } else if (!tagStr.endsWith('/>')) {
        depth += 1;
      }
    }

    if (closeEnd > openMatch.index) {
      spans.push({
        slot: slotName,
        startIndex: openMatch.index,
        endIndex: closeEnd,
      });
    }
  }

  return spans;
}

function collectReferencedGradientIds(snippet: string): string[] {
  const ids = new Set<string>();
  const urlRegex = /url\(\s*#([a-zA-Z0-9_-]+)\s*\)/gi;
  let m: RegExpExecArray | null;
  while ((m = urlRegex.exec(snippet)) !== null) {
    if (m[1]) ids.add(m[1]);
  }
  return Array.from(ids);
}

function findGradientBlockSpans(svg: string, gradIds: string[]): Array<{ id: string; startIndex: number; endIndex: number }> {
  if (gradIds.length === 0) return [];
  const wanted = new Set(gradIds);
  const results: Array<{ id: string; startIndex: number; endIndex: number }> = [];
  const gradRegex = /<(linearGradient|radialGradient)\b([^>]*)>[\s\S]*?<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = gradRegex.exec(svg)) !== null) {
    const idMatch = m[2]?.match(/\bid\s*=\s*["']([^"']+)["']/i);
    const id = idMatch?.[1]?.trim();
    if (id && wanted.has(id)) {
      results.push({ id, startIndex: m.index, endIndex: m.index + m[0].length });
    }
  }
  return results;
}

function shiftHexLightness(hex: string, factor: number): string {
  const norm = normalizeHex6(hex);
  if (!norm) return hex;
  const r = parseInt(norm.slice(1, 3), 16);
  const g = parseInt(norm.slice(3, 5), 16);
  const b = parseInt(norm.slice(5, 7), 16);
  const adjust = (c: number) =>
    factor >= 0
      ? Math.round(c + (255 - c) * Math.min(0.65, factor))
      : Math.round(c * Math.max(0.25, 1 + factor));
  const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${toHex(adjust(r))}${toHex(adjust(g))}${toHex(adjust(b))}`.toUpperCase();
}

function recolorGradientBlock(
  gradBlock: string,
  fromHex: string | undefined,
  toHex: string,
): { text: string; count: number } {
  const stopColors = collectHexesFromSnippet(gradBlock);
  if (stopColors.length === 0) return { text: gradBlock, count: 0 };

  if (fromHex) {
    const normFrom = normalizeHex6(fromHex);
    if (normFrom && stopColors.includes(normFrom)) {
      return replaceHexInSnippet(gradBlock, normFrom, toHex);
    }
  }

  // Recolour every stop proportionally around toHex so depth/highlights stay preserved
  let count = 0;
  let stopIdx = 0;
  const totalStops = stopColors.length;
  const next = gradBlock.replace(
    /(\bstop-color\s*=\s*)(?:"(#[0-9a-fA-F]{3,6})"|'(#[0-9a-fA-F]{3,6})')/gi,
    (_full, prefix: string, dq?: string, sq?: string) => {
      const quote = dq !== undefined ? '"' : "'";
      const raw = dq || sq || '';
      const norm = normalizeHex6(raw);
      if (!norm) return _full;
      let targetHex = toHex;
      if (totalStops >= 2) {
        if (stopIdx === 0) targetHex = shiftHexLightness(toHex, 0.16);
        else if (stopIdx === totalStops - 1) targetHex = shiftHexLightness(toHex, -0.24);
      }
      stopIdx += 1;
      if (norm !== targetHex) count += 1;
      return `${prefix}${quote}${targetHex}${quote}`;
    },
  );
  return { text: next, count };
}

/**
 * Extracts semantic SVG regions and active hex colours so refinement calls can
 * inspect and recolour an existing illustration without regenerating geometry.
 */
export function extractSvgColorProfile(
  svg: string,
  declaredSlots?: ConceptColorSlot[],
): SvgColorProfile {
  const allHexColors = collectHexesFromSnippet(svg);
  const spans = findTaggedGroupSpans(svg);
  const regions: SvgRegionProfile[] = [];
  const seenSlots = new Set<string>();

  for (const span of spans) {
    const key = span.slot.toLowerCase();
    if (seenSlots.has(key)) continue;
    seenSlots.add(key);
    const slice = svg.slice(span.startIndex, span.endIndex);
    const directColors = collectHexesFromSnippet(slice);
    const gradIds = collectReferencedGradientIds(slice);
    const gradBlocks = findGradientBlockSpans(svg, gradIds);
    const gradColors = gradBlocks.flatMap((gb) => collectHexesFromSnippet(svg.slice(gb.startIndex, gb.endIndex)));
    const colors = Array.from(new Set([...directColors, ...gradColors]));
    const declared = declaredSlots?.find((s) => s.slot.toLowerCase() === key);
    regions.push({
      slot: span.slot,
      label: declared?.label || span.slot,
      colors: colors.length > 0 ? colors : declared ? [declared.hex] : [],
    });
  }

  if (declaredSlots) {
    for (const slot of declaredSlots) {
      if (!seenSlots.has(slot.slot.toLowerCase())) {
        seenSlots.add(slot.slot.toLowerCase());
        regions.push({
          slot: slot.slot,
          label: slot.label,
          colors: [slot.hex],
        });
      }
    }
  }

  return { regions, allHexColors };
}

function replaceHexInSnippet(
  snippet: string,
  targetHex: string | undefined,
  newHex: string,
): { text: string; count: number } {
  let count = 0;
  const normalizedTarget = targetHex ? normalizeHex6(targetHex) : null;

  let next = snippet.replace(
    COLOR_ATTR_REGEX,
    (full, attr: string, dqVal?: string, sqVal?: string) => {
      const rawVal = dqVal || sqVal || '';
      const norm = normalizeHex6(rawVal);
      if (!norm) return full;
      if (normalizedTarget && norm !== normalizedTarget) return full;
      if (norm === newHex) return full;
      count += 1;
      const quote = dqVal !== undefined ? '"' : "'";
      return `${attr}=${quote}${newHex}${quote}`;
    },
  );

  next = next.replace(STYLE_COLOR_REGEX, (full, prefix: string, hexVal: string) => {
    const norm = normalizeHex6(hexVal);
    if (!norm) return full;
    if (normalizedTarget && norm !== normalizedTarget) return full;
    if (norm === newHex) return full;
    count += 1;
    return `${prefix}${newHex}`;
  });

  return { text: next, count };
}

function replacePrimaryColorInSnippet(
  snippet: string,
  newHex: string,
): { text: string; count: number } {
  const hexCounts = new Map<string, number>();
  let m: RegExpExecArray | null;

  COLOR_ATTR_REGEX.lastIndex = 0;
  while ((m = COLOR_ATTR_REGEX.exec(snippet)) !== null) {
    const hex = normalizeHex6(m[2] || m[3] || '');
    if (hex) hexCounts.set(hex, (hexCounts.get(hex) ?? 0) + 1);
  }
  STYLE_COLOR_REGEX.lastIndex = 0;
  while ((m = STYLE_COLOR_REGEX.exec(snippet)) !== null) {
    const hex = normalizeHex6(m[2] || '');
    if (hex) hexCounts.set(hex, (hexCounts.get(hex) ?? 0) + 1);
  }

  if (hexCounts.size === 0) return { text: snippet, count: 0 };

  // Pick the most frequent color inside this group span as the region's main fill/stroke
  let dominantHex: string | undefined;
  let maxCount = -1;
  for (const [hex, c] of hexCounts.entries()) {
    if (c > maxCount) {
      maxCount = c;
      dominantHex = hex;
    }
  }

  return replaceHexInSnippet(snippet, dominantHex, newHex);
}

/**
 * Applies targeted colour overrides to an existing SVG illustration while preserving
 * all paths, shapes, viewBox, and layout geometry intact.
 */
export function applySvgColorOverrides(
  svg: string,
  overrides: SvgColorOverride[],
  currentSlots?: ConceptColorSlot[],
): {
  svg: string;
  slots: ConceptColorSlot[] | undefined;
  replacedCount: number;
} {
  let workingSvg = svg;
  let totalReplaced = 0;
  let nextSlots = currentSlots ? currentSlots.map((s) => ({ ...s })) : undefined;

  for (const override of overrides) {
    const toHex = normalizeHex6(override.toHex);
    if (!toHex) continue;

    const targetSlot = override.targetSlot?.trim();
    const fromHex = override.fromHex ? normalizeHex6(override.fromHex) ?? undefined : undefined;
    let overrideReplaced = 0;

    // 1. Try matching tagged <g data-slot="..."> or <g id="..."> region first
    if (targetSlot) {
      const spans = findTaggedGroupSpans(workingSvg);
      const matchingSpans = spans
        .filter(
          (s) =>
            s.slot.toLowerCase() === targetSlot.toLowerCase() ||
            s.slot.toLowerCase().includes(targetSlot.toLowerCase()),
        )
        .sort((a, b) => b.startIndex - a.startIndex); // edit back-to-front to keep indices valid

      for (const span of matchingSpans) {
        const segment = workingSvg.slice(span.startIndex, span.endIndex);
        const referencedGradIds = collectReferencedGradientIds(segment);

        let res = fromHex
          ? replaceHexInSnippet(segment, fromHex, toHex)
          : replacePrimaryColorInSnippet(segment, toHex);

        // If fromHex didn't match directly inside the group (e.g. group uses gradients or different stop hex),
        // also check direct dominant colour when no gradients exist.
        if (res.count === 0 && fromHex && referencedGradIds.length === 0) {
          res = replacePrimaryColorInSnippet(segment, toHex);
        }

        if (res.count > 0) {
          workingSvg =
            workingSvg.slice(0, span.startIndex) + res.text + workingSvg.slice(span.endIndex);
          overrideReplaced += res.count;
        }

        // Recolour any <linearGradient>/<radialGradient> referenced by this region
        if (referencedGradIds.length > 0) {
          const gradSpans = findGradientBlockSpans(workingSvg, referencedGradIds).sort(
            (a, b) => b.startIndex - a.startIndex,
          );
          for (const gSpan of gradSpans) {
            const gradBlock = workingSvg.slice(gSpan.startIndex, gSpan.endIndex);
            const gRes = recolorGradientBlock(gradBlock, fromHex, toHex);
            if (gRes.count > 0) {
              workingSvg =
                workingSvg.slice(0, gSpan.startIndex) + gRes.text + workingSvg.slice(gSpan.endIndex);
              overrideReplaced += gRes.count;
            }
          }
        }
      }
    }

    // 2. Fallback: replace matching fromHex (or declared slot's stored hex) globally in the SVG
    if (overrideReplaced === 0) {
      const slotStoredHex =
        targetSlot && nextSlots
          ? nextSlots.find(
              (s) =>
                s.slot.toLowerCase() === targetSlot.toLowerCase() ||
                s.label.toLowerCase().includes(targetSlot.toLowerCase()),
            )?.hex
          : undefined;
      const fallbackFromHex = fromHex || (slotStoredHex ? normalizeHex6(slotStoredHex) ?? undefined : undefined);

      if (fallbackFromHex) {
        const res = replaceHexInSnippet(workingSvg, fallbackFromHex, toHex);
        if (res.count > 0) {
          workingSvg = res.text;
          overrideReplaced += res.count;
        }
      }
    }

    totalReplaced += overrideReplaced;

    if (overrideReplaced > 0 && nextSlots && targetSlot) {
      const slotIdx = nextSlots.findIndex(
        (s) =>
          s.slot.toLowerCase() === targetSlot.toLowerCase() ||
          s.label.toLowerCase().includes(targetSlot.toLowerCase()),
      );
      if (slotIdx >= 0) {
        nextSlots[slotIdx] = {
          ...nextSlots[slotIdx],
          hex: toHex,
          ...(override.updatedLabel?.trim() ? { label: override.updatedLabel.trim().slice(0, 64) } : {}),
        };
      }
    }
  }

  return {
    svg: workingSvg,
    slots: nextSlots,
    replacedCount: totalReplaced,
  };
}
