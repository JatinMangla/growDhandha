/**
 * Polls the TLS handshake until a host presents a certificate for the name you
 * expect, or a deadline passes.
 *
 * This exists because of a 2026-12-09 outage. The DNS cutover to Netlify was
 * made before Netlify had a certificate for `jatinmangla.in`; it kept serving
 * its default `*.netlify.app` wildcard, every browser rejected it, and the
 * site was effectively down for about fifteen minutes before the rollback.
 *
 * Netlify's API gives no usable signal for this — `GET /ssl` returns `null`
 * and `POST /ssl` returns `200` with a `null` body — so **the handshake is the
 * only reliable check**. That is what this does: it reads the presented
 * certificate's subject with `rejectUnauthorized: false`, so an untrusted or
 * mismatched certificate is still inspectable rather than just an error.
 *
 * It also exists because the ad-hoc shell check used during that outage
 * reported success while the site was still broken: `curl` writes `000` on a
 * TLS failure and the `|| echo 000` fallback appended a second one, so the
 * value never matched the failure test. A check that can only report success
 * is worse than no check. This one distinguishes the three outcomes — right
 * certificate, wrong certificate, no connection — and prints which it saw.
 *
 * Usage:
 *
 *   node scripts/wait-for-cert.mjs --host jatinmangla.in --expect jatinmangla.in
 *   node scripts/wait-for-cert.mjs --host jatinmangla.in --expect jatinmangla.in \
 *     --deadline 1800 --interval 20
 *
 * Exits 0 as soon as the subject contains --expect; exits 1 at the deadline,
 * which is the signal to roll DNS back. See step 4 of
 * `docs/NETLIFY-MIGRATION.md`.
 */
import tls from 'node:tls';

function arg(name, fallback) {
  const at = process.argv.indexOf(`--${name}`);
  return at > -1 && process.argv[at + 1] ? process.argv[at + 1] : fallback;
}

const HOST = arg('host', 'jatinmangla.in');
const EXPECT = arg('expect', HOST);
const DEADLINE = Number(arg('deadline', '1800')) * 1000;
const INTERVAL = Number(arg('interval', '20')) * 1000;

/** Reads the presented certificate without requiring it to be valid. */
function peek(host) {
  return new Promise((resolve) => {
    const socket = tls.connect(
      { host, port: 443, servername: host, rejectUnauthorized: false, timeout: 8000 },
      () => {
        const cert = socket.getPeerCertificate();
        socket.destroy();
        resolve({
          subject: cert?.subject?.CN ?? '(none)',
          issuer: cert?.issuer?.O ?? cert?.issuer?.CN ?? '(none)',
          alt: cert?.subjectaltname ?? '',
        });
      },
    );
    const bail = (why) => {
      socket.destroy();
      resolve({ error: why });
    };
    socket.on('timeout', () => bail('timeout'));
    socket.on('error', (e) => bail(e.code ?? e.message));
  });
}

const started = Date.now();
const elapsed = () => Math.round((Date.now() - started) / 1000);
let polls = 0;

console.log(`\nWaiting for ${HOST} to present a certificate for "${EXPECT}"`);
console.log(`deadline ${DEADLINE / 1000}s, polling every ${INTERVAL / 1000}s\n`);

while (Date.now() - started < DEADLINE) {
  polls += 1;
  const seen = await peek(HOST);

  if (seen.error) {
    // No handshake at all — the host may not be answering 443 yet.
    console.log(`  ${elapsed()}s  no TLS connection (${seen.error})`);
  } else if (seen.subject.includes(EXPECT)) {
    console.log(`  ${elapsed()}s  CN=${seen.subject}  issuer=${seen.issuer}`);
    console.log(`\nCERTIFICATE PRESENT for "${EXPECT}" after ${elapsed()}s (${polls} polls).\n`);
    process.exit(0);
  } else {
    // The dangerous state: a handshake succeeds, but with the wrong name, so
    // browsers reject it. This is exactly what the outage looked like.
    console.log(`  ${elapsed()}s  WRONG certificate — CN=${seen.subject}  issuer=${seen.issuer}`);
  }

  await new Promise((r) => setTimeout(r, INTERVAL));
}

const final = await peek(HOST);
console.log(
  `\nDEADLINE REACHED after ${elapsed()}s. Last seen: ` +
    (final.error ? `no TLS connection (${final.error})` : `CN=${final.subject}`),
);
console.log('Roll DNS back — see "The failed attempt" in docs/NETLIFY-MIGRATION.md.\n');
process.exit(1);
