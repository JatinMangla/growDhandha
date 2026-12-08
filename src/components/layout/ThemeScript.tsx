/**
 * Runs before paint so the correct theme class is on <html> from the first
 * frame — no flash of the wrong palette. It also marks the document as
 * JavaScript-capable, which is what gates the scroll-reveal hidden states in
 * `globals.css`: with JS off, nothing is hidden in the first place.
 *
 * Kept tiny and dependency-free. Storage access is wrapped separately because
 * private browsing can throw on it, and the `js` marker must be set regardless.
 *
 * It also sweeps stray nodes out of <head> before React hydrates — see
 * `cleanHead` below for why that is not optional on Netlify.
 */

/**
 * Netlify Edge injects an HTML comment into <head> on every response:
 *
 *     <!-- This site is hosted on Netlify. Anyone can build and deploy a site
 *          like this one for free: https://netlify.new/?...utm_source=ai-legible
 *          Netlify hosting facts for this site: ... -->
 *
 * React 19 hydrates the whole document, so that extra node means the head it
 * is handed no longer matches the one it rendered. It raises error #418 —
 * "the server rendered HTML didn't match the client" — throws the
 * server-rendered tree away and re-renders every page on the client. That is
 * real INP and TBT on every single page view.
 *
 * There is no setting to turn the injection off: `built_with_badge_enabled`
 * and `hud_enabled` are both already false on the project, and those only
 * control the badge *script*, not this comment. Netlify's own community forum
 * has the question open with no answer.
 *
 * Nor can it be fixed in the markup. Both obvious attempts were built,
 * deployed and measured, and **neither worked**: moving the markdown `<link>`s
 * out of `<head>`, and then removing the explicit `<head>` element entirely.
 * React hydrates the document's head whether or not we write the element, so
 * the injected comment breaks it either way.
 *
 * So the node gets removed before hydration instead. This script is the only
 * code that runs early enough — it is synchronous in <head>, long before the
 * React chunks load and `hydrateRoot` runs.
 *
 * Deliberately narrow: it removes comment nodes and whitespace-only text nodes
 * that are *direct children of <head>*, nothing else. Our own build emits
 * **zero** of either (asserted in `ThemeScript.test.ts` against the real
 * prerendered HTML), so on any other host this is a no-op that touches
 * nothing. It is not a general-purpose DOM scrubber and must not grow into
 * one.
 *
 * Remove this the day Netlify stops injecting, and not before: verify with
 * `curl -s <url> | sed -n '/<head/,/<\/head>/p' | grep -c '<!--'` returning 0.
 */
const cleanHead = `(function(){try{var h=document.head;if(!h)return;for(var i=h.childNodes.length-1;i>=0;i--){var n=h.childNodes[i];if(n.nodeType===8||(n.nodeType===3&&!n.data.trim()))h.removeChild(n);}}catch(e){}})();`;

const theme = `(function(){var e=document.documentElement;e.classList.add('js');var t='light';try{var s=localStorage.getItem('theme');t=s==='dark'||s==='light'?s:(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');}catch(x){try{t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}catch(y){}}e.classList.toggle('dark',t==='dark');e.style.colorScheme=t;})();`;

/** Exported for the tests, which assert on the real script text. */
export const themeScriptSource = `${cleanHead}${theme}`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: themeScriptSource }} />;
}
