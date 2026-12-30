'use client';

import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import type { DemoSlug } from '@/data/demos';

/** One chunk per demo, so opening one never downloads the others. */
const apps: Record<DemoSlug, ComponentType<{ today: string }>> = {
  'personal-vault': dynamic(() =>
    import('@/demos/personal-vault/demo').then((mod) => mod.PersonalVaultDemo),
  ),
  'insurance-voice-assistant': dynamic(() =>
    import('@/demos/insurance-voice-assistant/demo').then((mod) => mod.InsuranceVoiceDemo),
  ),
  'analytics-mcp-server': dynamic(() =>
    import('@/demos/analytics-mcp-server/demo').then((mod) => mod.AnalyticsMcpDemo),
  ),
  'careerpilot-ai': dynamic(() =>
    import('@/demos/careerpilot-ai/demo').then((mod) => mod.CareerPilotDemo),
  ),
  'kundli-predict': dynamic(() =>
    import('@/demos/kundli-predict/demo').then((mod) => mod.KundliDemo),
  ),
};

export function DemoLoader({ slug, today }: { slug: DemoSlug; today: string }) {
  const App = apps[slug];

  return <App today={today} />;
}
