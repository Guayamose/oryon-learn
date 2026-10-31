#!/usr/bin/env node
// Genera la identidad de Oryon Learn en public/brand/oryon-learn y el favicon a partir de src/lib/brand/oryon-learn.ts.
//
// Uso: node scripts/brand/build-oryon-learn.mjs
//
// Escribe los SVG (horizontal, compacta, isotipo e iconos de aplicación) y renderiza sus PNG con Chromium.

import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BRAND_BLUE, OFFBLACK, VARIANTS, compactSvg, horizontalSvg, isotipoSvg, isotipoTightSvg } from '../../src/lib/brand/oryon-learn.ts';

const out = 'public/brand/oryon-learn';
mkdirSync(out, { recursive: true });

const files = [];
const write = (name, svg, png) => {
  writeFileSync(join(out, name), svg + '\n');
  files.push({ name, svg, png });
};

for (const [variant, fill] of Object.entries(VARIANTS)) {
  write(`oryon-learn-horizontal-${variant}.svg`, horizontalSvg(fill), { width: 2048 });
  write(`oryon-learn-compacta-${variant}.svg`, compactSvg(fill), { width: 1024 });
}
write('oryon-isotipo-blue.svg', isotipoSvg(BRAND_BLUE), { width: 512 });
write('oryon-isotipo-blue-recorte.svg', isotipoTightSvg(BRAND_BLUE), { width: 512 });
write('oryon-learn-app-blue.svg', isotipoSvg('#ffffff', BRAND_BLUE), { width: 512 });
write('oryon-learn-app-dark.svg', isotipoSvg(BRAND_BLUE, OFFBLACK), { width: 512 });
writeFileSync('public/favicon.svg', isotipoSvg(BRAND_BLUE) + '\n');

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const f of files) {
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${f.svg.replace('<svg ', `<svg style="display:block;width:${f.png.width}px;height:auto" `)}</body></html>`,
  );
  const el = await page.$('svg');
  await el.screenshot({ path: join(out, f.name.replace('.svg', `-${f.png.width}px.png`)), omitBackground: true });
}
await browser.close();
console.log(`${files.length} SVG y PNG en ${out}; favicon actualizado`);
