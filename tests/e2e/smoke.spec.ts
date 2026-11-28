import { test, expect, type Page } from '@playwright/test';

/** Recoge errores de consola y de página para fallar si aparece alguno. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

const PAGES = ['/', '/grafo/', '/progreso/', '/laboratorio/', '/glosario/', '/notacion/', '/guia/componentes/', '/guia/kit/'];

for (const path of PAGES) {
  test(`la página ${path} carga sin errores`, async ({ page }) => {
    const errors = watchErrors(page);
    const res = await page.goto(path, { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);
    await expect(page.locator('main')).toBeVisible();
    expect(await page.locator('.katex-error').count()).toBe(0);
    expect(errors).toEqual([]);
  });
}

test('la portada enlaza módulos y el módulo enlaza lecciones', async ({ page }) => {
  await page.goto('/');
  const firstModule = page.locator('#itinerario a[href^="/m"]').first();
  await firstModule.click();
  await expect(page.locator('h1')).toBeVisible();
  const firstLesson = page.locator('ol a[href*="/0"]').first();
  await firstLesson.click();
  await expect(page.locator('article[data-lesson]')).toBeVisible();
});

test('el buscador encuentra conceptos', async ({ page, isMobile }) => {
  test.skip(isMobile, 'atajo de teclado de escritorio');
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.keyboard.press('Control+k');
  await page.getByRole('dialog').getByRole('combobox').fill('svd');
  await expect(page.getByRole('option').first()).toBeVisible();
});

test('una celda de Python se ejecuta en el navegador', async ({ page, isMobile }) => {
  test.skip(isMobile, 'una vez basta');
  test.setTimeout(180_000);
  await page.goto('/guia/componentes/', { waitUntil: 'networkidle' });
  const cell = page.locator('[data-runtime="pyodide"]').first();
  await cell.getByRole('button', { name: 'Ejecutar' }).click();
  await expect(cell.getByText('autovalores:')).toBeVisible({ timeout: 150_000 });
});

test('el tema oscuro se aplica y persiste', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' });
  const toggle = page.locator('[data-theme-toggle]');
  await toggle.click(); // sistema -> claro
  await toggle.click(); // claro -> oscuro
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
