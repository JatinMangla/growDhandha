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
the CSP header, the `.md` rewrites or ISR — those only exist on a real deploy.

That caution earned its keep. Steps 1–3 are now done, and step 3 found two things no local check
could have: the CSP, rewrites and ISR all survived, but Netlify's runtime **reordered the document
head** and broke React hydration on every page, and the missing Resend variables turned the
contact route's origin guard into a silent 204. Both are written up under step 3.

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

**The GitHub repo is connected, and deploy-on-push works** — verified 2026-12-08: merging PR #19
produced a production build titled *"Deploy triggered by hook: GitHub push to main"* at the merge
commit `730a865`, which reached `ready`.

It was linked **without** granting Netlify's GitHub App, because `netlify init` could not open a
browser here (see the environment notes in `CLAUDE.md`). The manual method uses three pieces, and
anyone auditing the repo's settings should know what they are and why:

| Piece | Where | Scope |
|---|---|---|
| Deploy key `6b1805d1a06b289bd85f5dc2` | GitHub repo → Deploy keys (id `172521482`) | **Read-only, this repo only** |
| Build hook `6b18065c1abf66339eb5cdba` | Netlify | Triggers a build |
| Push webhook (id `722332110`) | GitHub repo → Webhooks | Calls the build hook on push to `main` |

This is **tighter than the GitHub App**, which asks for write access across the account. The
trade-off is that Netlify cannot post commit statuses or build deploy previews for pull requests
through it, so PR previews are not expected to appear. Don't "fix" that by granting the App unless
previews are actually wanted.

A `deploy-preview` deploy from 13:10 shows as **"Deploy canceled"**. That is the aborted local
`netlify deploy --build` attempt from before the repo was linked, not a broken pipeline.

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

#### Still missing: the two Resend variables — **blocks step 4**

`RESEND_API_KEY` and `CONTACT_TO_EMAIL` **are set on Vercel** (confirmed 2026-12-08) and **are not
set on Netlify** (confirmed against the Netlify API: the site has exactly the three variables
above, and the account has no shared ones). They are the lead-backup email: the copy of an enquiry
that arrives even when the visitor fills the form and then never presses send in WhatsApp. On a
site with no other lead capture, cutting DNS over without them loses enquiries silently.

**Nobody but the owner can carry them across.** On Vercel both are `type: sensitive`
(`visibility: secret`), which is write-only — the API returns an empty value even to the account
owner, and there is no decrypt. Don't guess `CONTACT_TO_EMAIL` from `CLAUDE.md` either; that file
records what it *should* be, not what was typed.

```bash
netlify env:set RESEND_API_KEY   "<value from Vercel>" --context production
netlify env:set CONTACT_TO_EMAIL "<value from Vercel>" --context production
```

Then **redeploy** — `/privacy` is static, so its wording is decided at build time, not per request.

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

Run on 2026-12-08 against `https://grow-dhandha.netlify.app`:

- [x] **CSP header present and complete.** `connect-src` carries `https://gateway.umami.is`, and
      every other security header matches Vercel. One exception, benign: **HSTS differs** —
      Vercel serves `max-age=63072000`, Netlify caps it at `31536000`. Both keep
      `includeSubDomains; preload`, and one year still meets the preload minimum.
- [x] **All 8 pages 200**, and `.md` routes serve their own page (`/pricing.md`, `/about.md`,
      `/blog/billing-software-vs-excel.md`), with an unknown `.md` still 404ing. The regression
      that bit twice has not come back.
- [x] **OG images 200** and `Content-Type: image/png`; `llms.txt`, sitemap, robots and manifest
      all 200.
- [x] **Canonicals, sitemap and robots all name `jatinmangla.in`** — zero `netlify.app` leakage,
      so the staging copy cannot compete for indexing.
- [x] **28 WhatsApp links, every one `wa.me/919540151718`**, none ten-digit.
- [x] **Umami beacon verified in the browser**: `cloud.umami.is/script.js` 200 and
      `POST https://gateway.umami.is/api/send` **200**, no `securitypolicyviolation`.
- [x] **"Recently shipped" is absent on both hosts** — expected, and not a Netlify fault: no repo
      carries the `showcase` topic yet (owner-checklist item 9), and the section renders nothing
      rather than throwing, by design.
- [ ] **`/api/contact` rejects a cross-origin POST.** Netlify returns **204**, Vercel **403** —
      see below. Not a Netlify fault, and it clears itself once the Resend variables are set.
