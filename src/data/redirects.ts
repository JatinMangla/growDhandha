/**
 * Permanent (308) redirects, wired into next.config.ts.
 *
 * This is the "republish under a new URL" play from docs/SEO-PLAYBOOK.md: a
 * page that has sat in "Crawled — currently not indexed", or stalled on page
 * 2–3, gets a fresh URL so Google re-evaluates it against the site's current
 * authority instead of what the site had when the page first launched.
 *
 * To republish a post:
 *   1. In posts.ts change its `slug` (usually one or two extra words), tweak
 *      the title, and set `updatedAt` to today.
 *   2. Add `{ from: '/blog/old-slug', to: '/blog/new-slug', ... }` below, so
 *      any link the old URL earned still arrives.
 *   3. Deploy, then Search Console → URL inspection → new URL → Request indexing.
 *
 * Never chain redirects (A→B→C); point every old URL at the final one.
 * Entries stay forever — deleting one breaks every link to the old URL.
 */
export type Redirect = {
  from: string;
  to: string;
  /** Why, and when — so nobody deletes it as clutter. */
  note: string;
};

export const redirects: Redirect[] = [];

/**
 * The one origin the site is allowed to answer on. Everything else hands over.
 *
 * Deliberately a literal, not `siteUrl` from site.ts: that value falls back to
 * Vercel's host and then to `http://localhost:3000` when
 * `NEXT_PUBLIC_SITE_URL` is unset, which it is during `npm run build` in CI.
 * A redirect target resolved from an absent env var would ship a rule
 * pointing at localhost. A canonical host is a fixed fact, so it is written
 * once, here.
 */
export const canonicalOrigin = 'https://jatinmangla.in';

/**
 * Hostnames that used to serve the site and now 308 to `canonicalOrigin`.
 *
 * `grow-dhandha-three.vercel.app` was the only public URL until
 * 2026-12-04 and still holds whatever history and links the site earned, so
 * it redirects rather than being switched off. Without this both hostnames
 * answer 200 and Google is free to index the site twice and split its
 * authority between the copies.
 *
 * Preview and branch aliases (`grow-dhandha-*-jatinmanglas-projects.vercel.app`,
 * `grow-dhandha-git-main-*`) are matched by exact host and so are untouched —
 * previews must keep working on their own URLs.
 *
 * Entries stay forever, for the same reason as `redirects` above.
 */
export const legacyHosts: string[] = ['grow-dhandha-three.vercel.app'];
