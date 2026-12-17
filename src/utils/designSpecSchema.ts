const DISALLOWED_SVG_TAGS =
  /<\s*(script|foreignObject|iframe|object|embed|audio|video|link|meta|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;
const DISALLOWED_SELF_CLOSING =
  /<\s*(script|foreignObject|iframe|object|embed|link|meta)[^>]*\/?\s*>/gi;
const EVENT_HANDLER_ATTRS = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const JAVASCRIPT_URIS = /\b(?:href|xlink:href|src)\s*=\s*(?:"\s*(?:javascript:|data:text\/html)[^"]*"|'\s*(?:javascript:|data:text\/html)[^']*')/gi;

/**
 * Sanitizes an AI-generated inline SVG illustration to strip unsafe tags and attributes.
 */
export function sanitizeConceptSvg(svg?: string): string {
  if (!svg || typeof svg !== 'string') return '';
  let cleaned = svg.trim();
  if (!cleaned) return '';

  const svgStart = cleaned.search(/<svg\b/i);
  if (svgStart === -1) return '';
  const svgEnd = cleaned.lastIndexOf('</svg>');
  if (svgEnd !== -1) {
    cleaned = cleaned.slice(svgStart, svgEnd + 6);
  } else {
    cleaned = cleaned.slice(svgStart);
  }

  cleaned = cleaned
    .replace(DISALLOWED_SVG_TAGS, '')
    .replace(DISALLOWED_SELF_CLOSING, '')
    .replace(EVENT_HANDLER_ATTRS, '')
    .replace(JAVASCRIPT_URIS, '');

  if (!/\bviewBox\s*=/i.test(cleaned)) {
    cleaned = cleaned.replace(/<svg\b/i, '<svg viewBox="0 0 400 320"');
  }

  return cleaned;
}

/**
 * Verifies that sanitized SVG markup actually contains drawable geometric primitives.
 */
export function hasDrawableSvgGeometry(svg: string): boolean {
  if (!svg || !/<svg\b/i.test(svg)) return false;
  return /<(path|circle|ellipse|rect|polygon|polyline|line)\b/i.test(svg);
}
