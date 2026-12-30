import { differentiators } from '@/data/differentiators';
import { faqs } from '@/data/faqs';
import { posts } from '@/data/posts';
import { customOption, pricingAssurances, pricingTiers } from '@/data/pricing';
import { processSteps } from '@/data/process';
import { projectKindLabel, projects } from '@/data/projects';
import { services } from '@/data/services';
import { site, siteUrl } from '@/data/site';
import { headlineUsers, stats } from '@/data/stats';
import { techGroups } from '@/data/tech';
import type { ShippedRepo } from '@/lib/github';
import { absoluteMarkdown } from '@/lib/rich-text';
import type { Post, Service } from '@/types';

/**
 * Markdown renderings of the site, generated from the same typed data the HTML
 * uses.
 *
 * This exists so `llms.txt` can never drift from the site the way a
 * hand-maintained file does — change a price in `src/data/pricing.ts` and every
 * representation updates together.
 *
 * A calibration note, since this is easy to over-invest in: the best public
 * measurement of markdown variants found they receive a negligible share of AI
 * citations, and Google has said `llms.txt` does not influence ranking. What
 * these do reliably is cut an agent's token cost, and cost nothing to maintain
 * once generated. Treat them as cheap insurance, not as a ranking mechanism.
 */

/**
 * Maps the `/api/md/...` route segments back to the page they represent:
 * `['blog', 'slug']` → `/blog/slug`; no segments, or `index`, is the homepage.
 */
export function markdownPagePath(segments: string[] | undefined): string {
  const joined = `/${(segments ?? []).join('/')}`;
  return joined === '/index' ? '/' : joined;
}

const bullet = (lines: string[]) => lines.map((line) => `- ${line}`).join('\n');

/** Content strings keep links root-relative; an agent reading markdown needs them absolute. */
const md = (text: string) => absoluteMarkdown(text, siteUrl);

/** Shared identity block, so every representation states the same facts. */
function identityLines(): string[] {
  return [
    `Contact: ${site.phoneDisplay} · ${site.email} · WhatsApp preferred`,
    `Location: ${site.location.city}, ${site.location.country}. Works with businesses across India. Speaks ${site.languages.join(' and ')}.`,
    `Availability: ${site.workingHours}. Replies within ${site.responseTime}.`,
    `Website: ${siteUrl}`,
  ];
}

function pricingSection(): string {
  const tiers = pricingTiers
    .map(
      (tier) =>
        `- **${tier.name} — ${tier.price}** (${tier.priceNote}). ${tier.bestFor} ${tier.timeline}.\n` +
        tier.includes.map((item) => `  - ${item}`).join('\n'),
    )
    .join('\n');

  return `## Pricing\n\n${tiers}\n\n${bullet(pricingAssurances)}\n\n${customOption.body}`;
}

function servicesSection(): string {
  return `## Services\n\n${services
    .map(
      (service) =>
        `- **[${service.title}](${siteUrl}/services/${service.id})** — ${service.promise} ${service.description}`,
    )
    .join('\n')}`;
}

function faqSection(): string {
  return `## Frequently asked questions\n\n${faqs
    .map((faq) => `### ${faq.question}\n\n${faq.answer}`)
    .join('\n\n')}`;
}

function credibilitySection(): string {
  return `## Track record\n\n${bullet(stats.map((stat) => `${stat.label}: ${stat.prefix ?? ''}${stat.value}${stat.suffix ?? ''} — ${stat.note}`))}`;
}

function recentlyShippedSection(repos: ShippedRepo[]): string {
  if (repos.length === 0) return '';
  return `## Recently shipped\n\n${bullet(
    repos.map(
      (repo) =>
        `[${repo.name}](${repo.url})${repo.description ? `: ${repo.description}` : ''}` +
        (repo.homepage ? ` Live: ${repo.homepage}` : ''),
    ),
  )}\n`;
}

/**
 * The homepage, as markdown. `repos` is the same GitHub showcase list the HTML
 * page renders; callers fetch it (it is async and cached) and pass it in.
 */
