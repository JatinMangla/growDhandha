# Moving off Vercel to Netlify

## Why

Vercel's own docs: Hobby is *"restricted to non-commercial personal use only. All commercial usage
of the platform requires either a Pro or Enterprise plan."* This site advertises a freelance
business, so it is commercial by that definition, and Vercel's terms let them change or end Hobby
at any time. The whole lead flow runs through this site, so leaving it on a plan it is not
entitled to is a standing risk.

Netlify's free tier permits commercial use and ships a first-party Next.js runtime, so ISR and
`next/image` keep working without hand-wiring. That was the deciding factor over Cloudflare, where
OpenNext needs a KV or R2 binding for ISR, `next/image` optimisation is reported broken on Workers,
and the tooling does not guarantee Windows — which is the machine this repo is developed on.

Vercel Pro at about $20/month remains the zero-work option if this ever turns tedious.

## What is already done, in the repo

- **`netlify.toml`.** Mostly it exists to name `@netlify/plugin-nextjs` explicitly: Netlify's
  dashboard pins that plugin to **v4** for sites that do not declare it, and v4 predates Next 15.
  On Next 16 that fails confusingly. `next.config.ts` still owns redirects, rewrites and the
  security headers — the runtime applies them, and duplicating them here would only let the two
  copies drift.
- **`src/data/site.ts` knows about Netlify.** `siteUrl` now falls back `NEXT_PUBLIC_SITE_URL` →
  Netlify (`URL`, then `DEPLOY_PRIME_URL`) → Vercel → localhost. Vercel is kept so a deploy there
  is not broken mid-move.
- **A bug was fixed while adding that.** The fallback chain used `??`, which only falls through on
  `null`/`undefined`. A platform that defines a variable but leaves it blank yields `''`, so `??`
  would have stopped on the empty value and discarded the next candidate. `firstSet()` now treats
  unset and empty as the same thing. `src/data/__tests__/site-url.test.ts` pins the whole order,
  including that a deploy preview must never announce itself as canonical.

## What cannot be verified from here

`npm run build` passing proves Next still builds. It does **not** prove Netlify's runtime applies
the CSP header, the `.md` rewrites or ISR — those only exist on a real deploy. Connecting the repo
needs the account owner, so steps 1–2 below are Jatin's, and step 3 is the proof.

## Runbook

### 1. Create the site — **done 2026-12-08**

The Netlify CLI did this, so there is nothing to click:

| | |
|---|---|
| Project | `grow-dhandha` |
| URL | https://grow-dhandha.netlify.app |
| Project ID | `da12254d-13a6-4070-9c3c-a32a01ee2514` |
| Team | `jatinmangla` (plan: **Free**) |

The local folder is linked, and `.netlify` is in `.gitignore`. The account's other site,
`starlit-madeleine-6ac991`, belongs to the `JatinMangla/Life` repo — leave it alone.

**The GitHub repo is not connected yet**, so there is no deploy-on-push. That needs an OAuth grant
from the owner, through `netlify init` or the Netlify UI. Until then, deploys are manual
(`netlify deploy --build`), which is enough to verify step 3.

### 2. Environment variables — **done 2026-12-08**

Already set by the CLI, with the **corrected** WhatsApp number:

| Variable | Value | Context |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://jatinmangla.in` | production |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | `919540151718` | all |
| `NEXT_PUBLIC_UMAMI_WEBSITE_ID` | `e79353f9-15cd-440a-bc51-e19b007f5d95` | all |

Note the **91**. Vercel had this variable set to a bare `9540151718` from launch until 2026-12-08,
which broke every WhatsApp link on the site; `normaliseWhatsappNumber` in `src/data/site.ts` now
repairs a bad value rather than trusting it. See the original instructions below for why
`NEXT_PUBLIC_SITE_URL` is the real domain from the start.

### Original instructions for steps 1–2, kept for reference

Set these in Netlify under Site configuration → Environment variables:

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://jatinmangla.in` |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | same as Vercel |
| `NEXT_PUBLIC_UMAMI_WEBSITE_ID` | `e79353f9-15cd-440a-bc51-e19b007f5d95` |

