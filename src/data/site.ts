import type { NavLink } from '@/types';
import { startingPrice } from './pricing';

/**
 * Single source of truth for identity, contact details and URLs.
 * Change a phone number or headline here and it updates everywhere,
 * including the JSON-LD structured data and the sitemap.
 */

/**
 * Resolves the canonical origin, in order of trust:
 *
 * 1. `NEXT_PUBLIC_SITE_URL` — set this in production; it is the only value
 *    that knows about a custom domain.
 * 2. The host's own production URL — a safety net so that forgetting step 1
 *    still yields a real origin rather than publishing canonical tags, a
 *    sitemap and OG image URLs that all point at localhost. Netlify is
 *    checked before Vercel because Netlify is where this site is going; both
 *    are kept so a deploy on either platform resolves correctly, and neither
 *    sets the other's variables.
 *    - Netlify: `URL` is the production site, `DEPLOY_PRIME_URL` a branch or
 *      deploy preview. Taking `URL` first keeps previews from announcing
 *      themselves as canonical.
 *    - Vercel: `VERCEL_PROJECT_PRODUCTION_URL`, else `VERCEL_URL`.
 * 3. localhost, for development.
 *
 * These platform variables are server-only, which is fine: `siteUrl` is read
 * exclusively from server components, metadata, the sitemap and robots.
 */
/**
 * First variable that actually holds something.
 *
 * Deliberately not `??`: a build platform that defines a variable but leaves
 * it blank yields `''`, which is not nullish, so `??` would stop there and
 * discard the next candidate. An unset and an empty variable mean the same
 * thing here, and both must fall through.
 */
function firstSet(...values: Array<string | undefined>): string | undefined {
  return values.map((value) => value?.trim()).find((value) => value);
}

function resolveSiteUrl(): string {
  const explicit = firstSet(process.env.NEXT_PUBLIC_SITE_URL);
  if (explicit) return explicit;

  const netlifyUrl = firstSet(process.env.URL, process.env.DEPLOY_PRIME_URL);
  if (netlifyUrl) return netlifyUrl;

  const vercelHost = firstSet(process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_URL);
  if (vercelHost) return `https://${vercelHost}`;

  return 'http://localhost:3000';
}

export const siteUrl = resolveSiteUrl().replace(/\/+$/, '');

/** India. This business sells only in India; `site.location.countryCode` is IN. */
const COUNTRY_CALLING_CODE = '91';

/**
 * The number `wa.me` is given, always in full international format.
 *
 * `wa.me` needs a country code and silently misbehaves without one: it serves
 * a normal-looking page, but WhatsApp never resolves the contact. The clue is
 * how the number is rendered back — `wa.me/919540151718` shows
 * "+91 95401 51718", while `wa.me/9540151718` shows the raw digits.
 *
 * This is not hypothetical. Production ran from launch until 2026-12-08 with
 * `NEXT_PUBLIC_WHATSAPP_NUMBER=9540151718`, so all 41 WhatsApp links on the
 * homepage and pricing page pointed at a number WhatsApp could not parse —
 * on a site whose only job is starting a WhatsApp chat. Umami was blocked by
 * the CSP over the same period, so nothing reported it.
 *
 * Hence: never trust the variable's shape. Strip whatever punctuation it
 * arrives with and add the country code when it is a bare Indian mobile
 * number, so a well-meant `+91 95401 51718` or `9540151718` all work.
 */
export function normaliseWhatsappNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  // A 10-digit value is a local Indian mobile number missing its code.
  if (digits.length === 10) return `${COUNTRY_CALLING_CODE}${digits}`;
  return digits;
}

export const whatsappNumber = normaliseWhatsappNumber(
  firstSet(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER) ?? '919540151718',
);

export const site = {
  name: 'Jatin Mangla',
  role: 'Web & Mobile App Developer',
  tagline: `Websites and apps for Indian businesses, starting at ${startingPrice}`,
  shortDescription: `Delhi-based developer building websites, mobile apps, billing and inventory systems for small businesses across India. Fixed pricing from ${startingPrice}.`,
  startingPrice,
  location: {
    city: 'Delhi',
    region: 'Delhi',
    country: 'India',
    countryCode: 'IN',
  },
  phone: '+919540151718',
  phoneDisplay: '+91 95401 51718',
  email: 'hi@jatinmangla.in',
  currentEmployer: 'AAPNA Infotech',
  yearsExperience: 5,
  education: 'Galgotias University',
  responseTime: 'a few hours',
  workingHours: 'Mon–Sat, 10am – 8pm IST',
  socials: {
    linkedin: 'https://www.linkedin.com/in/jatinmangla-profile/',
    github: 'https://github.com/JatinMangla',
    /** The developer portfolio (the `Life` repo) — case studies for technical readers. */
    portfolio: 'https://life-puce-kappa.vercel.app',
  },
  languages: ['English', 'Hindi'],
} as const;

/** Builds a WhatsApp deep link with a pre-filled message. */
export function whatsappLink(message: string): string {
  return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
}

/**
 * When the static pages last changed in substance. Bump this by hand when you
 * edit real content — copy, pricing, services.
 *
 * It exists because the sitemap previously sent `new Date()`, so every deploy
 * claimed the homepage had just changed. Crawlers learn to discount a sitemap
 * that always says everything is new, which costs credibility on exactly the
 * freshness signal we want to be trusted on.
 */
export const contentUpdatedAt = '2026-12-07';

/** When /privacy last changed in substance — bump it when the practices do. */
export const privacyUpdatedAt = '2026-09-24';

export const defaultEnquiry =
  'Hi Jatin, I saw your website. I want to discuss a project for my business.';

/**
 * The header nav, on every page — which makes it the strongest internal link
 * on the site. So the money pages (/services, /pricing) and the content hub
 * (/blog) get real page links here, not homepage anchors: every page then
 * passes authority to them directly (docs/SEO-PLAYBOOK.md, "PageRank").
 *
 * Section links are root-relative (`/#work`, not `#work`) so they work from
 * every page; on the homepage `AnchorScroll` scrolls to them in place.
 */
export const navLinks: NavLink[] = [
  { label: 'Services', href: '/services' },
  { label: 'Work', href: '/#work' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'Process', href: '/#process' },
  { label: 'Blog', href: '/blog' },
  { label: 'FAQ', href: '/#faq' },
];
