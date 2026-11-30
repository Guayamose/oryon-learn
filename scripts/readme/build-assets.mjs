#!/usr/bin/env node
// Genera las imágenes del README y de la ficha de GitHub en .github/assets/ a partir de los datos reales del temario.
//
//   node scripts/readme/build-assets.mjs                 tarjetas (no necesita servidor)
//   node scripts/readme/build-assets.mjs --screens       además, capturas y GIF de la web (npm run dev y ffmpeg)
//   node scripts/readme/build-assets.mjs --reframe       vuelve a enmarcar las capturas guardadas en .cache/readme/raw
//   node scripts/readme/build-assets.mjs --only hero     solo las tarjetas cuyo nombre contiene «hero»
//   --base http://localhost:4321                         servidor del que se capturan las pantallas
//
// Las tarjetas se renderizan con Chromium (Playwright) a 1,5x, con las fuentes y la onda de partículas de la web:
// el README las muestra a unos 880 px de ancho, así que 1920 px bastan para pantallas retina.
import { chromium } from '@playwright/test';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './data.mjs';
import { THEMES, FLOW_HERO } from './theme.mjs';
import * as cards from './cards.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : def);
const only = opt('only', '');
const base = opt('base', 'http://localhost:4321');
const OUT = join(ROOT, '.github', 'assets');
const WORK = join(ROOT, '.cache', 'readme');
mkdirSync(OUT, { recursive: true });
mkdirSync(join(WORK, 'raw'), { recursive: true });

const browser = await chromium.launch();

/** Renderiza una plantilla a PNG. Si lleva onda, la monta con semilla fija y la congela en un instante concreto. */
async function render(name, { html, wave }, { scale = 1.5, transparentEdges = false } = {}) {
  const file = join(WORK, `${name}.html`);
  writeFileSync(file, html.replace('</body>', wave ? `<script src="${FLOW_HERO}"></script></body>` : '</body>'), 'utf8');
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: scale, reducedMotion: 'reduce' });
  await page.goto(pathToFileURL(file).href);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => (i.onload = i.onerror = r))))));
  if (wave) {
    const ok = await page.evaluate((w) => {
      const host = document.querySelector('[data-wave]');
      const field = window.OryonFlowHero?.mount(host, { seed: w.seed, theme: w.theme, waveY: w.waveY, density: w.density, particleScale: w.particleScale, paused: true });
      if (!field) return false;
      field.renderAt(w.time);
      return true;
    }, wave);
    if (!ok) throw new Error(`${name}: WebGL no disponible para la onda`);
    await page.waitForTimeout(150);
  }
  const frame = page.locator('#frame');
  await frame.screenshot({ path: join(OUT, `${name}.png`), omitBackground: transparentEdges });
  await page.close();
  console.log(`  ${name}.png`);
}

const CARDS = ['hero', 'stats', 'curriculum', 'outcomes', 'architecture'];

console.log('Tarjetas');
for (const card of CARDS) {
  for (const locale of ['en', 'es']) {
    for (const theme of ['light', 'dark']) {
      const name = `${card}-${locale}-${theme}`;
      if (only && !name.includes(only)) continue;
      await render(name, cards[card](locale, THEMES[theme], theme));
    }
  }
}
// Imagen para compartir: la de la ficha de GitHub (inglés) y la que usa la web en cada idioma (public/og/).
if (!only || 'social-preview'.includes(only)) {
  await render('social-preview', cards.social('en', THEMES.dark, 'dark'), { scale: 1 });
  await render('social-preview-es', cards.social('es', THEMES.dark, 'dark'), { scale: 1 });
  mkdirSync(join(ROOT, 'public', 'og'), { recursive: true });
  copyFileSync(join(OUT, 'social-preview.png'), join(ROOT, 'public', 'og', 'oryon-learn-en.png'));
  copyFileSync(join(OUT, 'social-preview-es.png'), join(ROOT, 'public', 'og', 'oryon-learn-es.png'));
}

if (args.includes('--screens') || args.includes('--reframe')) {
  const { captureScreens, cachedScreens, recordEigenGif } = await import('./screens.mjs');
  const reframe = args.includes('--reframe');
  console.log(reframe ? 'Capturas guardadas' : 'Capturas de la web');
  for (const locale of ['en', 'es']) {
    for (const theme of ['light', 'dark']) {
      // --only screen / demo / en-light... filtra capturas y GIF por su nombre
      const name = `screen-${locale}-${theme}`;
      if (!only || name.includes(only) || (only.startsWith('screen') && name.startsWith(only))) {
        const dir = join(WORK, 'raw');
        const shots = reframe ? cachedScreens({ locale, theme, dir }) : await captureScreens(browser, { base, locale, theme, dir });
        // Cada captura se ve a media columna del README (unos 430 px): 1,2x deja 1250 px, nítido en retina.
        for (const key of ['lesson', 'code', 'exercise', 'map']) {
          await render(`screen-${key}-${locale}-${theme}`, cards.framed(locale, THEMES[theme], { img: shots[key], url: shots[`${key}Url`] }), { scale: 1.2, transparentEdges: true });
        }
      }
      const gif = `demo-${locale}-${theme}`;
      if (!reframe && (!only || gif.includes(only))) await recordEigenGif(browser, { base, locale, theme, dir: join(WORK, 'raw'), out: join(OUT, `${gif}.gif`) });
    }
  }
}

await browser.close();