Set `NEXT_PUBLIC_SITE_URL` to the **real domain from the start**, even while DNS still points at
Vercel. The Netlify site then emits canonicals pointing at the live site, so it cannot compete with
it for indexing while being tested. `RESEND_API_KEY` / `CONTACT_TO_EMAIL` only if they are set on
Vercel today.

### 3. Prove it on the `*.netlify.app` URL, before any DNS change

Everything here was verified on Vercel on 2026-12-08, so a difference means the runtime, not the
code. Against the Netlify URL:

- [ ] **CSP header present and complete.** `curl -sI <url> | grep -i content-security-policy` —
      `connect-src` must contain `https://gateway.umami.is`. Without it Umami silently collects
      nothing, which is exactly the bug that cost this site its first week of data.
- [ ] **`.md` routes serve their own page**, not the homepage: `/pricing.md`, `/about.md`,
      `/blog/billing-software-vs-excel.md`. This has regressed twice; the path must travel as route
      segments, never `?path=`.
- [ ] **OG images 200**: `/opengraph-image`, `/twitter-image`, `/apple-icon`. Prerendered at build
      time, so they should be static files.
- [ ] **`/sitemap.xml` and `/robots.txt`** name `jatinmangla.in`, not a netlify.app host.
- [ ] **Canonical tags** on `/`, `/services`, `/pricing` point at `jatinmangla.in`.
- [ ] **`/api/contact`** still rejects a cross-origin POST, and the honeypot still drops.
- [ ] **Umami beacon reaches `gateway.umami.is` with a 200** and no `securitypolicyviolation`.
- [ ] **"Recently shipped"** renders, or is absent without erroring — that section is ISR
      (`next: { revalidate }` in `src/lib/github.ts`) and never throws by design.

### 4. Switch DNS (owner)

DNS for `jatinmangla.in` lives at **Hostinger** (`*.dns-parking.com` nameservers).

> **Only touch the `A` and `CNAME` records.** The apex `TXT` records and the `MX` records must
> survive untouched: deleting the `google-site-verification=_KGMm…` record un-verifies Search
> Console, and the SPF, DKIM (`zmail._domainkey`) and DMARC records plus the three Zoho `MX`
> records are what make `hi@jatinmangla.in` work. See "Business email" in `CLAUDE.md`. Re-list the
> records before writing any of them.

1. Add the domain in Netlify, which will name the records it wants (an `A` record for the apex and
   a `CNAME` for `www`).
2. Change those records at Hostinger. Leave `TXT` and `MX` alone.
3. Wait for Netlify to issue the certificate.
4. Confirm `https://jatinmangla.in` serves from Netlify, then re-run the step 3 checklist against
   the real domain.

### 5. Afterwards

- **Remove the custom domain from the Vercel project** so it stops answering and no certificate
  fight develops.
- **Keep the Vercel project itself for about 30 days.** `grow-dhandha-three.vercel.app` currently
  308s every path to the apex (`legacyHosts` in `src/data/redirects.ts`), and deleting the project
  kills that redirect. It was the only public URL until 2026-12-04, so give any stray links time.
  The `legacyHosts` code goes inert once that host no longer reaches this app — harmless, and its
  tests still pass, so leave it.
- **Then drop `vercel.live` from the CSP** in `next.config.ts`. It is only Vercel's preview
  toolbar, and it appears in `script-src`, `connect-src` and `frame-src`. Tightening the policy is
  the last step, not the first — do it when nothing deploys to Vercel any more.
- Update the Vercel rows in `CLAUDE.md` and `README.md`, and close owner-checklist item 6.

## Known gaps to watch

- **`next/image`.** Only `src/components/sections/Portfolio.tsx` uses it, and no project sets
  `image:` yet, so nothing is being optimised today. It starts mattering the moment owner-checklist
  item 9 adds screenshots to `public/projects/`. Netlify's runtime supports it; check a screenshot
  actually renders and is served as WebP/AVIF when that lands.
- **ISR.** Netlify supports it, but the daily GitHub revalidate is the only user of it here and
  fails silently by design, so a quiet failure would look like the section simply being absent.
- **CI is unaffected.** `.github/workflows/ci.yml` runs the tests and builds on its own; it has no
  Vercel dependency.