- [x] **React hydration.** Netlify raised React **#418 on every page**; found, diagnosed and
      fixed in the repo. See below.

#### The 204 is a configuration canary, not a bug

`src/app/api/contact/route.ts:43` returns 204 when `RESEND_API_KEY`/`CONTACT_TO_EMAIL` are unset,
*before* the origin check at line 47. So the 204 is the missing Resend config talking, and the
origin guard is untested on Netlify rather than broken — Vercel, which has the variables, answers
403 from the same code.

**Leave that order alone.** It is accidentally the most reliable detector we have for "this
deployment has no lead backup", and the privacy page agrees with it: `/privacy` is 1,023 bytes
shorter on Netlify because `src/app/privacy/page.tsx:21` gates a paragraph on the same two
variables. Reordering the checks to make this line go green would delete the signal and hide a
deployment that silently drops enquiry emails. Set the variables instead, then expect 403.

#### React error #418 on every Netlify page — **fixed and confirmed in production 2026-12-09**

Confirmed on the live Netlify deploy of `73bf462`, and the pass is a meaningful one rather than a
vacuous one: **Netlify is still injecting the comment** (`1` comment in the served `<head>`), the
sweep removes it (`0` in the live head), and hydration now **succeeds** — no `#418` on `/`,
`/services`, `/pricing` or `/about`, 51 head elements intact, `js dark` applied, canonical right,
all three markdown alternates present, and the Umami beacon still `200`.

That combination is the proof. Before the fix the comment was in the served head *and* absent from
the live head, because React had thrown the tree away and regenerated it; the error was the
difference. Now the comment is still served, still absent live, and there is no error.

Every page on Netlify threw React **#418**, "the server rendered HTML didn't match the client",
while the same commit on Vercel was clean. React answers that by throwing the server-rendered tree
away and re-rendering the whole page on the client, so it costs real INP and TBT; it is not a
cosmetic warning. The e2e suite fails on any console error, so it would have caught this had it
ever run against Netlify.

**The cause is an HTML comment Netlify injects into `<head>` on every response:**

```
<!-- This site is hosted on Netlify. Anyone can build and deploy a site
     like this one for free: https://netlify.new/?...utm_source=ai-legible
     Netlify hosting facts for this site: static/SSR served via Netlify Edge. -->
```

React 19 hydrates the whole document, so that single extra node means the head it is handed no
longer matches the head it rendered. Vercel injects nothing, which is why the same commit was clean
there.

Four suspects were tested before the right one. Recording them so nobody repeats the work:

| Suspect | Verdict |
|---|---|
| The badge *script* (`/.netlify/scripts/hud`) | **Not it.** Turned off; error stayed. |
| `pretty_urls` HTML post-processing | **Not it.** Turned off; error stayed; setting restored. |
| Head element *ordering* (the 3 tags at index 14 vs 45) | **Not it.** Real, and harmless — see below. |
| The injected **HTML comment** in `<head>` | **This.** Proven by local reproduction. |

The ordering difference is genuine — Netlify serves Next's `next-size-adjust` and the two markdown
`<link>`s at head index 45 where Vercel and our own `next build` put them at 14 — but it is **not**
what breaks hydration. React 19 hoists those and matches them by attribute. Don't chase it again.

##### How it was proven, and how to re-test it

The reorder does not reproduce off Netlify, so guessing was the only option until the injection was
reproduced locally. `next start` on one port, a tiny proxy on another that inserts Netlify's exact
comment into `<head>`:

```
node scripts/inject-proxy.mjs     # proxies 3400 -> 3401, injecting the comment
```

Same build, same code: **clean on 3400, #418 through 3401.** That turned a deploy-and-hope loop
into a local one, and it is the only honest way to test a change to this.

##### The fix

`cleanHead` in `src/components/layout/ThemeScript.tsx` removes comment nodes and whitespace-only
text nodes that are **direct children of `<head>`**, before the React chunks load. `ThemeScript` is
the only code that runs early enough: it is a synchronous inline script in `<head>`, long before
`hydrateRoot`.

Verified through the proxy after the fix: **no #418 on `/`, `/pricing` or `/about`**, the theme
class still applied (`js dark`, `colorScheme: dark`), zero comments left in the live head, all
**51** head elements present, canonical and description intact, and all three markdown alternates
still there.

