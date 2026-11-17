#!/usr/bin/env node
// Captura de pantalla y chequeo de una página del servidor de desarrollo (QA visual para humanos y agentes).
//
// Uso:
//   node scripts/qa/shot.mjs /m02-algebra-lineal/09-svd/ [--theme light|dark|both] [--width 1440] [--height 900]
//        [--full] [--out .reports/shots] [--wait 1500] [--run-cells] [--base http://localhost:4321] [--selector "#id"]
//
// Imprime un resumen JSON: errores de consola, errores de página, peticiones fallidas, fórmulas KaTeX con error,
// referencias rotas, celdas con error tras ejecutarlas (--run-cells) y rutas de las capturas.

import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
// Git Bash convierte "/ruta" en "C:/Program Files/Git/ruta": se deshace y se admite también "ruta" sin barra.
const paths = args
  .filter((a, i) => !a.startsWith('--') && !(args[i - 1] ?? '').match(/^--(theme|width|height|out|wait|base|selector)$/))
  .map((p) => p.replace(/^[A-Za-z]:\/.*?\/Git(?=\/|$)/, '').replace(/^(?!\/)/, '/'));
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const flag = (name) => args.includes(`--${name}`);
const base = opt('base', 'http://localhost:4321');
const themeArg = opt('theme', 'light');
const themes = themeArg === 'both' ? ['light', 'dark'] : [themeArg];
const width = Number(opt('width', 1440));
const height = Number(opt('height', 900));
const outDir = opt('out', '.reports/shots');
const wait = Number(opt('wait', 1200));
const selector = opt('selector', null);
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const report = [];
for (const path of paths.length ? paths : ['/']) {
  for (const theme of themes) {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: theme });
    // Conserva la versión que se abre para QA aunque otros autores guarden contenido.
    // Solo filtra invalidaciones HMR del socket raíz de Vite en este contexto:
    // mantiene conexión, errores y el resto de sockets de la aplicación.
    let hmrUpdatesIgnored = 0;
    await ctx.routeWebSocket((url) => url.host === new URL(base).host && url.pathname === '/', (socket) => {
      const server = socket.connectToServer();
      server.onMessage((message) => {
        let type;
        try { type = JSON.parse(String(message)).type; } catch {}
        if (['update', 'full-reload', 'prune'].includes(type)) {
          hmrUpdatesIgnored++;
          return;
        }
        socket.send(message);
      });
    });
    await ctx.addInitScript((t) => {
      try {
        localStorage.setItem('atlas-theme', t);
      } catch {}
    }, theme);
    const page = await ctx.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    const failed = [];
    page.on('console', (m) => {
      // Playwright inyecta caret-color en los inputs durante la hidratación: falso aviso de React
      if (/caret-color|THREE.Clock|GL Driver Message/.test(m.text())) return;
      if (m.type() === 'error' || m.type() === 'warning') consoleErrors.push(`${m.type()}: ${m.text()}`.slice(0, 400));
    });
    page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 400)));
    page.on('requestfailed', (r) => failed.push(`${r.url()} ${r.failure()?.errorText ?? ''}`));
    page.on('response', (r) => {
      if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
    });
    const url = base + path;
    // con varias lecciones editándose a la vez, una recarga en caliente (HMR) puede abortar la navegación o destruir el
    // contexto de la página a mitad de la comprobación: se reintenta la carga y, después, la comprobación completa
    let status = 0;
    const load = async () => {
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const resp = await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
          status = resp?.status() ?? 0;
          // recorre la página para que se hidraten las islas client:visible y vuelve arriba
          await page.evaluate(async () => {
            const step = Math.max(300, window.innerHeight * 0.8);
            for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
              window.scrollTo(0, y);
              await new Promise((r) => setTimeout(r, 120));
            }
            window.scrollTo(0, 0);
          });
          await page.waitForTimeout(wait);
          return;
        } catch (e) {
          if (attempt === 3) pageErrors.push(`navegación: ${e.message}`);
          else {
            consoleErrors.length = 0;
            pageErrors.length = 0;
            await page.waitForTimeout(2500);
          }
        }
      }
    };
    await load();

    let cellErrors = [];
    if (flag('run-cells')) {
      const buttons = await page.$$('[data-runtime="pyodide"] button[title^="Ejecutar"]');
      for (const b of buttons) {
        await b.scrollIntoViewIfNeeded();
        await b.click();
        await page.waitForFunction(() => !document.querySelector('[data-running]'), null, { timeout: 180000 }).catch(() => undefined);
      }
      cellErrors = await page.$$eval('[data-runtime] [role="alert"]', (els) => els.map((e) => e.textContent?.slice(0, 300)));
    }

    // con --selector el nombre incluye el selector: capturas de figuras distintas no se pisan
    const selTag = selector ? `-sel-${selector.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}` : '';
    const slug = (path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home') + selTag;
    const file = join(outDir, `${slug}-${theme}-${width}.png`);
    let checks = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        checks = await page.evaluate(() => {
          // el aviso de compilación de Vite puede venir de otra lección que se edita a la vez: se anota y se oculta
          const overlay = document.querySelector('vite-error-overlay');
          const viteOverlay = overlay ? (overlay.shadowRoot?.querySelector('.message')?.textContent ?? 'error de compilación').slice(0, 300) : null;
          return {
            katexErrors: [...document.querySelectorAll('.katex-error')].map((e) => e.getAttribute('title') ?? e.textContent).slice(0, 20),
            brokenRefs: [...document.querySelectorAll('.ref.broken')].map((e) => e.getAttribute('title')).slice(0, 20),
            overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
            title: document.title,
            viteOverlay,
          };
        });
        await page.addStyleTag({ content: 'vite-error-overlay { display: none !important; }' });
        if (selector) {
          const el = await page.$(selector);
          if (el) {
            // oculta la cabecera fija y el botón flotante del índice para que no tapen la figura
            await page.addStyleTag({ content: '.site-header, .mobile-toggle, .reading-progress { visibility: hidden !important; }' });
            // una figura más alta que la ventana se captura mal (algunos widgets se remiden durante la captura):
            // se agranda la ventana para que quepa entera
            const box = await el.boundingBox();
            if (box && box.height > height - 40) {
              await page.setViewportSize({ width, height: Math.ceil(box.height) + 120 });
              await page.waitForTimeout(400);
            }
            await el.scrollIntoViewIfNeeded();
            // espera a que las escenas WebGL se repinten tras el desplazamiento (si no, salen en blanco)
            await page.waitForTimeout(Math.max(1200, Math.min(wait, 3000)));
            await el.screenshot({ path: file, timeout: 120000 });
          } else pageErrors.push(`no existe el selector ${selector}`);
        } else {
          // las lecciones largas (más de 40 000 px) tardan en capturarse a página completa
          await page.screenshot({ path: file, fullPage: flag('full'), timeout: 120000 });
        }
        break;
      } catch (e) {
        const transient = /Execution context was destroyed|navigation|Target closed|detached/i.test(e.message);
        if (!transient || attempt === 3) {
          pageErrors.push(`captura: ${e.message.slice(0, 300)}`);
          checks ??= { katexErrors: [], brokenRefs: [], overflowX: false, title: '', viteOverlay: null };
          break;
        }
        consoleErrors.length = 0;
        pageErrors.length = 0;
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(2500);
        await load();
      }
    }
    report.push({ url, theme, status, file, ...checks, consoleErrors, pageErrors, failedRequests: failed, cellErrors, hmrUpdatesIgnored });
    await ctx.close();
  }
}
await browser.close();
if (flag('summary')) {
  for (const r of report) {
    const problems = [
      ...r.katexErrors.map((k) => `KaTeX: ${k}`),
      ...r.brokenRefs,
      ...r.consoleErrors,
      ...r.pageErrors,
      ...r.failedRequests.map((f) => `petición: ${f}`),
      ...(r.overflowX ? ['desbordamiento horizontal'] : []),
      ...(r.viteOverlay ? [`aviso de compilación de Vite (puede ser de otra lección): ${r.viteOverlay}`] : []),
      ...r.cellErrors.map((c) => `celda: ${c}`),
    ];
    console.log(`${r.status} ${r.theme} ${r.file} ${problems.length ? `\n  - ${problems.join('\n  - ')}` : 'OK'}`);
  }
} else console.log(JSON.stringify(report, null, 2));
