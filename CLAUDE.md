# CLAUDE.md

Guide for AI assistants (and people) picking up this repo. Read this first; README.md has the
long-form, user-facing documentation, and **`docs/SEO-PLAYBOOK.md` is the SEO strategy**: what is
done, what is pending, the procedures and the results log. Keep this file current: update it in the same commit as any
change to architecture, conventions, decisions or open items.

**`docs/HANDOVER.md` is the plain-language state-of-play** — where the site is hosted, the one
thing still outstanding, what bit us and why some obvious-looking fixes were deliberately not
made. Start there if you are new, or if you are the owner rather than a developer.

## What this is

**growDhandha**: the marketing site of Jatin Mangla, a freelance web and mobile developer in Delhi
selling to Indian small businesses. It has one job: turn a visitor into a WhatsApp message.

- Live: **https://jatinmangla.in**, bought 2026-12-03 and primary since 2026-12-04. **Served by
  Netlify since the DNS cutover on 2026-12-09** (project `grow-dhandha`); it was on Vercel
  (`bom1`) before that. `www` now 301s to the apex from Netlify, and the old
  `grow-dhandha-three.vercel.app` still 308s to it from Vercel, which is why that project is kept
  for about 30 days. See `docs/NETLIFY-MIGRATION.md` and checklist item 6 for what is left.
- Repo: https://github.com/JatinMangla/growDhandha. **Pushing to `main` deploys production.**
  Work on a branch and open a PR, then **merge it yourself once CI is green** — the owner asked for
  this on 2026-12-09 ("you dont need my help to approve the merge"), because waiting on a merge
  that was never a real review just queued the work. **Never merge on a red or pending `verify`
  run**, since the merge is the deploy. This covers merging only: a DNS cutover, a production
  env-var change, or anything that can take the live site down still gets asked first — the
  2026-12-09 outage in `docs/NETLIFY-MIGRATION.md` is why.
- Stack: Next.js 16 (App Router, Turbopack), React 19, TypeScript strict, Tailwind 3.
  No animation library. Tests: Vitest 4 (unit/route), Playwright + axe (browser), Lighthouse CI.
- Pages: `/`, `/hi` (Hindi), `/services` plus six `/services/[id]`, `/pricing`, `/blog`,
  `/blog/[slug]`, `/about`, `/partners` (for agencies), `/privacy`, plus generated `/llms.txt`, `/llms-full.txt`, `*.md`,
  sitemap, robots, manifest, icons and OG images.

## Commands

```bash
npm run dev         # localhost:3000
npm run typecheck   # tsc --noEmit --incremental false
npm run lint        # eslint . (flat config, eslint.config.mjs; `next lint` no longer exists)
npm test            # vitest run: 89 unit, route, header and content-integrity tests
npm run build       # production build; run it before claiming a change works
npm run test:e2e    # playwright: 92 browser tests on port 3100 (needs a build first)
npm run lighthouse  # lhci autorun on port 3200 (needs a build first)
```

CI (`.github/workflows/ci.yml`, Node 22) runs typecheck → lint → unit → build → e2e → Lighthouse.
**Keep the `actions/*` majors on ones that declare `using: node24`** (checkout, setup-node and
upload-artifact are all on v7 as of 2026-12-08). GitHub retired the Node 20 action runtime, so an
older major does still run — forced onto Node 24 — but warns on every job. This is unrelated to
`node-version: 22`, which is the Node that runs npm.
Lighthouse fails the build on accessibility, best practices or SEO below 95, or CLS above 0.1. It
only warns on performance.

**Windows environment notes (this machine):**
- The Bash tool's sandbox cannot run Node (`EPERM lstat C:\Users\Administrator`). Run npm and npx
  through **PowerShell**. `npx <pkg>` for a package that isn't installed fails the same way, so
  install tools as devDependencies.
- Write multi-line edits containing non-ASCII text (—, ₹, →, Devanagari) with the Write/Edit tools,
  or with a Python script saved to the scratchpad. Bash heredocs and PowerShell `Set-Content` have
  mangled text or added a BOM.
- PowerShell: `measure` is a built-in alias, so don't name a function that.
- **Local Node is 26.14.0, but npm is still 10.8.1**, and npm 10.8 cannot change this dependency tree:
  `npm install <anything>` can die with `reading 'edgesOut'`. Use the npm 11 in the contained tools
  folder (below) for any dependency change: `C:\Users\<user>\.local-tools\node_modules\.bin\npm.cmd`.
  That is how Vitest 3 → 4 went in on 2027-01-01. Plain `npm run …` is fine on 10.8.1.
- **`npm install -g` does not work here.** It fails `EPERM: operation not permitted, lstat
  'C:\Users\Administrator\AppData'`, and the npm prefix is `C:\Program Files\nodejs`, which needs
  Administrator. Install a CLI tool into a contained directory instead — it changes no global
  config and stays out of the repo:
  `npm install --prefix C:\Users\<user>\.local-tools <package>`, then invoke
  `C:\Users\<user>\.local-tools\node_modules\.bin\<tool>.cmd`. **The Netlify CLI is already there**
  (`netlify.cmd`, v27.23.1) and logged in as Jatin.
- **A CLI that wants to open a browser cannot.** `netlify login` fails with `spawn EPERM` and
  prints an authorize URL plus a ticket instead. Open the URL, have the owner approve, then
  `netlify login --check <ticket>`.