Two things **did not work** and should not be retried — both were built and measured:

- Moving the markdown `<link>`s out of `<head>`.
- Removing the explicit `<head>` element from the layout entirely.

React hydrates the document's head whether or not the layout writes the element, so the injected
comment breaks it either way. `layout.tsx` is therefore back to its original shape.

The sweep is safe only because our own build emits **zero** comments and zero whitespace-only text
nodes as direct children of `<head>`. An e2e test asserts exactly that against the real served
HTML, so a future change that starts emitting a comment there fails the suite instead of having it
silently eaten in production. `src/components/layout/__tests__/ThemeScript.test.ts` pins the blast
radius — it must never remove elements or meaningful text — and fails if the sweep is taken out
(verified by removing it).

**Remove the sweep the day Netlify stops injecting, and not before.** Check with:

```bash
curl -s https://jatinmangla.in/ | sed -n '/<head/,/<\/head>/p' | grep -c '<!--'   # want 0
```

##### If this becomes a pattern, reconsider the host

This is a vendor injecting markup into every response with no opt-out, and it cost a day. The
sweep handles it, but Netlify can change what it injects whenever it likes, and the next thing may
not be a comment. Vercel Pro at about $20/month remains the zero-work option, and the plan note at
the top of this file still applies.

#### Netlify's badge injection was turned off, and should stay off

`built_with_badge_enabled` was `true`, which injected a `<script async
src="/.netlify/scripts/hud">` plus an HTML comment advertising Netlify into every page. It was set
to `false` through the API; it took effect immediately, with no rebuild. It was not the cause of
#418, but it is worth leaving off regardless: it was an extra request and extra DOM on every page
view, on a site whose whole job is a fast first impression.

Two cache traps cost time here and will again:

- Netlify's edge caches HTML for a **year** (`Cache-Status: ttl=31530576`), and `Netlify-Vary`
  includes `accept-encoding`, so a browser and `curl` land on **different cache entries**. `curl`
  showed clean HTML while Chrome still had the badge.
- `Cache-Control: max-age=0, must-revalidate` plus an unchanged ETag means Chrome takes a **304**
  and reuses its stored body. Neither a fresh tab nor an API cache purge dislodged it; only a
  unique URL (`?cachebust=…`) did.

So when checking a change on Netlify, **always vary the URL**, and never trust a single clean
`curl`.

### 4. Switch DNS (owner)

> **Two gates first. One is closed, one is not, as of 2026-12-09:**
> 1. ❌ **Open.** `RESEND_API_KEY` and `CONTACT_TO_EMAIL` set on Netlify, and a cross-origin POST
>    to `/api/contact` answering **403** rather than 204. The Netlify project still carries only
>    the three `NEXT_PUBLIC_*` variables. **Only the owner can close this** — both are
>    `type: sensitive` on Vercel, which is write-only, so the values cannot be read back by anyone,
>    and `CONTACT_TO_EMAIL`'s real value is unknown. Don't guess it.
>    ```bash
>    netlify env:set RESEND_API_KEY   "<value>" --context production
>    netlify env:set CONTACT_TO_EMAIL "<value>" --context production
>    ```
>    Then redeploy — `/privacy` is static, so its wording is decided at build time.
> 2. ✅ **Closed 2026-12-09.** The React #418 fix is merged, deployed (`73bf462`) and confirmed on
>    the live Netlify URL with the injection still happening. See step 3.
>
> 3. ⚠️ **Not a gate — an accepted cost.** The TLS certificate cannot be issued before DNS moves,
>    so the cutover has an unavoidable window. It must be **bounded**, with the rollback decision
>    made in advance rather than while the site is down. Follow "The retry procedure" below; it
>    cost about fifteen minutes of downtime on 2026-12-09 when it was improvised.
>
> Moving DNS before gate 1 silently stops the enquiry backup emails, on a site whose only other
> lead path is the visitor remembering to press send in WhatsApp. Moving before gate 3 takes the
> site off the air.

#### The failed attempt on 2026-12-09 — read this before retrying

The cutover was run and **rolled back after about fifteen minutes of HTTPS downtime.** Nothing was
wrong with the DNS or with Netlify's configuration; the mistake was the order.

What worked, and is therefore already proven:

