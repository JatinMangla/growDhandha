/**
 * Reads DMARC aggregate reports and says whether the domain's mail is passing.
 *
 * Receivers mail one XML report per day to the `rua=` address in the `_dmarc`
 * TXT record (`jatin@jatinmangla.in`). The XML is gzipped or zipped, so the
 * reports are unreadable in a mail client, which means they pile up unread and
 * the one number that matters — the share of mail that passes DMARC — is never
 * actually looked at. That number gates raising the policy from
 * `p=quarantine` to `p=reject`: see "Business email" in `CLAUDE.md`.
 *
 * Usage:
 *
 *   node scripts/parse-dmarc.mjs <file|dir> [...]   # reports, or a folder of them
 *   node scripts/parse-dmarc.mjs reports/ --quiet   # aggregate only
 *
 * Accepts `.xml`, `.xml.gz`, `.zip` and base64 text (what Zoho's API hands
 * back for an attachment), detected by content rather than by extension.
 *
 * Exits non-zero if any message was quarantined or rejected, or failed DMARC
 * outright. A message that fails SPF but passes aligned DKIM still PASSES
 * DMARC — that is ordinary forwarding, and it is reported separately rather
 * than as a failure, because treating it as one would cry wolf on every
 * mailing list and auto-forward.
 *
 * No dependencies on purpose: this is a diagnostic run by hand a few times a
 * month, and it should keep working regardless of the app's dependency tree.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, inflateRawSync } from 'node:zlib';

const args = process.argv.slice(2);
const QUIET = args.includes('--quiet');
const targets = args.filter((a) => !a.startsWith('--'));

if (targets.length === 0) {
  console.error('Usage: node scripts/parse-dmarc.mjs <file|dir> [...] [--quiet]');
  process.exit(2);
}

// ----------------------------------------------------------------- unpacking

/**
 * Pulls the single entry out of a zip, via the central directory rather than
 * the local header: a local header may carry zeroed sizes when the writer
 * streamed the entry and put them in a trailing data descriptor instead.
 */
