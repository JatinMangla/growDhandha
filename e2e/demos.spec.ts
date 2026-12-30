import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * The demos are generated from the portfolio repo, which tests what each one
 * does. These tests cover what can only break here: running under Next, this
 * site's CSS and CSP, and the way to WhatsApp.
 */
const DEMOS = [
  'personal-vault',
  'insurance-voice-assistant',
  'analytics-mcp-server',
  'careerpilot-ai',
  'kundli-predict',
];

const skipWelcome = (page: Page, slug: string) =>
  page.addInitScript((key) => sessionStorage.setItem(key, 'seen'), `demo-welcome:${slug}`);

const menuLinks = (page: Page) => page.locator('#demo-menu nav a');

/** Below tablet width the navigation is a drawer. */
async function openScreen(page: Page, index: number) {
  const menu = page.getByRole('button', { name: /^Menu/ });
  if (await menu.isVisible()) await menu.click();
  await menuLinks(page).nth(index).click();
  await expect(menuLinks(page).nth(index)).toHaveAttribute('aria-current', 'page');
}

for (const slug of DEMOS) {
  test.describe(slug, () => {
    test('welcomes once, leads to WhatsApp and hides the site header', async ({ page }) => {
      await page.goto(`/demo/${slug}`);
      await page.getByRole('button', { name: 'Explore on my own' }).click();

      const enquiry = page.locator('[data-cta="demo"]');
      await expect(enquiry).toBeVisible();
      const href = new URL((await enquiry.getAttribute('href')) ?? '');
      expect(href.origin).toBe('https://wa.me');
      expect(href.searchParams.get('text')).toContain('demo on your website');

      await expect(page.getByRole('navigation', { name: 'Primary' })).toHaveCount(0);
      await expect(page.locator('[data-cta="floating"]')).toHaveCount(0);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    });

    for (const theme of ['light', 'dark'] as const) {
      test(`every screen works, fits and is accessible in ${theme} mode`, async ({ page }) => {
        const problems: string[] = [];
        page.on('console', (message) => {
          if (message.type() === 'error') problems.push(message.text());
        });
        page.on('pageerror', (error) => problems.push(error.message));

        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
        await skipWelcome(page, slug);
        await page.goto(`/demo/${slug}`);
        await page.waitForLoadState('networkidle');

        const count = await menuLinks(page).count();
        expect(count).toBeGreaterThan(3);

        for (let index = 0; index < count; index += 1) {
          await openScreen(page, index);
          const view = await page.locator('[data-view]').getAttribute('data-view');

          const wide = await page.locator('[data-view]').evaluate((element) => {
            const region = element.parentElement as HTMLElement;
            return region.scrollWidth - region.clientWidth;
          });
          expect.soft(wide, `${view} is wider than the screen`).toBeLessThanOrEqual(1);

          const { violations } = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze();
          expect
            .soft(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.target.join(' ')}`), `${view}`)
            .toEqual([]);
        }

        expect(problems).toEqual([]);
      });
    }

    test('Back returns to the previous screen', async ({ page }) => {
      await skipWelcome(page, slug);
      await page.goto(`/demo/${slug}`);
      await page.waitForLoadState('networkidle');
      await openScreen(page, 1);
      await page.goBack();
      await expect(page.locator('#demo-menu nav a').first()).toHaveAttribute('aria-current', 'page');
      await expect(page).toHaveURL(new RegExp(`/demo/${slug}$`));
    });
  });
}

test('the project cards open every demo, and none is in the sitemap', async ({ page, request }) => {
  await page.goto('/');
  for (const slug of DEMOS) {
    await expect(page.locator(`#work a[href="/demo/${slug}"]`)).toBeAttached();
  }
  await expect(page.locator('#work a[href="https://mera.work/interactive-demo/"]')).toBeAttached();

  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).not.toContain('/demo/');
});
