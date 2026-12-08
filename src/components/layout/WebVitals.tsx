'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useReportWebVitals } from 'next/web-vitals';
import { trackWebVitals } from '@/lib/analytics';

/**
 * Field Core Web Vitals, reported to Umami as one event per visit.
 *
 * Lighthouse (and `npm run lighthouse`) measures a lab page load on one
 * machine; this measures what visitors on real Indian phones and networks
 * actually get, which is the number Google ranks on. It is the free
 * replacement for Vercel Speed Insights: no extra third-party origin, so no
 * CSP change, and it rides the Umami event budget we already pay nothing for.
 *
 * One event, not one per metric, because CLS and INP are only final when the
 * page is hidden and because six events per pageview would burn the Umami
 * quota six times faster for no extra insight. The payload is a handful of
 * rounded numbers plus the path — nothing that identifies anyone.
 */
const TRACKED = ['LCP', 'CLS', 'INP', 'TTFB', 'FCP'] as const;

type Tracked = (typeof TRACKED)[number];

const isTracked = (name: string): name is Tracked => (TRACKED as readonly string[]).includes(name);

export function WebVitals() {
  const metrics = useRef<Partial<Record<Tracked, number>>>({});
  const sent = useRef(false);

  useReportWebVitals((metric) => {
    // `metric.name` is loosely typed upstream, so narrow it through a local.
    const name: string = metric.name;
    if (!isTracked(name)) return;
    // CLS is a unitless score that lives in the third decimal; the rest are ms.
    metrics.current[name] =
      name === 'CLS' ? Math.round(metric.value * 1000) / 1000 : Math.round(metric.value);
  });

  const flush = useCallback(() => {
    if (sent.current) return;
    const collected = metrics.current;
    // LCP is the one metric every visit should produce. Without it the page
    // was never painted (a bounce before load), and there is nothing to say.
    if (collected.LCP === undefined) return;
    sent.current = true;
    trackWebVitals({ ...collected, path: window.location.pathname });
  }, []);

  useEffect(() => {
    // `visibilitychange` is the only event that fires reliably on mobile, where
    // the tab is backgrounded rather than unloaded. `pagehide` covers the rest.
    //
    // The flush is deferred by a microtask because web-vitals finalises LCP,
    // CLS and INP on this same event: letting the dispatch finish first means
    // we read the settled values instead of racing them.
    const onHide = () => {
      if (document.visibilityState === 'hidden') void Promise.resolve().then(flush);
    };
    const onPageHide = () => void Promise.resolve().then(flush);

    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [flush]);

  return null;
}