- The Hostinger write is precise. Only `@`/`A` and `www`/`CNAME` changed; the zone had **7 record
  sets before and 7 after**, with all three Zoho `MX`, all three apex `TXT`, both DKIM keys and
  DMARC untouched. Re-read straight after the write to confirm.
- Netlify served the domain immediately: `http://jatinmangla.in` returned **200** with
  `x-nf-request-id` within a minute of propagation.
- `/.well-known/acme-challenge/` was reachable over plain HTTP, returned 404 for a fake token and
  **did not redirect to HTTPS** — so ACME HTTP-01 validation was not blocked. Worth re-checking if
  an HTTPS redirect is ever added, because that would break issuance permanently.

What went wrong: **Netlify had no certificate for the domain and did not issue one within fifteen
minutes.** It kept serving its default `*.netlify.app` wildcard — subject `CN=*.netlify.app`, SAN
`*.netlify.app, netlify.app` — so every browser rejected it. Since every canonical, sitemap entry
and Search Console record uses `https://`, the site was effectively down.

The API is no help here, and this is the part worth remembering:

| Call | Response |
|---|---|
| `GET /sites/:id/ssl` | `null` |
| `POST /sites/:id/ssl` | **200 with a `null` body** — tells you nothing |
| `GET /sites/:id/domains` | 404 |

So there is no API signal for "certificate issued". The only reliable check is the TLS handshake
itself: if the presented subject is `*.netlify.app` rather than `jatinmangla.in`, there is no
certificate yet.

##### There is no way to pre-issue the certificate — a window is unavoidable

This file previously claimed the fix was to "get the certificate issued while DNS still points at
Vercel". **That was wrong, and Netlify's docs do not support it.** Checked on 2026-12-09:

- The HTTPS page only says *"If you add a custom domain, we will automatically provision a
  certificate with Let's Encrypt"* — no pre-provisioning, and no stated provisioning time.
- Issuance is gated on DNS. For aliases: *"DNS also needs to be configured in advance for all
  aliases for us to include them on your certificate."* For a **custom** certificate Netlify
  *"validates that the certificate matches the custom domain for your site and that the DNS record
  for the domain is pointed at Netlify, then installs your certificate"* — so even uploading your
  own certificate requires DNS to point at Netlify first.

So the cutover has an inherent window between DNS moving and the certificate appearing. It cannot
be designed away; it can only be **bounded and cheap**. Plan for that instead of hoping.

What was ruled out as a cause, so it need not be re-checked:

| Suspect | Verdict |
|---|---|
| A restrictive `CAA` record blocking Let's Encrypt | **No.** The apex has **no CAA record**, so any CA may issue. The CAA entries that show up under `www` belong to `cname.vercel-dns.com`, the CNAME target, and they permit `letsencrypt.org` anyway. |
| An HTTP→HTTPS redirect breaking ACME HTTP-01 | **No.** `/.well-known/acme-challenge/` answered over plain HTTP, 404 for a fake token, no redirect. |
| DNS not propagated | **No.** Public resolvers had the new records, and Netlify served the domain over HTTP. |

##### The retry procedure

1. Close the Resend gate first (gate 1), so nothing else is outstanding when the clock is running.
2. Pick a quiet hour. The site has almost no traffic yet — no backlinks, and Umami collected
   nothing before 2026-12-08 — so the window is cheap **now** in a way it will not be later. This
   is an argument for finishing the migration sooner rather than letting it drift.
3. Flip the two records. Keep TTL at 300.
4. Immediately `POST /sites/:id/ssl` to nudge provisioning, then watch the handshake, which is the
   only signal that means anything:

   ```bash
   node scripts/wait-for-cert.mjs --host jatinmangla.in --expect jatinmangla.in --deadline 1800
   ```

   It distinguishes the three outcomes — right certificate, **wrong** certificate, no connection —
   and exits non-zero at the deadline. Exit 1 is the signal to roll back, and that decision should
   be mechanical, not a judgement call made while a site is down.
5. On success, run `verify-dns-cutover.mjs` and the step 3 checklist against the real domain.

**Do not hand-roll the wait in the shell.** The ad-hoc check used during the outage reported
success while the site was still broken: `curl` writes `000` on a TLS failure and a `|| echo 000`
fallback appended a second one, so the value never matched the failure test. A check that can only
report success is worse than no check.

Rollback, for reference, took **180 seconds** and is simply the inverse write:

```
@    A      216.198.79.1
www  CNAME  cname.vercel-dns.com.
```

