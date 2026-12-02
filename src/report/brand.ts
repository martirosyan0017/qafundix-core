/**
 * The QAFundix brand: colors and the logo, drawn as plain SVG shapes (no fonts, no effects).
 * The files in `assets/brand/` are generated from this file by `npm run brand:assets`, so the
 * dashboard, the README and the favicon always use the same drawing.
 *
 * The symbol is two identical corner brackets, one turned 180°, that lock together:
 * white (or black on light backgrounds) at the top left, orange at the bottom right.
 */
export const BRAND_COLORS = Object.freeze({
  orange: '#F88818',
  black: '#0B0B0C',
  charcoal: '#1E1F23',
  white: '#FFFFFF',
});

/** One bracket in a 76 × 76 box: a top bar with a short hook on the right and a left bar. */
const BRACKET =
  'M0 73V16A16 16 0 0 1 16 0H73A3 3 0 0 1 76 3V31A3 3 0 0 1 73 34H61A3 3 0 0 1 58 31V22' +
  'A4 4 0 0 0 54 18H22A4 4 0 0 0 18 22V73A3 3 0 0 1 15 76H3A3 3 0 0 1 0 73Z';

/** Wordmark letters drawn with strokes: cap height 100, stroke 22, baseline at y = 100. */
const STROKE = 22;
const LETTER_Q = '<circle cx="50" cy="50" r="39"/><path d="M66 68L98 102"/>';
const LETTERS_MAIN = [
  // A (flat apex and feet come from the clip)
  '<path d="M106 112L168 -14L230 112" stroke-linejoin="miter" stroke-miterlimit="10"/>',
  '<path d="M140 72H196"/>',
  // F
  '<path d="M257 0V100M246 11H316M246 55H306"/>',
  // u
  '<path d="M333 28V64A25 25 0 0 0 383 64M383 28V100"/>',
  // n
  '<path d="M417 100V28M417 64A25 25 0 0 1 467 64V100"/>',
  // d
  '<circle cx="526" cy="64" r="25"/>',
  '<path d="M551 0V100"/>',
].join('');
const LETTERS_ACCENT = [
  // i
  '<path d="M585 28V100"/>',
  '<circle cx="585" cy="9" r="11" stroke="none"/>',
  // x (clipped to the x-height)
  '<path clip-path="url(#qfx-x)" d="M604 18L676 110M676 18L604 110"/>',
].join('');
const WORDMARK_WIDTH = 692;
/** Extra room after the Q so its tail never touches the A. */
const AFTER_Q = 14;

export interface LogoOptions {
  /** true: white parts for dark backgrounds (default). false: black parts for light ones. */
  onDark?: boolean;
  /** Accessible name; the logo is decorative when empty. */
  title?: string;
}

function svg(viewBox: string, body: string, title: string, size = ''): string {
  const label = title ? ` role="img" aria-label="${title}"` : ' aria-hidden="true"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"${size}${label}>${title ? `<title>${title}</title>` : ''}${body}</svg>`;
}

function mainColor(onDark: boolean): string {
  return onDark ? BRAND_COLORS.white : BRAND_COLORS.black;
}

/** The two brackets in a 100 × 100 box, without an `<svg>` wrapper. */
export function symbolShapes(onDark = true): string {
  return (
    `<path fill="${mainColor(onDark)}" d="${BRACKET}"/>` +
    `<path fill="${BRAND_COLORS.orange}" transform="rotate(180 50 50)" d="${BRACKET}"/>`
  );
}

/** "QAFundix" with "ix" in orange, in a 692 × 100 box, without an `<svg>` wrapper. */
export function wordmarkShapes(onDark = true, idPrefix = 'qfx'): string {
  const clip =
    `<defs><clipPath id="${idPrefix}-c"><rect x="-20" y="0" width="${WORDMARK_WIDTH + 40}" height="100"/></clipPath>` +
    `<clipPath id="${idPrefix}-x"><rect x="590" y="28" width="100" height="72"/></clipPath></defs>`;
  const accent = LETTERS_ACCENT.replace('url(#qfx-x)', `url(#${idPrefix}-x)`);
  return (
    clip +
    `<g fill="none" stroke-width="${STROKE}" clip-path="url(#${idPrefix}-c)">` +
    `<g stroke="${mainColor(onDark)}">${LETTER_Q}<g transform="translate(${AFTER_Q} 0)">${LETTERS_MAIN}</g></g>` +
    `<g stroke="${BRAND_COLORS.orange}" fill="${BRAND_COLORS.orange}" transform="translate(${AFTER_Q} 0)">${accent}</g></g>`
  );
}

/** The symbol alone (favicon, app icon, compact places). */
export function symbolSvg({ onDark = true, title = 'QAFundix' }: LogoOptions = {}): string {
  return svg('0 0 100 100', symbolShapes(onDark), title);
}

/** The wordmark alone. */
export function wordmarkSvg({ onDark = true, title = 'QAFundix' }: LogoOptions = {}): string {
  return svg(`0 0 ${WORDMARK_WIDTH} 100`, wordmarkShapes(onDark), title);
}

/**
 * The full horizontal logo: symbol, then the wordmark centred on it at 1/2.1 of its height,
 * like the approved design.
 */
export function logoSvg({ onDark = true, title = 'QAFundix' }: LogoOptions = {}): string {
  const gap = 58;
  const textX = 210 + gap;
  const body =
    `<g transform="scale(2.1)">${symbolShapes(onDark)}</g>` +
    `<g transform="translate(${textX} 55)">${wordmarkShapes(onDark)}</g>`;
  return svg(`0 0 ${textX + WORDMARK_WIDTH} 210`, body, title);
}

/** Compact logo for small headers: same parts, tighter spacing and a larger wordmark. */
export function compactLogoSvg({ onDark = true, title = 'QAFundix' }: LogoOptions = {}): string {
  const textX = 140;
  const body =
    `<g transform="scale(1.2)">${symbolShapes(onDark)}</g>` +
    `<g transform="translate(${textX} 10)">${wordmarkShapes(onDark, 'qfc')}</g>`;
  return svg(`0 0 ${textX + WORDMARK_WIDTH} 120`, body, title);
}

/** Favicon: the symbol on a black rounded square, readable at 16 px. */
export function faviconSvg(): string {
  const body =
    `<rect width="128" height="128" rx="28" fill="${BRAND_COLORS.black}"/>` +
    `<g transform="translate(22 22) scale(0.84)">${symbolShapes(true)}</g>`;
  return svg('0 0 128 128', body, '');
}
