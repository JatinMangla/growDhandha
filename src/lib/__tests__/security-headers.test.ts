import { describe, expect, it } from 'vitest';
import nextConfig from '../../../next.config';
import { UMAMI_COLLECT_ORIGINS, UMAMI_SCRIPT_ORIGIN, UMAMI_SCRIPT_SRC } from '../analytics';

/**
 * The CSP that production actually serves, read out of next.config.ts rather
 * than re-declared here — a copy would pass while the real policy was broken.
 *
 * Why this file exists: the Umami tracker loads from one host and POSTs its
 * events to another, and for the site's whole first week `connect-src` named
 * only the first. The tracker loaded, `window.umami` existed, the console
 * stayed clean, and every event was dropped. The e2e CSP test could not catch
 * it because the script is rendered only when `NEXT_PUBLIC_UMAMI_WEBSITE_ID`
 * is set, and it never is in CI. A policy-level assertion runs regardless.
 */
async function directives(): Promise<Map<string, string[]>> {
  const groups = await nextConfig.headers!();
  const header = groups
    .flatMap((group) => group.headers)
    .find((entry) => entry.key === 'Content-Security-Policy');

  expect(header, 'every route must carry a Content-Security-Policy').toBeDefined();

  const parsed = new Map<string, string[]>();
  for (const part of header!.value.split(';')) {
    const [name, ...values] = part.trim().split(/\s+/);
    if (name) parsed.set(name, values);
  }
  return parsed;
}

describe('content security policy', () => {
  it('lets the Umami tracker load', async () => {
    const scriptSrc = (await directives()).get('script-src');
    expect(scriptSrc).toContain(UMAMI_SCRIPT_ORIGIN);
    expect(UMAMI_SCRIPT_SRC.startsWith(`${UMAMI_SCRIPT_ORIGIN}/`)).toBe(true);
  });

  it('lets the Umami tracker send what it collects', async () => {
    const connectSrc = (await directives()).get('connect-src');

    // Spelled out rather than read from UMAMI_COLLECT_ORIGINS: a test that
    // loops over the same constant the policy is built from passes happily
    // while both are wrong, which is the failure this file exists to catch.
    // This is the host the live tracker POSTs to, observed on 2026-12-08.
    expect(connectSrc, 'connect-src must allow the Umami collect endpoint').toContain(
      'https://gateway.umami.is',
    );

    // And whatever else the app believes it needs is really allowed.
    for (const origin of UMAMI_COLLECT_ORIGINS) {
      expect(connectSrc, `connect-src must allow ${origin}`).toContain(origin);
    }
  });

  it('still locks down everything it locked down before', async () => {
    const csp = await directives();
    expect(csp.get('default-src')).toEqual(["'self'"]);
    expect(csp.get('frame-ancestors')).toEqual(["'none'"]);
    expect(csp.get('object-src')).toEqual(["'none'"]);
    expect(csp.get('frame-src')).toEqual(["'none'"]);
    expect(csp.get('form-action')).toEqual(["'self'"]);
    expect(csp.get('base-uri')).toEqual(["'self'"]);
    // No third-party origin may be added to these two without a decision.
    expect(csp.get('style-src')).toEqual(["'self'", "'unsafe-inline'"]);
    expect(csp.get('font-src')).toEqual(["'self'"]);
  });

  it('keeps the other security headers on every route', async () => {
    const groups = await nextConfig.headers!();
    expect(groups).toHaveLength(1);
    const [group] = groups;
    expect(group!.source).toBe('/:path*');

    const keys = group!.headers.map((entry) => entry.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        'Content-Security-Policy',
        'Strict-Transport-Security',
        'X-Content-Type-Options',
        'X-Frame-Options',
        'Referrer-Policy',
        'Permissions-Policy',
      ]),
    );
  });
});
