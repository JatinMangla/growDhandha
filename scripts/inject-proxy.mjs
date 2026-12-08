/**
 * Reproduces Netlify's HTML injection locally, so a hydration bug caused by it
 * can be tested without deploying.
 *
 * Netlify Edge inserts a "This site is hosted on Netlify" HTML comment into
 * <head> on every response. React 19 hydrates the whole document, so that one
 * extra node made the head it was handed stop matching the head it rendered:
 * error #418 on every page, the server tree discarded, the whole page
 * re-rendered on the client. Vercel injects nothing, so the same commit was
 * clean there — which is exactly what made it look like a code bug, and what
 * made it unreproducible locally until this existed.
 *
 * Usage:
 *
 *   npm run build
 *   npx next start -p 3400
 *   node scripts/inject-proxy.mjs
 *
 * Then open http://127.0.0.1:3401 and watch the console. 3400 is the control
 * (no injection); 3401 is what Netlify serves. Always compare the two — and
 * always use a fresh query string, because a cached response proves nothing.
 *
 * With `cleanHead` in `src/components/layout/ThemeScript.tsx` in place, both
 * ports should be clean. Remove it and 3401 throws #418 while 3400 stays
 * clean. See "React error #418" in `docs/NETLIFY-MIGRATION.md`.
 */
import http from 'node:http';
import { Readable } from 'node:stream';

const UPSTREAM = process.env.UPSTREAM ?? 'http://127.0.0.1:3400';
const PORT = Number(process.env.PORT ?? 3401);

/** Byte-for-byte what Netlify injects, captured from a live response. */
const COMMENT =
  '<!-- This site is hosted on Netlify. Anyone can build and deploy a site\n' +
  '     like this one for free: https://netlify.new/?utm_campaign=loops&utm_source=ai-legible&utm_medium=owned&utm_content=comment\n' +
  '     Netlify hosting facts for this site: static/SSR served via Netlify Edge. -->\n';

const DROP = ['content-encoding', 'content-length', 'transfer-encoding'];

http
  .createServer(async (req, res) => {
    let upstream;
    try {
      upstream = await fetch(UPSTREAM + req.url, {
        method: req.method,
        // identity, so there is no compressed body to rewrite
        headers: { ...req.headers, host: new URL(UPSTREAM).host, 'accept-encoding': 'identity' },
        body: ['GET', 'HEAD'].includes(req.method ?? '') ? undefined : Readable.toWeb(req),
        duplex: 'half',
        redirect: 'manual',
      });
    } catch (error) {
      res.writeHead(502, { 'content-type': 'text/plain' });
      res.end(`inject-proxy: cannot reach ${UPSTREAM}\n${error}\n`);
      return;
    }

    const headers = {};
    upstream.headers.forEach((value, key) => {
      if (!DROP.includes(key)) headers[key] = value;
    });

    if (!(upstream.headers.get('content-type') ?? '').includes('text/html')) {
      res.writeHead(upstream.status, headers);
      res.end(Buffer.from(await upstream.arrayBuffer()));
      return;
    }

    let html = await upstream.text();
    const open = /<head[^>]*>/i.exec(html);
    if (open) {
      const at = open.index + open[0].length;
      html = html.slice(0, at) + COMMENT + html.slice(at);
    }
    headers['content-length'] = String(Buffer.byteLength(html));
    res.writeHead(upstream.status, headers);
    res.end(html);
  })
  .listen(PORT, () => {
    console.log(`inject-proxy: ${UPSTREAM} -> http://127.0.0.1:${PORT} (comment injected into <head>)`);
  });