- **PowerShell 5.1 strips quotes from native-command arguments**, so any CLI taking inline JSON
  fails. `netlify api updateSite --data '{...}'` is rejected as "Invalid JSON" however it is
  escaped, and bypassing the `.cmd` wrapper does not help. Use `Invoke-RestMethod` against
  `https://api.netlify.com/api/v1/...` instead; the token is in
  `$env:APPDATA\netlify\Config\config.json` under `users.<id>.auth.token`. Read it into a
  variable — never echo it.
- **`netlify deploy --build` fails locally** with the same `EPERM lstat 'C:\Users\Administrator'`
  when Netlify's build system spawns `npm run build`. Not worth chasing: build on Netlify's own
  Linux infrastructure by pushing instead.
- Lighthouse locally needs a Chrome: use Playwright's. In PowerShell:
  `$env:CHROME_PATH = (Get-ChildItem "$env:LOCALAPPDATA\ms-playwright" -Recurse -Filter chrome.exe | Select-Object -First 1).FullName`

## Architecture and conventions

- **All copy lives in `src/data/*.ts`.** Components render data; they should not contain facts.
  - **Prices:** defined once in `src/data/pricing.ts` (`STARTER`, `BUSINESS`, `CUSTOM_FROM`). Use
    `startingPrice`, `lowestPrice`, `tier(id)` and `formatINR()`. Never type `₹4,999` anywhere else.
  - **The 10,500-users figure:** `headlineUsers` from `src/data/stats.ts`.
  - **Identity, contact, socials, nav:** `src/data/site.ts`. `site.startingPrice` is derived from
    pricing, so `pricing.ts` must never import `site.ts` (it would create a cycle).
  - Bump `contentUpdatedAt` in `site.ts` when real content changes; it feeds the sitemap.
- **Hindi page (`/hi`):**
  - Copy is in `src/data/hi.ts`, keyed by the English service and tier ids. Prices and figures are
    imported, never typed. The wording is hand-maintained: when English copy changes in substance
    (timelines, support days, hours), update `hi.ts` too.
  - The content wrapper is `<div lang="hi-IN" className="lang-hi">`, since the root `<html>` stays
    `en-IN`.
  - Section ids are `hi-*` so analytics labels them separately.
  - **It uses the device's system Devanagari font, on purpose.** The Noto web font was 122 KB and
    cost about 1 s of LCP, and Android's system font is the same Noto family. Font stack and line
    height are in `.lang-hi` in `globals.css`.
  - Both languages declare `hreflang` (layout metadata, `/hi` metadata and sitemap), with "हिंदी में
    पढ़ें" in the hero and footer.
- **SEO structure** (why: `docs/SEO-PLAYBOOK.md`):
  - **Service pages are the money pages.** `/services/<id>` is rendered from `services.ts` →
    `page` (headline, summary, intro, forWho, tierIds, faqIds, postSlugs). `/services` is the hub, and
    the URL to point backlinks at.
  - **The header nav links to real pages** (`/services`, `/pricing`, `/blog`), not homepage anchors,
    because it's on every page and passes authority. Homepage service cards link one hop to each
    service page.
  - **In-text links:** any content string in posts or service intros can contain
    `[anchor](/path)`. It's rendered by `RichText`, stripped for schema and made absolute in markdown
    (`src/lib/rich-text.ts`). `src/data/__tests__/content.test.ts` fails on a broken link, an
    orphaned service page or article, a bad `tierIds`/`faqIds`/`postSlugs` reference, or a
    description outside 70–160.
  - **Titles:** wrap page titles in `seoTitle()` (`src/lib/seo.ts`). It drops the "| Jatin Mangla"
    suffix when it would exceed 65 characters. The e2e "on-page SEO" test checks every indexable
    page: title ≤ 65, description 70–160, one h1, self canonical, no noindex, unique title, in the
    sitemap. **Add every new page to `INDEXABLE` in `e2e/site.spec.ts`.**
  - **Structured data reads plain strings:** never pass `metadata.title` into JSON-LD, because it
    can be an object after `seoTitle()`.
  - **Republishing a page:** follow the header of `src/data/redirects.ts`. Permanent redirects,
    never chained.
  - **One origin.** `src/data/redirects.ts` also holds `canonicalOrigin` and `legacyHosts`;
    `next.config.ts` turns the latter into host-matched 308s, so the old vercel.app URL hands every
    path to the domain. `canonicalOrigin` is a literal on purpose — deriving it from `siteUrl` would
    resolve to `localhost` in a build with no `NEXT_PUBLIC_SITE_URL`. Hosts are matched exactly so
    preview aliases keep serving; `src/data/__tests__/redirects.test.ts` guards all of this.
  - **`/about`** is the author page (E-E-A-T). Bylines link to it, and `Person` in `JsonLd.tsx` is
    exported and reused there.
