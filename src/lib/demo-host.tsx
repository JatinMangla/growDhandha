'use client';

import { useCallback, useSyncExternalStore, type AnchorHTMLAttributes } from 'react';
import { demos, type DemoSlug } from '@/data/demos';
import { whatsappLink } from '@/data/site';

/**
 * What the generated demos need from this site: links, URL hash, theme and the
 * buttons in their top bar. The portfolio has its own version of this file
 * (app/components/demo/demo-host.tsx) with the same exports; keep them in step.
 */

/** A plain anchor, like every other link to a homepage section on this site. */
export function HostLink({
  to,
  ...rest
}: { to: string } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  return <a href={to} {...rest} />;
}

function subscribeToHash(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/** The URL hash, and a way to change it that keeps Back working. */
export function useHostHash(): readonly [string, (hash: string) => void] {
  const hash = useSyncExternalStore(
    subscribeToHash,
    () => window.location.hash,
    () => '',
  );
  const push = useCallback((next: string) => {
    window.location.hash = next;
  }, []);

  return [hash, push];
}

function subscribeToTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}

/** `<html class="dark">` is the single source of truth, as in ThemeToggle. */
export function useHostTheme() {
  const isDark = useSyncExternalStore(
    subscribeToTheme,
    () => document.documentElement.classList.contains('dark'),
    () => false,
  );

  const toggle = useCallback(() => {
    const next = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', next === 'dark');
    document.documentElement.style.colorScheme = next;
    try {
      localStorage.setItem('theme', next);
    } catch {
      // Private browsing can block storage; the toggle still works for this visit.
    }
  }, []);

  return { isDark, toggle };
}

export type HostLinks = {
  hue: string;
  back: { to: string; label: string };
  contact: { to: string; label: string; external?: boolean };
};

/** This site is read by clients: every demo ends in a WhatsApp conversation. */
export function hostLinks(slug: DemoSlug): HostLinks {
  const demo = demos[slug];

  return {
    hue: demo.hue,
    back: { to: '/#work', label: 'All work' },
    contact: { to: whatsappLink(demo.enquiry), label: 'I want something like this', external: true },
  };
}
