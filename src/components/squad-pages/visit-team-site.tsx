'use client';

import { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';

export function VisitTeamSite({id, type}: {id: string; type?: string}) {
  const kind = type === 'school' || type === 'school_hub' ? 'school' : 'team';
  const [site,setSite] = useState<{id:string; href:string}>();
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/squad-pages/site-link?' + new URLSearchParams({id,kind}), {signal:controller.signal})
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (!controller.signal.aborted) setSite(data?.href ? {id,href:data.href} : undefined); })
      .catch(() => {});
    return () => controller.abort();
  }, [id,kind]);
  if (site?.id !== id) return null;
  return <a href={site.href} title="Visit Team Site" aria-label="Visit Team Site" className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border bg-background px-2 text-sm font-semibold hover:bg-muted md:px-3">
    <Globe aria-hidden size={18}/><span className="hidden md:inline">Visit Team Site</span>
  </a>;
}
