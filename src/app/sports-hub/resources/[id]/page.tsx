import { renderMarkdown } from '@/components/sports-hub/resource-markdown';
import { relatedResources, resourceGuidance, resourceSources } from '@/lib/sports-hub-resource-guidance';
import { resourceSearchDescription } from '@/lib/seo-metadata';
import { WORKBOOKS, workbookTopic } from '@/lib/sports-hub-workbooks';
import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, Eye, BookOpen, Play, Tag, ExternalLink, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { getResourceById, RESOURCES } from '@/lib/sports-hub-resources';
import { VideoEmbed } from '@/components/sports-hub/VideoEmbed';
import { ShareButton } from '@/components/sports-hub/ShareButton';
import { BookmarkButton } from '@/components/sports-hub/BookmarkButton';
import { NewsletterSignup } from '@/components/sports-hub/NewsletterSignup';
import { ResourcePDFSection } from '@/components/sports-hub/ResourcePDFSection';
import { cn } from '@/lib/utils';
import { isExternalPurchaseUrl, isStoreDistribution } from '@/lib/app-distribution';

interface Params {
  params: Promise<{ id: string }>;
}

const difficultyColors: Record<string, string> = {
  beginner: 'bg-green-100 text-green-700 border-green-200',
  intermediate: 'bg-amber-100 text-amber-700 border-amber-200',
  advanced: 'bg-red-100 text-red-700 border-red-200',
};

const TYPE_LABELS: Record<string, string> = {
  'score-sheet': 'Score Sheet',
  'practice-plan': 'Practice Plan',
  'drill': 'Drill',
  'season-planner': 'Season Planner',
  'game-day-checklist': 'Game Day Checklist',
  'tournament-checklist': 'Tournament Checklist',
  'emergency-action-plan': 'Emergency Action Plan',
  'parent-communication': 'Parent Communication',
  'volunteer-guide': 'Volunteer Guide',
  'coach-meeting-agenda': 'Coach Meeting Agenda',
  'lineup-template': 'Lineup Template',
  'fundraising-ideas': 'Fundraising Guide',
  'equipment-list': 'Equipment List',
  'travel-checklist': 'Travel Checklist',
  'video': 'Video',
};

export async function generateStaticParams() {
  return RESOURCES.map((r) => ({ id: r.id }));
}

const SITE_URL = 'https://www.thesquad.pro';

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const resource = getResourceById(id);
  if (!resource) return { title: 'Resource Not Found | Sports Hub', robots: { index: false, follow: false } };
  const title = `${resource.title} | Sports Hub Playbook`;
  const url = `${SITE_URL}/sports-hub/resources/${id}`;
  const description = resourceSearchDescription(resource);
  const topic = workbookTopic(resource);
  return {
    title,
    description,
    alternates: { canonical: topic ? `/sports-hub/guides/${topic}` : `/sports-hub/resources/${id}` },
    openGraph: { type: 'article', url, title, description, images: [{url:'/sports-hub-share.png',width:1200,height:630}], siteName: 'The Squad' },
    twitter: { card: 'summary_large_image', title, description, images:['/sports-hub-share.png'] },
  };
}

