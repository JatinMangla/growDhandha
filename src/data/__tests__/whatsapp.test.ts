import { afterEach, describe, expect, it, vi } from 'vitest';
import { normaliseWhatsappNumber, site, whatsappLink, whatsappNumber } from '../site';

/**
 * Why this file exists.
 *
 * From launch until 2026-12-08, production had
 * `NEXT_PUBLIC_WHATSAPP_NUMBER=9540151718` — the right digits, no country
 * code. Every WhatsApp link on the site pointed at a number WhatsApp could
 * not resolve, on a site whose only job is starting a WhatsApp chat. Nothing
 * caught it: the links were well-formed URLs, the pages had no console
 * errors, and Umami was blocked by the CSP over the same period, so the
 * absence of clicks looked like an absence of visitors.
 *
 * The tell is how `wa.me` renders the number back. With the country code it
 * replies "Chat on WhatsApp with +91 95401 51718"; without it, the raw digits.
 */
describe('normaliseWhatsappNumber', () => {
  it('adds the country code to a bare Indian mobile number', () => {
    // The exact value that was live and broken.
    expect(normaliseWhatsappNumber('9540151718')).toBe('919540151718');
  });

  it('leaves a number that already has its country code alone', () => {
    expect(normaliseWhatsappNumber('919540151718')).toBe('919540151718');
  });

  it('strips the punctuation a human would naturally type', () => {
    for (const written of ['+91 95401 51718', '+91-95401-51718', '  919540151718  ']) {
      expect(normaliseWhatsappNumber(written)).toBe('919540151718');
    }
  });
});

describe('whatsappNumber', () => {
  it('is in full international format', () => {
    // 91 + a 10-digit mobile. Anything shorter is missing its country code,
    // which is the failure this guards.
    expect(whatsappNumber).toMatch(/^\d{12}$/);
    expect(whatsappNumber.startsWith('91')).toBe(true);
  });

  it('agrees with the phone number shown to readers', () => {
    // site.phone is what a visitor taps on; the two drifting apart would send
    // calls to one number and chats to another.
    expect(`+${whatsappNumber}`).toBe(site.phone);
  });
});

describe('whatsappLink', () => {
  it('builds a wa.me URL that carries the country code and the message', () => {
    const link = whatsappLink('Hi Jatin, I need a website.');
    expect(link.startsWith(`https://wa.me/${whatsappNumber}?text=`)).toBe(true);
    expect(link).toContain('Hi%20Jatin');
  });

  it('never emits a bare 10-digit wa.me link', () => {
    expect(whatsappLink('test')).not.toMatch(/wa\.me\/\d{10}(?!\d)/);
  });
});

afterEach(() => vi.unstubAllEnvs());
