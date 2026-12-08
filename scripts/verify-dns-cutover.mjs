/**
 * Checks a DNS cutover of jatinmangla.in, and — more importantly — that the
 * mail records in the same zone survived it.
 *
 * The apex `A` and `www` `CNAME` are the only records the migration changes.
 * Everything else in that zone is email and domain verification: three Zoho
 * `MX` records, three apex `TXT` records that share one name and type (so an
 * editor that "replaces" the row can silently drop two of them), DKIM and
 * DMARC. Losing any of those is worse than a failed cutover, and all of them
 * fail quietly — mail simply stops arriving, or starts landing in spam.
 *
 * Usage:
 *
 *   node scripts/verify-dns-cutover.mjs            # expect Netlify (after cutover)
 *   node scripts/verify-dns-cutover.mjs --expect vercel
 *
 * Exits non-zero if any mail or verification record is missing, or if the host
 * is not the expected one. See step 4 of `docs/NETLIFY-MIGRATION.md`.
 */
import { Resolver } from 'node:dns/promises';

const DOMAIN = process.env.DOMAIN ?? 'jatinmangla.in';
const expectIndex = process.argv.indexOf('--expect');
const EXPECT = (expectIndex > -1 ? process.argv[expectIndex + 1] : 'netlify').toLowerCase();

// Public resolvers, not the local one: a stale local cache would make a
// half-propagated cutover look finished.
const resolver = new Resolver();
resolver.setServers(['1.1.1.1', '8.8.8.8']);

const NETLIFY_APEX_IP = '75.2.60.5';
const pass = [];
const fail = [];

const ok = (label, detail) => pass.push(`  PASS  ${label}${detail ? ` — ${detail}` : ''}`);
const no = (label, detail) => fail.push(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}`);

async function safe(fn, fallback) {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

/** Flattens TXT records, which arrive as arrays of string chunks. */
async function txt(name) {
  const records = await safe(() => resolver.resolveTxt(name), []);
  return records.map((chunks) => chunks.join(''));
}

console.log(`\n=== ${DOMAIN} — expecting ${EXPECT} ===\n`);

// ---------------------------------------------------------------- the switch
const apex = await safe(() => resolver.resolve4(DOMAIN), []);
const servesNetlify = apex.includes(NETLIFY_APEX_IP);
if (EXPECT === 'netlify') {
  if (servesNetlify) {
    ok('apex A points at Netlify', apex.join(', '));
  } else {
    no(`apex A should be ${NETLIFY_APEX_IP}`, apex.join(', ') || 'no A record');
  }
} else if (servesNetlify) {
  no('apex A already moved to Netlify', apex.join(', '));
} else {
  ok('apex A not on Netlify yet', apex.join(', ') || 'no A record');
}

const cname = await safe(() => resolver.resolveCname(`www.${DOMAIN}`), []);
const wwwTarget = cname.join(', ') || '(flattened or none)';
if (EXPECT === 'netlify') {
  if (cname.some((c) => c.endsWith('.netlify.app'))) {
    ok('www CNAME points at Netlify', wwwTarget);
  } else {
    no('www CNAME should be grow-dhandha.netlify.app', wwwTarget);
  }
} else {
  ok('www CNAME', wwwTarget);
}

// Headers are the real answer: DNS can be right while the edge still isn't.
const served = await safe(
  async () => {
    const r = await fetch(`https://${DOMAIN}/?cutovercheck=${Date.now()}`, {
      headers: { 'cache-control': 'no-cache' },
      redirect: 'manual',
    });
    return {
      status: r.status,
      netlify: r.headers.has('x-nf-request-id'),
      vercel: r.headers.has('x-vercel-id'),
    };
  },
  null,
);
if (!served) {
  no('HTTPS request to the apex', 'request failed — certificate may still be issuing');
} else {
  const who = served.netlify ? 'Netlify' : served.vercel ? 'Vercel' : 'unknown';
  const want = EXPECT === 'netlify' ? 'Netlify' : 'Vercel';
  if (who === want) {
    ok(`apex served by ${who}`, `HTTP ${served.status}`);
  } else {
    no(`apex served by ${who}, expected ${want}`, `HTTP ${served.status}`);
  }
}

// ------------------------------------------------- mail, which must not move
const mx = await safe(() => resolver.resolveMx(DOMAIN), []);
for (const host of ['mx.zoho.com', 'mx2.zoho.com', 'mx3.zoho.com']) {
  if (mx.some((r) => r.exchange.toLowerCase() === host)) {
    ok(`MX ${host}`);
  } else {
    no(`MX ${host} is MISSING`, 'inbound mail to hi@ is broken');
  }
}

const apexTxt = await txt(DOMAIN);
const required = [
  ['SPF', (v) => v.startsWith('v=spf1'), 'outbound mail will land in spam'],
  ['Google site verification', (v) => v.startsWith('google-site-verification='), 'Search Console property un-verifies'],
  ['Zoho verification', (v) => v.startsWith('zoho-verification='), 'Zoho loses domain ownership'],
];
for (const [label, match, consequence] of required) {
  if (apexTxt.some(match)) {
    ok(`apex TXT: ${label}`);
  } else {
    no(`apex TXT: ${label} is MISSING`, consequence);
  }
}
// All three share one name and type, so a partial write is the classic failure.
if (apexTxt.length >= 3) {
  ok('apex TXT count', `${apexTxt.length} records`);
} else {
  no('apex TXT count', `only ${apexTxt.length} — the shared-row write dropped some`);
}

const dkim = await txt(`zmail._domainkey.${DOMAIN}`);
if (dkim.some((v) => v.includes('v=DKIM1'))) {
  ok('DKIM at zmail._domainkey');
} else {
  no('DKIM at zmail._domainkey is MISSING', 'mail is unsigned');
}

const dmarc = await txt(`_dmarc.${DOMAIN}`);
if (dmarc.some((v) => v.startsWith('v=DMARC1'))) {
  ok('DMARC at _dmarc');
} else {
  no('DMARC at _dmarc is MISSING', 'no DMARC policy');
}

// ---------------------------------------------------------------- the report
console.log(pass.join('\n'));
if (fail.length) {
  console.log('\n' + fail.join('\n'));
  console.log(`\n${fail.length} problem(s). Mail failures are urgent — fix the zone before anything else.\n`);
  process.exit(1);
}
console.log('\nAll checks passed: the cutover is right and every mail record survived.\n');
