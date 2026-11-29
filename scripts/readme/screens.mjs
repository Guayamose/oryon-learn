// Capturas reales de la web (servidor de desarrollo) para el escaparate del README y el GIF del interactivo.
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const EIGEN = '/m02-algebra-lineal/10-autovalores-autovectores/';
const DENSITY = '/m19-generativos/01-aprender-una-distribucion/';
const DENSITY_CELL = { en: 'Density and samples in one plane', es: 'Densidad y muestras en el mismo plano' };
const prefix = (locale) => (locale === 'en' ? '/en' : '');

/** Oculta lo que flota sobre la página (índice del módulo, avisos) para que no tape las capturas de elementos. */
async function hideFloating(page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('body *')) {
      const pos = getComputedStyle(el).position;
      if (pos === 'fixed') el.style.visibility = 'hidden';
    }
    // La cabecera es translúcida: opaca en la captura para que no se transparente el texto de debajo.
    const header = document.querySelector('header');
    if (header) {
      header.style.background = getComputedStyle(document.body).backgroundColor;
      header.style.backdropFilter = 'none';
    }
  });
}

async function open(browser, { base, theme, width, height, scale = 2, motion = 'reduce' }, path) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, colorScheme: theme, reducedMotion: motion });
  // Como scripts/qa/shot.mjs: ignora las recargas en caliente de Vite para que otra edición no rompa la captura.
  await ctx.routeWebSocket((url) => url.host === new URL(base).host && url.pathname === '/', (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => {
      let type;
      try {
        type = JSON.parse(String(message)).type;
      } catch {}
      if (!['update', 'full-reload', 'prune'].includes(type)) socket.send(message);
    });
  });
  await ctx.addInitScript((t) => {
    try {
      localStorage.setItem('atlas-theme', t);
    } catch {}
  }, theme);
  const page = await ctx.newPage();
  await page.goto(base + path, { waitUntil: 'networkidle', timeout: 120000 });
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page };
}

/** Recorre la página para hidratar las islas client:visible y vuelve a la posición pedida. */
async function hydrate(page, y = 0) {
  await page.evaluate(async (top) => {
    for (let s = 0; s < document.documentElement.scrollHeight; s += 700) {
      window.scrollTo(0, s);
      await new Promise((r) => setTimeout(r, 80));
    }
    window.scrollTo(0, top);
  }, y);
  await page.waitForTimeout(1200);
}

/** Reintenta una captura: el servidor de desarrollo puede reiniciarse a mitad si otro proceso edita la configuración. */
async function retry(label, fn) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt >= 3) throw e;
      console.log(`  reintento ${label}: ${String(e.message).split('\n')[0]}`);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

// Todas las capturas son pantallas de 1280×960 (4:3) a 2x: el marco las muestra enteras, sin recortar ni ampliar.
const VIEW = { width: 1280, height: 960 };

/** Coloca un elemento bajo la cabecera fija; si cabe entero, lo centra en la pantalla. */
async function bringIntoView(page, locator) {
  await locator.evaluate((el, h) => {
    const header = document.querySelector('header')?.getBoundingClientRect().height ?? 64;
    const r = el.getBoundingClientRect();
    const room = h - header;
    const offset = r.height + 32 < room ? header + (room - r.height) / 2 : header + 24;
    window.scrollTo(0, window.scrollY + r.top - offset);
  }, VIEW.height);
  await page.waitForTimeout(400);
}

/** Las capturas ya guardadas en .cache/readme/raw, para volver a enmarcarlas sin abrir la web (--reframe). */
export function cachedScreens({ locale, theme, dir }) {
  const host = 'oryon-learn';
  const file = (name) => pathToFileURL(join(dir, `${name}-${locale}-${theme}.png`)).href;
  return {
    lesson: file('lesson'),
    lessonUrl: `${host}${prefix(locale)}${EIGEN}`,
    code: file('code'),
    codeUrl: `${host}${prefix(locale)}${DENSITY}`,
    exercise: file('exercise'),
    exerciseUrl: `${host}${prefix(locale)}${EIGEN}#ejercicio-independencia-autovectores`,
    map: file('map'),
    mapUrl: `${host}${prefix(locale)}/grafo/`,
  };
}