Afterwards: `https://jatinmangla.in` 200 from Vercel on a valid `CN=jatinmangla.in` Let's Encrypt
certificate, `www` 308, all eight pages 200, and `verify-dns-cutover.mjs --expect vercel` 12/12.

**Keep the TTL at 300 on both records until the migration is finished.** It is what made the
rollback take three minutes instead of an hour.

DNS for `jatinmangla.in` lives at **Hostinger** (`*.dns-parking.com` nameservers).

> **Only touch the `A` and `CNAME` records.** The apex `TXT` records and the `MX` records must
> survive untouched: deleting the `google-site-verification=_KGMm…` record un-verifies Search
> Console, and the SPF, DKIM (`zmail._domainkey`) and DMARC records plus the three Zoho `MX`
> records are what make `hi@jatinmangla.in` work. See "Business email" in `CLAUDE.md`. Re-list the
> records before writing any of them.

#### 4a. Domain attached in Netlify — **done 2026-12-09**

`custom_domain = jatinmangla.in`, `domain_aliases = ["www.jatinmangla.in"]`, set through the API.
This changes no DNS and had no effect on the live site: `https://jatinmangla.in` still answered
`200` from Vercel (`x-vercel-id` present) straight afterwards, because DNS decides who serves,
not this setting.

**Netlify holds no DNS zone for the domain, and must not.** Verified via `GET /api/v1/dns_zones`
(empty) after attaching. Delegating the zone to Netlify's nameservers would move the mail records
out of Hostinger, which is how `hi@jatinmangla.in` would break. Attaching a custom domain does not
do that; creating a DNS zone does. Don't.

#### 4b. The exact edit — only two records change

Current state captured 2026-12-09, straight from public DNS:

| Host | Type | From (Vercel) | To (Netlify) |
|---|---|---|---|
| `@` | A | `216.198.79.1` | **`75.2.60.5`** |
| `www` | CNAME | `cname.vercel-dns.com` | **`grow-dhandha.netlify.app`** |

`www` also resolves to `76.76.21.61` and `66.33.60.130` today — that is Vercel flattening its own
CNAME, not separate records to recreate.

Netlify's external-DNS docs prefer an `ALIAS`/`ANAME`/flattened `CNAME` at the apex pointing to
`apex-loadbalancer.netlify.com`, and give the `A` record to `75.2.60.5` as the fallback "only if
the provider supports none of those". **Hostinger's editor offers no ALIAS or ANAME, so the `A`
record is the right choice here.** Don't point the apex at the site's `*.netlify.app` A records
(`13.215.239.219`, `52.74.6.109` at the time of writing) — those are regional and undocumented for
this purpose.

#### 4c. What must still be there afterwards

These are in the same zone as the records above, and losing any of them is worse than a failed
cutover. Captured 2026-12-09:

| Host | Type | Value | Breaks if lost |
|---|---|---|---|
| `@` | MX | `10 mx.zoho.com`, `20 mx2.zoho.com`, `50 mx3.zoho.com` | all inbound mail |
| `@` | TXT | `google-site-verification=_KGMmvyKLq3yUYh6H15hcVsq-tmoS536K79quM5gNHM` | Search Console property |
| `@` | TXT | `v=spf1 include:zoho.com ~all` | outbound mail lands in spam |
| `@` | TXT | `zoho-verification=zb44987179.zmverify.zoho.com` | Zoho domain ownership |
| `zmail._domainkey` | TXT | `v=DKIM1; k=rsa; p=MIGfMA0…` | DKIM signing |
| `_dmarc` | TXT | `v=DMARC1; p=quarantine; rua=mailto:jatin@jatinmangla.in; fo=1` | DMARC policy |

The three apex `TXT` records share one name and type, so an editor that "replaces" that row can
drop the other two. Re-list before and after.

#### 4d. Then

1. Wait for Netlify to issue the certificate.
2. Run the checker — it verifies the switch **and** every record in 4c in one go:

   ```bash
   node scripts/verify-dns-cutover.mjs                  # after the change
   node scripts/verify-dns-cutover.mjs --expect vercel  # before it
   ```

   It queries `1.1.1.1` and `8.8.8.8` rather than the local resolver, so a stale cache cannot make
   a half-propagated cutover look finished, and it reads `x-nf-request-id` / `x-vercel-id` from a
   real request rather than trusting DNS alone. It exits non-zero on any missing mail or
   verification record. Both directions were tested on 2026-12-09, before the cutover: `--expect
   vercel` passed 12/12, `--expect netlify` failed exactly the 3 switch checks with all 9 mail
   checks still passing.