function unzip(buf) {
  const eocd = buf.lastIndexOf(Buffer.from('PK\x05\x06', 'binary'));
  if (eocd < 0) throw new Error('not a zip: no end-of-central-directory record');
  let cursor = buf.readUInt32LE(eocd + 16);
  const entries = buf.readUInt16LE(eocd + 10);

  for (let i = 0; i < entries; i += 1) {
    const method = buf.readUInt16LE(cursor + 10);
    const compressedSize = buf.readUInt32LE(cursor + 20);
    const nameLength = buf.readUInt16LE(cursor + 28);
    const extraLength = buf.readUInt16LE(cursor + 30);
    const commentLength = buf.readUInt16LE(cursor + 32);
    const localOffset = buf.readUInt32LE(cursor + 42);
    const name = buf.toString('utf8', cursor + 46, cursor + 46 + nameLength);

    if (name.endsWith('.xml')) {
      // Re-read the lengths from the local header: only its variable-length
      // fields tell us where the entry's bytes actually begin.
      const localNameLength = buf.readUInt16LE(localOffset + 26);
      const localExtraLength = buf.readUInt16LE(localOffset + 28);
      const start = localOffset + 30 + localNameLength + localExtraLength;
      const body = buf.subarray(start, start + compressedSize);
      if (method === 0) return body;
      if (method === 8) return inflateRawSync(body);
      throw new Error(`unsupported zip compression method ${method}`);
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  throw new Error('no .xml entry in the zip');
}

/** Returns the report XML, whatever wrapper it arrived in. */
function unwrap(file) {
  let buf = readFileSync(file);

  // Zoho's attachment API returns base64 text; decode it before sniffing.
  const head = buf.subarray(0, 64).toString('ascii');
  if (/^[A-Za-z0-9+/\r\n=]+$/.test(head) && !head.includes('<')) {
    buf = Buffer.from(buf.toString('ascii').replace(/\s+/g, ''), 'base64');
  }

  if (buf[0] === 0x50 && buf[1] === 0x4b) return unzip(buf).toString('utf8');
  if (buf[0] === 0x1f && buf[1] === 0x8b) return gunzipSync(buf).toString('utf8');
  return buf.toString('utf8');
}

// --------------------------------------------------------------- the XML
// A hand-rolled reader rather than an XML dependency. DMARC's schema (RFC
// 7489 appendix C) is flat, fixed and machine-generated, so scoped matching is
// enough — but it is only safe because every lookup below is scoped to its
// parent block: `<dkim>` appears inside both `<policy_evaluated>` and
// `<auth_results>` and means different things in each.

const one = (xml, name) => {
  const m = xml?.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? m[1].trim() : undefined;
};
const many = (xml, name) =>
  [...(xml ?? '').matchAll(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, 'g'))].map((m) => m[1]);

const day = (epoch) =>
  Number.isFinite(Number(epoch))
    ? new Date(Number(epoch) * 1000).toISOString().slice(0, 10)
    : '?';

function parseReport(xml, file) {
  const metadata = one(xml, 'report_metadata');
  const range = one(metadata, 'date_range');
  const policy = one(xml, 'policy_published');

  return {
    file,
    org: one(metadata, 'org_name') ?? '?',
    reportId: one(metadata, 'report_id') ?? '?',
    from: day(one(range, 'begin')),
    to: day(one(range, 'end')),
    policy: {
      domain: one(policy, 'domain') ?? '?',
      p: one(policy, 'p') ?? '?',
      sp: one(policy, 'sp') ?? '-',
      pct: one(policy, 'pct') ?? '100',
    },
    records: many(xml, 'record').map((record) => {
      const row = one(record, 'row');
      const evaluated = one(row, 'policy_evaluated');
      const identifiers = one(record, 'identifiers');
      const auth = one(record, 'auth_results');
      return {
        ip: one(row, 'source_ip') ?? one(row, 'source_ip_v6') ?? '?',
        count: Number(one(row, 'count') ?? 0),
        disposition: one(evaluated, 'disposition') ?? 'none',
        dkim: one(evaluated, 'dkim') ?? 'fail',
        spf: one(evaluated, 'spf') ?? 'fail',
        headerFrom: one(identifiers, 'header_from') ?? '?',
        dkimAuth: many(auth, 'dkim').map((d) => ({
          domain: one(d, 'domain') ?? '?',
          selector: one(d, 'selector') ?? '-',
          result: one(d, 'result') ?? '?',
        })),
        spfAuth: many(auth, 'spf').map((s) => ({
          domain: one(s, 'domain') ?? '?',
          result: one(s, 'result') ?? '?',
        })),
      };
    }),
  };
}

// -------------------------------------------------------------------- inputs

function expand(target) {
  const found = statSync(target);
  if (!found.isDirectory()) return [target];
  return readdirSync(target)
    .filter((name) => /\.(xml|gz|zip|b64|txt)$/i.test(name))
    .map((name) => join(target, name))
    .sort();
}

const files = targets.flatMap(expand);
const reports = [];
const unreadable = [];

for (const file of files) {
  try {
    reports.push(parseReport(unwrap(file), file));
  } catch (error) {
    unreadable.push(`${file}: ${error.message}`);
  }
}

// -------------------------------------------------------------- the per-file
// Sorted oldest first, so a policy change or a new sender reads as a sequence.
reports.sort((a, b) => a.from.localeCompare(b.from) || a.org.localeCompare(b.org));

let messages = 0;
let passed = 0;
const enforced = [];
const forwarded = [];
const sources = new Map();

for (const report of reports) {
  if (!QUIET) {
    console.log(`\n${report.from} traffic — ${report.org}`);
    console.log(
      `  policy: ${report.policy.domain} p=${report.policy.p} sp=${report.policy.sp} pct=${report.policy.pct}`,
    );
  }

  for (const record of report.records) {
    messages += record.count;
    const dmarcPass = record.dkim === 'pass' || record.spf === 'pass';
    const acted = record.disposition !== 'none';
    if (dmarcPass) passed += record.count;

    const seen = sources.get(record.ip) ?? { count: 0, pass: 0 };
    seen.count += record.count;
    if (dmarcPass) seen.pass += record.count;
    sources.set(record.ip, seen);

    if (acted || !dmarcPass) {
      enforced.push(
        `${report.from}  ${record.ip}  x${record.count}  disposition=${record.disposition} ` +
          `dkim=${record.dkim} spf=${record.spf} (from ${report.org})`,
      );
    } else if (record.spf !== 'pass') {
      // Passing on DKIM alone: a forwarder, and the thing that breaks first
      // if the policy is tightened.
      forwarded.push(`${report.from}  ${record.ip}  x${record.count}  (from ${report.org})`);
    }

    if (!QUIET) {
      const auth = [
        ...record.dkimAuth.map((d) => `dkim:${d.domain}/${d.selector}=${d.result}`),
        ...record.spfAuth.map((s) => `spf:${s.domain}=${s.result}`),
      ].join(' ');
      console.log(
        `  ${dmarcPass ? 'PASS' : 'FAIL'}  ${record.ip.padEnd(24)} x${String(record.count).padEnd(4)}` +
          ` disposition=${record.disposition.padEnd(10)} ${auth}`,
      );
    }
  }
}

// ----------------------------------------------------------------- the point
const span = reports.length ? `${reports[0].from} to ${reports[reports.length - 1].from}` : 'nothing';
console.log(`\n=== ${reports.length} report(s), ${span} ===\n`);
console.log(`  messages        ${messages}`);
console.log(`  DMARC pass      ${passed}${messages ? ` (${Math.round((passed / messages) * 100)}%)` : ''}`);
console.log(`  reporters       ${[...new Set(reports.map((r) => r.org))].join(', ') || '-'}`);
console.log(`  sending IPs     ${sources.size}`);

if (forwarded.length) {
  console.log(`\n  Passed on aligned DKIM with SPF failing — forwarding, not spoofing.`);
  console.log(`  These are what p=reject would start bouncing if a forwarder rewrote a message:`);
  for (const line of forwarded) console.log(`    ${line}`);
}

if (unreadable.length) {
  console.log(`\n  Could not read ${unreadable.length} file(s):`);
  for (const line of unreadable) console.log(`    ${line}`);
}

if (enforced.length) {
  console.log(`\n  ${enforced.length} record(s) FAILED DMARC or were acted on:`);
  for (const line of enforced) console.log(`    ${line}`);
  console.log(
    `\n  Find out what each source is before touching the policy. A failing source that\n` +
      `  is really yours needs SPF or DKIM fixed; one that is not is being blocked, which\n` +
      `  is DMARC working.\n`,
  );
  process.exit(1);
}

if (!messages) {
  console.log(`\n  No records parsed. Check the files are DMARC aggregate reports.\n`);
  process.exit(1);
}

console.log(`\n  Every message passed DMARC. Nothing was quarantined or rejected.\n`);