- **`/partners`** pitches white-label work to agencies; copy is in `src/data/partners.ts`. It is
  linked from the footer only (the header is for small-business buyers), shows no retail prices and
  has no markdown form. Quote time, update cadence, payment and ownership terms live in
  `partnerTerms` (defaults chosen 2026-12-07 at the owner's request; no rate figure).
- **Demos** (`/demo/<slug>`, added 2026-12-30): clickable sandboxes with sample data, opened from the
  project cards.
  - **`src/demos` is generated. Never edit it.** The demos are written in the portfolio repo
    (`D:\git\Portfolio\portfolio`, `app/routes/demo.*` and `app/components/demo`) and copied by
    `npm run sync-demos` (`-- --check` only reports). It is excluded from lint and Tailwind.
  - Ours to edit: `src/data/demos.ts` (names, descriptions, WhatsApp messages),
    `src/lib/demo-host.tsx` (links, theme, buttons; same exports as the portfolio's
    `demo-host.tsx`) and `DemoLoader.tsx`.
  - **Kept out of search on purpose:** noindex and not in the sitemap. So they are not in
    `INDEXABLE`; `e2e/demos.spec.ts` covers them instead of `PAGES`.
  - `SiteChrome` hides the header, footer and floating button there. The demo's own button carries
    `data-cta="demo"` for conversion tracking.
- **Projects** (`src/data/projects.ts`) have `kind: 'product' | 'client' | 'employer' | 'prototype'`, shown on
  the card. Own products come first. Apps behind a private login link `repo`, not `href`. Setting
  `image` swaps the monogram art for a screenshot from `public/projects/`.
- **"Recently shipped"** (`src/lib/github.ts`) lists public repos tagged with the GitHub topic
  `showcase`, revalidated daily. It never throws; on failure the section doesn't render. Repos that
  already have a project card are excluded.
- **Testimonials** (`src/data/testimonials.ts`) must be real quotes only. The section is hidden
  while the file is empty.
- **Motion is CSS-first.** `Reveal` is a *server* component that only stamps `data-reveal`; one
  `RevealObserver` drives all of them. Scroll-driven timelines live in `globals.css`. There is
  no animation library: Framer Motion was removed on 2026-12-31, and the mobile menu's enter and
  exit are CSS (`.mobile-menu`).
  - **Keep scrolling cheap** (fixed 2026-12-31 after the owner reported jitter). Reveals play once and
    are never scrubbed against scroll; no `backdrop-blur` on the header, no large `blur-[…]` filters
    in the hero, no layout reads in scroll handlers. `AnchorScroll` releases `.defer-render`
    sections one by one from the visitor's first input (doing it right after load cost ~130 ms of
    TBT, measured), because swapping the 900px placeholder for the real height
    mid-scroll made the page jump.
  - **Lazy-loaded:** the mobile menu (first open), the cursor effects in `src/lib/pointer-fx.ts` (mouse
    devices only, so phones never fetch them) and each demo. The homepage's HTML is serialized
    twice (markup plus React's payload), so repeated elements cost double: keep decoration to few
    nodes, as the `TechStack` lanes do.
- **Links and prefetch:** use `prefetch={false}` on any `<Link>` that appears on every page (header
  logo, language switch). Prefetching the whole homepage payload on every load was measured
  costing LCP.
- **Anchors:**
  - Section links are root-relative (`/#pricing`) so they work from every page. `AnchorScroll`
    handles same-page clicks and releases `content-visibility` deferral (`.defer-render`) before
    scrolling.
  - Cross-page section links stay plain `<a>` on purpose, because a full load lands exactly. They
    carry an `eslint-disable` with the reason.
  - A new below-the-fold section gets `defer-render`.
- **`ThemeScript` sweeps `<head>` before hydration.** Netlify injects a promotional HTML comment
  (`<!-- This site is hosted on Netlify… utm_source=ai-legible`) plus a newline into `<head>`.
  React 19 hydrates the whole document, so that one extra node made the head it was handed stop
  matching the head it rendered: error **#418** on every page, the server tree discarded, the whole
  page re-rendered on the client. Vercel injects nothing, so the same commit was clean there —
  which is why this looked like a code bug at first.
  - **It only happens on the free `*.netlify.app` subdomain.** Measured 2026-12-09 right after the
    cutover: `grow-dhandha.netlify.app` serves **1** comment in `<head>`, `jatinmangla.in` serves
    **0**. The wording ("Anyone can build and deploy a site like this one for free") fits — it
    advertises Netlify on the free subdomain, not on a customer's domain. **So the bug would have
    disappeared at cutover on its own, and the sweep is now a no-op in production.** It is kept
    because `grow-dhandha.netlify.app` is still the host used to verify deploys before DNS moves,
    and because the next thing Netlify injects may not be a comment. Don't remove it on the grounds
    that production looks clean — production looks clean *because* the domain is custom.
  - **There is no setting to turn it off.** `built_with_badge_enabled` and `hud_enabled` are both
    already `false` on the project; they control the badge *script*, not this comment. Netlify's own
    community forum has the question open with no answer.
  - **It cannot be fixed in the markup.** Two attempts were built, deployed and measured, and
    **neither worked**: moving the markdown `<link>`s out of `<head>`, then removing the explicit
    `<head>` element altogether. React hydrates the document's head either way. Don't retry these.
  - So `cleanHead` in `src/components/layout/ThemeScript.tsx` removes comment nodes and
    whitespace-only text nodes that are **direct children of `<head>`** — nothing else — before the
    React chunks load. It is safe only because our own build emits zero of either; an e2e test
    asserts that against the real served HTML, and
    `src/components/layout/__tests__/ThemeScript.test.ts` pins the blast radius (it must never
    delete elements or meaningful text). **Don't let it grow into a general DOM scrubber.**
  - Reproduced locally by proxying `next start` and injecting Netlify's exact comment — #418 through
    the proxy, clean on the direct port, clean again through the proxy once the sweep landed.
    The proxy recipe is in `docs/NETLIFY-MIGRATION.md`; use it before changing any of this.
  - Remove the sweep the day Netlify stops injecting, and not before.
- **Markdown for agents:**
  - `/llms.txt` and `/llms-full.txt`, plus `<page>.md` via rewrites in `next.config.ts` to
    `src/app/api/md/[[...path]]/route.ts`.
  - **The path must travel as route segments, never `?path=`.** Query strings from rewrites don't
    reach the handler, and every `.md` URL silently served the homepage. This has regressed twice,
    and a test guards it. `/hi` has no markdown form.
- **Analytics (Umami Cloud, cookieless):**
  - **Umami Cloud uses two hosts, and the CSP needs both.** The tracker is served from
    `cloud.umami.is` (`script-src`) and POSTs its events to `gateway.umami.is` (`connect-src`).
    Allow only the first and the tracker loads, `window.umami` exists, nothing errors, and every
    event is silently dropped — which is exactly what happened from launch until **2026-12-08**,
    so the Umami dashboard was empty that whole time. Both origins come from
    `UMAMI_SCRIPT_ORIGIN` / `UMAMI_COLLECT_ORIGINS` in `src/lib/analytics.ts`, which
    `next.config.ts` imports, and `src/lib/__tests__/security-headers.test.ts` asserts the
    collect host is in `connect-src` by **literal string** — never rewrite that test to loop over
    the constant, or it will pass while the policy is broken.
  - The e2e suite could not catch this: the tracker only renders when
    `NEXT_PUBLIC_UMAMI_WEBSITE_ID` is set, and CI never sets it. That is why the guard is a unit
    test on the policy. The e2e page test now also captures `securitypolicyviolation` events, not
    just console errors.
  - **Conversion tracking:** `ConversionTracking` (one delegated listener) sends `whatsapp_click`,
    `call_click`, `email_click` for `wa.me`, `tel:` and `mailto:` links. The label comes from the
    nearest `data-cta`, otherwise the section `id`. The contact form calls `track()` itself, since
    it uses `window.open` rather than a link.
  - **Field Core Web Vitals:** `WebVitals.tsx` (`useReportWebVitals`) sends **one** `web_vitals`
    event per visit — LCP, CLS, INP, TTFB, FCP and the path — flushed on
    `visibilitychange`/`pagehide`, deferred by a microtask so web-vitals settles LCP/CLS/INP
    first. One event, not six, to keep the Umami quota in hand. Delivery is best effort: Umami
    sends with `fetch`, not `sendBeacon`, so a hard navigation away can lose it. This is the free
    stand-in for Vercel Speed Insights, and it adds no third-party origin.
  - Budget: Umami Hobby is **100K events/month, 1 site, 6-month retention** (verified
    2026-12-08). At ~2 events a visit that is ~50K visits/month.
- **Contact form:**
  - WhatsApp hand-off; the phone field is optional.
  - If `RESEND_API_KEY` and `CONTACT_TO_EMAIL` are set, it also `sendBeacon`s to `/api/contact`,
    which emails a copy. That route checks same-origin, drops honeypot (`company`) submissions,
    re-validates, and rate-limits per IP (in-memory, best effort).
  - Nothing is stored.
- **Security:** CSP and other headers are in `next.config.ts`. `script-src` keeps `'unsafe-inline'`
  deliberately; a nonce would force dynamic rendering. **Any new third-party origin must be added to
  the CSP — and check which directive it actually needs.** A service that loads a script from one
  host and sends data to another needs an entry in both `script-src` and `connect-src`; getting
  that wrong fails silently (see "Analytics" above). The e2e suite fails on any CSP console error
  or `securitypolicyviolation` event, and `src/lib/__tests__/security-headers.test.ts` asserts the
  policy itself.
- **SEO:**
  - One JSON-LD `@graph` (`src/components/seo/JsonLd.tsx`, exported as `homepageGraph`).
  - It declares a service-area business: no street address or postcode. Never add a fake one.
  - FAQ and HowTo rich results no longer appear in Google; the schema is kept for other consumers.
- Next.js page and route files may only export Next's own names. Shared constants go in
  `src/data` or `src/lib`.

## Testing

- **Unit and route tests (Vitest, `src/**/__tests__`):** validation, generated markdown,
  GitHub parsing, JSON-LD shape, the `/api/contact` guards, and `/api/md` plus its rewrite rules.
- **Browser tests (Playwright, `e2e/site.spec.ts`, desktop plus Pixel 7):** every page loads with
  zero console errors (CSP included), and axe finds zero WCAG A/AA violations in light and dark mode.
  Also covered: anchors landing from other pages and in place, the mobile-menu focus trap, the
  contact hand-off, the floating button's `inert`, the Hindi page, and `.md` routes. **When adding a
  page, add it to `PAGES` in `e2e/site.spec.ts`.**
- **Performance:** local Lighthouse scores swing 20+ points between runs on this machine. Compare
  medians of 5 runs, build against build (a `git worktree` of the old commit works), before
  concluding anything. Measured on 2026-09-24:

  | Page | Performance | Accessibility / Best practices / SEO |
  |---|---|---|
  | `/` (median of 5) | 87 (pre-audit build: 81) | 100 |
  | `/hi` | 87 | 100 |
  | `/pricing`, articles | ~90 | 100 |

  Homepage LCP is about 3.4 s under simulated mobile throttling, and TBT about 210 ms.

## Environment variables

| Variable | Needed | Effect |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | prod | Canonical URLs, sitemap, OG. Falls back to Vercel's URL |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | yes | `wa.me` links |
| `NEXT_PUBLIC_UMAMI_WEBSITE_ID` | optional | Loads Umami; unset means no analytics script |
| `RESEND_API_KEY` + `CONTACT_TO_EMAIL` | optional | Email copy of enquiries; changes form and privacy wording |
| `CONTACT_FROM_EMAIL` | optional | Resend sender on a verified domain |
| `GITHUB_TOKEN` | optional | Higher GitHub API limit for "Recently shipped" |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | optional | Search Console meta tag (works on vercel.app, no domain needed) |
| `NEXT_PUBLIC_BING_SITE_VERIFICATION` | optional | Bing Webmaster Tools `msvalidate.01` meta tag |

The homepage is static, so env changes need a redeploy.

## Business email (set up 2026-12-05)

`hi@jatinmangla.in` is the public address and the value of `site.email`. The mailbox behind it is
**Zoho Mail, Forever Free plan, US data centre** (`mailadmin.zoho.com` — the account already existed
there, so the India DC was not an option). `jatin@` is the real mailbox and admin login; `hi@` and
`accounts@` are aliases into it.

The mail DNS lives at **Hostinger** (`jatinmangla.in` uses `*.dns-parking.com` nameservers; the
plugin Hostinger MCP server writes it). Current records, all verified passing (SPF, DKIM and DMARC
all `PASS` in a real Gmail delivery test on 2026-12-05):

| Name | Type | Value |
|---|---|---|
| `@` | MX | `10 mx.zoho.com`, `20 mx2.zoho.com`, `50 mx3.zoho.com` |
| `@` | TXT | `v=spf1 include:zoho.com ~all` |
| `@` | TXT | `google-site-verification=_KGMm…` — **Search Console; deleting it un-verifies the property** |
| `@` | TXT | `zoho-verification=zb44987179.zmverify.zoho.com` |
| `zmail._domainkey` | TXT | `v=DKIM1; k=rsa; p=MIGfMA0…` |
| `413372307._domainkey` | TXT | `k=rsa; p=MIGfMA0…` — **a second DKIM key, undocumented until 2026-12-09** |
| `_dmarc` | TXT | `v=DMARC1; p=quarantine; rua=mailto:jatin@jatinmangla.in; fo=1` |

- The domain previously shipped Hostinger's "no mail" defaults — a **null MX** (`0 .`), `v=spf1 -all`
  and `p=reject`. All three had to go. Don't reinstate them.
- **Never write the apex TXT records with `overwrite: true` without re-listing them first**: they
  share one name and type, so a partial write drops the Search Console and verification records.
- **The full zone is 7 record sets**, and `dns_records_list` is the only honest inventory — this
  table was missing `413372307._domainkey` until a zone read on 2026-12-09 surfaced it. Count the
  sets before and after any write. Hostinger's `dns_records_update` with `overwrite: true` deletes
  and recreates only the records matching **both** name and type, so writing `@`/`A` cannot touch
  `@`/`MX` or `@`/`TXT` — but writing `@`/`TXT` would replace all three at once.
  `dns_records_validate` takes the same payload and is read-only; run it first. Hostinger also
  snapshots the zone on every update (`dns_snapshots_list`), which is the rollback path.
- Free plan limits that shape decisions: **no IMAP/POP** (so the Zoho app is the only phone client,
  not Gmail), 5 GB, 5 users, forwarding restricted. Mail Lite (about ₹59/user/month, annual) lifts
  them if the no-IMAP restriction starts to hurt.
- **Zoho Mail's usage policy forbids bulk, marketing and automated mail.** Manual one-to-one
  outreach is fine; cold-email sequences through a tool are not, and would risk the mailbox that
  client mail arrives in. Cold outreach belongs on a separate domain with its own mailbox.
- When Resend is set up (owner checklist 4), verify **`send.jatinmangla.in`**, not the apex, so its
  SPF and DKIM stay independent of Zoho's.
- DMARC is at `p=quarantine` deliberately: raise it to `p=reject` after a few weeks of clean
  `rua` reports.
- **Checking the `rua` reports is `npm run dmarc`** — fetch, then parse. `npm run dmarc:check`
  re-parses what is already downloaded, without touching the network.
- **A cloud scheduled task watches them daily**, so nobody has to remember to look: "DMARC watch —
  jatinmangla.in" (`trig_01TyNTuxEaXGVeywumsrftSm`, 6 PM IST daily,
  https://claude.ai/code/routines/trig_01TyNTuxEaXGVeywumsrftSm). It cannot run
  `fetch-dmarc.mjs` — that needs the owner's local credentials — so it reads the mailbox through
  the **Zoho Mail claude.ai connector** instead, writes each attachment's base64 to a file and runs
  `parse-dmarc.mjs` on it from a fresh clone. Same parser as the local command, so the two cannot
  drift apart. It answers in one line when everything passes and only elaborates on a real failure,
  and it is told that SPF-fail with aligned-DKIM-pass is the known forwarding path and must not be
  reported as a problem — without that it would cry wolf most weeks. Verified on 2026-12-14: its
  first run returned the same 7 messages for Dec 10–13 that `npm run dmarc` did locally.
  **Don't build a second watcher**; change or disable this one.
- **Fetching them:** `scripts/fetch-dmarc.mjs`. Zoho's free plan has no IMAP or POP, so the REST
  API is the only way in, and it needs OAuth: `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET` and
  `ZOHO_REFRESH_TOKEN` from a **Self Client** at https://api-console.zoho.com with scope
  `ZohoMail.accounts.READ,ZohoMail.messages.READ`. **Those three are local tooling credentials —
  keep them in `.env.local` and never add them to Netlify or Vercel.** The script loads
  `.env.local` itself via `process.loadEnvFile`, because only Next.js reads that file and these
  scripts run under plain `node` — without it the keys sit in the documented place and still
  report missing. It also tolerates a UTF-8 BOM, which otherwise gets parsed into the first key
  and loses exactly the first variable (Notepad and `Out-File -Encoding utf8` both write one). The site never reads mail,
  so a refresh token in a hosting dashboard would be standing risk for no benefit. Hosts are
  Zoho's `.com` ones because the mailbox is on the **US** data centre; `ZOHO_ACCOUNTS_HOST` and
  `ZOHO_MAIL_HOST` override them, and accept a full `http://` origin so the script can be pointed
  at a stub and tested without credentials. Downloads land in `dmarc-reports/`, which is
  gitignored: the reports name the IPs of everyone who mails the domain, and they are re-fetchable.
  Re-running skips what is already there. It exits **2** on a configuration problem, to stay
  distinguishable from `parse-dmarc.mjs` exiting **1** on a report that actually failed DMARC.
  The whole flow was verified end to end against a local stub shaped to Zoho's documented
  responses — OAuth refresh, account lookup, search, `attachmentinfo`, attachment bytes, the
  `Zoho-oauthtoken` header prefix (not `Bearer`), and attachment names being sanitised before they
  become file paths. **It then ran against live Zoho on 2026-12-12**, once the owner created the
  Self Client: `npm run dmarc` fetched all 7 reports and parsed them in one command. So the
  documented search (`subject:"Report Domain"::has:attachment`) is confirmed working against the
  real API, not just the stub — it was the one part the stub could not prove.
- **Reading the `rua` reports:** `node scripts/parse-dmarc.mjs <file|dir>`. Aggregate reports
  arrive at `jatin@jatinmangla.in` as gzipped or zipped XML, so they are unreadable in a mail
  client and go unread; the script unpacks them (it also takes the base64 a mail API returns),
  prints each sending IP with its DKIM and SPF results, and exits non-zero if anything was
  quarantined, rejected or failed DMARC. A message that fails SPF but passes **aligned DKIM**
  still passes DMARC — that is forwarding, and it is listed separately rather than as a failure.
- **Baseline, measured 2026-12-11** (7 reports, Dec 4–10 traffic, from Google, Microsoft and
  GoDaddy): **23 messages, 100% DMARC pass, nothing quarantined or rejected.** Notes that bear on
  the `p=reject` decision:
  - Reports do arrive daily from Google, roughly a day in arrears — a report dated the 11th covers
    the 10th. A day with no outbound mail produces no report, so weekend gaps are normal, not a
    fault. Microsoft and GoDaddy report only occasionally.
  - Almost all mail comes straight from Zoho (`165.173.180/182.x`) and passes SPF **and** DKIM.
  - Three records passed on DKIM alone with SPF failing, all one forwarding path: a mailbox at
    `serpbulls.com` (Namecheap shared hosting, `104.219.248.46`, which relays outbound through
    MailChannels, `23.83.216.35`) auto-forwards mail from the domain, plus one Gmail forward. Not
    spoofing — a forger could not produce a valid `zmail` signature. **This is the thing `p=reject`
    would start bouncing** if a forwarder ever rewrote a message and broke the DKIM signature.
  - 23 messages over a week is too thin to tighten on. Wait for `send.jatinmangla.in` (Resend,
    owner checklist 4) to appear in reports and pass first: it is a new DKIM identity, and
    tightening the policy before it has been seen passing would risk the enquiry-backup mail.
  - The oldest report shows `p=none` for Dec 4 traffic and `p=quarantine` from Dec 7 on, which is
    just the Dec 5 record change propagating. Not a regression.

## Decisions already made (don't re-litigate)

- **Employer work stays.** Jatin has permission from AAPNA Infotech to show Mera Monitor and the
  related stats. It is labelled "Professional work".
- The portfolio adds Kundli Predict (`predict`), Personal Vault (`personal-vault`) and CareerPilot
  AI (`CareerPilot-AI`). shuraa-tax-portal and meramonitor-mcp-server are deliberately excluded.
- **"Ask Your Data"** is shown at the owner's request (2026-12-30) and is anonymised on purpose. This
  repo is public too: never write here, in code or in a commit what it was built against.
- **Insurance Voice Assistant** is a hackathon prototype, not an SBI Life product. Always say so where it
  appears, and never use SBI Life's logo.
- **Analytics: Umami Cloud (cookieless).** PR #1 (Vercel Web Analytics, opened by the Vercel bot)
  should be closed, not merged. It duplicates Umami, can't record click events on the Hobby plan,
  would make `/privacy` inaccurate, and conflicts with `main`. **Re-confirmed 2026-12-08** against
  the published limits: Vercel Hobby gives 50K events/month, a 1-month window and **no** custom
  events or UTM; Umami Hobby gives 100K events/month, 6 months and custom events plus funnels. So
  Vercel Web Analytics is the weaker free option, not a fallback.
- **What is actually switched on in the Vercel dashboard** (checked in the dashboard 2026-12-08,
  correcting an earlier guess in this file):
  - **Web Analytics: off.** `/analytics` shows the marketing splash with an **Enable** button and a
    watermarked *"This preview shows demo data."* — the 18K visitors, `/docs` and `/changelog`
    rows and Hacker News referrers there are Vercel's fixture, not this site. Nothing to turn off,
    and nothing to read. Don't mistake that screen for real traffic.
  - **Speed Insights: cannot be switched off, and there is nothing to switch off.** On Hobby it is
    the default state of *every* project, not a per-project toggle — verified 2026-12-08 by
    opening an unrelated project (`predict`), which shows the identical "Get Started" panel and
    Real Experience Score shell. `grow-dhandha` collects nothing there because
    `@vercel/speed-insights` is not a dependency, and it never will be.
    **Don't go looking for the off switch again:** it is not in the ⋯ menu (which offers only
    "Upgrade to Speed Insights Plus"), and there is no Speed Insights section under project
    Settings. `vercel project speed-insights disable` sounds right but only **downgrades from
    Plus to the free tier**; it does not disable the feature. The only lever is the internal
    `POST /speed-insights/toggle` the dashboard itself uses, which is not a supported public API
    and is not worth forging a request to reach.
  - Hobby caps it anyway: 10K events per 30 days, 24h/7d ranges only, all Core Web Vitals behind
    Pro. The `web_vitals` event replaces it for free.
