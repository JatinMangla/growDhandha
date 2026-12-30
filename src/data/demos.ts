/**
 * The clickable demos at /demo/<slug>. The apps themselves are generated into
 * src/demos by scripts/sync-demos.mjs; this file is what this site says about
 * them, for business owners rather than developers.
 *
 * They are opened from the project cards and deliberately kept out of search
 * (noindex, not in the sitemap): a sandbox full of sample data is a weak page
 * to rank, and the service pages are the ones that should be found.
 */
export type DemoSlug =
  | 'personal-vault'
  | 'insurance-voice-assistant'
  | 'analytics-mcp-server'
  | 'careerpilot-ai'
  | 'kundli-predict';

export type Demo = {
  name: string;
  /** OKLCH hue the demo is tinted with. */
  hue: string;
  /** Meta description. */
  description: string;
  /** WhatsApp message a visitor starts from inside the demo. */
  enquiry: string;
};

export const demos: Record<DemoSlug, Demo> = {
  'insurance-voice-assistant': {
    name: 'Insurance Voice Assistant',
    hue: '340',
    description:
      'Try a voice assistant for field agents: it saves clients, sets reminders and prepares brochures in English, Hindi and Hinglish. Sample data, no sign-up.',
    enquiry:
      'Hi Jatin, I tried the voice assistant demo on your website. I want something like this for my business.',
  },
  'careerpilot-ai': {
    name: 'CareerPilot AI',
    hue: '295',
    description:
      'Try an AI assistant that drafts applications, sorts the inbox and waits for your approval before anything is used. Sample data, no sign-up.',
    enquiry:
      'Hi Jatin, I tried the CareerPilot demo on your website. I want an AI assistant like this for my business.',
  },
  'personal-vault': {
    name: 'Personal Vault',
    hue: '28',
    description:
      'Try a document vault that encrypts files in your browser before they are stored, and see exactly what the server would hold. Sample data, no sign-up.',
    enquiry:
      'Hi Jatin, I tried the document vault demo on your website. I want to keep my business documents safe like this.',
  },
  'kundli-predict': {
    name: 'Kundli Predict',
    hue: '75',
    description:
      'Try a bilingual English and Hindi astrology app with birth charts, a Hindu calendar and kundli matching. Sample profiles, no sign-up.',
    enquiry:
      'Hi Jatin, I tried the Kundli demo on your website. I want to discuss an app like this.',
  },
  'analytics-mcp-server': {
    name: 'Ask Your Data',
    hue: '255',
    description:
      'Ask questions about a sample team in plain English and see how the assistant finds each answer, and what it is not allowed to do. No sign-up.',
    enquiry:
      'Hi Jatin, I tried the "ask your data" demo on your website. I want to ask questions of my business data like this.',
  },
};

export const demoSlugs = Object.keys(demos) as DemoSlug[];

export const demoPath = (slug: DemoSlug) => `/demo/${slug}`;
