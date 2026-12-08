import { describe, expect, it } from 'vitest';
import { themeScriptSource } from '../ThemeScript';

/**
 * Why this file exists.
 *
 * Netlify Edge injects an HTML comment into <head> on every response. React 19
 * hydrates the whole document, so that one extra node made the head it was
 * handed stop matching the head it rendered: error #418 on every page, the
 * server tree discarded, the whole page re-rendered on the client.
 *
 * There is no setting to switch the injection off, and it cannot be fixed in
 * the markup — moving the `<link>`s out of `<head>`, and removing the explicit
 * `<head>` element altogether, were both built and measured, and neither
 * worked. So `ThemeScript` sweeps the node out before hydration instead.
 *
 * Reproduced and fixed against a local proxy that injects Netlify's exact
 * comment into `next start`: #418 through the proxy, clean once the sweep
 * landed, with the theme class and all 50 head elements still intact.
 *
 * These tests exist because the sweep is DOM surgery that runs on every page
 * view, and the thing that makes it safe is that it is **narrow**: comment
 * nodes and whitespace-only text nodes, directly under <head>, and nothing
 * else. If it ever grows teeth it could start deleting real metadata, so the
 * blast radius is pinned here.
 */

type FakeNode = { nodeType: number; data?: string; tag?: string };

/** Runs the real script text against a minimal stand-in for <head>. */
function sweep(initial: FakeNode[]): FakeNode[] {
  const childNodes = [...initial];
  const head = {
    childNodes,
    removeChild(node: FakeNode) {
      const at = childNodes.indexOf(node);
      if (at === -1) throw new Error('removeChild called with a node not in head');
      childNodes.splice(at, 1);
      return node;
    },
  };
  const fn = new Function('document', 'localStorage', 'window', themeScriptSource);
  fn(
    { head, documentElement: { classList: { add() {}, toggle() {} }, style: {} } },
    { getItem: () => null },
    { matchMedia: () => ({ matches: false }) },
  );
  return childNodes;
}

const comment = (data: string): FakeNode => ({ nodeType: 8, data });
const text = (data: string): FakeNode => ({ nodeType: 3, data });
const element = (tag: string): FakeNode => ({ nodeType: 1, tag });

describe('the head sweep in ThemeScript', () => {
  it('removes the comment Netlify injects', () => {
    const netlify = comment(
      ' This site is hosted on Netlify. Anyone can build and deploy a site like this one for free ',
    );
    expect(sweep([netlify, element('title'), element('meta')])).toEqual([
      element('title'),
      element('meta'),
    ]);
  });

  it('removes the whitespace text node that comes with it', () => {
    expect(sweep([text('\n'), element('title')])).toEqual([element('title')]);
  });

  it('keeps every element, which is where all the real metadata lives', () => {
    const head = [element('title'), element('meta'), element('link'), element('script')];
    expect(sweep([...head])).toEqual(head);
  });

  it('keeps text that is not only whitespace', () => {
    // Nothing in our build puts one here, but deleting page text would be a
    // far worse bug than the one this fixes, so it must not be possible.
    const meaningful = text('do not delete me');
    expect(sweep([meaningful, element('title')])).toEqual([meaningful, element('title')]);
  });

  it('is a no-op on a head that has nothing stray in it', () => {
    // This is the case on every host but Netlify, and it must cost nothing.
    const clean = [element('meta'), element('title'), element('link')];
    expect(sweep([...clean])).toEqual(clean);
  });

  it('removes several stray nodes in one pass, wherever they sit', () => {
    // It iterates backwards for exactly this reason: removing while walking
    // forwards skips the node after each removal.
    expect(
      sweep([comment(' a '), element('meta'), text('  '), element('title'), comment(' b ')]),
    ).toEqual([element('meta'), element('title')]);
  });
});

describe('ThemeScript', () => {
  it('still does its original job', () => {
    // The sweep was bolted on; losing the theme would mean a flash of the
    // wrong palette, and losing `js` would break the scroll-reveal states.
    expect(themeScriptSource).toContain("classList.add('js')");
    expect(themeScriptSource).toContain("classList.toggle('dark'");
    expect(themeScriptSource).toContain('prefers-color-scheme: dark');
  });

  it('sweeps before it themes, so hydration cannot lose the race', () => {
    expect(themeScriptSource.indexOf('nodeType===8')).toBeLessThan(
      themeScriptSource.indexOf("classList.add('js')"),
    );
  });

  it('survives a head it cannot sweep, and still themes the page', () => {
    // It runs before everything else on every page, so if the sweep threw, the
    // theme would never apply and the scroll-reveal states would stay hidden.
    // (The theme half assumes `documentElement`, which always exists in a
    // browser; this covers the half that is new.)
    expect(() => sweep([])).not.toThrow();

    let themed = false;
    const fn = new Function('document', 'localStorage', 'window', themeScriptSource);
    const run = () =>
      fn(
        {
          head: null, // no head at all
          documentElement: { classList: { add: () => { themed = true; }, toggle() {} }, style: {} },
        },
        { getItem: () => null },
        { matchMedia: () => ({ matches: false }) },
      );
    expect(run).not.toThrow();
    expect(themed, 'the theme must still be applied when the sweep finds no head').toBe(true);
  });
});
