import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Every public HTML page. Keep in step with src/app when a page is added. */
const PAGES = [
  '/',
  '/hi',
  '/services',
  '/services/business-website',
  '/services/inventory-billing',
  '/pricing',
  '/blog',
  '/blog/billing-software-vs-excel',
  '/about',
  '/partners',
  '/privacy',
];

/** Every indexable page, for the on-page SEO checks (cheap, so all of them). */
const INDEXABLE = [
  ...PAGES,
  '/services/mobile-app',
  '/services/crm',
  '/services/custom-software',
  '/services/ai-features',
  '/blog/what-is-a-crm-for-small-business',
  '/blog/what-a-business-website-costs-in-india',
  '/blog/website-or-mobile-app-which-first',
  '/blog/get-your-business-on-google-free',
  '/blog/questions-to-ask-a-web-developer',
];

const isMobile = (name: string) => name === 'mobile';

/** Where a section's top lands after an anchor jump: `scroll-margin-top: 6rem`. */
async function sectionTop(page: Page, id: string): Promise<number> {
  return page.locator(`#${id}`).evaluate((element) => element.getBoundingClientRect().top);
}

test.describe('every page', () => {
  for (const path of PAGES) {
    test(`${path} loads with no CSP violations or script errors`, async ({ page }) => {
      const problems: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(message.text());
      });
      page.on('pageerror', (error) => problems.push(error.message));

      // Listen for the violation event itself, not only its console line: a
      // blocked `connect-src` beacon sent with `keepalive` can fail quietly,
      // which is how Umami went a week without delivering a single event.
      // The policy's own Umami hosts are asserted in
      // src/lib/__tests__/security-headers.test.ts, since the tracker is not
      // rendered here (no NEXT_PUBLIC_UMAMI_WEBSITE_ID in CI).
      await page.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (event) => {
          const detail = `CSP blocked ${event.blockedURI} (${event.effectiveDirective})`;
          (window as unknown as { __cspViolations?: string[] }).__cspViolations ??= [];
          (window as unknown as { __cspViolations: string[] }).__cspViolations.push(detail);
        });
      });

      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await page.waitForLoadState('networkidle');

      const violations = await page.evaluate(
        () => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? [],
      );
      expect(violations).toEqual([]);
      expect(problems).toEqual([]);
    });

    for (const theme of ['light', 'dark'] as const) {
      test(`${path} has no WCAG A/AA violations in ${theme} mode`, async ({ page }) => {
        // Resting state: reduced motion resolves every reveal, so axe measures
        // what a reader sees rather than an element caught mid-fade.
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
        await page.goto(path);

        // Lay out the deferred sections first. While they hold 900px placeholders, axe can
        // place a button from one section behind text in another and report its colour.
        await page.evaluate(async () => {
          document.documentElement.classList.add('anchors-released');
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        });

        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze();
        const summary = results.violations.map(
          (violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`,
        );
        expect(summary).toEqual([]);
      });
    }
  }
});

test.describe('on-page SEO', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Server-rendered head; one device is enough.');
  });

  test('every page has a fitting title, a description, one h1, a self canonical, and is indexable', async ({ page }) => {
    // Walks every page in one test: about 7s alone, but close to the 30s limit on a busy machine.
    test.slow();
    const titles = new Map<string, string>();
    for (const path of INDEXABLE) {
      await page.goto(path);
      const title = await page.title();
      const description = (await page.locator('meta[name="description"]').getAttribute('content')) ?? '';
      const canonical = (await page.locator('link[rel="canonical"]').getAttribute('href')) ?? '';
      const robots = (await page.locator('meta[name="robots"]').getAttribute('content')) ?? '';

      // Past ~65 characters Google cuts the title off, and click-through suffers.
      expect.soft(title.length, `${path} title: "${title}"`).toBeLessThanOrEqual(65);
      expect.soft(description.length, `${path} description`).toBeGreaterThanOrEqual(70);
      expect.soft(description.length, `${path} description`).toBeLessThanOrEqual(160);
      expect.soft(await page.locator('h1').count(), `${path} h1 count`).toBe(1);
      expect.soft(new URL(canonical).pathname, `${path} canonical`).toBe(path);
      expect.soft(robots, `${path} robots`).not.toContain('noindex');

      expect.soft(titles.get(title), `${path} duplicates the title of ${titles.get(title)}`).toBeUndefined();
      titles.set(title, path);
    }
  });

  test('our own <head> has nothing stray in it, so the Netlify sweep is a no-op', async ({ page }) => {
    // ThemeScript removes comment nodes and whitespace-only text nodes from
    // <head> before hydration, because Netlify Edge injects a comment there
    // and React 19 then fails to hydrate the document (#418 on every page —
    // see src/components/layout/__tests__/ThemeScript.test.ts).
    //
    // That sweep is only safe because our own output contains none of what it
    // deletes. This asserts that premise against the real served HTML: if a
    // future change starts emitting a comment in <head> that matters, this
    // fails rather than the sweep silently eating it in production.
    for (const path of ['/', '/pricing', '/about']) {
      const response = await page.goto(path);
      const html = (await response?.text()) ?? '';
      const head = /<head[^>]*>([\s\S]*?)<\/head>/.exec(html)?.[1] ?? '';
      expect.soft(head, `${path} served <head>`).not.toBe('');
      expect.soft(head.match(/<!--[\s\S]*?-->/g), `${path} comments in <head>`).toBeNull();

      // And the markdown alternates must survive the sweep, since they are how
      // an agent discovers the whole site as markdown.
      for (const href of ['/llms.txt', '/llms-full.txt']) {
        const inHead = await page.evaluate(
          (h) => !!document.head.querySelector(`link[rel="alternate"][href="${h}"]`),
          href,
        );
        expect.soft(inHead, `${path} should expose ${href} in <head>`).toBe(true);
      }
    }
  });

  test('money pages are one click from the homepage and from every page header', async ({ page }) => {
    await page.goto('/');
    for (const href of ['/services', '/pricing', '/blog']) {
      await expect(page.locator(`header a[href="${href}"]`).first()).toBeAttached();
    }
    for (const id of ['business-website', 'mobile-app', 'crm', 'inventory-billing', 'custom-software', 'ai-features']) {
      await expect(page.locator(`main a[href="/services/${id}"]`).first()).toBeAttached();
    }
  });

  test('sitemap lists every indexable page', async ({ request }) => {
    const xml = await (await request.get('/sitemap.xml')).text();
    const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1] ?? '').pathname);
    for (const path of INDEXABLE) expect(paths, path).toContain(path);
  });
});

test.describe('navigation', () => {
  test('a section link from another page lands on that section', async ({ page }, testInfo) => {
    await page.goto('/blog');

    if (isMobile(testInfo.project.name)) {
      await page.getByRole('button', { name: 'Open menu' }).click();
      await page.getByRole('navigation', { name: 'Mobile' }).getByRole('link', { name: /Work/ }).click();
    } else {
      await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Work' }).click();
    }

    await expect(page).toHaveURL(/\/#work$/);
    await expect.poll(() => sectionTop(page, 'work')).toBeGreaterThanOrEqual(0);
    await expect.poll(() => sectionTop(page, 'work')).toBeLessThan(160);
  });

  test('a section link on the homepage scrolls in place, deep into deferred content', async ({ page }, testInfo) => {
    test.skip(isMobile(testInfo.project.name), 'The desktop nav is hidden on phones; covered by the menu test.');
    await page.goto('/');
    await page.evaluate(() => ((window as unknown as { marker: boolean }).marker = true));

    await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'FAQ' }).click();

    await expect(page).toHaveURL(/\/#faq$/);
    await expect.poll(() => sectionTop(page, 'faq')).toBeLessThan(160);
    await expect.poll(() => sectionTop(page, 'faq')).toBeGreaterThanOrEqual(0);
    // Still the same document: no reload happened.
    expect(await page.evaluate(() => (window as unknown as { marker?: boolean }).marker)).toBe(true);
  });
});

test.describe('mobile menu', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(!isMobile(testInfo.project.name), 'The menu only exists below the lg breakpoint.');
  });

  test('moves focus in, keeps it in, and returns it on Escape', async ({ page }) => {
    await page.goto('/');
    const toggle = page.getByRole('button', { name: 'Open menu' });
    await toggle.click();

    const menu = page.getByRole('navigation', { name: 'Mobile' });
    await expect(menu.getByRole('link').first()).toBeFocused();

    // Shift+Tab from the first link goes to the toggle, and Shift+Tab again
    // wraps to the last item in the panel rather than escaping behind it.
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByRole('button', { name: 'Close menu' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(menu.getByRole('link').last()).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeFocused();
  });
});

test.describe('contact', () => {
  test('the form hands a complete enquiry to WhatsApp', async ({ page }) => {
    await page.addInitScript(() => {
      window.open = ((url?: string | URL) => {
        (window as unknown as { opened: string }).opened = String(url);
        return null;
      }) as typeof window.open;
    });
    await page.goto('/#contact');

    await page.getByLabel('Your name').fill('Ramesh Kumar');
    await page.getByLabel('What kind of business?').selectOption('Shop / Retail store');
    await page.getByLabel('What do you need?').fill('A website and a billing system for my shop.');
    await page.getByRole('button', { name: 'Send on WhatsApp' }).click();

    await expect(page.getByRole('status')).toContainText('Thanks, Ramesh');
    const opened = await page.evaluate(() => (window as unknown as { opened: string }).opened);
    expect(opened.startsWith('https://wa.me/')).toBe(true);
    const text = new URL(opened).searchParams.get('text') ?? '';
    expect(text).toContain('Name: Ramesh Kumar');
    expect(text).toContain('A website and a billing system for my shop.');
    expect(text).not.toContain('Call me on');
  });

  test('an empty submit explains what is missing and focuses the first field', async ({ page }) => {
    await page.goto('/#contact');
    await page.getByRole('button', { name: 'Send on WhatsApp' }).click();
    await expect(page.getByText('Please tell me your name.')).toBeVisible();
    await expect(page.getByLabel('Your name')).toBeFocused();
  });

  test('the floating WhatsApp button is unreachable until it is visible', async ({ page }) => {
    await page.goto('/');
    const floating = page.locator('[data-cta="floating"]');
    expect(await floating.evaluate((element) => (element as HTMLElement).inert)).toBe(true);

    await page.mouse.wheel(0, 1200);
    await expect.poll(() => floating.evaluate((element) => (element as HTMLElement).inert)).toBe(false);
  });
});

test.describe('Hindi page', () => {
  test('is marked as Hindi and starts the WhatsApp chat in Hindi', async ({ page }) => {
    await page.goto('/hi');
    await expect(page.locator('[lang="hi-IN"]').first()).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('वेबसाइट या ऐप');

    const href = await page.locator('[data-cta="hi-hero"]').getAttribute('href');
    const text = new URL(href ?? '').searchParams.get('text') ?? '';
    expect(text.startsWith('नमस्ते जतिन जी')).toBe(true);
  });

  test('quotes exactly the prices the English site does', async ({ page }) => {
    await page.goto('/pricing');
    const english = await page.locator('article').evaluateAll((cards) =>
      cards.map((card) => card.textContent?.match(/₹[\d,]+/)?.[0]),
    );
    await page.goto('/hi');
    const hindi = await page.locator('#hi-pricing article').evaluateAll((cards) =>
      cards.map((card) => card.textContent?.match(/₹[\d,]+/)?.[0]),
    );
    expect(hindi).toEqual(english.slice(0, hindi.length));
    expect(hindi.length).toBe(3);
  });

  test('both language versions point at each other with hreflang', async ({ page }) => {
    for (const path of ['/', '/hi']) {
      await page.goto(path);
      // Compare resolved paths: Next writes the root as the bare origin.
      const pathOf = async (lang: string) =>
        new URL(
          (await page.locator(`link[rel="alternate"][hreflang="${lang}"]`).getAttribute('href')) ?? '',
        ).pathname;
      expect(await pathOf('hi-IN')).toBe('/hi');
      expect(await pathOf('en-IN')).toBe('/');
    }
  });
});

test.describe('markdown for agents', () => {
  test('each .md URL serves its own page, and unknown ones 404', async ({ request }) => {
    const pricing = await request.get('/pricing.md');
    expect(pricing.headers()['content-type']).toContain('text/markdown');
    expect((await pricing.text()).startsWith('# Website and app pricing')).toBe(true);

    const post = await request.get('/blog/billing-software-vs-excel.md');
    expect((await post.text()).startsWith('# Billing software or an Excel sheet')).toBe(true);

    const service = await request.get('/services/crm.md');
    expect((await service.text()).startsWith('# Customer and enquiry management')).toBe(true);
    expect((await (await request.get('/about.md')).text()).startsWith('# About')).toBe(true);

    expect((await request.get('/nope.md')).status()).toBe(404);
  });
});