3. Re-run the step 3 checklist against the real domain.

#### 4e. The cutover succeeded — **2026-12-09**

Second attempt, following the procedure above. **The certificate appeared in 62 seconds**, against
fifteen minutes and a rollback on the first try. The only differences were a `POST /sites/:id/ssl`
immediately after the DNS write, and the domain having been attached for some hours; which of
those mattered is unknown, so do both.

`wait-for-cert.mjs` caught the transition exactly, including the dangerous intermediate state:

```
   0s  WRONG certificate — CN=*.netlify.app  issuer=DigiCert Inc
  21s  WRONG certificate — CN=*.netlify.app  issuer=DigiCert Inc
  41s  WRONG certificate — CN=*.netlify.app  issuer=DigiCert Inc
  62s  CN=jatinmangla.in  issuer=Let's Encrypt
```

Verified on the real domain afterwards, **zero problems**: apex 200 from Netlify on a certificate
whose SAN covers both `jatinmangla.in` and `www.jatinmangla.in`; `www` 301s to the apex preserving
the path; all 8 pages 200 with correct canonicals and **no `netlify.app` leakage**; every `.md`
route, `llms.txt`, `llms-full.txt`, sitemap, robots, both OG images and the manifest 200 with the
right content types; an unknown `.md` still 404s; all six security headers present with
`gateway.umami.is` in `connect-src`; **66 WhatsApp links, none ten-digit**; the Umami beacon 200 in
a real browser; no React #418 and no CSP violations; and `verify-dns-cutover.mjs` 12/12 with every
mail record intact.

**HSTS is now `max-age=63072000`** — matching `next.config.ts`. The 1-year value Netlify served on
the `*.netlify.app` host was a property of that host, not an override, so that noted difference is
gone.

##### The head injection is `*.netlify.app`-only

Measured immediately after the cutover, which settles what the sweep is for:

| Host | Comments in `<head>` |
|---|---|
| `jatinmangla.in` | **0** |
| `grow-dhandha.netlify.app` | **1** |

So Netlify advertises itself on the free subdomain, not on a customer's domain, and **the React
#418 bug would have resolved itself at cutover.** The sweep in `ThemeScript` is a no-op in
production now. It stays: `grow-dhandha.netlify.app` is still the host used to verify a deploy
before DNS moves, and the next thing Netlify injects may not be a comment. Don't delete it because
production looks clean — production looks clean *because* the domain is custom.

### 5. Afterwards — **done 2027-01-02**

