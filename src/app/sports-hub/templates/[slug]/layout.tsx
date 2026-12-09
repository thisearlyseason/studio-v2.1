import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getSportsHubTemplate, SPORTS_HUB_TEMPLATES } from '@/lib/sports-hub-template-catalog';

const SITE_URL = 'https://www.thesquad.pro';

export function generateStaticParams() {
  return SPORTS_HUB_TEMPLATES.map(template => ({ slug: template.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const template = getSportsHubTemplate(slug);
  if (!template) return { title: 'Template Not Found', robots: { index: false, follow: false } };

  const title = `${template.title} | Sports Hub Templates`;
  const url = `${SITE_URL}/sports-hub/templates/${template.slug}`;
  const details: Record<string,string> = {
    'season-planning-spreadsheet':'Print the weekly grid for staff meetings.',
    'practice-plan-builder':'Use the session outline at your next practice.',
    'game-day-checklist':'Assign each job before the team arrives.',
    'roster-contact-sheet':'Keep the completed contact sheet with authorized staff.',
    'incident-report-form':'Record the time, people notified and follow-up owner.',
    'tournament-runsheet':'List each handoff, venue contact and decision time in one printable schedule.',
    'athlete-performance-tracker':'Set a review date with the player and record the next step after each check-in.',
  };
  const description = template.description.length >= 110 ? template.description
    : template.description + ' ' + (details[slug] || 'Print a copy for the scorer to use during play.');
  return {
    title,
    description,
    ...(slug.endsWith('-scoresheet') && { robots: { index: false, follow: true } }),
    alternates: { canonical: `/sports-hub/templates/${template.slug}` },
    openGraph: { type: 'article', url, title, description, images: [{ url:'/sports-hub-share.png', width:1200, height:630 }], siteName: 'The Squad' },
    twitter: { card: 'summary_large_image', title, description, images:['/sports-hub-share.png'] },
  };
}

export default async function TemplateLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const template = getSportsHubTemplate(slug);
  if (!template) notFound();

  const url = `${SITE_URL}/sports-hub/templates/${template.slug}`;
  const structuredData = [
    {
      '@context': 'https://schema.org',
      '@type': 'CreativeWork',
      name: template.title,
      description: template.description,
      url,
      isAccessibleForFree: true,
      provider: { '@type': 'Organization', name: 'The Squad', url: SITE_URL },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Sports Hub', item: `${SITE_URL}/sports-hub` },
        { '@type': 'ListItem', position: 2, name: 'Templates', item: `${SITE_URL}/sports-hub/templates` },
        { '@type': 'ListItem', position: 3, name: template.title, item: url },
      ],
    },
  ];

  return <>{<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />}{children}</>;
}