- `Accept: text/markdown` negotiation and the middleware were removed on purpose: an edge function
  on every page view wasn't worth it.
- `/hi` uses system Devanagari fonts, not a web font (measured; see above).
- **No one-page-per-FAQ stubs, and no mass city or industry pages.** Thin pages on a new,
  low-authority site end up "crawled — not indexed", and near-duplicate location pages are doorway
  pages under Google's spam policy. Reasoning is in the SEO playbook.

## History

- **PR #2** (`audit-fixes`, merged 2026-09-24): full audit fixes. Nav on sub-pages, markdown
  routing, JSON-LD address, single source for prices, Umami tracking, lead-backup email, portfolio
  projects, privacy page, CSP, Next 16, Vitest, CI.
- **PR #3** (`finish-followups`, merged): Playwright and axe browser tests, Lighthouse CI budgets,
  the Hindi page, the prefetch fix, a clean reinstall, and an honest performance section in the
  README.
- **PR #5** (`domain-live`, merged 2026-12-04, `10838d0`): the move to `jatinmangla.in`. The domain
  had been attached in Vercel as a 308 **to** the old vercel.app URL, so it resolved with a valid
  certificate while bouncing every visitor away. Fixed, `www` added, `NEXT_PUBLIC_SITE_URL` moved,
  and the old host now 308s to the apex from `legacyHosts` in `src/data/redirects.ts`.