export async function captureScreens(browser, { base, locale, theme, dir }) {
  const file = (name) => join(dir, `${name}-${locale}-${theme}.png`);
  const out = {};
  const host = 'oryon-learn';
  const take = async (key, url, page) => {
    await hideFloating(page);
    await page.screenshot({ path: file(key) });
    out[key] = pathToFileURL(file(key)).href;
    out[`${key}Url`] = `${host}${url}`;
  };

  // Lectura: cabecera de la lección.
  await retry('lectura', async () => {
    const { ctx, page } = await open(browser, { base, theme, ...VIEW }, prefix(locale) + EIGEN);
    await hydrate(page);
    await take('lesson', prefix(locale) + EIGEN, page);
    await ctx.close();
  });

  // Código: una celda ejecutada en el navegador con Pyodide, con su gráfica.
  await retry('código', async () => {
    const { ctx, page } = await open(browser, { base, theme, ...VIEW }, prefix(locale) + DENSITY);
    await hydrate(page);
    const cell = page.locator('[data-runtime="pyodide"]', { hasText: DENSITY_CELL[locale] }).first();
    await cell.scrollIntoViewIfNeeded();
    // Ejecuta la celda con sus requisitos (las celdas anteriores que definen los datos).
    await cell.locator('button[title^="Run"], button[title^="Ejecutar"]').first().click();
    await page.waitForFunction(() => !document.querySelector('[data-running]'), null, { timeout: 300000 });
    await page.waitForTimeout(1500);
    await bringIntoView(page, cell);
    await take('code', prefix(locale) + DENSITY, page);
    await ctx.close();
  });

  // Práctica: demostración guiada después de acertar el primer paso.
  await retry('práctica', async () => {
    const { ctx, page } = await open(browser, { base, theme, ...VIEW }, prefix(locale) + EIGEN);
    await hydrate(page);
    const ex = page.locator('#ejercicio-independencia-autovectores');
    await ex.scrollIntoViewIfNeeded();
    await ex.locator('ul button').first().click();
    await page.waitForTimeout(500);
    await bringIntoView(page, ex);
    await take('exercise', prefix(locale) + EIGEN + '#ejercicio-independencia-autovectores', page);
    await ctx.close();
  });

  // Navegación: el mapa de conceptos.
  await retry('mapa', async () => {
    const { ctx, page } = await open(browser, { base, theme, ...VIEW }, prefix(locale) + '/grafo/');
    await page.waitForTimeout(2500);
    await take('map', prefix(locale) + '/grafo/', page);
    await ctx.close();
  });
  console.log(`  capturas ${locale}-${theme}`);
  return out;
}

/** GIF del barrido de «Cazar autovectores»: reloj simulado, un fotograma cada 50 ms y paleta de ffmpeg. */
export async function recordEigenGif(browser, { base, locale, theme, dir, out, scale = 1.25 }) {
  const frames = join(dir, `gif-${locale}-${theme}`);
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  const { ctx, page } = await open(browser, { base, theme, width: 1040, height: 1000, scale, motion: 'no-preference' }, prefix(locale) + EIGEN);
  await hydrate(page);
  const fig = page.locator('figure.interactive').first();
  await fig.scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  const box = await fig.boundingBox();
  // Recorta el pie de figura: el GIF muestra solo el interactivo.
  const widget = await fig.evaluate((f) => {
    const r = f.getBoundingClientRect();
    const cap = f.querySelector('figcaption');
    return { x: r.x, y: r.y, w: r.width, h: (cap ? cap.getBoundingClientRect().top - 6 : r.bottom) - r.y };
  });
  const clip = { x: widget.x, y: widget.y, width: widget.w, height: widget.h };
  // Reloj simulado y congelado: requestAnimationFrame solo avanza con runFor, así cada fotograma son 50 ms exactos.
  await page.clock.install();
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 1000);
  const durations = [];
  let n = 0;
  const shot = async (ms) => {
    const name = join(frames, `f${String(n++).padStart(4, '0')}.png`);
    await page.waitForTimeout(40);
    await page.screenshot({ path: name, clip });
    durations.push([name, ms]);
  };
  await shot(900);
  await fig.getByRole('button', { name: locale === 'en' ? 'Sweep' : 'Barrer' }).click();
  for (let i = 0; i < 128; i++) {
    await page.clock.runFor(50);
    await shot(50);
  }
  await page.clock.runFor(400);
  await shot(2600);
  await ctx.close();
  // Lista de fotogramas con su duración para el demuxer concat de ffmpeg.
  const list = join(frames, 'list.txt');
  writeFileSync(list, durations.map(([f, ms]) => `file '${f.replace(/\\/g, '/')}'\nduration ${ms / 1000}`).join('\n') + `\nfile '${durations.at(-1)[0].replace(/\\/g, '/')}'\n`, 'utf8');
  const width = Math.round(box.width * scale);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=${Math.round(width)}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`, '-loop', '0', out]);
  console.log(`  ${out.split(/[\\/]/).pop()}`);
}
