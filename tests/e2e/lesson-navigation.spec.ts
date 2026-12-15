import { expect, test } from '@playwright/test';

const lesson = '/m02-algebra-lineal/16-normas-matriciales-condicionamiento/';

for (const language of [
  { prefix: '', lessonTab: 'Esta lección', moduleTab: 'Módulo' },
  { prefix: '/en', lessonTab: 'This lesson', moduleTab: 'Module' },
]) {
  test(`el índice conserva la columna y el punto de lectura (${language.prefix || 'es'})`, async ({ page, isMobile }) => {
    await page.setViewportSize(isMobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`${language.prefix}${lesson}`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => document.fonts.ready);

    const toggle = page.locator('.sidebar-toggle');
    const sidebar = page.locator('#lesson-sidebar');
    const article = page.locator('.article');
    const prose = page.locator('.lesson-prose');
    const heading = prose.locator('h2').first();

    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await heading.scrollIntoViewIfNeeded();
    await expect(toggle).toBeInViewport();
    const before = await heading.evaluate((el) => el.getBoundingClientRect().top);
    const height = await article.evaluate((el) => el.getBoundingClientRect().height);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(sidebar).toBeVisible();

    if (isMobile) {
      // Ocultar el artículo con display:none falsearía el progreso de lectura.
      await expect(article).toHaveAttribute('inert', '');
      expect(await article.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(height * 0.98);
      await page.keyboard.press('Escape');
      await expect(sidebar).toBeHidden();
      await expect(toggle).toBeFocused();
      expect(Math.abs(await heading.evaluate((el) => el.getBoundingClientRect().top) - before)).toBeLessThan(4);
      await toggle.click();
    } else {
      const right = await sidebar.evaluate((el) => el.getBoundingClientRect().right);
      for (const element of [article, prose.locator('figure.interactive').first()]) {
        expect(await element.evaluate((el) => el.getBoundingClientRect().left)).toBeGreaterThanOrEqual(right);
      }
    }

    await page.getByRole('tab', { name: language.moduleTab, exact: true }).click();
    await expect(sidebar.locator('.lessons .current')).toBeInViewport();
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByRole('tab', { name: language.lessonTab, exact: true })).toBeFocused();

    await sidebar.locator('.toc a[data-toc-link]').first().click();
    await expect(heading).toBeFocused();
    const barBottom = await page.locator('.lesson-bar').evaluate((bar) => bar.getBoundingClientRect().bottom);
    await expect(heading).toBeInViewport();
    await expect.poll(() => heading.evaluate((el, bottom) => {
      const gap = el.getBoundingClientRect().top - bottom;
      return gap >= 0 && gap <= 40;
    }, barBottom)).toBe(true);

    if (isMobile) {
      await expect(sidebar).toBeHidden();
      await expect(article).not.toHaveAttribute('inert', '');
    } else {
      await expect(sidebar).toBeVisible();
      await sidebar.locator('.sidebar-close').click();
    }
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const offset = await prose.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return Math.abs(rect.left - (document.documentElement.clientWidth - rect.right));
    });
    expect(offset).toBeLessThan(2);
  });
}
