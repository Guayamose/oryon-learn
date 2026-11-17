import { test, expect, type Page } from '@playwright/test';

const first = '/m02-algebra-lineal/06-determinantes/';
const second = '/m09-metodos-numericos/04-lu-y-cholesky/';
const legacyKey = 'atlas-code:slogdet-lu';
const firstKey = 'atlas-code-v2:m02-l06:slogdet-lu';
const secondKey = 'atlas-code-v2:m09-l04:slogdet-lu';

async function editorFor(page: Page, url: string) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const exercise = page.locator('#ejercicio-slogdet-lu');
  const editor = exercise.locator('.cm-content[contenteditable="true"]');
  await expect(async () => {
    await exercise.scrollIntoViewIfNeeded();
    await expect(editor).toBeVisible({ timeout: 4000 });
  }).toPass({ timeout: 25000 });
  return { exercise, editor };
}

async function replaceEditor(page: Page, editor: ReturnType<Page['locator']>, value: string) {
  await editor.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText(value);
  await expect(editor).toContainText(value);
}

test('aísla borradores con el mismo id y permite recuperar el antiguo sin asignarlo automáticamente', async ({ page }) => {
  const legacy = '# borrador anterior sin lección';
  const firstDraft = '# borrador exclusivo de m02';
  const secondDraft = '# borrador exclusivo de m09';
  await page.goto('/');
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: legacyKey, value: legacy });

  let { exercise, editor } = await editorFor(page, first);
  await expect(editor).not.toContainText(legacy);
  await exercise.getByText('Ver borrador guardado anteriormente').click();
  await expect(exercise.getByText(legacy, { exact: true })).toBeVisible();
  await exercise.getByRole('button', { name: 'Recuperar en este ejercicio' }).click();
  await expect(editor).toContainText(legacy);
  await replaceEditor(page, editor, firstDraft);
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), firstKey)).toBe(firstDraft);

  ({ exercise, editor } = await editorFor(page, second));
  await expect(editor).not.toContainText(firstDraft);
  await expect(editor).not.toContainText(legacy);
  await exercise.getByText('Ver borrador guardado anteriormente').click();
  await exercise.getByRole('button', { name: 'Recuperar en este ejercicio' }).click();
  await expect(editor).toContainText(legacy);
  await replaceEditor(page, editor, secondDraft);
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), secondKey)).toBe(secondDraft);

  ({ exercise, editor } = await editorFor(page, first));
  await expect(editor).toContainText(firstDraft);
  await exercise.getByText('Ver borrador guardado anteriormente').click();
  await expect(exercise.getByRole('button', { name: 'Recuperar en este ejercicio' })).toBeDisabled();
  expect(await page.evaluate((key) => localStorage.getItem(key), legacyKey)).toBe(legacy);
  expect(await page.evaluate((key) => localStorage.getItem(key), secondKey)).toBe(secondDraft);
});

test('la recuperación no sobrescribe un borrador que se guardó después de abrir el ejercicio', async ({ page }) => {
  const legacy = '# borrador anterior';
  const laterDraft = '# guardado desde otra pestaña';
  await page.goto('/');
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: legacyKey, value: legacy });
  const { exercise, editor } = await editorFor(page, first);
  await exercise.getByText('Ver borrador guardado anteriormente').click();
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: firstKey, value: laterDraft });
  await exercise.getByRole('button', { name: 'Recuperar en este ejercicio' }).click();
  await expect(exercise.getByText('Este ejercicio ya tiene un borrador guardado. Recarga la página para verlo.')).toBeVisible();
  await expect(editor).not.toContainText(legacy);
  expect(await page.evaluate((key) => localStorage.getItem(key), firstKey)).toBe(laterDraft);
  expect(await page.evaluate((key) => localStorage.getItem(key), legacyKey)).toBe(legacy);
});

test('dos pestañas conservan sus borradores si editan el mismo ejercicio', async ({ page, context }) => {
  const other = await context.newPage();
  const firstEditor = await editorFor(page, first);
  const otherEditor = await editorFor(other, first);
  await replaceEditor(page, firstEditor.editor, '# versión de la primera pestaña');
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), firstKey)).toBe('# versión de la primera pestaña');
  await replaceEditor(other, otherEditor.editor, '# versión de la segunda pestaña');
  expect(await page.evaluate((key) => localStorage.getItem(key), firstKey)).toBe('# versión de la primera pestaña');
  await expect(otherEditor.exercise.getByText('Otra pestaña ha cambiado este ejercicio. Tu texto se ha guardado como copia de seguridad.')).toBeVisible();
  await other.reload({ waitUntil: 'domcontentloaded' });
  const restored = await editorFor(other, first);
  await restored.exercise.getByText('Ver copias de seguridad').click();
  await expect(restored.exercise.getByText('# versión de la segunda pestaña', { exact: true })).toBeVisible();
  await other.close();
});