Both domains were removed from the Vercel project and the project was deleted, at the owner's
request and about a week before the planned date. `vercel.live`, `vercel.json` and the README's
Vercel section went in the same PR (#37). `legacyHosts` stays: it is inert and its tests pass. The
original plan is kept below for the reasoning; **the Vercel rollback it describes is gone.**

- **Leave the custom domain attached to Vercel for now.** The original instruction here was to
  remove it immediately, which was wrong: **it is the rollback path.** Rolling DNS back to Vercel
  only works while `jatinmangla.in` is still attached to that project, and with the cutover hours
  old that option is worth more than the tidiness. There is no certificate fight to avoid either,
  because DNS decides who answers and it points at Netlify. Remove it when the Vercel project goes,
  not before.
- **Keep the Vercel project itself for about 30 days.** `grow-dhandha-three.vercel.app` currently
  308s every path to the apex (`legacyHosts` in `src/data/redirects.ts`), and deleting the project
  kills that redirect. It was the only public URL until 2026-12-04, so give any stray links time.
  The `legacyHosts` code goes inert once that host no longer reaches this app — harmless, and its
  tests still pass, so leave it.
- **Then drop `vercel.live` from the CSP** in `next.config.ts`. It is only Vercel's preview
  toolbar, and it appears in `script-src`, `connect-src` and `frame-src`. Tightening the policy is
  the last step, not the first — do it when nothing deploys to Vercel any more. **Not yet, as of
  2026-12-09:** Vercel still builds a preview on every pull request (its check is still green on
  them), so removing the origin now would break the toolbar on those previews for no gain. It is
  three lines in one file; it costs nothing to leave until the Vercel project goes.
- `README.md` still has a "Deploying to Vercel" section describing the old setup. Left deliberately
  until the Vercel project is gone, so the instructions still match something real; it is scheduled
  here rather than forgotten.
- Update the Vercel rows in `CLAUDE.md` and `README.md`, and close owner-checklist item 6.

### 6. Still outstanding after the cutover

- [ ] **`RESEND_API_KEY` and `CONTACT_TO_EMAIL` on Netlify.** Still unset, so the enquiry backup
      email is off: a visitor who fills the form but never presses send in WhatsApp is lost. The
      cross-origin `/api/contact` check answering **204** rather than 403 is the live tell.
      Only the owner can do it: it needs a key from their Resend account.
- [x] **Analytics still collect from the new host.** Verified in a real browser on
      `jatinmangla.in` after the cutover: `cloud.umami.is/script.js` 200 and
      `POST https://gateway.umami.is/api/send` **200**, with no CSP violation. The dashboard's own
      "domain" field is only a label, so nothing there can stop collection; the beacon returning
      200 is what matters and it does.

### 7. Measured after the cutover, for the record

Response times from Delhi — the market this site sells to — on 2026-12-09, 7 samples per path with
a unique query string each time so nothing answered from a local cache:

| Host | `/` median | `/pricing` median |
|---|---|---|
| **Netlify (live)** | **387 ms** | **195 ms** |
| Vercel, same commit, deployment URL | 1,894 ms | 1,763 ms |

**Read the first row only.** Those are good absolute numbers for an Indian visitor, which is the
question that mattered: Vercel pinned this project to `bom1` (Mumbai) and Netlify's free tier makes
no such promise, so there was a real risk the move would cost Indian users latency. It did not.

**Do not quote the second row as "Netlify is 5× faster than Vercel."** It is a Vercel *deployment*
URL, not a production alias. Both hosts reported cache hits, so the gap is real for that URL, but
1.8 s for a cached response travelling Mumbai→Delhi is not plausible for normal Vercel production —
deployment URLs route differently. The comparison is not apples to apples and no conclusion about
Vercel production should be drawn from it.

Also confirmed on the live domain: `robots.txt` names `Host:` and `Sitemap:` as `jatinmangla.in`,
the sitemap carries **19** URLs with **zero** pointing anywhere else, and `llms.txt` renders its
`₹` correctly.
- [x] **The `next/font/google` build dependency was investigated and deliberately left alone**
      (2026-12-09). Fonts are fetched from Google at build time and that failed a GitHub CI run
      that day; a re-run fixed it. It was initially written up here as worth fixing. It is not:
      - **A failed build cannot affect visitors.** Only a `ready` deploy becomes
        `published_deploy`, so Netlify keeps serving the last good one. Confirmed against the
        deploy history, which contains a failed deploy the site never noticed.
      - **Self-hosting properly is riskier than the problem.** `next/font/local` cannot express
        per-subset `unicode-range`, so matching what Next generates today means hand-writing
        `@font-face` for **four** files — latin and latin-ext for each family — plus copying Next's
        fallback metrics (`Sora Fallback` `size-adjust:113.73%`, `Plus Jakarta Sans Fallback`
        `size-adjust:104.98%`) to keep CLS protection. Using the full variable fonts instead avoids
        that but is *larger* than the current 25 KB + 27 KB preloaded subsets, on a repo that
        already dropped a web font for costing ~1 s of LCP.
      - **The trap if anyone retries it:** `₹` is `U+20B9`, which lives in the **latin-ext**
        subset, not latin. Ship latin only and every price silently falls back to a system font.
      So the trade is a loud, retryable build failure versus a silent typography or layout-shift
      regression on the pages that sell. Leave it.

## Known gaps to watch

- **`next/image`.** Only `src/components/sections/Portfolio.tsx` uses it, and no project sets
  `image:` yet, so nothing is being optimised today. It starts mattering the moment owner-checklist
  item 9 adds screenshots to `public/projects/`. Netlify's runtime supports it; check a screenshot
  actually renders and is served as WebP/AVIF when that lands.
- **ISR.** Netlify supports it, but the daily GitHub revalidate is the only user of it here and
  fails silently by design, so a quiet failure would look like the section simply being absent.
- **CI is unaffected.** `.github/workflows/ci.yml` runs the tests and builds on its own; it has no
  Vercel dependency.
