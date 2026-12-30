import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DemoLoader } from '@/components/demo/DemoLoader';
import { demoPath, demos, demoSlugs, type DemoSlug } from '@/data/demos';
import { seoTitle } from '@/lib/seo';

type Props = { params: Promise<{ slug: string }> };

/** Sample data is dated from today, so the page is rebuilt through the day. */
export const revalidate = 3600;
export const dynamicParams = false;

export function generateStaticParams() {
  return demoSlugs.map((slug) => ({ slug }));
}

const isDemo = (slug: string): slug is DemoSlug => slug in demos;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!isDemo(slug)) return {};

  return {
    title: seoTitle(`${demos[slug].name} demo`),
    description: demos[slug].description,
    alternates: { canonical: demoPath(slug) },
    // Reached from the project cards, not from search (see src/data/demos.ts).
    robots: { index: false, follow: true },
  };
}

export default async function DemoPage({ params }: Props) {
  const { slug } = await params;
  if (!isDemo(slug)) notFound();

  return <DemoLoader slug={slug} today={new Date().toISOString().slice(0, 10)} />;
}
