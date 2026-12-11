/**
 * Downloads the DMARC aggregate reports out of the Zoho mailbox, so that
 * checking them is one command instead of a hunt through the webmail UI.
 *
 * Pairs with `scripts/parse-dmarc.mjs`, which reads what this writes:
 *
 *   node scripts/fetch-dmarc.mjs                  # into ./dmarc-reports
 *   node scripts/parse-dmarc.mjs dmarc-reports
 *
 * Zoho's free plan has no IMAP or POP (see "Business email" in `CLAUDE.md`),
 * so the REST API is the only way in, and it needs OAuth. Three environment
 * variables, from a **Self Client** in the Zoho API console
 * (https://api-console.zoho.com) with scope
 * `ZohoMail.accounts.READ,ZohoMail.messages.READ`:
 *
 *   ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN
 *
 * Keep them in a local `.env.local` or your shell profile. **They are local
 * tooling credentials: do not add them to Netlify or Vercel.** The site never
 * reads mail, and a refresh token in a hosting dashboard is a standing risk
 * for no benefit. The mailbox is on Zoho's **US** data centre, hence the
 * `.com` hosts; override with ZOHO_ACCOUNTS_HOST / ZOHO_MAIL_HOST if that
 * ever changes.
 *
 * Existing files are left alone, so re-running costs one search call and
 * fetches only what is new.
 *
 * Exits 2 on a configuration problem (so it is distinguishable from a report
 * that fails DMARC, which is `parse-dmarc.mjs` exiting 1).
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Only Next.js reads `.env.local`; plain `node` does not. Without this, the
// credentials below would be sitting in the file the docs tell you to put
// them in, and the script would still report them missing.
for (const file of ['.env.local', '.env']) {
  try {
    process.loadEnvFile(file);
  } catch {
    // Absent, or an older Node without loadEnvFile: the env vars may still be
    // exported in the shell, so let the missing-credentials check report it.
  }
}

// A UTF-8 BOM gets parsed as part of the first key, so an env file saved by
// Notepad or PowerShell's `Out-File -Encoding utf8` loses exactly its first
// variable — and reports it missing while it is plainly there in the file.
for (const [key, value] of Object.entries(process.env)) {
  if (key.startsWith('﻿')) process.env[key.slice(1)] = value;
}

/** Bare hostname, or a full origin — the latter so the script can be pointed
 *  at a local stub and actually exercised without live credentials. */
const origin = (host) =>
  /^https?:\/\//.test(host) ? host.replace(/\/$/, '') : `https://${host}`;

const ACCOUNTS = origin(process.env.ZOHO_ACCOUNTS_HOST ?? 'accounts.zoho.com');
const MAIL = origin(process.env.ZOHO_MAIL_HOST ?? 'mail.zoho.com');

// Every reporter's subject carries the phrase "Report Domain" — Google writes
// "Report domain:", GoDaddy "Report Domain:", Microsoft prefixes "[Preview]"
// — so one phrase match covers all of them. Zoho's search syntax is
// `parameter:value`, joined by `::` for AND.
const DEFAULT_SEARCH = 'subject:"Report Domain"::has:attachment';

// A failed API call is a configuration problem nine times in ten — a revoked
// token, the wrong data centre — so report it as one line rather than a stack
// trace, and with the same exit code as missing credentials.
const fatal = (error) => {
  console.error(`\n${error?.message ?? error}\n`);
  process.exit(2);
};
process.on('uncaughtException', fatal);
process.on('unhandledRejection', fatal);

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i > -1 && args[i + 1] ? args[i + 1] : fallback;
};

if (args.includes('--help')) {
  console.log(
    `Usage: node scripts/fetch-dmarc.mjs [--out <dir>] [--limit <n>] [--search <key>]\n\n` +
      `  --out     where to write reports (default dmarc-reports)\n` +
      `  --limit   most messages to consider, 1-200 (default 50)\n` +
      `  --search  Zoho searchKey (default ${DEFAULT_SEARCH})\n`,
  );
  process.exit(0);
}

const OUT = flag('out', 'dmarc-reports');
const LIMIT = Math.min(Math.max(Number(flag('limit', 50)) || 50, 1), 200);
const SEARCH = flag('search', DEFAULT_SEARCH);

const { ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN } = process.env;
if (!ZOHO_CLIENT_ID || !ZOHO_CLIENT_SECRET || !ZOHO_REFRESH_TOKEN) {
  const missing = [
    ['ZOHO_CLIENT_ID', ZOHO_CLIENT_ID],
    ['ZOHO_CLIENT_SECRET', ZOHO_CLIENT_SECRET],
    ['ZOHO_REFRESH_TOKEN', ZOHO_REFRESH_TOKEN],
  ]
    .filter(([, v]) => !v)
    .map(([k]) => k);
  console.error(
    `\nMissing ${missing.join(', ')}.\n\n` +
      `Create a Self Client at https://api-console.zoho.com with scope\n` +
      `  ZohoMail.accounts.READ,ZohoMail.messages.READ\n` +
      `then set those three variables locally. Never set them on Netlify or Vercel.\n` +
      `See the header of this script, and "Business email" in CLAUDE.md.\n`,
  );
  process.exit(2);
}

/** Zoho's own prefix, which is not `Bearer` even though the token says so. */
let authHeader = '';

async function accessToken() {
  const url = new URL(`${ACCOUNTS}/oauth/v2/token`);
  // Zoho documents these as query parameters on the POST, not as a body.
  url.searchParams.set('refresh_token', ZOHO_REFRESH_TOKEN);
  url.searchParams.set('client_id', ZOHO_CLIENT_ID);
  url.searchParams.set('client_secret', ZOHO_CLIENT_SECRET);
  url.searchParams.set('grant_type', 'refresh_token');

  const response = await fetch(url, { method: 'POST' });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.access_token) {
    // Never echo the response wholesale: it can contain the token on success,
    // and the credentials are not ours to leak into a terminal log.
    throw new Error(
      `token refresh failed (HTTP ${response.status}${body.error ? `, ${body.error}` : ''}). ` +
        `A revoked refresh token or the wrong data centre are the usual causes.`,
    );
  }
  return body.access_token;
}

async function api(path, { raw = false } = {}) {
  const response = await fetch(`${MAIL}${path}`, {
    headers: { Authorization: authHeader, Accept: raw ? 'application/octet-stream' : 'application/json' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} on ${path.split('?')[0]}`);
  return raw ? Buffer.from(await response.arrayBuffer()) : response.json();
}

/**
 * Attachment names come from strangers, and they are about to become file
 * paths. Keep the basename and a conservative character set: the real names
 * look like `google.com!jatinmangla.in!1796860800!1796947199.zip`.
 */
function safeName(name, fallback) {
  const base = String(name ?? '')
    .split(/[\\/]/)
    .pop()
    .replace(/[^A-Za-z0-9._!@-]/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 150);
  return base || fallback;
}

authHeader = `Zoho-oauthtoken ${await accessToken()}`;

let accountId = process.env.ZOHO_ACCOUNT_ID;
if (!accountId) {
  const accounts = await api('/api/accounts');
  const first = accounts?.data?.[0];
  if (!first?.accountId) throw new Error('no account returned by /api/accounts');
  accountId = first.accountId;
  console.log(`account: ${first.primaryEmailAddress ?? first.mailboxAddress ?? accountId}`);
}

const search = new URLSearchParams({ searchKey: SEARCH, limit: String(LIMIT), start: '1' });
const hits = (await api(`/api/accounts/${accountId}/messages/search?${search}`))?.data ?? [];
console.log(`search: ${hits.length} message(s) matching ${SEARCH}`);

mkdirSync(OUT, { recursive: true });

let written = 0;
let skipped = 0;
const problems = [];

for (const message of hits) {
  const { folderId, messageId } = message;
  if (!folderId || !messageId) continue;
  const base = `/api/accounts/${accountId}/folders/${folderId}/messages/${messageId}`;

  try {
    const info = await api(`${base}/attachmentinfo`);
    const attachments = info?.data?.attachments ?? info?.data?.message?.attachments ?? [];
    if (attachments.length === 0) continue;

    for (const attachment of attachments) {
      const name = safeName(attachment.attachmentName, `${messageId}.bin`);
      const target = join(OUT, name);
      if (existsSync(target)) {
        skipped += 1;
        continue;
      }
      writeFileSync(target, await api(`${base}/attachments/${attachment.attachmentId}`, { raw: true }));
      console.log(`  + ${name}`);
      written += 1;
    }
  } catch (error) {
    // One unreadable message should not lose the rest of the run.
    problems.push(`${messageId}: ${error.message}`);
  }
}

console.log(`\n${written} new, ${skipped} already present, in ${OUT}/`);
if (problems.length) {
  console.log(`\n${problems.length} message(s) could not be read:`);
  for (const line of problems) console.log(`  ${line}`);
}
if (written + skipped === 0) {
  console.log(`\nNothing downloaded. Check the searchKey, or that reports are still arriving.\n`);
  process.exit(2);
}
console.log(`\nNow: node scripts/parse-dmarc.mjs ${OUT}\n`);
