import type { NextConfig } from 'next';
import { canonicalOrigin, legacyHosts, redirects } from './src/data/redirects';
import { UMAMI_COLLECT_ORIGINS, UMAMI_SCRIPT_ORIGIN } from './src/lib/analytics';

const isDev = process.env.NODE_ENV === 'development';

/**
 * Content-Security-Policy.
 *
 * `script-src` still allows 'unsafe-inline', and that is a deliberate trade:
 * Next streams its own inline bootstrap scripts, and the only strict
 * alternative is a per-request nonce, which forces every page to render
 * dynamically and gives up the static CDN hit that keeps this site fast in
 * India. What the policy does buy: no third-party script, frame, font or
 * connection can load except the ones named here; the site cannot be framed;
 * forms can only post back to this origin; `<base>` and plugins are locked.
 *
 * Adding a third-party service means adding its origin below — the browser
 * console names anything this blocks.
 */
/**
 * Umami needs its script host in `script-src` and its collect host in
 * `connect-src` — they are different hosts, and missing the second one makes
 * the tracker load but send nothing. Both come from src/lib/analytics.ts so
 * the app and the policy can never disagree.
 */
const umamiScript = UMAMI_SCRIPT_ORIGIN;
const umamiConnect = [UMAMI_SCRIPT_ORIGIN, ...UMAMI_COLLECT_ORIGINS].join(' ');
// Vercel's preview toolbar and comments; production pages never load it.
const vercelLive = 'https://vercel.live';

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${umamiScript} ${vercelLive}${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${umamiConnect} ${vercelLive}${isDev ? ' ws:' : ''}`,
  `frame-src ${vercelLive}`,
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ');

// Security headers. Applied to every route; Vercel serves these on the edge.
const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Matches `frame-ancestors 'none'` for browsers that predate CSP level 2.
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [],
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  async redirects() {
    return [
      /**
       * One site, one origin: the old vercel.app host hands every path to the
       * domain (src/data/redirects.ts). Matched on the exact `host` header, so
       * preview and branch aliases keep serving normally. Next preserves the
       * query string, and `/:path*` also matches the bare `/`.
       */
      ...legacyHosts.map((host) => ({
        source: '/:path*',
        has: [{ type: 'host' as const, value: host }],
        destination: `${canonicalOrigin}/:path*`,
        permanent: true,
      })),
      /** Republished pages keep the links their old URLs earned (src/data/redirects.ts). */
      ...redirects.map(({ from, to }) => ({ source: from, destination: to, permanent: true })),
    ];
  },
  /**
   * Markdown representations: `/pricing.md`, `/blog/slug.md`, and `/index.md`
   * for the homepage. Static rewrites, so ordinary page views run no code.
   */
  async rewrites() {
    // The path travels as segments, not `?path=`: see the markdown route's comment.
    return [
      { source: '/:page.md', destination: '/api/md/:page' },
      { source: '/blog/:slug.md', destination: '/api/md/blog/:slug' },
      { source: '/services/:slug.md', destination: '/api/md/services/:slug' },
    ];
  },
};

export default nextConfig;
