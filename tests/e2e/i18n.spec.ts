import { expect, test } from '@playwright/test';

const lessonPath = '/m13-teoria-aprendizaje/01-riesgo-erm-generalizacion/';

test('language switch keeps the lesson and loads its English body', async ({ page }) => {
  await page.goto(lessonPath);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await page.getByRole('link', { name: 'English', exact: true }).click();
  await expect(page).toHaveURL(new RegExp('/en' + lessonPath + '$'));
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('article[data-lesson="m13-l01"] h1')).toHaveText(
    'The learning problem: risk, excess risk and ERM',
  );
  await expect(page.locator('[data-lesson-body] .lesson-prose h2').first()).toBeVisible();
  await expect(page.locator('.katex-error')).toHaveCount(0);
  await page.getByRole('link', { name: 'Español', exact: true }).click();
  await expect(page).not.toHaveURL(/\/en\//);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
});

test('interactive controls and nested labels use the page language in the initial HTML', async ({ request }) => {
  const route = '/m04-probabilidad/01-espacios-de-probabilidad/';
  for (const [path, control, outcome] of [
    [route, 'Pintar sobre', 'resultado (1, 1), suma 2'],
    [`/en${route}`, 'Paint on', 'outcome (1, 1), sum 2'],
  ]) {
    const response = await request.get(path);
    expect(response.ok()).toBeTruthy();
    const html = await response.text();
    expect(html).toContain(`aria-label="${control}"`);
    expect(html).toContain(`aria-label="${outcome}`);
  }
});

test('Spanish progress opens the same lesson in English', async ({ page }) => {
  await page.addInitScript((url) => {
    if (localStorage.getItem('atlas-progress')) return;
    const at = '2026-01-01T12:00:00.000Z';
    localStorage.setItem('atlas-progress', JSON.stringify({
      version: 1,
      state: {
        lessons: { 'm13-l01': { completedAt: at } },
        exercises: {},
        diagnostics: {},
        last: { lessonId: 'm13-l01', url, title: 'Riesgo y generalización', at },
      },
    }));
  }, lessonPath);
  await page.goto('/progreso/');
  await expect(page.getByRole('main').locator('a[href="' + lessonPath + '"]').first()).toBeVisible();
  await page.getByRole('link', { name: 'English', exact: true }).click();
  const last = page.getByRole('main').locator('a[href="/en' + lessonPath + '"]').first();
  await expect(last).toBeVisible();
  await expect(last).toHaveText('The learning problem: risk, excess risk and ERM');
});

test('the English search links to English lessons and concepts', async ({ page }) => {
  await page.goto('/en/');
  await page.getByRole('button', { name: 'Search (Ctrl+K)', exact: true }).click();
  await page.getByRole('dialog').getByRole('combobox').fill('singular value decomposition');
  const result = page.getByRole('option').first();
  await expect(result).toBeVisible();
  await result.click();
  await expect(page).toHaveURL(/\/en\/m\d\d-/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('long formulas and reference titles fit narrow screens', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  // Ignore development reloads while measuring the layout.
  await page.routeWebSocket('**/*', (socket) => socket.close());
  const routes = [
    '/en/m18-transformers/03-mascaras-atencion/',
    '/en/m21-escala/05-triton-fundamentos/',
  ];
  for (const route of routes) {
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('article[data-lesson-body]')).toBeVisible();
    await expect.poll(() => page.evaluate(async () => {
      await document.fonts.ready;
      const { clientWidth, scrollWidth } = document.documentElement;
      return scrollWidth - clientWidth;
    })).toBeLessThanOrEqual(1);
  }
});

test('code cells with CRLF and leading newlines hydrate in both editions', async ({ page }) => {
  await page.routeWebSocket('**/*', (socket) => socket.close());
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const route = '/p09-rl-continuo-mujoco/05-depurar-y-ablacionar-ppo/';
  for (const path of [route, `/en${route}`]) {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    const cells = page.locator('[data-atlas-cell-runtime="pyodide"] astro-island');
    await expect(cells.first()).toBeAttached();
    await expect(cells.filter({ has: page.locator('.cm-editor') }).first()).toBeAttached();
    await expect(page.locator('[data-atlas-cell-runtime="pyodide"] astro-island[ssr]')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});
