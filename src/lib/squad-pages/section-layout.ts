import type { PageContent } from './model';

export function pageSections(c: PageContent) {
  const defaults = [
    ...c.sections.map(s => ({key:s.id as string, label:s.heading || s.id, visible:s.visible})),
    {key:'video', label:'Video', visible:c.videoVisible !== false},
    {key:'calendar', label:'Calendar', visible:c.calendarVisible !== false},
    ...c.extra.map(s => ({key:'extra:'+s.id, label:s.heading || 'Custom section', visible:s.visible})),
  ];
  const rank = new Map(c.sectionOrder?.map((key,i) => [key,i]));
  return defaults.sort((a,b) => (rank.get(a.key) ?? Infinity) - (rank.get(b.key) ?? Infinity));
}
export function showSection(c: PageContent, key: string, visible: boolean) {
  if (key === "directory") c.directorySelected = visible;
  if (key === 'video') c.videoVisible = visible;
  else if (key === 'calendar') c.calendarVisible = visible;
  else {
    const section = key.startsWith('extra:') ? c.extra.find(s=>s.id===key.slice(6)) : c.sections.find(s=>s.id===key);
    if (section) section.visible = visible;
  }
}
