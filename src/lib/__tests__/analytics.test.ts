import { afterEach, describe, expect, it, vi } from 'vitest';
import { WEB_VITALS_EVENT, channelOf, track, trackWebVitals } from '../analytics';

function withUmami() {
  const calls: Array<[string, unknown]> = [];
  vi.stubGlobal('window', {
    umami: { track: (event: string, data?: unknown) => calls.push([event, data]) },
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('channelOf', () => {
  it('recognises the three contact channels', () => {
    expect(channelOf('https://wa.me/919999999999')).toBe('whatsapp_click');
    expect(channelOf('tel:+919999999999')).toBe('call_click');
    expect(channelOf('mailto:hi@jatinmangla.in')).toBe('email_click');
  });

  it('ignores ordinary links', () => {
    expect(channelOf('/pricing')).toBeNull();
    expect(channelOf('https://jatinmangla.in/services')).toBeNull();
    // A WhatsApp link on another host is not the hand-off we measure.
    expect(channelOf('https://web.whatsapp.com/send?phone=91')).toBeNull();
  });
});

describe('track', () => {
  it('forwards the event and its label to Umami', () => {
    const calls = withUmami();
    track('whatsapp_click', { cta: 'hero', path: '/' });
    expect(calls).toEqual([['whatsapp_click', { cta: 'hero', path: '/' }]]);
  });

  it('sends web vitals under one event name', () => {
    const calls = withUmami();
    trackWebVitals({ LCP: 2400, CLS: 0.03, path: '/pricing' });
    expect(calls).toEqual([[WEB_VITALS_EVENT, { LCP: 2400, CLS: 0.03, path: '/pricing' }]]);
  });

  it('stays silent when the tracker is absent or throwing', () => {
    vi.stubGlobal('window', {});
    expect(() => track('call_click')).not.toThrow();

    vi.stubGlobal('window', {
      umami: {
        track: () => {
          throw new Error('blocked');
        },
      },
    });
    // Analytics must never break the thing it is measuring.
    expect(() => track('email_click')).not.toThrow();
    expect(() => trackWebVitals({ LCP: 1 })).not.toThrow();
  });
});
