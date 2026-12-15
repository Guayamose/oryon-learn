import { expect, test } from '@playwright/test';

test('los tests mezclados conservan sus respuestas y explicaciones', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });

  await page.goto('/m00-herramientas/01-entornos-reproducibles/', { waitUntil: 'domcontentloaded' });
  const single = page.locator('#ejercicio-driver-insuficiente');
  await single.scrollIntoViewIfNeeded();
  const radios = single.getByRole('radio');
  await expect(radios).toHaveCount(4);
  const firstOrder = await radios.allTextContents();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await single.scrollIntoViewIfNeeded();
  await expect(radios).toHaveCount(4);
  expect(await radios.allTextContents()).toEqual(firstOrder);

  // El HTML ya muestra las opciones antes de que client:visible conecte los botones.
  await expect(page.locator('astro-island[ssr]').filter({ has: single })).toHaveCount(0);
  const wrong = radios.filter({ hasText: 'Instalo el CUDA Toolkit 13.0' });
  await wrong.click();
  await single.getByRole('button', { name: 'Comprobar', exact: true }).click();
  await expect(wrong).toHaveAttribute('data-result', 'wrong');
  await expect(wrong).toContainText('El Toolkit no cambia el driver');
  await single.getByRole('button', { name: 'Intentar de nuevo' }).click();
  const correct = radios.filter({ hasText: 'Actualizo el driver de NVIDIA' });
  await correct.click();
  await single.getByRole('button', { name: 'Comprobar', exact: true }).click();
  await expect(correct).toHaveAttribute('data-result', 'correct');
  await expect(correct).toContainText('Correcto: el runtime de la wheel');

  const multi = page.locator('#ejercicio-ficheros-repositorio');
  await multi.scrollIntoViewIfNeeded();
  await expect(page.locator('astro-island[ssr]').filter({ has: multi })).toHaveCount(0);
  const checkboxes = multi.getByRole('checkbox');
  for (const text of ['pyproject.toml', 'uv.lock', '.python-version']) {
    await checkboxes.filter({ hasText: text }).click();
  }
  await multi.getByRole('button', { name: 'Comprobar', exact: true }).click();
  await expect(multi.getByRole('status')).toContainText('¡Correcto!');
  await expect(checkboxes.filter({ hasText: '.venv/' })).not.toHaveAttribute('data-result', 'correct');

  const reviewed = page.locator('#ejercicio-lockfile-bits');
  await reviewed.scrollIntoViewIfNeeded();
  await expect(reviewed.getByRole('radio').first()).toContainText('La semilla no se aplica cuando se usa uv run.');
  expect(errors).toEqual([]);
});