export function homepageMarkdown(repos: ShippedRepo[] = []): string {
  return [
    `# ${site.name} — ${site.role}`,
    '',
    `> ${site.shortDescription}`,
    '',
    bullet(identityLines()),
    '',
    servicesSection(),
    '',
    pricingSection(),
    '',
    `## Why work with me\n\n${differentiators
      .map((item) => `### ${item.title}\n\n${item.answer}`)
      .join('\n\n')}`,
    '',
    `## Selected work\n\n${projects
      .map(
        (project) =>
          `### ${project.name} — ${project.category} (${project.year}, ${projectKindLabel[project.kind].toLowerCase()})\n\n` +
          `**Problem:** ${project.problem}\n\n**What I did:** ${project.solution}\n\n**Result:** ${project.result}\n\n` +
          `Stack: ${project.stack.join(', ')}` +
          (project.demo ? `\n\nDemo: ${new URL(project.demo.href, siteUrl).href}` : '') +
          (project.repo ? `\n\nSource: ${project.repo}` : ''),
      )
      .join('\n\n')}`,
    '',
    recentlyShippedSection(repos),
    `## How a project runs\n\n${processSteps
      .map(
        (processStep, index) =>
          `${index + 1}. **${processStep.title}** (${processStep.duration}) — ${processStep.description} ${processStep.detail}`,
      )
      .join('\n')}`,
    '',
    credibilitySection(),
    '',
    `## Technology\n\n${techGroups
      .map((group) => `- **${group.label}:** ${group.items.join(', ')}`)
      .join('\n')}`,
    '',
    faqSection(),
    '',
  ].join('\n');
}

/** A single article, as markdown. */
export function postMarkdown(post: Post): string {
  const body = post.body
    .map((block) => {
      switch (block.kind) {
        case 'heading':
          return `## ${block.text}`;
        case 'paragraph':
          return md(block.text);
        case 'callout':
          return `> ${md(block.text)}`;
        case 'list':
          return block.items
            .map((item, index) => (block.ordered ? `${index + 1}. ${md(item)}` : `- ${md(item)}`))
            .join('\n');
        case 'qa':
          return `### ${block.question}\n\n${md(block.answer)}`;
      }
    })
    .join('\n\n');

  return [
    `# ${post.title}`,
    '',
    `> ${post.answer}`,
    '',
    `Published ${post.publishedAt}${post.updatedAt !== post.publishedAt ? ` · Updated ${post.updatedAt}` : ''} · ${post.readingMinutes} min read · by ${site.name}`,
    '',
    body,
    '',
    '---',
    '',
    `${site.name} — ${site.role}, ${site.location.city}. ${site.phoneDisplay} · ${site.email}`,
    `Source: ${siteUrl}/blog/${post.slug}`,
    '',
  ].join('\n');
}

/** The blog index, as markdown. */
export function blogIndexMarkdown(): string {
  return [
    '# Blog — plain advice for Indian small businesses',
    '',
    '> Short guides on what a website should cost, whether you need an app, and how to get found on Google.',
    '',
    posts
      .map(
        (post) =>
          `## ${post.title}\n\n${post.answer}\n\nRead: ${siteUrl}/blog/${post.slug} (published ${post.publishedAt})`,
      )
      .join('\n\n'),
    '',
  ].join('\n');
}

/** The /services hub, as markdown. */
export function servicesIndexMarkdown(): string {
  return [
    '# Services — websites, apps and business software',
    '',
    `> Fixed-price work for Indian small businesses, from ${site.startingPrice}.`,
    '',
    servicesSection(),
    '',
    `Pricing: ${siteUrl}/pricing`,
    '',
  ].join('\n');
}

/** One service page, as markdown. */
export function serviceMarkdown(service: Service): string {
  const tiers = pricingTiers.filter((item) => service.page.tierIds.includes(item.id));
  const questions = faqs.filter((faq) => service.page.faqIds.includes(faq.id));
  const guides = posts.filter((post) => service.page.postSlugs.includes(post.slug));

  return [
    `# ${service.page.headline}`,
    '',
    `> ${service.promise}`,
    '',
    ...service.page.intro.map((paragraph) => `${md(paragraph)}\n`),
    '## Who it is for',
    '',
    bullet(service.page.forWho),
    '',
    '## What you get',
    '',
    bullet(service.outcomes),
    '',
    '## Price and timeline',
    '',
    bullet(tiers.map((item) => `**${item.name} — ${item.price}** (${item.priceNote}). ${item.timeline}.`)),
    '',
    `Full breakdown: ${siteUrl}/pricing`,
    '',
    '## Questions',
    '',
    questions.map((faq) => `### ${faq.question}\n\n${faq.answer}`).join('\n\n'),
    '',
    '## Related guides',
    '',
    bullet(guides.map((post) => `[${post.title}](${siteUrl}/blog/${post.slug})`)),
    '',
    `Contact: ${site.phoneDisplay} · ${site.email} · WhatsApp preferred`,
    '',
  ].join('\n');
}

