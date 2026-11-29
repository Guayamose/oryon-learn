import { expect, test } from '@playwright/test';

for (const locale of ['es', 'en'] as const) {
  test(`a newly selected study route survives the language switch from ${locale}`, async ({ page }) => {
    const prefix = locale === 'en' ? '/en' : '';
    const otherPrefix = locale === 'en' ? '' : '/en';
    const query = '?review=study-route';
    await page.goto(`${prefix}/grafo/${query}`);
    await expect(page.getByRole('button', { name: /^(Module|Módulo) 00:/ })).toBeVisible();
    await page.getByRole('tab', { name: locale === 'en' ? 'Route to a goal' : 'Ruta hacia un objetivo', exact: true }).click();
    await page.getByRole('textbox', { name: locale === 'en' ? 'Goal' : 'Objetivo', exact: true }).fill('SVD');
    await page.locator('main ul button').filter({ hasText: 'SVD' }).first().click();
    await expect(page).toHaveURL(/#ruta=/);
    const selected = new URL(page.url()).hash;
    await expect(page.getByRole('checkbox')).toBeVisible();

    const language = page.getByRole('link', { name: locale === 'en' ? 'Español' : 'English', exact: true });
    if (locale === 'en') {
      await language.focus();
      await page.keyboard.press('Enter');
    } else {
      await language.click();
    }
    await expect(page).toHaveURL(url => url.pathname === `${otherPrefix}/grafo/` && url.search === query && url.hash === selected);
    await expect(page.getByRole('checkbox')).toBeVisible();
    await expect(page.locator('main h3')).not.toBeEmpty();
    await expect(page.locator('main ol a').first()).toBeVisible();

    await page.getByRole('link', { name: locale === 'en' ? 'English' : 'Español', exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname === `${prefix}/grafo/` && url.search === query && url.hash === selected);
    await expect(page.getByRole('checkbox')).toBeVisible();
  });
}

test('local runtime badges follow the page language', async ({ page }) => {
  for (const [url, label] of [['/laboratorio/', 'GPU local'], ['/en/laboratorio/', 'Local GPU']]) {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-runtime="local"] [data-kind="local"]')).toHaveText([label, label]);
  }
});