- **`seo-playbook` branch** (pushed 2026-09-30): applied the PageRank and topical-authority playbook
  (Edward Sturm and David Quaid episode). Service pages and hub, nav to money pages, in-text
  cluster links, `/about`, a redirects mechanism, the title-length fix, Bing verification,
  content-integrity and on-page SEO tests, and `docs/SEO-PLAYBOOK.md`.

## Owner checklist (things only Jatin can do; ask about progress)

1. [x] Node is **26.14.0** locally, and Vitest 4 is installed (2027-01-01, using npm 11; see the
   environment notes).
2. [x] Merge the `finish-followups` PR. [x] Merge the `seo-playbook` PR (#4, `6ed6977`).
   [x] Close PR #1 (closed, not merged, as decided below).
3. [x] Umami: site created and `NEXT_PUBLIC_UMAMI_WEBSITE_ID` set in Vercel (Production). The
   `cloud.umami.is` script is confirmed loading in production. Worth checking the site's domain in
   the Umami dashboard still says `jatinmangla.in` after the move.
   [x] **Collection verified in production on 2026-12-08**, after the CSP fix (PR #12) deployed:
   `POST https://gateway.umami.is/api/send` returns **200** from `jatinmangla.in` with no CSP
   violation, and a real `web_vitals` event arrived
   (`{FCP:700, TTFB:58, LCP:700, CLS:0, path:'/services'}`). Before the fix the same call was a
   `TypeError: Failed to fetch` with a `connect-src` violation. So the transport works end to end.
   [ ] Still worth doing once there is traffic: confirm the **dashboard UI** actually fills up.
   Note that history does not go back — everything before that deploy was dropped and is gone.
   A handful of events on `/` and `/services` on 2026-12-08 are these verification runs, not
   visitors. Two earlier test events, `mcp_pipeline_test` and `mcp_pipeline_test_2`, were fired
   while the CSP still blocked them, so they should not appear at all.
   [x] **Nothing to do on the Vercel side** (settled 2026-12-08). Web Analytics was never enabled
   (Enable button over demo data), and Speed Insights has no off switch on Hobby — it is every
   project's default and collects nothing here. See "What is actually switched on" above before
   re-opening either question.
4. [x] **Resend is already live on Vercel** — `RESEND_API_KEY` and `CONTACT_TO_EMAIL` are both set
   in Production (confirmed 2026-12-08; this box was wrongly left unticked). Both are
   `type: sensitive` there, which is **write-only** — the API returns an empty value even to the
   account owner, so nobody can read them back and `CONTACT_TO_EMAIL`'s actual value is unknown.
   Don't assume it is `hi@jatinmangla.in`; that is what it *should* be, not what was typed.
   [ ] Still open: **set both on Netlify before the DNS cutover**, or the lead-backup email stops
   silently. `/api/contact` answering 204 instead of 403 cross-origin is the tell — see
   `docs/NETLIFY-MIGRATION.md`.
   [ ] Still open: `CONTACT_FROM_EMAIL` on the verified sending domain `send.jatinmangla.in`
   (see "Business email").
5. [x] CareerPilot-AI: production `AUTH_PASSWORD` changed and the default removed (2026-09-26,
   recorded in that repo's `docs/PROJECT-STATUS.md`).
6. [ ] **Vercel Hobby is non-commercial only** — Vercel's own docs, re-checked 2026-12-08. The
   decision (2026-12-08) is **Netlify's free tier**, which permits commercial use and has a
   first-party Next.js runtime, so ISR and `next/image` keep working. Cloudflare was rejected:
   OpenNext needs a KV/R2 binding for ISR, `next/image` is reported broken on Workers, and its
   tooling does not guarantee Windows.
   **Follow `docs/NETLIFY-MIGRATION.md` — the order matters, and step 4 can break the mail DNS.**
   State as of 2026-12-08: the site is **built, linked and verified** on
   `https://grow-dhandha.netlify.app`. Deploy-on-push works (deploy key + build hook + push
   webhook, **not** the GitHub App, so no PR previews and no commit statuses — that is deliberate;
   the App wants account-wide write). Three env vars are set there.
   [x] The React **#418** hydration fix is deployed and **confirmed in production on 2026-12-09**
   (`73bf462`), with Netlify's comment injection still happening and hydration succeeding anyway.
   [x] **DNS moved on 2026-12-09 and `jatinmangla.in` is served by Netlify.** The certificate
   issued in 62 seconds; the first attempt earlier that day was rolled back after fifteen minutes
   of HTTPS downtime because the certificate never appeared. Full verification and both attempts
   are in the runbook's step 4. All mail records survived both writes (12/12 on
   `scripts/verify-dns-cutover.mjs`).
   [ ] Still open, and deliberately deferred while the Vercel project lives: the custom domain
   stays attached to Vercel as the **rollback path**, `vercel.live` stays in the CSP because Vercel
   still builds PR previews, and `README.md`'s "Deploying to Vercel" section stays accurate for
   now. Runbook step 5.
   [ ] Still open and **the owner's**: the Resend variables (item 4). `/api/contact` answering
   **204** rather than 403 to a cross-origin POST is the live tell that the enquiry backup email
   is off.
7. [x] Buy a domain: `jatinmangla.in`, live 2026-12-04 and **finished 2026-12-05**. The vercel.app
   host 308s to it in code (verified in production), IndexNow submitted, Search Console and Bing
   verified, repo About pointed at `/services`. LinkedIn was deliberately skipped: the old profile
   (`jatin-mangla-22435060`) is an employee profile. On 2026-12-07 the site's LinkedIn link moved to
   `jatinmangla-profile` (PR #10); adding `/services` to that profile is still the owner's call.
   Full state in "The domain move" in `docs/SEO-PLAYBOOK.md`.
8. [x] Search Console (**Domain** property, DNS TXT) and Bing (imported from Search Console), both on
   `jatinmangla.in` as of 2026-12-05 — so the meta-tag variables stayed empty and are not needed.
   **The apex TXT record must stay**: deleting it un-verifies the property.
   [ ] Still open: a Google Business Profile (service area, no address).
8b. [ ] Earn the first links, following the backlink table in `docs/SEO-PLAYBOOK.md`. Note that
   **GitHub links are all `nofollow`** (verified), READMEs included, so they bring visitors but no
   authority — the Life portfolio is the only one he controls that would pass any. **But that repo's
   `CLAUDE.md` says growDhandha is deliberately not on the portfolio, by the owner's choice**, so
   don't add the link unless he changes his mind.
9. [x] `showcase` topic added to `growDhandha` and `Life` (2027-01-02). Tag more repos any time.
   [ ] Project screenshots: demo screenshots were tried on 2027-01-02 and left out. The card banner
   is only 128–144px tall, so a screenshot shows a cut-off toolbar with the labels on top of it. It
   needs a taller banner first, which is a design decision.
10. [ ] A photo of Jatin (then add it to the hero or WhyMe section), and real testimonials in
    `src/data/testimonials.ts`.
11. [ ] A native Hindi speaker should read `/hi`.
12. [ ] Decide whether the "Most chosen" and "Available for new projects" badges are true, what the
    Mon–Sat 10–8 hours should be, and on one brand name ("growDhandha" in the manifest vs "Jatin
    Mangla").
13. [ ] Keep publishing blog posts, one every 1–2 weeks, never batched. The first five share
    2026-09-02; "What is a CRM?" followed on 2027-01-02, so the next is due 9–16 January.
14. [x] `/partners` is merged and live (checked 2027-01-01). The owner confirmed on 2026-12-07 that
    they are authorised to use the Mera Monitor work there.
    [ ] Still worth the owner's read: the default terms in `partnerTerms`.

## Code follow-ups (none blocking)

- A photo slot in the hero, once the owner provides a photo.
- A Hindi version of the blog or FAQ, only if `/hi` traffic justifies it (check Umami's `hi-*`
  labels).
- Once Search Console has 4–8 weeks of data, the monthly routine in `docs/SEO-PLAYBOOK.md`: the
  1-hour update, strong → weak links, and republishing stuck pages. Log each one in its results
  table.
- New articles from the content plan in the playbook, each linked into its cluster.
- If Umami shows agent traffic to `.md` URLs, consider restoring `Accept` negotiation, with a
  narrow matcher.