/** The /about page, as markdown. */
export function aboutMarkdown(): string {
  return [
    `# About ${site.name}`,
    '',
    `> ${site.role} in ${site.location.city} with ${site.yearsExperience}+ years of professional experience.`,
    '',
    bullet([
      `Currently at ${site.currentEmployer}, building the frontend of Mera Monitor, an enterprise fintech platform with ${headlineUsers} active users.`,
      `Studied at ${site.education}.`,
      `Speaks ${site.languages.join(' and ')}.`,
      `Own products: ${projects
        .filter((project) => project.kind === 'product')
        .map((project) => `${project.name}${project.repo ? ` (${project.repo})` : ''}`)
        .join(', ')}.`,
    ]),
    '',
    bullet([
      `LinkedIn: ${site.socials.linkedin}`,
      `GitHub: ${site.socials.github}`,
      `Developer portfolio: ${site.socials.portfolio}`,
    ]),
    '',
  ].join('\n');
}

/** The pricing page, as markdown. */
export function pricingMarkdown(): string {
  return [
    '# Website and app pricing',
    '',
    `> Websites start at ${site.startingPrice} one-time. Fixed price agreed in writing before work starts.`,
    '',
    pricingSection(),
    '',
    faqSection(),
    '',
    `Contact: ${site.phoneDisplay} · ${site.email}`,
    '',
  ].join('\n');
}

/**
 * `/llms.txt` — the short index. Per the convention: a title, a blockquote
 * summary, then linked sections an agent can choose to fetch.
 */
export function llmsTxt(): string {
  return [
    `# ${site.name} — ${site.role}`,
    '',
    `> ${site.shortDescription} Based in ${site.location.city}, working with businesses across India.`,
    '',
    bullet(identityLines()),
    '',
    '## Key facts',
    '',
    bullet([
      `Websites and mobile applications start at ${site.startingPrice}, one-time.`,
      `${site.yearsExperience}+ years of professional experience; currently at ${site.currentEmployer}, an enterprise fintech software firm.`,
      `Builds the frontend of a fintech platform with ${headlineUsers} active users.`,
      'Fixed price agreed in writing before work starts; 50% to begin, 50% on delivery.',
      'Clients own the code, the content and the domain.',
      'Services: business websites, mobile apps for Android and iPhone, CRM, inventory and billing systems, custom business software, AI features.',
    ]),
    '',
    '## Pages',
    '',
    bullet([
      `[Home](${siteUrl}/): services, work, process and contact details.`,
      `[Services](${siteUrl}/services): what each service includes, who it suits and what it costs.`,
      `[Pricing](${siteUrl}/pricing): three fixed-price plans from ${site.startingPrice}, with what each includes.`,
      `[About](${siteUrl}/about): who builds the work, experience and background.`,
      `[Blog](${siteUrl}/blog): guides on cost, choosing between a website and an app, and getting found on Google.`,
    ]),
    '',
    '## Services',
    '',
    bullet(services.map((service) => `[${service.title}](${siteUrl}/services/${service.id}): ${service.page.summary}`)),
    '',
    '## Articles',
    '',
    bullet(posts.map((post) => `[${post.title}](${siteUrl}/blog/${post.slug}): ${post.answer}`)),
    '',
    '## Optional',
    '',
    bullet([
      `[Full site as markdown](${siteUrl}/llms-full.txt): every page inlined in one file.`,
      `[LinkedIn](${site.socials.linkedin})`,
      `[GitHub](${site.socials.github})`,
      `[Developer portfolio](${site.socials.portfolio})`,
    ]),
    '',
  ].join('\n');
}

/** `/llms-full.txt` — everything inlined, for an agent that wants one fetch. */
export function llmsFullTxt(repos: ShippedRepo[] = []): string {
  return [
    homepageMarkdown(repos),
    '',
    '---',
    '',
    ...services.flatMap((service) => ['---', '', serviceMarkdown(service)]),
    '---',
    '',
    aboutMarkdown(),
    '',
    '---',
    '',
    blogIndexMarkdown(),
    '',
    ...posts.flatMap((post) => ['---', '', postMarkdown(post)]),
  ].join('\n');
}
