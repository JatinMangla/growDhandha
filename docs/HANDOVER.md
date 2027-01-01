# Handover — jatinmangla.in

Written 2026-12-09, at the end of the move off Vercel. Plain language on purpose: this is the
"where things stand and what to watch" page. `CLAUDE.md` is the technical hand-off for whoever
(or whatever) edits the code next, and `docs/SEO-PLAYBOOK.md` is the growth plan.

---

## Where the site lives now

| | |
|---|---|
| Address | **https://jatinmangla.in** |
| Hosting | **Netlify**, free plan, project `grow-dhandha` |
| Before 2026-12-09 | Vercel (still kept, see below) |
| Code | https://github.com/JatinMangla/growDhandha |
| How it deploys | Merge to `main` → Netlify builds and publishes, automatically |
| Analytics | Umami Cloud, free plan |
| Email | `hi@jatinmangla.in`, Zoho Mail free plan |
| Domain + DNS | Hostinger |

**Why it moved.** Vercel's free plan is for non-commercial use only. This site advertises a
business, so it was on a plan it was not entitled to, and Vercel can change or end that plan
whenever they like. Netlify's free plan allows commercial use. Nothing was wrong with Vercel
technically.

---

## The one thing still outstanding

**Two settings are missing on Netlify**, and only the owner can add them:

```bash
netlify env:set RESEND_API_KEY   "<value>" --context production
netlify env:set CONTACT_TO_EMAIL "<value>" --context production
```

Then redeploy (merge anything, or hit "Trigger deploy" in Netlify).

**What it costs while they are missing.** When someone fills in the contact form, the site hands
them to WhatsApp *and* emails you a copy. The email half is currently off. So if a visitor types
their name and problem and then does not press send in WhatsApp, **you never learn they were
interested.** On a site whose only other lead path is that WhatsApp tap, that is the real cost.

**How to check it worked.** A cross-origin POST to `/api/contact` should answer **403**. It answers
**204** today, which is the tell that the keys are missing — see
`src/app/api/contact/route.ts:43`, which short-circuits before the origin check when they are unset.
`/privacy` also drops a paragraph while they are missing, so the page stays truthful either way.

**Why nobody else can do it.** Both values are stored on Vercel as `type: sensitive`, which is
write-only: the API returns an empty string even to the account owner, and there is no decrypt. So
the values cannot be copied across by anyone, including Claude. Do **not** assume
`CONTACT_TO_EMAIL` is `hi@jatinmangla.in` — that is what `CLAUDE.md` says it *should* be, not what
was actually typed.

---

## Vercel: leave it alone until about 2027-01-08

The Vercel project still exists and the domain is still attached to it. That is deliberate, for two
reasons:

1. **Old links.** `grow-dhandha-three.vercel.app` was the only public address until 2026-12-04 and
   still forwards every path to the real domain. Deleting the project breaks those links.
2. **It is the undo button.** Pointing DNS back to Vercel takes about three minutes — but only
   while the domain is still attached to that project. That option is worth more than tidiness.

After about 30 days, in this order: remove the domain from Vercel, delete the project, then drop
`vercel.live` from the CSP in `next.config.ts` (three lines), then fix the "Deploying to Vercel"
section in `README.md`. Full detail in step 5 of `docs/NETLIFY-MIGRATION.md`.

---

## Things that bit us, so they do not bite again

- **DNS and email share one zone.** Changing the website records is safe; touching the rest is not.
  The three Zoho `MX` records, three apex `TXT` records (Google verification, SPF, Zoho
  verification), **two** DKIM keys and one DMARC record are what make `hi@jatinmangla.in` work and
  keep Search Console verified. Run `node scripts/verify-dns-cutover.mjs` after any DNS change —
  it checks all of them and fails loudly.
- **The zone had an undocumented DKIM key** (`413372307._domainkey`). It was found only by reading
  the live zone. Never assume a documented list is complete; read the zone.
- **A certificate takes time after a DNS change.** Netlify cannot issue one until DNS already
  points at it, so a short window where HTTPS is broken is unavoidable. It took 62 seconds the
  second time and never completed the first time (rolled back after ~15 minutes). Use
  `node scripts/wait-for-cert.mjs` and roll back if it exits non-zero.
