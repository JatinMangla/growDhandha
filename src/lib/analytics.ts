/**
 * Conversion tracking, through Umami (cookieless, no consent banner needed).
 *
 * The script is loaded only when `NEXT_PUBLIC_UMAMI_WEBSITE_ID` is set, so
 * local development and preview deploys send nothing. Every call here is a
 * no-op until the script has loaded, and a blocked script never throws.
 */

export const umamiWebsiteId = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID;

/**
 * Umami Cloud uses two origins, and the CSP in next.config.ts needs both:
 * the tracker is served from one host and POSTs its events to another. Allow
 * only the script host and the tracker loads, reports no error, and silently
 * drops every event — which is exactly how this site collected nothing
 * between going live and 2026-12-08. `UMAMI_COLLECT_ORIGINS` is a list
 * because Umami has moved the endpoint before (`api-gateway.umami.dev`), and
 * an extra Umami-owned origin in `connect-src` costs nothing.
 *
 * If the dashboard ever goes quiet again, open the live site and look for a
 * `connect-src` violation in the console: that is this bug coming back.
 * `src/lib/__tests__/security-headers.test.ts` asserts both are allowed.
 */
export const UMAMI_SCRIPT_ORIGIN = 'https://cloud.umami.is';
export const UMAMI_COLLECT_ORIGINS = [
  'https://gateway.umami.is',
  'https://api-gateway.umami.dev',
] as const;

/** Umami's hosted script; its origin is in `script-src`. */
export const UMAMI_SCRIPT_SRC = `${UMAMI_SCRIPT_ORIGIN}/script.js`;

export type ConversionEvent = 'whatsapp_click' | 'call_click' | 'email_click' | 'form_submit';

/** One event per visit carrying the field Core Web Vitals; see WebVitals.tsx. */
export const WEB_VITALS_EVENT = 'web_vitals';

type EventData = Record<string, string | number>;

declare global {
  interface Window {
    umami?: { track: (event: string, data?: EventData) => void };
  }
}

export function track(event: ConversionEvent, data?: EventData): void {
  send(event, data);
}

/** Performance timings, kept off the `ConversionEvent` union on purpose. */
export function trackWebVitals(data: EventData): void {
  send(WEB_VITALS_EVENT, data);
}

function send(event: string, data?: EventData): void {
  try {
    window.umami?.track(event, data);
  } catch {
    // Analytics must never break the thing it is measuring.
  }
}

/** Which contact channel a link opens, if any. */
export function channelOf(href: string): ConversionEvent | null {
  if (href.startsWith('https://wa.me/')) return 'whatsapp_click';
  if (href.startsWith('tel:')) return 'call_click';
  if (href.startsWith('mailto:')) return 'email_click';
  return null;
}
