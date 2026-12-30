'use client';

import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/**
 * Header, footer and floating button, everywhere except the demos. A demo is a
 * full-screen app with its own bar and its own WhatsApp button; the site's
 * would cover it, and stay reachable by keyboard behind it.
 */
export function SiteChrome({ children }: { children: ReactNode }) {
  return usePathname().startsWith('/demo/') ? null : children;
}
