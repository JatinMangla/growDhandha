import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * `siteUrl` is resolved once at module load, so each case needs a fresh
 * import with the environment already in place.
 *
 * This matters more than it looks. `siteUrl` feeds every canonical tag, the
 * sitemap, robots.txt and the OG image URLs. Get the precedence wrong and a
 * deploy preview announces itself as the canonical site, which is exactly the
 * kind of mistake that takes weeks to notice and longer to undo in search.
 */
async function siteUrlWith(env: Record<string, string | undefined>): Promise<string> {
  vi.resetModules();
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) vi.stubEnv(key, '');
    else vi.stubEnv(key, value);
  }
  const mod = await import('../site');
  return mod.siteUrl;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('siteUrl', () => {
  it('prefers the explicit variable over every platform guess', async () => {
    expect(
      await siteUrlWith({
        NEXT_PUBLIC_SITE_URL: 'https://jatinmangla.in',
        URL: 'https://something.netlify.app',
        VERCEL_PROJECT_PRODUCTION_URL: 'grow-dhandha.vercel.app',
      }),
    ).toBe('https://jatinmangla.in');
  });

  it('falls back to Netlify production before a Netlify preview', async () => {
    // A branch deploy must never claim to be the canonical site.
    expect(
      await siteUrlWith({
        NEXT_PUBLIC_SITE_URL: undefined,
        URL: 'https://jatinmangla.netlify.app',
        DEPLOY_PRIME_URL: 'https://branch--jatinmangla.netlify.app',
      }),
    ).toBe('https://jatinmangla.netlify.app');
  });

  it('uses the Netlify preview URL when that is all there is', async () => {
    expect(
      await siteUrlWith({
        NEXT_PUBLIC_SITE_URL: undefined,
        URL: undefined,
        DEPLOY_PRIME_URL: 'https://branch--jatinmangla.netlify.app',
      }),
    ).toBe('https://branch--jatinmangla.netlify.app');
  });

  it('still resolves on Vercel, so a deploy there is not broken by the move', async () => {
    expect(
      await siteUrlWith({
        NEXT_PUBLIC_SITE_URL: undefined,
        URL: undefined,
        DEPLOY_PRIME_URL: undefined,
        VERCEL_PROJECT_PRODUCTION_URL: 'grow-dhandha-three.vercel.app',
      }),
    ).toBe('https://grow-dhandha-three.vercel.app');
  });

  it('never silently publishes localhost as a real origin', async () => {
    const local = await siteUrlWith({
      NEXT_PUBLIC_SITE_URL: undefined,
      URL: undefined,
      DEPLOY_PRIME_URL: undefined,
      VERCEL_PROJECT_PRODUCTION_URL: undefined,
      VERCEL_URL: undefined,
    });
    expect(local).toBe('http://localhost:3000');
  });

  it('drops a trailing slash, so canonicals never double up', async () => {
    expect(await siteUrlWith({ NEXT_PUBLIC_SITE_URL: 'https://jatinmangla.in/' })).toBe(
      'https://jatinmangla.in',
    );
  });
});
