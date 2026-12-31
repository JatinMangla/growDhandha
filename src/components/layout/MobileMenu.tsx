'use client';

import { Phone } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { defaultEnquiry, navLinks, site, whatsappLink } from '@/data/site';

type MobileMenuProps = {
  open: boolean;
  onNavigate: () => void;
};

/** Position in the staggered entrance; consumed by `.mobile-menu-item`. */
const step = (index: number) => ({ '--i': index }) as CSSProperties;

/**
 * The mobile navigation panel. All of its motion is CSS (`.mobile-menu` in
 * globals.css). Code-split in the header, so it downloads on first open.
 */
export function MobileMenu({ open, onNavigate }: MobileMenuProps) {
  const navRef = useRef<HTMLElement>(null);
  // It first mounts already open; painting it closed once lets it animate in.
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(open));
    return () => cancelAnimationFrame(frame);
  }, [open]);

  // Opening the menu moves focus into it, so a keyboard user lands on the
  // first link instead of staying on the toggle behind an overlay.
  useEffect(() => {
    if (shown) navRef.current?.querySelector<HTMLElement>('a[href]')?.focus();
  }, [shown]);

  return (
    <div
      id="mobile-menu"
      data-open={shown}
      className="mobile-menu border-line bg-bg data-[open=true]:border-t lg:hidden"
    >
      <div className="min-h-0 overflow-hidden">
        <nav ref={navRef} aria-label="Mobile" className="shell flex flex-col gap-1 py-4">
          {navLinks.map((link, index) => (
            <a
              key={link.href}
              href={link.href}
              onClick={onNavigate}
              style={step(index)}
              className="mobile-menu-item tap-target flex items-center justify-between rounded-soft px-3 py-3.5 text-base text-fg transition-colors hover:bg-sunken"
            >
              {link.label}
              <span aria-hidden="true" className="font-mono text-xs text-subtle">
                {link.href.replace(/^\/#/, '#')}
              </span>
            </a>
          ))}

          <div style={step(navLinks.length)} className="mobile-menu-item mt-3 grid gap-2 pb-2">
            <ButtonLink
              href={whatsappLink(defaultEnquiry)}
              target="_blank"
              rel="noopener noreferrer"
              variant="whatsapp"
              size="lg"
              data-cta="mobile-menu"
              onClick={onNavigate}
            >
              Chat on WhatsApp
            </ButtonLink>
            <ButtonLink href={`tel:${site.phone}`} variant="secondary" size="lg" onClick={onNavigate}>
              <Phone className="h-4 w-4" aria-hidden="true" />
              {site.phoneDisplay}
            </ButtonLink>
          </div>
        </nav>
      </div>
    </div>
  );
}