// ---------------------------------------------------------------------------
// Markdown renderer — handles headings, lists, tables, blockquotes, links
// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default async function ResourceViewerPage({ params }: Params) {
  const { id } = await params;
  const resource = getResourceById(id);

  if (!resource) notFound();

  const topic = workbookTopic(resource);
  const related = relatedResources(resource, RESOURCES);
  const guidance = resourceGuidance(resource.type);
  const references = resourceSources(resource.type);

  const pdfFilename = `TheSquad-${resource.title.replace(/[^a-z0-9]/gi, '-').replace(/-+/g, '-').slice(0, 50)}.pdf`;
  const category = TYPE_LABELS[resource.type] ?? resource.type;
  const resourceUrl = `${SITE_URL}/sports-hub/resources/${id}`;
  const structuredData = [
    {
      '@context': 'https://schema.org',
      '@type': 'LearningResource',
      name: resource.title,
      description: resource.description,
      url: resourceUrl,
      learningResourceType: category,
      ...(resource.reviewer && {reviewedBy: {'@type':'Person',name:resource.reviewer.name,url:resource.reviewer.url,...(resource.reviewer.profiles?.length && {sameAs:resource.reviewer.profiles})}}),
      provider: { '@type': 'Organization', name: 'The Squad', url: SITE_URL },
      isAccessibleForFree: true,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Sports Hub', item: `${SITE_URL}/sports-hub` },
        { '@type': 'ListItem', position: 2, name: 'Resources', item: `${SITE_URL}/sports-hub/resources` },
        { '@type': 'ListItem', position: 3, name: resource.title, item: resourceUrl },
      ],
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <div className="max-w-4xl mx-auto px-4 md:px-8 py-8 md:py-12">

      <nav aria-label="Breadcrumb" className="mb-3 text-sm"><Link href="/sports-hub">Sports Hub</Link> / <Link href="/sports-hub/resources">Resources</Link> / {resource.title}</nav>
      {topic && <p className="mb-4"><Link className="underline" href={`/sports-hub/guides/${topic}#${id}`}>{WORKBOOKS[topic][0]}</Link></p>}
      {/* Back nav */}
      <div className="mb-8">
        <Link href="/sports-hub/playbook">
          <Button variant="ghost" size="sm" className="font-black text-xs uppercase tracking-widest gap-1.5 text-muted-foreground hover:text-primary -ml-2">
            <ChevronLeft className="h-3.5 w-3.5" /> Back to Playbook
          </Button>
        </Link>
      </div>

      {/* Header */}
      <header className="mb-10 pb-8 border-b">
        <div className="flex flex-wrap gap-2 mb-4">
          <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest text-primary border-primary/20 bg-primary/5">
            {category}
          </Badge>
          {resource.sport && resource.sport !== 'General' && (
            <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">
              {resource.sport}
            </Badge>
          )}
          {resource.difficulty && (
            <Badge variant="outline" className={cn('text-[9px] font-black uppercase tracking-widest border', difficultyColors[resource.difficulty] ?? '')}>
              {resource.difficulty}
            </Badge>
          )}
          {resource.isVideo && (
            <Badge className="bg-purple-100 text-purple-700 border-purple-200 text-[9px] font-black uppercase tracking-widest">
              <Play className="h-2.5 w-2.5 mr-1" />Video
            </Badge>
          )}
          <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest bg-green-50 text-green-700 border-green-200">
            Free Resource
          </Badge>
        </div>

        <h1 className="text-3xl md:text-4xl font-black tracking-tighter leading-tight mb-4">
          {resource.title}
        </h1>
        <p className="text-lg text-muted-foreground font-medium leading-relaxed mb-6">
          {resource.id.startsWith('expanded-') && guidance ? guidance.definition + ' ' : ''}{resource.description}
        </p>

        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4 text-xs font-bold text-muted-foreground uppercase tracking-wider">
            
            <span className="flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5" />
              {category}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <BookmarkButton articleId={resource.id} />
            <ShareButton url={`/sports-hub/resources/${resource.id}`} title={resource.title} />
          </div>
        </div>
      </header>

      {/* ── PDF Download Banner ────────────────────────────────────────────── */}
      {resource.downloadUrl && (!isStoreDistribution || !isExternalPurchaseUrl(resource.downloadUrl)) && (
        <div className="mb-10 rounded-2xl border-2 border-primary/20 bg-primary/5 p-6">
          <h2 className="text-xl font-bold mb-2">Print-ready score sheet</h2>
          <p className="mb-4 text-sm text-muted-foreground">Choose your page orientation. Both PDFs include scoring tables and a scorer guide. Letter size; fits A4.</p>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button asChild><a href={resource.downloadUrl} download>Download landscape PDF</a></Button>
              <a href={resource.downloadUrl} target="_blank" rel="noopener noreferrer" className="py-3 text-sm underline">Preview landscape PDF</a>
            </div>
            {resource.portraitDownloadUrl && (!isStoreDistribution || !isExternalPurchaseUrl(resource.portraitDownloadUrl)) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Button asChild><a href={resource.portraitDownloadUrl} download>Download portrait PDF</a></Button>
                <a href={resource.portraitDownloadUrl} target="_blank" rel="noopener noreferrer" className="py-3 text-sm underline">Preview portrait PDF</a>
              </div>
            )}
          </div>
        </div>
      )}
      {!resource.isVideo && !resource.downloadUrl && (
        <ResourcePDFSection
          resourceId={resource.id}
          title={resource.title}
          description={resource.description}
          category={category}
          content={resource.content.body}
          filename={pdfFilename}
          tags={resource.tags}
        />
      )}

      {/* Video embed */}
      {resource.isVideo && resource.videoUrl && (
        <div className="mb-10">
          <VideoEmbed url={resource.videoUrl} title={resource.title} />
          {resource.videoCredit && (
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-2 text-right">
              Video by <span className="text-foreground">{resource.videoCredit}</span> on YouTube
            </p>
          )}
        </div>
      )}

      {/* Resource Content */}
      <div className="mb-12">
        {renderMarkdown(resource.content.body)}
        {guidance && <section className="mt-7"><h2 className="text-xl font-bold">{guidance.question}</h2><p className="mt-2">{guidance.answer}</p></section>}
        {!!references.length && <section className="mt-7"><h2 className="text-xl font-bold">Sources and further reading</h2><ul className="mt-2 space-y-2">{references.map(source=><li key={source.url}><a href={source.url} className="underline">{source.title}</a><p>{source.note}</p></li>)}</ul></section>}
        {resource.reviewer && <p className="mt-6 text-sm">Reviewed by <a className="underline" href={resource.reviewer.url}>{resource.reviewer.name}</a>.</p>}
        {resource.id.startsWith('expanded-') && !resource.reviewer && <p className="mt-6 text-sm text-muted-foreground">The Squad used AI assistance to draft and revise this worksheet. An individual reviewer has not been credited for this edition.</p>}
      </div>

      {/* Tags */}
      {resource.tags.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap mb-10 pb-10 border-b">
          <Tag className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          {resource.tags.map(tag => (
            <Badge key={tag} variant="outline" className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">
              {tag}
            </Badge>
          ))}
        </div>
      )}

      {/* Related Resources */}
      {related.length > 0 && (
        <section className="mb-12">
          <h2 className="text-lg font-black uppercase tracking-tighter mb-4">Related Resources</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {related.map(r => (
              <Link key={r.id} href={`/sports-hub/resources/${r.id}`} className="group">
                <div className="bg-card border rounded-xl p-4 hover:border-primary/30 hover:bg-primary/5 transition-all">
                  <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest text-primary border-primary/20 bg-primary/5 mb-2">
                    {TYPE_LABELS[r.type] || r.type}
                  </Badge>
                  <p className="font-black text-sm leading-snug group-hover:text-primary transition-colors">{r.title}</p>
                  <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider mt-2 flex items-center gap-1">
                    <ExternalLink className="h-2.5 w-2.5" /> View Resource
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <NewsletterSignup />
      </div>
    </>
  );
}
