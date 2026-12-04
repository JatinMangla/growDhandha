import { describe, expect, it } from 'vitest';
import nextConfig from '../../../next.config';
import { canonicalOrigin, legacyHosts, redirects } from '@/data/redirects';

type Rule = {
  source: string;
  destination: string;
  permanent?: boolean;
  has?: { type: string; value: string }[];
};

async function rules(): Promise<Rule[]> {
  return (await nextConfig.redirects?.()) as Rule[];
}

describe('canonical host', () => {
  it('is an absolute https origin with no trailing slash', () => {
    expect(canonicalOrigin).toMatch(/^https:\/\/[^/]+$/);
  });

  it('never redirects the canonical host to itself', () => {
    const canonicalHost = new URL(canonicalOrigin).host;
    expect(legacyHosts).not.toContain(canonicalHost);
  });
});

describe('legacy host redirects', () => {
  it('sends every path on each legacy host to the canonical origin', async () => {
    const hostRules = (await rules()).filter((rule) => rule.has?.some((h) => h.type === 'host'));

    expect(hostRules).toHaveLength(legacyHosts.length);

    for (const host of legacyHosts) {
      const rule = hostRules.find((r) => r.has?.some((h) => h.value === host));
      expect(rule, `no redirect rule for ${host}`).toBeDefined();
      // The whole path, including the bare `/`, and a permanent 308.
      expect(rule!.source).toBe('/:path*');
      expect(rule!.destination).toBe(`${canonicalOrigin}/:path*`);
      expect(rule!.permanent).toBe(true);
    }
  });

  it('matches an exact host, so preview and branch aliases still serve', async () => {
    const values = (await rules()).flatMap((rule) => rule.has?.map((h) => h.value) ?? []);

    for (const value of values) {
      // A wildcard or regex here would swallow every *.vercel.app preview URL.
      expect(value).not.toMatch(/[*?()[\]|]/);
      expect(legacyHosts).toContain(value);
    }
  });

  it('builds a destination that cannot point at localhost', async () => {
    for (const rule of await rules()) {
      expect(rule.destination).not.toMatch(/localhost|127\.0\.0\.1/);
    }
  });
});

describe('republish redirects', () => {
  it('are permanent and never chained', async () => {
    const froms = new Set(redirects.map((r) => r.from));

    for (const { from, to, note } of redirects) {
      expect(from.startsWith('/'), `${from} must be root-relative`).toBe(true);
      expect(to.startsWith('/'), `${to} must be root-relative`).toBe(true);
      expect(from).not.toBe(to);
      // A→B→C loses PageRank at every hop; point every old URL at the final one.
      expect(froms.has(to), `${from} -> ${to} chains into another redirect`).toBe(false);
      expect(note.trim().length, `${from} needs a note saying why`).toBeGreaterThan(0);
    }
  });
});
