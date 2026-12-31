'use client';

import { useEffect } from 'react';

/**
 * Loads the cursor effects (`src/lib/pointer-fx.ts`) on devices with a mouse,
 * after hydration. Phones, most of this site's traffic, never download them.
 */
export function PointerFX() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let cancelled = false;
    let stop: (() => void) | undefined;
    import('@/lib/pointer-fx')
      .then((mod) => {
        if (!cancelled) stop = mod.startPointerFx();
      })
      // Decoration only: a failed download must not surface as an error.
      .catch(() => {});

    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  return null;
}
