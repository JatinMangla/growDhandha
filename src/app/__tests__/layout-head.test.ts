import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Why this file exists.
 *
 * On 2026-12-08 the Netlify deploy raised React error #418 — "the server
 * rendered HTML didn't match the client" — on *every* page, while the same
 * commit on Vercel was clean. React responds to that by throwing the
 * server-rendered tree away and re-rendering the entire page on the client,
 * so it is a real cost, not a cosmetic warning.
 *
 * The cause was ordering, not content. The served body markup was
 * byte-identical between the two hosts, and both heads held the same 50
 * elements — but Netlify moved three of them (the two markdown `<link>`s
 * written into `<head>` in `layout.tsx`, and Next's own `next-size-adjust`
 * meta) from head index 14 to index 45. Our own `next build` output matches
 * Vercel exactly, so the build was never wrong; the host re-flushed the
 * hoisted metadata somewhere else.
 *
 * The lesson generalises past Netlify: anything written inside an explicit
 * `<head>` is a *positional* child of the React tree, so hydration compares
 * it against whatever happens to sit at that index in the real document. A
 * `<link>` or `<meta>` rendered anywhere else is hoisted into the head by
 * React 19 and matched by its attributes instead, which no host can reorder
 * into a mismatch.
 *
 * So: `<head>` holds ThemeScript and nothing else. ThemeScript has to be
 * there literally — it must run before first paint to avoid a flash of the
 * wrong theme, and React does not hoist inline scripts.
 */

const layout = readFileSync(
  fileURLToPath(new URL('../layout.tsx', import.meta.url)),
  'utf8',
);

function explicitHead(): string {
  const inner = /<head>([\s\S]*?)<\/head>/.exec(layout)?.[1];
  expect(inner, 'layout.tsx should still render an explicit <head>').toBeTypeOf('string');
  // Strip JSX comments: this checks what renders, and the comment in there
  // explains the rule by quoting the very tags the rule forbids.
  return (inner ?? '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
}

describe('the root layout <head>', () => {
  it('contains ThemeScript, which cannot be hoisted', () => {
    // Inline scripts are not hoistable, and this one must beat first paint.
    expect(explicitHead()).toContain('<ThemeScript />');
  });

  it('contains no metadata tags, which a host is free to reorder', () => {
    const head = explicitHead();
    for (const tag of ['<link', '<meta', '<title']) {
      expect(
        head,
        `${tag} inside the explicit <head> is a positional hydration child. ` +
          'Render it in <body> instead and let React 19 hoist it, or put it in ' +
          'the `metadata` export. See the header of this file for what this cost.',
      ).not.toContain(tag);
    }
  });
});

describe('the site-wide markdown alternates', () => {
  // Moving them must not mean losing them: these are how an agent finds the
  // whole site as markdown.
  it('are still declared, outside the explicit <head>', () => {
    for (const href of ['/llms.txt', '/llms-full.txt']) {
      expect(layout, `${href} alternate link`).toContain(`href="${href}"`);
      expect(explicitHead(), `${href} must not sit in <head>`).not.toContain(href);
    }
  });

  it('stay out of `metadata.alternates`, which pages replace wholesale', () => {
    // A page that sets its own `alternates` replaces the root object, so a
    // link declared there would silently vanish from that page.
    const metadataBlock = /alternates:\s*\{[\s\S]*?\n {2}\}/.exec(layout)?.[0] ?? '';
    expect(metadataBlock).not.toContain('llms');
  });
});