test('conserva una copia preventiva si el navegador no ofrece Web Locks', async ({ page, context }) => {
  await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'locks', { value: undefined, configurable: true }));
  const { editor } = await editorFor(page, first);
  await replaceEditor(page, editor, '# trabajo guardado sin bloqueos');
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), firstKey)).toBe('# trabajo guardado sin bloqueos');
  const restored = await editorFor(page, first);
  await restored.exercise.getByText('Ver copias de seguridad').click();
  await expect(restored.exercise.locator('details pre').filter({ hasText: '# trabajo guardado sin bloqueos' })).toBeVisible();
});

test('dos escrituras simultáneas mantienen ambos textos con Web Locks', async ({ page, context }) => {
  const other = await context.newPage();
  const firstEditor = await editorFor(page, first);
  const otherEditor = await editorFor(other, first);
  const one = '# versión concurrente uno';
  const two = '# versión concurrente dos';
  await Promise.all([replaceEditor(page, firstEditor.editor, one), replaceEditor(other, otherEditor.editor, two)]);
  await expect.poll(() => page.evaluate((key) => Object.keys(localStorage).filter((k) => k === key || k.startsWith(`${key}:conflicto:`)).map((k) => localStorage.getItem(k)), firstKey)).toEqual(expect.arrayContaining([one, two]));
  await other.close();
});

test('si falla la copia por cuota, avisa sin decir que se guardó', async ({ page, context }) => {
  await context.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.includes(':conflicto:')) throw new DOMException('Sin espacio', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  const other = await context.newPage();
  const firstEditor = await editorFor(page, first);
  const otherEditor = await editorFor(other, first);
  await replaceEditor(page, firstEditor.editor, '# borrador protegido');
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), firstKey)).toBe('# borrador protegido');
  await replaceEditor(other, otherEditor.editor, '# borrador sin guardar');
  await expect(otherEditor.exercise.getByText('No se ha podido guardar el borrador. Copia el texto antes de cerrar la página.')).toBeVisible();
  await expect(otherEditor.exercise.getByText('Otra pestaña ha cambiado este ejercicio. Tu texto se ha guardado como copia de seguridad.')).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), firstKey)).toBe('# borrador protegido');
  await other.close();
});

test('sin Web Locks cada pestaña guarda su propia copia', async ({ page, context }) => {
  await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'locks', { value: undefined, configurable: true }));
  const other = await context.newPage();
  const firstEditor = await editorFor(page, first);
  const otherEditor = await editorFor(other, first);
  await replaceEditor(page, firstEditor.editor, '# copia de la primera');
  await replaceEditor(other, otherEditor.editor, '# copia de la segunda');
  const copies = await page.evaluate((key) => Object.keys(localStorage).filter((k) => k.startsWith(`${key}:conflicto:`)).map((k) => ({ key: k, value: localStorage.getItem(k) })), firstKey);
  expect(copies).toHaveLength(2);
  expect(new Set(copies.map((copy) => copy.key)).size).toBe(2);
  expect(copies.map((copy) => copy.value)).toEqual(expect.arrayContaining(['# copia de la primera', '# copia de la segunda']));
  await other.close();
});

test('si el navegador bloquea el almacenamiento, advierte que el borrador no se guardó', async ({ page, context }) => {
  await context.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('Acceso denegado', 'SecurityError'); }, configurable: true }));
  const { exercise, editor } = await editorFor(page, first);
  await replaceEditor(page, editor, '# contenido sin guardar');
  await expect(exercise.getByText('No se ha podido guardar el borrador. Copia el texto antes de cerrar la página.')).toBeVisible();
  await expect(exercise.getByText('Otra pestaña ha cambiado este ejercicio. Tu texto se ha guardado como copia de seguridad.')).toHaveCount(0);
});

test('conserva el texto si una pestaña anterior escribe sin usar Web Locks', async ({ page, context }) => {
  const other = await context.newPage();
  const { exercise, editor } = await editorFor(page, first);
  await other.goto('/');
  await replaceEditor(page, editor, '# texto en la pestaña actual');
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), firstKey)).toBe('# texto en la pestaña actual');
  await other.evaluate((key) => localStorage.setItem(key, '# escritura de una pestaña antigua'), firstKey);
  await expect(exercise.getByText('Otra pestaña ha cambiado este ejercicio. Tu texto se ha guardado como copia de seguridad.')).toBeVisible();
  await expect.poll(() => page.evaluate((key) => Object.keys(localStorage).filter((k) => k.startsWith(`${key}:conflicto:`)).map((k) => localStorage.getItem(k)), firstKey)).toEqual(expect.arrayContaining(['# texto en la pestaña actual']));
  await other.close();
});
