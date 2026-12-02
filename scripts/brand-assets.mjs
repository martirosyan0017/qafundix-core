// Generates assets/brand/ from src/report/brand.ts: SVG and transparent PNG logos, the symbol,
// the wordmark, the compact dashboard logo and favicons. Run after changing the drawing:
//   npm run brand:assets
// Needs Node.js 22.18+ (runs brand.ts directly) and Playwright's Chromium for the PNG files.
import { Buffer } from 'node:buffer';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import {
  compactLogoSvg,
  faviconSvg,
  logoSvg,
  symbolSvg,
  wordmarkSvg,
} from '../src/report/brand.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'assets', 'brand');

const svgFiles = {
  'logo/qafundix-logo-on-dark.svg': logoSvg({ onDark: true }),
  'logo/qafundix-logo-on-light.svg': logoSvg({ onDark: false }),
  'symbol/qafundix-symbol-on-dark.svg': symbolSvg({ onDark: true }),
  'symbol/qafundix-symbol-on-light.svg': symbolSvg({ onDark: false }),
  'wordmark/qafundix-wordmark-on-dark.svg': wordmarkSvg({ onDark: true }),
  'wordmark/qafundix-wordmark-on-light.svg': wordmarkSvg({ onDark: false }),
  'compact/qafundix-logo-compact-on-dark.svg': compactLogoSvg({ onDark: true }),
  'compact/qafundix-logo-compact-on-light.svg': compactLogoSvg({ onDark: false }),
  'favicon/favicon.svg': faviconSvg(),
};

/** PNG renders: [file, svg, width in pixels]. Height follows the drawing; backgrounds stay transparent. */
const pngFiles = [
  ['logo/qafundix-logo-on-dark.png', svgFiles['logo/qafundix-logo-on-dark.svg'], 1600],
  ['logo/qafundix-logo-on-light.png', svgFiles['logo/qafundix-logo-on-light.svg'], 1600],
  ['symbol/qafundix-symbol-on-dark.png', svgFiles['symbol/qafundix-symbol-on-dark.svg'], 512],
  ['symbol/qafundix-symbol-on-light.png', svgFiles['symbol/qafundix-symbol-on-light.svg'], 512],
  [
    'wordmark/qafundix-wordmark-on-dark.png',
    svgFiles['wordmark/qafundix-wordmark-on-dark.svg'],
    1200,
  ],
  [
    'wordmark/qafundix-wordmark-on-light.png',
    svgFiles['wordmark/qafundix-wordmark-on-light.svg'],
    1200,
  ],
  [
    'compact/qafundix-logo-compact-on-dark.png',
    svgFiles['compact/qafundix-logo-compact-on-dark.svg'],
    480,
  ],
  [
    'compact/qafundix-logo-compact-on-light.png',
    svgFiles['compact/qafundix-logo-compact-on-light.svg'],
    480,
  ],
  ['favicon/favicon-16.png', svgFiles['favicon/favicon.svg'], 16],
  ['favicon/favicon-32.png', svgFiles['favicon/favicon.svg'], 32],
  ['favicon/favicon-48.png', svgFiles['favicon/favicon.svg'], 48],
  ['favicon/apple-touch-icon.png', svgFiles['favicon/favicon.svg'], 180],
  ['favicon/icon-512.png', svgFiles['favicon/favicon.svg'], 512],
];

/** An .ico file holding PNG images (supported by every current browser and Windows). */
function ico(images) {
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, index) => {
    const entry = 6 + index * 16;
    header.writeUInt8(size >= 256 ? 0 : size, entry);
    header.writeUInt8(size >= 256 ? 0 : size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((image) => image.data)]);
}

rmSync(out, { recursive: true, force: true });
for (const [file, svg] of Object.entries(svgFiles)) {
  mkdirSync(dirname(join(out, file)), { recursive: true });
  writeFileSync(join(out, file), `${svg}\n`);
}

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
const rendered = {};
for (const [file, svg, width] of pngFiles) {
  await page.setContent(
    `<html><body style="margin:0;background:transparent"><div id="art" style="width:${width}px;line-height:0">${svg.replace('<svg ', '<svg width="100%" ')}</div></body></html>`,
  );
  const data = await page.locator('#art').screenshot({ omitBackground: true });
  writeFileSync(join(out, file), data);
  rendered[file] = data;
}
await browser.close();

writeFileSync(
  join(out, 'favicon', 'favicon.ico'),
  ico([16, 32, 48].map((size) => ({ size, data: rendered[`favicon/favicon-${size}.png`] }))),
);
console.log(`Brand assets written to ${out}`);
