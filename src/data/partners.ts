import { site } from './site';
import { headlineUsers, stats } from './stats';

/**
 * Copy for /partners: white-label work for agencies. The reader is another
 * business that resells the build, so this page is deliberately separate from
 * the small-business pages and shows no retail prices.
 */

/**
 * Terms only the owner can set. A line renders only once its value is filled in,
 * so the page never shows a placeholder or a promise nobody agreed to.
 */
export const partnerTerms: {
  /** e.g. "2 working days" */
  quoteWithin?: string;
  /** e.g. "twice a week" */
  updateCadence?: string;
  /** e.g. "Day rate from ₹…" */
  rate?: string;
  /** e.g. "The code is yours once the final invoice is paid." */
  ownership?: string;
} = {};

export const partnerPage = {
  title: 'White-label web developer for agencies',
  description:
    'White-label web development for design, SEO and marketing agencies. You keep the client and the design; I build it in React, Next.js and TypeScript.',
  headline: 'A developer your agency can hand the build to',
  intro:
    'White-label web development for design, SEO and marketing agencies. You keep the client and the design. I write the code, ship it and stay in the background.',
  assurances: ['White-label by default', 'NDA on request', 'You talk to the person writing the code'],
  forWho:
    'For agencies that sell websites, landing pages or web apps without an in-house engineering team: branding and design studios, SEO and performance-marketing agencies, and digital marketing shops.',
} as const;

/** Taken from the homepage figures, so the two can never disagree. */
export const partnerProof = [
  ...stats
    .filter((stat) => stat.id !== 'experience')
    .map((stat) => ({
      figure: stat.id === 'users' ? headlineUsers : `${stat.value}${stat.suffix ?? ''}`,
      note: stat.note,
    })),
  { figure: '95%', note: 'Cross-device compatibility for an app on low-memory set-top boxes' },
];

export const partnerProofContext = `From my professional work, including the frontend of Mera Monitor at ${site.currentEmployer}.`;

export const partnerWork = [
  {
    title: 'Designs into production code',
    body: 'Your design files, built in React, Next.js, TypeScript and Tailwind.',
  },
  {
    title: 'Slow sites made faster',
    body: 'Profiling, code splitting and Core Web Vitals work for a client whose pages drag.',
  },
  {
    title: 'Sign-in and integrations',
    body: 'Single sign-on with Microsoft (MSAL) and Google OAuth, and connections to REST APIs.',
  },
  {
    title: 'Dashboards and internal tools',
    body: 'Real-time dashboards over WebSockets and REST, readable on a laptop or a phone.',
  },
];

export const partnerSteps = [
  { title: 'You send the brief', body: 'The designs, the scope and your deadline.' },
  {
    title: 'I quote it',
    body: `A scoped quote and timeline${partnerTerms.quoteWithin ? ` within ${partnerTerms.quoteWithin}` : ''}, before any work starts.`,
  },
  {
    title: 'You review on staging',
    body: `Progress goes to a staging link${partnerTerms.updateCadence ? `, updated ${partnerTerms.updateCadence}` : ''}. Nothing goes live until you have seen it.`,
  },
  { title: 'I hand over', body: 'The deployed site and the code.' },
];

export const partnerFaqs = [
  {
    question: 'Will my client know about you?',
    answer: 'Not unless you want them to. Your brand faces the client.',
  },
  {
    question: 'Do you do the design?',
    answer: 'The design stays with you. Send me the files and I turn them into a working site.',
  },
  {
    question: 'How do you price the work?',
    answer: 'Per project. I reply to your brief with a scoped quote, so you can add your own margin.',
  },
  { question: 'Can you sign an NDA?', answer: 'Yes, on request.' },
];

export const partnerInvoiceEmail = 'accounts@jatinmangla.in';

export const partnerAudit = {
  heading: 'Free three-point speed audit',
  body: 'Send me the address of your own agency site. I will reply with three things I find, so you can judge the work before you trust me with a client.',
  cta: 'Email me your site address',
  subject: 'Speed audit for our agency site',
  emailBody: 'Hi Jatin,\n\nPlease audit this site: \n\nAgency name: \n',
  whatsapp: 'Hi Jatin, we are an agency and want to discuss white-label development.',
} as const;
