import { test, expect } from '@playwright/test';

// Pruebas del diseño de Oryon Learn: portada, mapa, página de módulo, progreso y navegación.

const PAGES = ['/', '/grafo/', '/progreso/', '/laboratorio/', '/glosario/', '/notacion/', '/m18-transformers/'];

test('el menú nunca desborda la cabecera', async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    const nav = await page.locator('.nav').evaluate((n) => ({ sh: n.scrollHeight, ch: n.clientHeight, sw: n.scrollWidth, cw: n.clientWidth }));
    expect(nav.sh, `alto del menú en ${path}`).toBeLessThanOrEqual(nav.ch);
    expect(nav.sw, `ancho del menú en ${path}`).toBeLessThanOrEqual(nav.cw);
  }
});

test('la web habla como si el temario estuviera completo', async ({ page }) => {
  const lessonUrl = await (async () => {
    await page.goto('/m18-transformers/');
    return page.locator('a[href^="/m18-transformers/"]').first().getAttribute('href');
  })();
  for (const path of ['/', '/grafo/', '/m18-transformers/', lessonUrl!]) {
    await page.goto(path, { waitUntil: 'networkidle' });
    const text = (await page.locator('main').innerText()).toLowerCase();
    expect(text, path).not.toContain('en preparación');
    expect(text, path).not.toContain('disponibles');
  }
});

test('la portada muestra el itinerario en siete etapas', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#itinerario li[id^="etapa-"]')).toHaveCount(7);
  await expect(page.getByRole('heading', { name: /Al terminar, podrás hacer sin ayuda/ })).toBeVisible();
});

test('en el mapa, pulsar un módulo explica el módulo debajo y Esc lo cierra', async ({ page }) => {
  await page.goto('/grafo/', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Módulo 18: Transformers/ }).click();
  const detail = page.getByRole('region', { name: 'Transformers' });
  await expect(detail).toBeVisible();
  await expect(detail.getByText('Dónde encaja')).toBeVisible();
  await expect(detail.getByRole('button', { name: /Secuencias y RNN/ })).toBeVisible();
  // saltar al módulo que necesita desde la propia explicación
  await detail.getByRole('button', { name: /Secuencias y RNN/ }).click();
  await expect(page.getByRole('region', { name: /Redes recurrentes/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('section[aria-labelledby="ficha-titulo"]')).toHaveCount(0);
});

test('el mapa abre la explicación de un módulo desde un enlace directo', async ({ page }) => {
  await page.goto('/grafo/#modulo=m02', { waitUntil: 'networkidle' });
  await expect(page.getByRole('region', { name: 'Álgebra lineal' })).toBeVisible();
});

test('la ruta hacia un objetivo se calcula desde un enlace directo', async ({ page }) => {
  await page.goto('/grafo/#ruta=m18', { waitUntil: 'networkidle' });
  await expect(page.getByText('Objetivo', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Transformers', exact: true })).toBeVisible();
});

test('la página de módulo muestra dónde encaja y enlaza al mapa', async ({ page }) => {
  await page.goto('/m18-transformers/');
  await expect(page.getByRole('heading', { level: 1, name: 'Transformers' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dónde encaja' })).toBeVisible();
  await expect(page.locator('a[href="/m17-rnn-secuencias/"], a[href^="/m17-"]').first()).toBeVisible();
  await expect(page.getByRole('link', { name: /Ver en el mapa/ })).toHaveAttribute('href', '/grafo/#modulo=m18');
  await expect(page.locator('ol a[href^="/m18-transformers/"]')).toHaveCount(22);
});

test('el progreso se agrupa por etapas, como el itinerario', async ({ page }) => {
  await page.goto('/progreso/', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'Por etapa y módulo' })).toBeVisible();
  await expect(page.getByText('Fundamentos', { exact: true })).toBeVisible();
});