- **Keep the DNS TTL at 300 seconds** during any hosting change. That is what made the rollback
  take three minutes instead of an hour.
- **Netlify caches HTML for a year**, and varies on `accept-encoding`, so `curl` and a browser can
  get *different* cached copies. When checking a change, always add a unique query string
  (`?x=123`). A single clean `curl` proves nothing.

---

## Is it as fast as before?

Yes. Measured from Delhi on 2026-12-09, seven samples per page: the homepage answers in about
**390 ms** and `/pricing` in about **195 ms**.

This was worth checking rather than assuming. Vercel pinned the site to a Mumbai server; Netlify's
free plan makes no such promise, so the move could have cost your Indian visitors speed. It did
not. There is a slower number in `docs/NETLIFY-MIGRATION.md` for a Vercel test URL, but that
address behaves differently from a real production one, so it is not a fair comparison and is
written up there as such.

## A failed deploy cannot take the site down

Worth knowing before panicking about a red build: only a **successful** deploy ever becomes the
published one. If a build fails, Netlify keeps serving the previous good deploy. Verified on
2026-12-09 — there is a failed deploy in the history and the site never went down.

This matters for one known nuisance: the two fonts (Sora, Plus Jakarta Sans) are downloaded from
Google **at build time**, and that download failed once in GitHub CI on 2026-12-09. A re-run fixed
it.

**It was considered and deliberately not "fixed".** Self-hosting the fonts would remove the
dependency, but doing it properly means hand-writing `@font-face` rules for four subset files with
their `unicode-range` values and copying Next's fallback metrics, because `next/font/local` cannot
express per-subset ranges. That replaces a well-tested feature with hand-rolled CSS. The downside
risk is a silent typography or layout-shift regression on the pages that sell; the upside is
avoiding an occasional build failure that is loud, retryable and cannot affect visitors. Not worth
it. The `₹` sign comes from the `latin-ext` subset, which is the detail most likely to be missed
if anyone tries.

---

## Still only the owner can do these

Not blocking anything, and unchanged by the migration:

- A **Google Business Profile** (service area, no street address).
- A **photo** of Jatin, and **real testimonials** — the testimonials section stays hidden while the
  file is empty, which is correct. Never invent one.
- The **first backlinks**. GitHub links are all `nofollow`, so they bring visitors but no ranking
  authority. The plan is in `docs/SEO-PLAYBOOK.md`.
- **Blog posts on different dates.** The first five share 2026-09-02. A sixth went out on
  2027-01-02; aim for one every week or two.
- A **native Hindi speaker** to read `/hi`.
- Decide whether the "Most chosen" and "Available for new projects" badges are true, and settle on
  one brand name — the manifest says "growDhandha", the site says "Jatin Mangla".

---

## If something looks broken

```bash
node scripts/verify-dns-cutover.mjs     # DNS + every email record
npm test                                # 89 unit tests
npm run build                           # does it still build
```

In the browser, check the console on two or three pages. The site is built so that a real problem
shows up there: a blocked analytics call, a hydration error or a CSP violation all log. Two of
today's three silent bugs were found exactly that way.

Then read:

- `CLAUDE.md` — architecture, conventions, environment traps, owner checklist
- `docs/NETLIFY-MIGRATION.md` — the hosting move, both cutover attempts, what not to retry
- `docs/SEO-PLAYBOOK.md` — what to do to grow traffic, and the results log

---

## What was actually wrong before today

Worth recording, because all three were invisible and two hid each other:

1. **Analytics collected nothing, ever.** The security policy allowed the Umami script but not the
   address it sends data to, so every event was silently dropped from launch until 2026-12-08. The
   dashboard was empty and looked like "no visitors".
2. **Every WhatsApp button was broken.** The number was missing its `91` country code, so
   `wa.me` could not resolve it — 66 links across the site, on a site whose only job is starting a
   WhatsApp chat. It still rendered a normal-looking page, which is why nobody noticed.
3. Those two **hid each other**: no clicks looked like no visitors.

Both are fixed, verified in production, and each is now pinned by a test that fails if the fix is
reverted. The lesson worth keeping: this site's failures are quiet. Check the console and check
real production behaviour, not just that a page loads.
