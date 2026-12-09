'use client';
/* eslint-disable @next/next/no-img-element -- Authenticated draft blobs and the width-limited page media loader require direct image URLs. */
import { pageSections, showSection } from '@/lib/squad-pages/section-layout';
import { PageTextEditor } from './page-text';
import { memo, useMemo, useDeferredValue, useCallback, useEffect, useLayoutEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth, useUser } from '@/firebase';
import { useSearchParams } from 'next/navigation';
import { ArrowDown, ArrowUp, Check, Eye, Globe2, ImagePlus, Laptop, Loader2, Save, Smartphone, Tablet, Trash2 } from 'lucide-react';
import { validateSlug, sectionFragments, CALENDAR_TYPES, type EntityRef, type SectionButton, type PageContent, type PageRecord, type Photo, photoIds, validateContent, pageVideoEmbed, safeLink, textOn, validId, entityKey } from '@/lib/squad-pages/model';
import type { EntityContext } from '@/lib/squad-pages/authority';
import { fictionalContent, previewActors } from '@/lib/squad-pages/fixtures';
import { PageView } from './page-view';
import s from './editor.module.css';
import { PreviewSurface, type PreviewDevice } from './preview-surface';
import { FocalPointControl } from './focal-point-control';
import { sampleImageUrl, hasSampleContent } from '@/lib/squad-pages/sample-content';
import { starterImageUrl, hasEditorialImages, type PublicIdentity } from '@/lib/squad-pages/starter-content';
import { usePageEntity } from './entity-context';
import BrandLogo from '@/components/BrandLogo';
import { readRecoveries, writeRecovery, clearOwnRecovery, planRecovery, createRecoveryWriter, type LocalRecovery } from '@/lib/squad-pages/local-recovery';
import { useUnsavedPageGuard } from './unsaved-page-guard';
type Choice = { ref: EntityRef; key: string; name: string; covered: boolean; canApprove: boolean; kind: string };
type State = { suggestedAddress?: string; startingDesign: { content: PageContent; identity: PublicIdentity }; context: EntityContext; record: PageRecord | null; initial: PageContent; approvalRequired: boolean };
const uid = () => crypto.randomUUID();
const menuEntries = (content: PageContent): NonNullable<PageContent["menu"]> => content.menu || [
  ...content.sections.filter(section => section.visible).map(section => ({id:section.id,label:section.heading,target:'#section-'+section.id,visible:true})),
  ...(content.videoVisible !== false && content.videoUrl ? [{id:'video',label:'Video',target:'#section-video',visible:true}] : []),
  ...(content.calendarVisible !== false && content.calendarTypes?.length ? [{id:'calendar',label:'Calendar',target:'#section-calendar',visible:true}] : []),
  ...content.extra.filter(section => section.visible && section.heading).map(section => ({id:section.id,label:section.heading,target:'#extra-'+section.id,visible:true})),
].slice(0,12);
function menuDestination(content: PageContent, label: string) {
  const name = label.trim().toLowerCase();
  if (!name) return '';
  const section = content.sections.find(s => s.id === name || s.heading.trim().toLowerCase() === name);
  if (section) return '#section-' + section.id;
  const extra = content.extra.find(e => e.heading.trim().toLowerCase() === name);
  if (extra) return '#extra-' + extra.id;
  const aliases: Record<string,string> = {home:'#page-top', footer:'#page-footer', calendar:'#section-calendar', schedule:'#section-calendar', register:'#section-registration', join:'#section-registration', 'join the team':'#section-registration', photos:'#section-gallery'};
  return aliases[name] || '';
}
const toolGroups = {
  'Appearance and layout': ['Sections','Design', 'Brand & hero', 'Header & menu'],
  'Page content': ['Calendar', 'About', 'Details', 'Registration', 'Gallery', 'Video', 'Links & resources', 'Resources', 'Directory', 'Contact', 'Sponsors'],
  'Settings and publication': ['Page settings', 'Publishing'],
};
const toolNames: Record<string, string> = {
  'Brand & hero': 'Brand, cover and headline', 'Header & menu': 'Header and navigation',
  'Links & resources': 'Links', Sections: 'Page sections', Details: 'Team details',
};
const sectionTools: Record<string, string> = {
  about: 'About', details: 'Details', registration: 'Registration', gallery: 'Gallery',
  links: 'Links & resources', resources: 'Resources', directory:'Directory', calendar:'Calendar', video:'Video', contact: 'Contact', sponsors: 'Sponsors',
};

function PreviewAnchor({doc,anchor}:{doc:Document;anchor:{id:string}|null}) {
  useEffect(()=>{
    if(!anchor) return;
    const scroll=()=>{
      const section=doc.getElementById(anchor.id);
      if(section) doc.defaultView?.scrollTo({top:doc.defaultView.scrollY+section.getBoundingClientRect().top-12});
      return !!section;
    };
    if(scroll()) return;
    const observer=new MutationObserver(()=>{if(scroll()) observer.disconnect();});
    observer.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['id']});
    return ()=>observer.disconnect();
  },[doc,anchor]);
  return null;
}
const DraftPreview = memo(function DraftPreview({ content, context, images, device, hidden, anchor }: {
  anchor: {id:string}|null; hidden: boolean;
  content: PageContent; context: EntityContext; images: Record<string, string>; device: PreviewDevice;
}) {
  const draft = useDeferredValue(content);
  return useMemo(() => <PreviewSurface device={device}>{doc =>
    <><PreviewAnchor doc={doc} anchor={hidden ? null : anchor}/><PageView content={draft} context={context} images={photo => images[photo.id] || ''} preview previewDocument={doc} /></>
  }</PreviewSurface>, [draft, context, images, device, anchor, hidden]);
}, (previous, next) => previous.hidden && next.hidden && previous.device === next.device);

function PublishedPageActions({ slug }: { slug: string }) {
  const url = `https://thesquad.pro/p/${encodeURIComponent(slug)}`;
  const [result, setResult] = useState<'idle' | 'copied' | 'manual'>('idle');
  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(url);
      setResult('copied');
    } catch {
      const previousFocus = document.activeElement;
      const field = document.createElement('textarea');
      field.value = url;
      field.readOnly = true;
      field.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      document.body.appendChild(field);
      try {
        field.select();
        setResult(document.execCommand('copy') ? 'copied' : 'manual');
      } catch {
        setResult('manual');
      } finally {
        field.remove();
        if (previousFocus instanceof HTMLElement) previousFocus.focus({preventScroll:true});
      }
    }
  }
  return <div className={s.publishedLinks}>
    <a href={url} target="_blank" rel="noopener noreferrer">Open public page ↗</a>
    <button type="button" aria-live="polite" onClick={() => void copyAddress()}>{result === 'copied' ? 'URL copied' : 'Share public page'}</button>
    {result === 'manual' && <label>Copy the public URL<input aria-label="Public page URL" readOnly value={url} onFocus={event => event.target.select()} /></label>}
  </div>;
}
export function WorkspacePageEditor() {
  const { workspace } = usePageEntity();
  const requested = useSearchParams().get('entity') || '';
  const [kind, id, eventId, ...extra] = requested.split('~');
  let target = workspace;
  if (kind === 'league' && validId(id) && eventId === undefined) {
    target = { kind, id };
  } else if (kind === 'tournament' && validId(id) && validId(eventId) && !extra.length && workspace?.id === id) {
    target = { kind, teamId: id, id: eventId };
  }
  if (!target) return <p role="status">Select your team to open its landing page.</p>;
  if (requested && requested !== entityKey(target)) return <section><h1>Choose the team for this page</h1><p>This link belongs to a different workspace. Switch to that team in the dashboard, or open your current page.</p><a href={`/dashboard/public-page?entity=${encodeURIComponent(entityKey(target))}`}>Open current landing page</a></section>;
  return <PageEditor key={entityKey(target)} lockedEntity={target} fitParent />;
}
export function PageEditor({ fictional = false, fitParent = false, lockedEntity }: { lockedEntity?: EntityRef; fictional?: boolean; fitParent?: boolean }) {
  const lockedWorkspace = Boolean(lockedEntity);
  const [phoneWorkspace, setPhoneWorkspace] = useState(false);
  useLayoutEffect(() => {
    if (!lockedWorkspace) return;
    const phone = window.matchMedia('(max-width: 700px), (orientation: landscape) and (max-height: 500px) and (max-width: 1000px)');
    const update = () => setPhoneWorkspace(phone.matches);
    update();
    phone.addEventListener('change', update);
    return () => phone.removeEventListener('change', update);
  }, [lockedWorkspace]);
  const controlsId = useId();
  const [previewAnchor,setPreviewAnchor]=useState<{id:string}|null>(null);
  const controlsRef = useRef<HTMLElement | null>(null);
  const lastControlFocus = useRef<HTMLElement | null>(null);
  const previewToggle = useRef<HTMLButtonElement | null>(null);
  const fullPreviewRef = useRef<HTMLDivElement | null>(null);
  const [compactWorkspace, setCompactWorkspace] = useState(false);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const initialDevice = useRef(false);
  const [reviewedRevision, setReviewedRevision] = useState("");
  const publicationRef = useRef<HTMLElement>(null);
  const previewReturn = useRef<HTMLButtonElement | null>(null);
  const pageEntity = usePageEntity();
  const scopeKey = pageEntity.entity ? entityKey(pageEntity.entity) : '';
  const previousScope = useRef(scopeKey);
  const currentScope = useRef(scopeKey); currentScope.current = scopeKey;
  const pendingUploads = useRef(new Map<string, { entity: EntityRef; identity: string }>());
  const auth = useAuth(), { user } = useUser(), params = useSearchParams();
  const reviewingStart = params.get('startingDesign') === '1';
  const queryKey = params.get('entity') || '';
  const selection = useRef({ identity: '', query: '', key: '', origin: 'automatic' as 'automatic' | 'explicit' | 'manual' });
  const pendingHubSwitch = useRef(false);
  const pendingTeamSwitch = useRef<string | null>(null);
  const selectionRevision = useRef(0);
  const [uploadingImage, setUploadingImage] = useState('');
  const [actor, setActor] = useState('demo-owner'), [options, setOptions] = useState<Choice[]>([]), [selected, setSelected] = useState(''), [state, setState] = useState<State | null>(null), [content, setContent] = useState<PageContent | null>(null), [saved, setSaved] = useState(''), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState(''), [notice, setNotice] = useState(''), [panel, setPanel] = useState('Sections'), [previewDevice, setPreviewDevice] = useState<PreviewDevice>('desktop'), [onlyPreview, setOnlyPreview] = useState(false), [mobileArea, setMobileArea] = useState<'edit' | 'preview'>('edit'), [imageUrls, setImageUrls] = useState<Record<string, string>>({}), [slugStatus, setSlugStatus] = useState(''), [unusedUploads, setUnusedUploads] = useState<Array<{ id: string; size: number; createdAt: string }>>([]);

  const [inventoryRetry, setInventoryRetry] = useState(0);
  const [recoveryWriter] = useState(createRecoveryWriter);
  const [localCopies, setLocalCopies] = useState<LocalRecovery[]>([]);
  const [recoveryHidden, setRecoveryHidden] = useState(false);
  const recoveryPreference = (uid: string, key: string) => `squad-page-recovery-hidden:${encodeURIComponent(uid)}:${encodeURIComponent(key)}`;
  const [recoveryWarning, setRecoveryWarning] = useState('');
  const loadedFor = useRef<{ identity: string; key: string } | null>(null);
  const inventoryIdentity = useRef('');
  const formsEpoch = useRef(0);
  const epoch = useRef(0), urls = useRef<Record<string, string>>({}), controllers = useRef(new Set<AbortController>());
  const serializedContent = useMemo(() => JSON.stringify(content), [content]);
  const identity = fictional ? actor : user?.uid || '', dirty = !reviewingStart && !!content && serializedContent !== saved;
  const currentIdentity = useRef(identity); currentIdentity.current = identity;
  const currentQuery = useRef(queryKey); currentQuery.current = queryKey;
  const currentOptions = useRef(options); currentOptions.current = options;
  const choice = options.find(o => o.key === selected), entity = choice?.ref;
  const ready = !!state && state.context.key === choice?.key && loadedFor.current?.identity === identity;
  useEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    const update = () => {
      const width = workspace.clientWidth;
      if (!width) return;
      setCompactWorkspace(width <= 1100);
      if (!initialDevice.current) {
        setPreviewDevice(width <= 600 ? 'mobile' : width <= 1100 ? 'tablet' : 'desktop');
        initialDevice.current = true;
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(workspace);
    return () => observer.disconnect();
  }, [ready, loading, phoneWorkspace]);
  function reviewPublication() {
    setPanel('Publishing');
    setMobileArea('edit');
    requestAnimationFrame(() => {
      publicationRef.current?.focus({ preventScroll: true });
      publicationRef.current?.scrollIntoView({ block: 'nearest' });
    });
  }
  function showWorkspace(area: 'edit' | 'preview') {
    setMobileArea(area);
    requestAnimationFrame(() => {
      if (area === 'edit') {
        const previous = lastControlFocus.current;
        (previous?.isConnected ? previous : controlsRef.current?.querySelector<HTMLElement>('select,button,input,textarea'))?.focus({ preventScroll: true });
      } else previewToggle.current?.focus({ preventScroll: true });
    });
  }
  useEffect(() => {
    if (!compactWorkspace || mobileArea !== 'preview' || onlyPreview) return;
    if (controlsRef.current?.contains(document.activeElement)) previewToggle.current?.focus({ preventScroll: true });
  }, [compactWorkspace, mobileArea, onlyPreview]);
  useEffect(() => {
    if (!onlyPreview) return;
    const modal = fullPreviewRef.current;
    if (!modal) return;
    const focusable = () => [...modal.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')].filter(element => element.getClientRects().length);
    const first = () => (focusable()[0] || modal).focus({ preventScroll: true });
    first();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setOnlyPreview(false); requestAnimationFrame(() => previewReturn.current?.focus({ preventScroll: true })); }
      if (event.key !== 'Tab') return;
      const items = focusable(), firstItem = items[0], lastItem = items.at(-1);
      if (!items.length) { event.preventDefault(); modal.focus(); }
      else if (event.shiftKey && (document.activeElement === firstItem || !modal.contains(document.activeElement))) { event.preventDefault(); lastItem?.focus(); }
      else if (!event.shiftKey && (document.activeElement === lastItem || !modal.contains(document.activeElement))) { event.preventDefault(); firstItem?.focus(); }
    };
    const focusin = (event: FocusEvent) => { if (!modal.contains(event.target as Node)) first(); };
    document.addEventListener('keydown', keydown);
    document.addEventListener('focusin', focusin);
    return () => { document.removeEventListener('keydown', keydown); document.removeEventListener('focusin', focusin); };
  }, [onlyPreview]);
  const clearImages = useCallback(() => { Object.values(urls.current).forEach(URL.revokeObjectURL); urls.current = {}; setImageUrls({}); }, []);
  const request = useCallback(async (url: string, init: RequestInit = {}) => {
    if (reviewingStart && (init.method || 'GET').toUpperCase() !== 'GET') throw Error('Starting design review is read-only.');
    const expected = identity, controller = new AbortController(); controllers.current.add(controller);
    try { const headers = new Headers(init.headers); if (fictional) headers.set('x-squad-preview-actor', expected); else { const current = auth.currentUser; if (!current || current.uid !== expected) throw Error('Sign in again to manage this page.'); headers.set('Authorization', `Bearer ${await current.getIdToken()}`); if (auth.currentUser?.uid !== expected) throw Error('Account changed. Reload this editor.'); }
      const response = await fetch(url, { ...init, headers, signal: controller.signal, cache: 'no-store' }); if (!response.ok) { const data = await response.json().catch(() => ({})); throw Error(data.error || `Request failed (${response.status}).`); } return response;
    } finally { controllers.current.delete(controller); }
  }, [fictional, identity, auth, reviewingStart]);
  useEffect(() => { if (selection.current.identity !== identity || selection.current.query !== queryKey) { ++selectionRevision.current; selection.current = { identity, query: queryKey, key: queryKey, origin: queryKey ? 'explicit' : 'automatic' }; pendingHubSwitch.current = false; pendingTeamSwitch.current = null; } ++epoch.current; let active = true; const activeControllers = controllers.current; inventoryIdentity.current = ''; loadedFor.current = null; controllers.current.forEach(c => c.abort()); clearImages(); setState(null); setContent(null); setSaved(''); setSelected(''); setOptions([]); setUnusedUploads([]); setLocalCopies([]); setRecoveryWarning(''); setError(''); setNotice(''); setBusy(false); setUploadingImage(''); setLoading(true);
    if (!identity) { setLoading(false); setError('Sign in to manage your public page.'); return; }
    if (lockedEntity) {
      const key = entityKey(lockedEntity);
      inventoryIdentity.current = identity;
      setOptions([{ key, ref: lockedEntity, kind: lockedEntity.kind, name: '', covered: false, canApprove: false }]);
      setSelected(key);
      return () => { ++epoch.current; activeControllers.forEach(c => c.abort()); };
    }
    request('/api/squad-pages/entities').then(r => r.json()).then(data => { if (!active) return; inventoryIdentity.current = identity; setOptions(data.entities); const query = queryKey; const requested = selection.current.origin === 'automatic' ? currentScope.current : selection.current.key; const match = pendingTeamSwitch.current ? data.entities.find((o: Choice) => ['team', 'program', 'school'].includes(o.ref.kind) && o.ref.id === pendingTeamSwitch.current) : data.entities.find((o: Choice) => o.key === requested); if (pendingTeamSwitch.current) { if (match) selection.current.key = match.key; pendingTeamSwitch.current = null; } if (reviewingStart && (!query || !match)) { setLoading(false); setError('The selected squad is unavailable. Open the starting design from its page editor.'); return; } setSelected(match?.key || ''); if (!match) { setLoading(false); if (requested) setError('The selected context has no manageable public page. Choose an authorized entity.'); else setNotice('Choose a page from Editing to start a private preview.'); } if (!data.entities.length) { setLoading(false); setError('No entities are available to this account. Page access requires entity administrator permission.'); } }).catch(e => { if (active && e.name !== 'AbortError') { setError(e.message); setLoading(false); } });
    // Sequence cancellation must advance the current counter, not its captured value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return () => { active = false; ++epoch.current; activeControllers.forEach(c => c.abort()); };
    // Selection is retained independently after this account-bound inventory load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity, queryKey, request, clearImages, inventoryRetry]);
  const load = useCallback(async () => { if (inventoryIdentity.current !== identity) return; const n = ++epoch.current; loadedFor.current = null; controllers.current.forEach(c => c.abort()); clearImages(); setState(null); setContent(null); setSaved(''); setError(''); setNotice(''); setSlugStatus(''); setUnusedUploads([]); setBusy(false); setUploadingImage(''); setLoading(true); setOnlyPreview(false);
    if (!entity) { setLoading(false); setError('The selected context has no manageable public page. Choose an authorized entity.'); return; }
    try { const data: State = await (await request(`/api/squad-pages?entity=${encodeURIComponent(JSON.stringify(entity))}`)).json(); if (n !== epoch.current) return; if (reviewingStart && !data.startingDesign) throw Error('This version does not provide a new starting design preview. Your draft is unchanged.'); loadedFor.current = { identity, key: data.context.key }; setState(data); const c = reviewingStart ? data.startingDesign.content : { ...data.initial, ...(data.record?.draft.content || {}) }; const baseline = JSON.stringify(c);
    const suggestion = data.suggestedAddress || data.initial.slug;
    const useSuggestion = !reviewingStart && !c.slug && !!suggestion;
    setContent(useSuggestion ? {...c, slug:suggestion} : c);
    setSaved(baseline);
    if (!reviewingStart && (useSuggestion || !data.record) && suggestion) setSlugStatus('Available'); if (!fictional && !reviewingStart) { try { setRecoveryHidden(localStorage.getItem(recoveryPreference(identity, data.context.key)) === "1"); setLocalCopies(readRecoveries(localStorage, { uid: identity, entity: data.context.key }).filter(copy => JSON.stringify(copy.content) !== JSON.stringify(c))); } catch { setRecoveryWarning('Browser recovery is unavailable. Keep this page open until you save.'); } } } catch (e) { if (n === epoch.current && (e as Error).name !== 'AbortError') setError((e as Error).message); } finally { if (n === epoch.current) setLoading(false); }
  }, [entity, identity, request, clearImages, reviewingStart, fictional]);
  useEffect(() => { void load(); }, [load]);
  // Only a deliberate, approved team selection can supersede explicit/manual page intent.
  // The same cancellable event still protects Shell navigation; targetless navigation
  // must not be mistaken for a team change or unlock a later hydration replacement.
  useEffect(() => {
    let active = true;
    const requestedSwitch = (event: Event) => {
      if (lockedEntity) return;
      const detail = (event as CustomEvent<{ targetTeamId?: string | null }>).detail;
      if (!detail || !Object.prototype.hasOwnProperty.call(detail, 'targetTeamId') || (detail.targetTeamId !== null && typeof detail.targetTeamId !== 'string')) return;
      const revision = selectionRevision.current;
      queueMicrotask(() => {
        if (!active || event.defaultPrevented || currentIdentity.current !== identity || currentQuery.current !== queryKey || selectionRevision.current !== revision || reviewingStart) return;
        const target = detail.targetTeamId;
        if (target === null && !/^(club|school)~/.test(currentScope.current)) { pendingHubSwitch.current = true; return; }
        const match = target === null ? currentOptions.current.find(o => o.key === currentScope.current) : currentOptions.current.find(o => ['team', 'program', 'school'].includes(o.ref.kind) && o.ref.id === target);
        pendingHubSwitch.current = false;
        selection.current = { identity, query: queryKey, key: match?.key || (target ? `team~${target}` : currentScope.current), origin: 'manual' };
        pendingTeamSwitch.current = target && !match ? target : null;
        setSelected(match?.key || '');
      });
    };
    window.addEventListener('squad-pages-before-context-change', requestedSwitch);
    return () => { active = false; window.removeEventListener('squad-pages-before-context-change', requestedSwitch); };
  }, [identity, queryKey, reviewingStart]);
  useEffect(() => {
    if (lockedEntity || reviewingStart || fictional || !options.length) return;
    const approvedHub = pendingHubSwitch.current && /^(club|school)~/.test(scopeKey);
    if (!approvedHub && scopeKey === previousScope.current) return;
    previousScope.current = scopeKey;
    if (!approvedHub && selection.current.origin !== 'automatic') return;
    if (!approvedHub && dirty) {
      selection.current = { identity, query: queryKey, key: selected, origin: 'manual' };
      setNotice('Your unsaved page remains selected while the team context changes. Choose a page in Editing when you are ready.');
      return;
    }
    pendingHubSwitch.current = false;
    const match = options.find(o => o.key === scopeKey);
    if (approvedHub) selection.current = { identity, query: queryKey, key: match?.key || '', origin: 'manual' };
    setSelected(match?.key || '');
  }, [scopeKey, fictional, options, reviewingStart, dirty, identity, queryKey, selected]);
  useLayoutEffect(() => {
    if (fictional || reviewingStart || !ready || !state || !content || !identity || !dirty) return;
    const scope = { uid: identity, entity: state.context.key };
    try {
      if (dirty) writeRecovery(localStorage, { ...scope, schema: 1, writer: recoveryWriter, baseVersion: state.record?.version || 0, updatedAt: Date.now(), base: JSON.parse(saved), content });

      setRecoveryWarning('');
    } catch { setRecoveryWarning('Browser recovery could not be updated. Keep this page open until you save.'); }
  }, [fictional, reviewingStart, ready, state, content, identity, saved, dirty, recoveryWriter]);
  function recoverLocal(copy: LocalRecovery) {
    if (!ready || !state || !content || busy || dirty || copy.uid !== identity || copy.entity !== state.context.key) return;
    const plan = planRecovery(copy, content);
    if (plan.conflicts.length) { setRecoveryWarning('This local copy conflicts with the saved page: ' + plan.conflicts.join(', ') + '. Both copies are retained; nothing was replaced.'); return; }
    setContent(plan.content); setLocalCopies(copies => copies.filter(c => c.writer !== copy.writer)); setNotice('Local edits recovered for review. Save draft when ready; nothing was saved or published automatically.');
  }
  useUnsavedPageGuard(dirty);
  useEffect(() => () => { Object.values(urls.current).forEach(URL.revokeObjectURL); controllers.current.forEach(c => c.abort()); }, []);
  const ids = content ? photoIds(content).sort().join(',') : '';
  useEffect(() => { if (!entity || !ids || state?.context.key !== entityKey(entity) || loadedFor.current?.identity !== identity) return; const n = epoch.current; let active = true; for (const id of ids.split(',')) if (!urls.current[id]) { const sample = sampleImageUrl(id) || starterImageUrl(id, reviewingStart ? state.startingDesign.identity : state.context.identity); if (sample) { urls.current[id] = sample; setImageUrls({ ...urls.current }); continue; } request(`/api/squad-pages/media?entity=${encodeURIComponent(JSON.stringify(entity))}&id=${encodeURIComponent(id)}`).then(r => r.blob()).then(blob => { if (!active || n !== epoch.current) return; const url = URL.createObjectURL(blob); urls.current[id] = url; setImageUrls({ ...urls.current }); }).catch(e => { if (active && n === epoch.current && e.name !== 'AbortError') setError(e.message); }); } return () => { active = false; }; }, [ids, entity, request, state?.context.key, state?.context.identity, state?.startingDesign?.identity, reviewingStart, identity]);
  function change(update: (c: PageContent) => void) { setContent(old => { if (!old) return old; const next = structuredClone(old); update(next); return next; }); setNotice(''); }
  function mayDiscard() { return !dirty || confirm(!fictional && !reviewingStart ? 'Leave these unsaved edits? A browser recovery copy may remain.' : 'Discard unsaved edits before changing context?'); }
  const reviewKey = JSON.stringify([identity, selected, state?.record?.version]);
  const needsContentReview = !!content && (hasSampleContent(content) || hasEditorialImages(content));
  async function action(action: string) { if (reviewingStart) return; if (!ready || !state || !entity || !content || busy) return; if (action !== 'save' && dirty) { setError('Save your edits before this action.'); return; } if (action === 'publish' && needsContentReview && reviewedRevision !== reviewKey) return; if (action === 'unpublish' && !confirm('Unpublish this page? Your content will be retained.')) return;
    const n = epoch.current; setBusy(true); setError(''); setNotice(''); try { if (action === 'save') validateContent(content); const payload = { entity, action, expectedVersion: state.record?.version || 0, revision: state.record?.draft.revision, ...(action === 'save' ? { content } : {}) }; const data = await (await request('/api/squad-pages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })).json(); if (n !== epoch.current) return; const record = data.record; if (action === 'save' && !fictional) { try { clearOwnRecovery(localStorage, { uid: identity, entity: state.context.key }, recoveryWriter); } catch { setRecoveryWarning('Draft saved to the server; this browser could not remove its local recovery copy.'); } } setState({ ...state, record }); const normalized = { ...state.initial, ...record.draft.content }; setContent(normalized); setSaved(JSON.stringify(normalized)); if (action === 'save') void cleanupUploads(photoIds(record.draft.content)); setNotice(action === 'save' ? `Draft saved · revision ${record.draft.revision}` : action === 'publish' ? 'Published. This exact saved revision is now public.' : action === 'submit' ? 'Saved revision submitted for owner/admin approval.' : action === 'approve' ? 'This exact revision is approved.' : action === 'restore' ? 'Previous published content restored as a private draft.' : 'Page unpublished. Content retained.'); } catch (e) { if (n === epoch.current) { setError((e as Error).message); if (action === 'publish' && (e as Error).message === 'This address is already in use.') void checkSlug(); } } finally { if (n === epoch.current) setBusy(false); }
  }
  const refreshForms = useCallback(async () => {
    if (!entity || !ready || busy) return; const n = epoch.current, refreshId = ++formsEpoch.current, key = entityKey(entity);
    try { const next: State = await (await request(`/api/squad-pages?entity=${encodeURIComponent(JSON.stringify(entity))}`)).json();
      if (n !== epoch.current || refreshId !== formsEpoch.current || next.context.key !== key || loadedFor.current?.identity !== identity) return;
      setState(current => current?.context.key === key ? { ...current, context: { ...current.context, forms: next.context.forms } } : current);
    } catch (e) { if (n === epoch.current && (e as Error).name !== 'AbortError') setError((e as Error).message); }
  }, [entity, ready, busy, request, identity]);
  useEffect(() => { if (panel !== 'Registration' || !ready) return; void refreshForms(); const refresh = () => { if (document.visibilityState === 'visible') void refreshForms(); }; window.addEventListener('focus', refresh); const timer = window.setInterval(refresh, 30000); return () => { window.removeEventListener('focus', refresh); window.clearInterval(timer); }; }, [panel, ready, refreshForms]);
  async function upload(label: string, file: File, apply: (p: Photo) => void, logo = false) { if (!ready || !entity || busy) return; const n = epoch.current; setBusy(true); setUploadingImage(label); setError(''); setNotice(''); try { if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 5 * 1024 * 1024) throw Error('Choose a JPEG, PNG, WebP or GIF up to 5 MB.'); const response = await request(`/api/squad-pages/media?entity=${encodeURIComponent(JSON.stringify(entity))}&purpose=${logo ? 'logo' : 'photo'}`, { method: 'POST', headers: { 'Content-Type': file.type }, body: file }); const { optimization, ...p }: Photo & { optimization?: { originalBytes: number; storedBytes: number; savedBytes: number; width: number; height: number; originalEncodingRetained: boolean } } = await response.json(); if (n !== epoch.current) return; pendingUploads.current.set(p.id, { entity, identity }); apply(p); if (optimization) { const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`; setNotice(optimization.savedBytes > 0 ? `Image optimized: ${kb(optimization.originalBytes)} → ${kb(optimization.storedBytes)} (${Math.round(100 * optimization.savedBytes / optimization.originalBytes)}% smaller). ${optimization.width} × ${optimization.height}; proportions preserved.` : `Image is already compact: ${kb(optimization.storedBytes)}. ${optimization.width} × ${optimization.height}; no larger conversion saved.`); } } catch (e) { if (n === epoch.current) setError((e as Error).message); } finally { if (n === epoch.current) { setUploadingImage(''); setBusy(false); } } }
  async function cleanupUploads(keep: string[] = content ? photoIds(content) : []) { for (const [id, scope] of pendingUploads.current) { if (scope.identity !== identity || keep.includes(id) || !entity || entityKey(scope.entity) !== entityKey(entity)) continue; try { await request(`/api/squad-pages/media?entity=${encodeURIComponent(JSON.stringify(scope.entity))}&id=${encodeURIComponent(id)}`, { method: 'DELETE' }); pendingUploads.current.delete(id); } catch { /* Saved/public revision references are retained; never delete them to satisfy cleanup. */ } } }
  async function refreshUnusedUploads() { if (!entity) return; const n = epoch.current; try { const data = await (await request(`/api/squad-pages/media?inventory=1&entity=${encodeURIComponent(JSON.stringify(entity))}`)).json(); if (n !== epoch.current) return; const retained = new Set(content ? photoIds(content) : []); const items = data.items.filter((item: { id: string }) => !retained.has(item.id)); setUnusedUploads(items); for (const item of items) if (!urls.current[item.id]) { const blob = await (await request(`/api/squad-pages/media?entity=${encodeURIComponent(JSON.stringify(entity))}&id=${item.id}&w=480`)).blob(); if (n !== epoch.current) return; urls.current[item.id] = URL.createObjectURL(blob); setImageUrls({ ...urls.current }); } } catch (e) { if (n === epoch.current) setError((e as Error).message); } }
  async function removeUnusedUpload(id: string) { if (!entity) return; const n = epoch.current; try { await request(`/api/squad-pages/media?entity=${encodeURIComponent(JSON.stringify(entity))}&id=${id}`, { method: 'DELETE' }); if (n !== epoch.current) return; pendingUploads.current.delete(id); setUnusedUploads(items => items.filter(item => item.id !== id)); if (urls.current[id]) { URL.revokeObjectURL(urls.current[id]); delete urls.current[id]; setImageUrls({ ...urls.current }); } } catch (e) { if (n === epoch.current) setError((e as Error).message); } }
  const addressRequest = useRef(0);
  const [addressSuggestion, setAddressSuggestion] = useState('');
  function editAddress(value: string) {
    ++addressRequest.current;
    setAddressSuggestion('');
    setSlugStatus('');
    change(draft => { draft.slug = value; });
  }
  async function checkSlug() {
    if (!content || !entity) return;
    const n = epoch.current, version = ++addressRequest.current;
    setAddressSuggestion('');
    try { validateSlug(content.slug); } catch { setSlugStatus('Not available'); return; }
    setSlugStatus('Checking…');
    try {
      const result = await (await request(`/api/squad-pages?entity=${encodeURIComponent(JSON.stringify(entity))}&slug=${encodeURIComponent(content.slug)}`)).json();
      if (n !== epoch.current || version !== addressRequest.current) return;
      setSlugStatus(result.available ? 'Available' : 'Not available');
      if (!result.available) setAddressSuggestion(result.suggestion || '');
    } catch (error) {
      if (n === epoch.current && version === addressRequest.current) setSlugStatus((error as Error).message);
    }
  }
  function addressControl() {
    if (!content || !state) return null;
    const checked = ['Available','Not available','Checking…'].includes(slugStatus);
    return <>{field('Page address',content.slug,editAddress,false,'thesquad.pro/p/your-name · reserved when published',!!state.record?.slug)}
      <button type="button" className={s.checkAddress} data-result={slugStatus} onClick={() => void checkSlug()} aria-live="polite">{checked ? slugStatus : 'Check availability'}</button>
      {slugStatus === 'Not available' && addressSuggestion && <button type="button" onClick={() => editAddress(addressSuggestion)}>Use {addressSuggestion}</button>}
      {slugStatus && !checked && <p role="status">{slugStatus}</p>}</>;
  }
  function field(label: string, value: string, update: (v: string) => void, multiline = false, note = '', disabled = false, onBlur?: () => void) { if ((multiline && label !== 'Search description') || /^Caption [0-9]+$/.test(label)) return <PageTextEditor key={label} label={label} value={value} onChange={update} inlineOnly={label==='Headline' || label.startsWith('Caption ')}/>; return <label className={s.field}>{label}{multiline ? <textarea aria-label={label} value={value} onChange={e => update(e.target.value)} rows={4} maxLength={6000} /> : <input aria-label={label} value={value} onBlur={()=>{
    if(/website|destination/i.test(label) && value && !value.startsWith('#')) {
      try {
        const normalized=safeLink(value.trim(),label==='Registration website',true);
        if(normalized!==value) update(normalized);
      } catch { /* Keep the address editable until validation. */ }
    }
    onBlur?.();
  }} onChange={e => update(e.target.value)} disabled={disabled} maxLength={label === 'Page address' ? 60 : 1200} />}{note && <small>{note}</small>}</label>; }
  function imageControl(label: string, p: Photo | null, apply: (p: Photo | null) => void, logo = false) { return <div className={s.imageControl}><div className={s.imageTitle}><strong>{label}</strong>{p && <button type="button" aria-label={`Remove ${label}`} onClick={() => apply(null)}><Trash2 size={15} /> Remove</button>}</div>{p && !logo && imageUrls[p.id] && <FocalPointControl label={label} photo={p} src={imageUrls[p.id]} onChange={apply} />}<p className={s.hint}>Still JPEG, PNG, WebP or GIF · up to 5 MB</p><details className={s.help}><summary>Image help</summary><p>Up to 25 megapixels. Resized within 2048 px without stretching or upscaling. Logos and transparency use lossless encoding when converted. Animations aren’t supported.</p></details><div className={s.imageUpload}>{p && logo && imageUrls[p.id] && <img src={imageUrls[p.id]} alt={p.alt} style={{ objectFit: logo ? 'contain' : 'cover', objectPosition: `${p.x}% ${p.y}%` }} />}<label>{uploadingImage === label ? <span role="status" style={{display:'inline-flex', alignItems:'center', gap:8}}><Loader2 aria-hidden size={18} className={s.spin} />Uploading {label.toLowerCase()}…</span> : <><ImagePlus size={18} /> {p ? 'Replace image' : 'Upload image'}</>}<input type="file" aria-label={`${p ? 'Replace' : 'Upload'} ${label}`} accept="image/jpeg,image/png,image/webp,image/gif" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(label, f, apply, logo); }} /></label></div>{p && <><label className={s.range}>{logo ? 'Logo size' : 'Frame size'} · {p.size ?? 100}%<input aria-label={`${label} ${logo ? 'size' : 'frame size'}`} type="range" min="70" max="130" step="5" value={p.size ?? 100} onChange={e => apply({ ...p, size: Number(e.target.value) })} /></label>{!logo && <><p className={s.focalHelp}>Frame size changes the photo area’s height, not the page width. Text stays readable and images keep their proportions.</p><label className={s.range}>Crop zoom · {p.zoom ?? 100}%<input aria-label={`${label} crop zoom`} type="range" min="100" max="200" step="5" value={p.zoom ?? 100} onChange={e => apply({ ...p, zoom: Number(e.target.value) })} /></label></>}<button type="button" onClick={() => { const reset = { ...p, x: 50, y: 50 }; delete reset.size; delete reset.zoom; apply(reset); }}>Reset {label.toLowerCase()} size{!logo && ', crop & focus'}</button></>}{p && logo && <p className={s.hint}>Logos are shown in full without cropping. A focal point would not change the image.</p>}{p && <>{field(`${label} alternative text`, p.alt, v => apply({ ...p, alt: v }))}{!logo && label === 'Join background' && <><label className={s.range}>Text overlay <input type="range" min="0" max="0.85" step="0.05" value={p.overlay} onChange={e => apply({ ...p, overlay: Number(e.target.value) })} /></label></>}</>}</div>; }
  function registrationError(label: string, url: string) { try { if (!label.trim() || !url) return 'Enter a button label and a public HTTP or HTTPS destination.'; safeLink(url, true, true); return ''; } catch { return 'Enter a valid public HTTP or HTTPS URL without credentials or spaces.'; } }
  function buttonEditor(name: string, button: SectionButton | undefined, update: (value?: SectionButton) => void) {
    if (!button) return <button type="button" onClick={() => update({label:'',url:''})}>Add button to {name}</button>;
    return <fieldset className={s.card}><legend>{name} button</legend>
      {field('Button text', button.label, label => update({...button,label}))}
      {field('Button destination', button.url, url => update({...button,url}), false, 'Enter a website address, such as example.com.')}
      <button type="button" onClick={() => update()}>Remove button</button></fieldset>;
  }
  function formChoice(form: EntityContext['forms'][number], openOnly = false) {
    const selected = !!content?.registrations.some(link => link.formId === form.id);
    return <label key={form.id} className={s.check}><input type="checkbox" checked={selected}
      disabled={!selected && ((openOnly && !form.active) || (content?.registrations.length || 0) >= 12)}
      onChange={event => {
        const checked = event.target.checked;
        change(draft => {
          draft.registrations = draft.registrations.filter(link => link.formId !== form.id);
          if (checked) {
            draft.registrations.push({id:uid(), formId:form.id, label:form.label.slice(0,100), url:form.url});
            draft.sections.find(section => section.id === 'registration')!.visible = true;
          }
        });
      }} />{form.label}{!form.active && ' · Closed'}</label>;
  }
  const teamPage = !!state && ['team','program','school'].includes(state.context.ref.kind);
  const hostedForm = (form: EntityContext['forms'][number]) => teamPage && /^\/register\/(league|tournament)\//.test(form.url);
  const hostedChoices = (state?.context.forms || []).filter(form => hostedForm(form) && (form.active || content?.registrations.some(link => link.formId === form.id)));
  const otherForms = (state?.context.forms || []).filter(form => !hostedForm(form));
  const fragments = sectionFragments(content?.extra || []);
  const storedDestination = (target: string) => Array.from(fragments).find(([, fragment]) => fragment === target)?.[0] ?? target;
  function linkFields(kind: 'links' | 'resources' | 'registrations') { return <>{content![kind].map((l, i) => <div className={s.card} key={l.id}>{field(kind === 'registrations' ? 'Registration button label' : 'Button label', l.label, v => change(c => { c[kind][i].label = v; }))}{!l.formId && field(kind === 'registrations' ? 'Registration website' : 'Website address', l.url, v => change(c => { c[kind][i].url = v; }))}{kind === 'registrations' && !l.formId && registrationError(l.label, l.url) && <p role="alert">{registrationError(l.label, l.url)}</p>}{l.formId && <p className={s.hint}>Existing form · {l.formId} · {state?.context.forms.find(f => f.id === l.formId)?.active ? 'Open' : state?.context.forms.some(f => f.id === l.formId) ? 'Closed' : 'Unavailable · remove this link before saving'}</p>}<button onClick={() => change(c => { c[kind].splice(i, 1); })}><Trash2 size={14} /> Remove link</button></div>)}<button disabled={content![kind].length >= 12} onClick={() => change(c => { c[kind].push({ id: uid(), label: '', url: '' }); })}>{kind === 'registrations' ? '+ Add custom registration button' : '+ Add link'}</button></>; }
  const outline=content ? pageSections(content) : [];
  const keyForPanel = Object.keys(sectionTools).find(key=>sectionTools[key]===panel) || (panel.startsWith('extra:') ? panel : '');
  const editingSection=outline.find(item=>item.key===keyForPanel);
  const openPanel=(name:string)=>{
    setPanel(name);
    controlsRef.current?.scrollTo({top:0});
    const key = Object.keys(sectionTools).find(k=>sectionTools[k]===name);
    const target = key ? '#section-'+key : name.startsWith('extra:') ? fragments.get('#extra-'+name.slice(6)) : ['Brand & hero','Header & menu','Design'].includes(name) ? '#page-top' : '';
    setPreviewAnchor(target ? {id:target.slice(1)} : null);
  };
  function findLinkIssue() {
    if (!content) return;
    if (/YouTube or Vimeo/.test(error) && content.videoUrl && !pageVideoEmbed(content.videoUrl))
      return {pane:'Video',field:'YouTube or Vimeo video URL',index:0};
    const candidates: {pane:string; field:string; value:string; index:number; forms:boolean; anchor:boolean}[]=[];
    function add(pane:string, field:string, value:string, index=0, forms=false, anchor=false) {
      candidates.push({pane,field,value,index,forms,anchor});
    }
    if(content.headerButton) add('Header & menu','Header button destination',content.headerButton.target,0,false,true);
    if(content.heroButton) add('Brand & hero','Hero button destination',content.heroButton.target,0,false,true);
    content.menu?.forEach((l,i)=>add('Header & menu','Menu destination',l.target,i,false,true));
    for(const kind of ['links','resources','registrations'] as const) content[kind].filter(l=>!l.formId).forEach((l,i)=>add(kind==='registrations'?'Registration':sectionTools[kind],kind==='registrations'?'Registration website':'Website address',l.url,i,kind==='registrations'));
    content.sponsors.forEach((sp,i)=>add('Sponsors','Sponsor website (optional)',sp.url,i));
    for(const section of content.sections) if(section.button) add(sectionTools[section.id],'Button destination',section.button.url);
    for(const section of content.extra) if(section.button) add('extra:'+section.id,'Button destination',section.button.url);
    if(content.calendarButton) add('Calendar','Button destination',content.calendarButton.url);
    return candidates.find(c=>{
      if(c.anchor && c.value.startsWith('#')) return !['#page-top','#page-footer','#section-calendar','#section-video',...content.sections.map(s=>'#section-'+s.id),...content.extra.map(s=>'#extra-'+s.id)].includes(c.value);
      if (!c.value) return c.anchor || c.field==='Button destination' || c.forms && content.registrations.filter(l=>!l.formId)[c.index]?.id!=='squad-sample-registration-v1';
      try { safeLink(c.value,c.forms,true); return false; } catch { return true; }
    });
  }
  const issue=error && /link|address|destination|target|existing page section|video URL/i.test(error) ? findLinkIssue() : undefined;
  function fixLink() {
    if(!issue) return;
    setMobileArea('edit'); openPanel(issue.pane);
    requestAnimationFrame(()=>{
      const field=controlsRef.current?.querySelectorAll<HTMLInputElement>('input[aria-label="'+issue.field+'"]')[issue.index];
      if(!field) return;
      let details=field.closest('details');
      while(details){details.open=true;details=details.parentElement?.closest('details') ?? null;}
      field.scrollIntoView({block:'center'}); field.focus({preventScroll:true}); field.select();
    });
  }
  function addSection() {
    const id=uid();
    change(c=>{c.extra.push({id,heading:'New section',text:'',visible:true});});
    openPanel('extra:'+id);
  }
  if (reviewingStart) return <div className={s.startingReview}>
    <header className={s.reviewToolbar}><div><strong>New starting design · review only</strong><p>Your saved page and unsaved editor are unchanged. This view cannot save or publish.</p></div>
      {ready && content && <div className={s.reviewTemplates} aria-label="Starting design templates">{(['simple', 'modern', 'bold'] as const).map((template, index) => <button type="button" key={template} aria-pressed={content.template === template} onClick={() => setContent(current => current ? { ...current, template } : current)}>{['Simple', 'Modern', 'Sports / Bold'][index]}</button>)}</div>}
    </header>
    {loading && <p role="status" className={s.reviewMessage}>Loading the selected squad’s new starting design…</p>}
    {error && <p role="alert" className={s.reviewMessage}>{error}</p>}
    {!loading && ready && state && content && <PageView content={content} images={p => imageUrls[p.id] || ''} context={{ ...state.context, identity: state.startingDesign.identity }} preview />}
  </div>;
  const editor = <><div data-phone-workspace={phoneWorkspace || undefined} className={`${s.editor} ${fitParent ? s.fitParent : ''}`} data-compact={compactWorkspace} inert={onlyPreview && ready || undefined} aria-hidden={onlyPreview && ready || undefined}>
    {fictional && <div className={s.localBanner}><span>LOCAL REVIEW · Fictional data only</span><label>Preview as <select aria-label="Fictional role" value={actor} disabled={busy} onChange={e => { if (mayDiscard()) setActor(e.target.value); }}>{previewActors.map(a => <option key={a.uid} value={a.uid}>{a.name}</option>)}</select></label></div>}
    <header className={s.topbar}>{phoneWorkspace && <a className={s.exitEditor} href="/dashboard" aria-label="Back to dashboard"><span aria-hidden="true">←</span> Back</a>}<div className={s.wordmark}><BrandLogo variant="light-background" className={s.brand} /><div><h1>Squad Pages</h1><p>Public page editor</p></div></div><div className={s.topActions}><span className={s.saveState}>{dirty ? 'Unsaved changes' : state?.record ? 'All changes saved' : 'Private draft'}</span><button aria-label="Full-page preview" className={s.previewButton} disabled={!ready || !content} onClick={event => { previewReturn.current = event.currentTarget; setOnlyPreview(true); }}><Eye size={16} /> {phoneWorkspace ? "Expand" : "Full-page preview"}</button><button aria-label="Save draft" className={s.primary} disabled={!ready || !content || busy || (!dirty && !!state?.record)} onClick={() => void action('save')}>{busy ? <Loader2 size={16} className={s.spin} /> : <Save size={16} />} {phoneWorkspace ? "Save" : "Save draft"}</button>{ready && state?.context.covered && <button type="button" className={s.primary} onClick={reviewPublication}><Globe2 size={16}/> Publish</button>}</div></header>
    {recoveryWarning && <div className={s.notice} role="alert">{recoveryWarning}</div>}
    {!fictional && ready && !recoveryHidden && localCopies.length > 0 && <div className={s.recoveryBar}>
      <button type="button" onClick={() => { setMobileArea('edit'); setPanel('Page settings'); requestAnimationFrame(() => document.getElementById(controlsId + '-recovery')?.focus()); }}>Review local edits ({localCopies.length})</button>
      <button type="button" onClick={() => { if (!state) return; setRecoveryHidden(true); try { localStorage.setItem(recoveryPreference(identity, state.context.key), '1'); } catch { setRecoveryWarning('This browser could only hide the notice for this visit.'); } }}>Hide</button>
    </div>}
    <div className={s.contextbar}>{phoneWorkspace && ready && <span className={s.phoneSaveState}>{dirty ? "Unsaved edits" : state?.record ? "Draft saved" : "New draft"}</span>}{lockedEntity ? <strong>Editing {state?.context.name || "landing page"}</strong> : <label>Editing <select aria-label="Entity" value={selected} disabled={busy || !options.length} onChange={e => { if (mayDiscard()) { ++selectionRevision.current; pendingHubSwitch.current = false; pendingTeamSwitch.current = null; selection.current = { identity, query: queryKey, key: e.target.value, origin: 'manual' }; setSelected(e.target.value); } }}>{!selected && <option value="" disabled>Choose an authorized entity</option>}{options.map(o => <option key={o.key} value={o.key}>{o.name} · {o.kind}</option>)}</select></label>}<span className={`${s.pill} ${ready && state?.context.covered ? s.covered : ''}`}>{!ready ? 'Checking access…' : state?.context.covered ? 'Publishing enabled' : 'Private preview · upgrade to publish'}</span><span className={s.pill}>{ready && state?.record?.status || 'draft'}</span></div>
    {(error || notice) && <div className={error ? s.error : s.notice} role={error ? 'alert' : 'status'}>{issue ? `Check ${issue.field.toLowerCase()} in ${issue.pane.startsWith("extra:") ? "your custom section" : issue.pane}.` : error || <><Check size={16} />{notice}</>}{issue ? <button type="button" onClick={fixLink}>Fix link</button> : error && <button onClick={() => { if (mayDiscard()) { if (!entity) setInventoryRetry(value => value + 1); else void load(); } }}>{entity ? 'Reload saved draft' : 'Retry loading pages'}</button>}</div>}
    {loading && <div className={s.empty}><Loader2 className={s.spin} /><p>Loading your page…</p></div>}
    {!loading && ready && content && state && <div className={s.mobileWorkspaceTabs} role="group" aria-label="Editor workspace"><button type="button" aria-pressed={mobileArea === 'edit'} aria-expanded={mobileArea === 'edit'} aria-controls={controlsId} onClick={() => showWorkspace('edit')}>Edit page</button><button type="button" ref={previewToggle} aria-pressed={mobileArea === 'preview'} onClick={() => showWorkspace('preview')}>Preview page</button></div>}
    {!loading && ready && content && state && <div ref={workspaceRef} data-mobile-area={mobileArea} data-compact={compactWorkspace} className={`${s.workspace} `}>
      {<aside id={controlsId} ref={controlsRef} className={s.controls} aria-label="Page editing drawer" inert={compactWorkspace && mobileArea === 'preview' || undefined} aria-hidden={compactWorkspace && mobileArea === 'preview' || undefined} onFocusCapture={event => { if (!(event.target as HTMLElement).closest('[data-drawer-close]')) lastControlFocus.current = event.target as HTMLElement; }} onKeyDown={event => { if (compactWorkspace && event.key === 'Escape') { event.preventDefault(); showWorkspace('preview'); } }}><div className={s.drawerHeader}><strong>Edit your page</strong><button type="button" data-drawer-close onClick={() => showWorkspace('preview')}>Close editor · Preview</button></div>    <label className={s.panelPicker}>Edit your page<select aria-label="Editor section" value={panel} onChange={e => openPanel(e.target.value)}>{Object.entries(toolGroups).map(([group, tools]) => <optgroup key={group} label={group}>{tools.map(tool => <option key={tool} value={tool}>{toolNames[tool] || tool}</option>)}</optgroup>)}{content.extra.length > 0 && <optgroup label="Custom sections">{content.extra.map(e=><option key={e.id} value={'extra:'+e.id}>{e.heading || 'Custom section'}</option>)}</optgroup>}</select></label><fieldset className={s.panel} disabled={busy}><div className={s.panelHeading}><h2>{editingSection?.label || toolNames[panel] || panel}</h2></div>
        {panel !== 'Sections' && <button type="button" onClick={()=>openPanel('Sections')}>← Page sections</button>}
        {editingSection && <label className={s.check}><input type="checkbox" checked={editingSection.visible} onChange={e=>change(c=>showSection(c,keyForPanel,e.target.checked))}/>Show this section on the page</label>}
        {keyForPanel && !keyForPanel.startsWith('extra:') && <details key={keyForPanel}><summary>Section options</summary>
          <PageTextEditor label="Section description" value={content.sectionNotes?.[keyForPanel] || ''} onChange={value=>change(c=>{c.sectionNotes={...c.sectionNotes,[keyForPanel]:value};})}/>
          {content.sections.filter(item=>item.id===keyForPanel).map(item=><div key={item.id}>{field('Section title',item.heading,value=>change(c=>{c.sections.find(s=>s.id===item.id)!.heading=value;}))}
          {buttonEditor(item.heading,item.button,value=>change(c=>{const target=c.sections.find(s=>s.id===item.id)!;if(value)target.button=value;else delete target.button;}))}</div>)}
          {keyForPanel==='calendar' && buttonEditor('Calendar',content.calendarButton,value=>change(c=>{if(value)c.calendarButton=value;else delete c.calendarButton;}))}
        </details>}
        {panel === 'Design' && <><p className={s.hint}>Choose a layout. Your text and photos carry across all three styles.</p><div className={s.templateList}>{(['simple', 'modern', 'bold'] as const).map((t, i) => <button className={`${s.template} ${s[t]} ${content.template === t ? s.chosen : ''}`} aria-pressed={content.template === t} onClick={() => change(c => { c.template = t; })} key={t}><div className={s.templateArt}><span /><i /><b /><em /></div><div><strong>{['Simple', 'Modern', 'Sports / Bold'][i]}</strong><small>{['Clean lines. Clear story.', 'More space. More feeling.', 'Big energy. Team spirit.'][i]}</small></div>{content.template === t && <Check size={17} />}</button>)}</div>{fictional && <button className={s.example} onClick={() => { if (mayDiscard()) { const next = fictionalContent(state.context.name); next.template = content.template; next.slug = state.record?.slug || state.context.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'); const p = (id: string, alt: string): Photo => ({ id, alt, caption: '', x: 50, y: 50, overlay: .55 }); next.hero = p('demo-photo-hero', 'Fictional preview · basketball court'); next.aboutImage = p('demo-photo-team', 'Fictional preview · athletes on a running track'); next.joinImage = p('demo-photo-hero', 'Fictional preview · basketball court'); next.gallery = [p('demo-photo-team', 'Athletes on a running track'), p('demo-photo-hero', 'Court atmosphere')]; next.links = [{ id: 'example-resource', label: 'Explore our community', url: 'https://thesquad.pro' }]; next.registrations = state.context.forms.map(f => ({ id: f.id, formId: f.id, label: f.label, url: f.url })); if (!next.registrations.length) next.registrations = [{ id: 'fictional-registration', label: 'Join the team', url: 'https://example.com/register' }]; setContent(next); } }}>Load fictional example</button>}<label className={s.field}>Page background colour<input type="color" aria-label="Page background colour" value={content.background || (content.template === 'bold' ? content.primary : '#ffffff')} onChange={e => change(c => { c.background = e.target.value; })} /><small>{content.background ? 'Custom page canvas colour.' : 'Using your template background. Pick a colour to override it.'}</small></label>{content.background && <button onClick={() => change(c => { delete c.background; })}>Use template background</button>}<div className={s.tip}>Your page stays private until you explicitly publish a saved revision.</div></>}
        {panel === 'Brand & hero' && <><label className={s.check}><input type="checkbox" checked={content.heroVisible!==false} onChange={e=>change(c=>{c.heroVisible=e.target.checked;})}/>Show hero on the page</label><details><summary>Team name, colours and logo</summary>{field('Display name', content.name, v => change(c => { c.name = v; }))}<div className={s.colorRow}>{(['primary', 'secondary'] as const).map(k => <label key={k}>{k === 'primary' ? 'Primary colour' : 'Accent colour'}<input type="color" value={content[k]} onChange={e => change(c => { c[k] = e.target.value; })} /><small style={{ background: content[k], color: textOn(content[k]), padding: '4px 8px' }}>Accessible text</small></label>)}</div>{imageControl('Logo', content.logo, p => change(c => { c.logo = p; }), true)}</details><details><summary>Hero image and gradient</summary>{imageControl('Hero image', content.hero, p => change(c => { c.hero = p; }))}{content.hero && <fieldset className={s.card}>
          <legend>Hero gradient</legend>
          <label className={s.field}>Gradient position
            <select value={content.heroGradient?.position || 'default'} onChange={e => {
              const value = e.target.value;
              change(c => {
                if (value === 'default') delete c.heroGradient;
                else c.heroGradient = {position: value as NonNullable<PageContent['heroGradient']>['position'], transparency: c.heroGradient?.transparency ?? 35};
              });
            }}>
              <option value="default">Template default</option>
              <option value="left">Darkest on the left</option><option value="right">Darkest on the right</option>
              <option value="top">Darkest at the top</option><option value="bottom">Darkest at the bottom</option>
              <option value="center">Darkest in the center</option>
            </select>
          </label>
          <label className={s.range}>Gradient transparency · {content.heroGradient ? content.heroGradient.transparency + '%' : 'Template default'}
            <input aria-label="Gradient transparency" type="range" min="0" max="100" step="1"
              value={content.heroGradient?.transparency ?? (content.template === 'simple' ? 100 : Math.round((1 - Math.max(.6, content.hero.overlay)) * 100))}
              onChange={e => { const transparency = Number(e.target.value); change(c => { c.heroGradient = {position: c.heroGradient?.position ?? 'left', transparency}; }); }} />
          </label>
          <p className={s.hint}>At 100% transparency, the photo shows through completely.</p>
        </fieldset>}</details>{field('Headline', content.headline, v => change(c => { c.headline = v; }), true)}{field('Introduction', content.intro, v => change(c => { c.intro = v; }), true)}<label className={s.field}>Hero buttons<select value={content.heroButton ? content.heroButton.visible ? 'custom' : 'off' : 'auto'} onChange={e=>{const mode=e.target.value;change(c=>{if(mode==='auto')delete c.heroButton;else c.heroButton={label:c.heroButton?.label || 'Learn more',target:c.heroButton?.target || '#page-footer',visible:mode==='custom'};});}}>
          <option value="auto">Use automatic buttons</option><option value="custom">Use a custom button</option><option value="off">Hide hero buttons</option></select></label>
          {content.heroButton && <>{field('Hero button label',content.heroButton.label,value=>change(c=>{c.heroButton!.label=value;}))}{field('Hero button destination',content.heroButton.target,value=>change(c=>{c.heroButton!.target=storedDestination(value);}),false,'Enter a website address or a section anchor.')}</>}</>}
        {panel === 'Header & menu' && <><p className={s.hint}>Menu checkboxes control navigation links. Use Page sections to show or hide the content itself.</p><h3>Header button</h3><p className={s.hint}>The highlighted button beside your menu. By default it uses your first open registration. Custom destinations can use a page section or public website address.</p><label className={s.check}><input type="checkbox" checked={content.headerButton?.visible !== false} onChange={e => change(c => { c.headerButton = { label: c.headerButton?.label || 'Join us', target: c.headerButton?.target || '#section-registration', visible: e.target.checked }; })} />Show header button</label>{field('Header button label', content.headerButton?.label ?? content.registrations.find(item => item.label && item.url)?.label ?? 'Join us', value => change(c => { c.headerButton = { label: value, target: c.headerButton?.target || '#section-registration', visible: c.headerButton?.visible !== false }; }))}{field('Header button destination', fragments.get(content.headerButton?.target || '') ?? content.headerButton?.target ?? '#section-registration', value => change(c => { c.headerButton = { label: c.headerButton?.label || content.registrations.find(item => item.label && item.url)?.label || 'Join us', target: storedDestination(value), visible: c.headerButton?.visible !== false }; }), false, content.headerButton ? 'Use a valid page section such as #section-registration, or a public website address.' : 'Automatic: opens your first open registration. Editing either field creates a custom button.')}<button onClick={() => change(c => { delete c.headerButton; })}>Use automatic registration button</button><h3>Menu links</h3><p className={s.hint}>Choose the links shown in your page header. Section links stay on this page; external destinations open separately. Your page name and logo come from Brand & hero.</p>{(menuEntries(content)).map((item, i) => <div className={s.card} key={item.id}><label className={s.check}><input type="checkbox" checked={item.visible} onChange={e => change(c => { const entries = menuEntries(c); entries[i].visible = e.target.checked; if(e.target.checked && entries[i].target==='#section-directory') showSection(c,'directory',true); c.menu = entries; })} />Show menu link</label>{field('Menu label', item.label, value => change(c => {
            const entries = menuEntries(c), entry = entries[i];
            const section = c.extra.find(e => '#extra-' + e.id === entry.target && e.heading === entry.label);
            if (section && entry.automatic) section.heading = value;
            entry.label = value;
            if (entry.automatic && !section) entry.target = menuDestination(c, value);
            if(entry.target==='#section-directory') showSection(c,'directory',true);
            c.menu = entries;
          }), false, '', false, () => {
            if (!item.automatic || item.target || !item.label.trim() || content.extra.length >= 4) return;
            change(c => {
              const entries = menuEntries(c), entry = entries.find(e => e.id === item.id);
              if (!entry || entry.target || !entry.automatic || c.extra.length >= 4) return;
              const id = uid();
              c.extra.push({id, heading:entry.label.trim(), text:'', visible:true});
              entry.target = '#extra-' + id;
              c.menu = entries;
            });
          })}{field('Menu destination', fragments.get(item.target) ?? item.target, value => change(c => { const entries = menuEntries(c); entries[i].automatic = false; entries[i].target = storedDestination(value); if(entries[i].target==='#section-directory') showSection(c,'directory',true); c.menu = entries; }), false, item.automatic ? 'Matched to the menu name. Enter a destination to override it.' : 'Use a section anchor or public website address.')}{item.automatic && !item.target && item.label.trim() && <p className={s.hint}>{content.extra.length >= 4 ? 'Choose an existing section or enter a public website address. All four custom sections are in use.' : 'Finishing this name creates a matching page section.'}</p>}<div className={s.menuActions}><button aria-label={`Move menu link ${i + 1} up`} disabled={i === 0} onClick={() => change(c => { const entries = menuEntries(c); [entries[i - 1], entries[i]] = [entries[i], entries[i - 1]]; c.menu = entries; })}><ArrowUp size={14} />Move up</button><button aria-label={`Move menu link ${i + 1} down`} disabled={i === menuEntries(content).length - 1} onClick={() => change(c => { const entries = menuEntries(c); [entries[i + 1], entries[i]] = [entries[i], entries[i + 1]]; c.menu = entries; })}><ArrowDown size={14} />Move down</button><button onClick={() => change(c => { const entries = menuEntries(c); entries.splice(i, 1); c.menu = entries; })}>Remove menu link</button></div></div>)}<button disabled={(content.menu?.length ?? menuEntries(content).length) >= 12} onClick={() => change(c => { const entries = menuEntries(c); entries.push({ id: uid(), label: '', target: '', automatic:true, visible: true }); c.menu = entries; })}>+ Add menu link</button><button onClick={() => change(c => { delete c.menu; })}>Use automatic section menu</button></>}
        {panel === 'About' && <>{content.template === 'simple' && <label className={s.check}><input type="checkbox" checked={content.simpleAboutImage !== false} onChange={e => change(c => { c.simpleAboutImage = e.target.checked; })} />Show About image in Simple</label>}{field('About heading', content.aboutHeading, v => change(c => { c.aboutHeading = v; }))}{field('About text', content.about, v => change(c => { c.about = v; }), true, '')}{imageControl('About image', content.aboutImage, p => change(c => { c.aboutImage = p; }))}</>}
        {panel === 'Details' && <>{(['ages', 'location', 'season'] as const).map(key => <div key={key}>{field(`${key === 'ages' ? 'Age group' : key === 'location' ? 'Location' : 'Season'} description`, content.detailNotes?.[key] || '', value => change(c => { c.detailNotes = { ages: '', location: '', season: '', ...c.detailNotes, [key]: value }; }), true)}</div>)}{Object.entries(content.details).map(([key, value]) => <div key={key}>{field(key[0].toUpperCase() + key.slice(1), value, v => change(c => { c.details[key as keyof PageContent['details']] = v; }))}</div>)}<p className={s.hint}>Only filled details appear. Tournament dates should always include an explicit timezone.</p></>}
        {panel === 'Video' && field('YouTube or Vimeo video URL', content.videoUrl || '', value => change(c => { c.videoUrl = value; }), false, 'Clear the URL to remove the video.')}
        {panel === 'Calendar' && <><h3>Show upcoming team events</h3><p className={s.hint}>Choose which event types to publish from the team schedule. Visitors see event names, dates and start times for the next 90 days. Clear every type to hide the calendar.</p>{CALENDAR_TYPES.map(type => <label key={type} className={s.check}><input type="checkbox" checked={content.calendarTypes?.includes(type) || false} onChange={e => change(c => { const selected = (c.calendarTypes || []).filter(t => t !== type); c.calendarTypes = e.target.checked ? [...selected,type] : selected; })}/>{{game:'Games',practice:'Practices',tournament:'Tournaments',meeting:'Meetings',other:'Other events'}[type]}</label>)}</>}
        {panel === 'Registration' && <>{['team','program','school'].includes(state.context.ref.kind) && <><h3>Team membership</h3><label className={s.check}><input type="checkbox" checked={!!content.teamRegistration} disabled={!state.context.joinUrl && !content.teamRegistration} onChange={e => change(c => { c.teamRegistration=e.target.checked; if (e.target.checked) c.sections.find(s => s.id === 'registration')!.visible=true; })}/>Show “Join the team” button</label><p className={s.hint}>{state.context.joinUrl ? 'Visitors can use your team invitation to open the Squad registration form.' : 'Team registration requires an active team invitation code and public registration access.'}</p></>}{teamPage && <><h3>Hosted competitions</h3><p className={s.hint}>Select an open registration form to add its button to your team page.</p>
          {hostedChoices.length ? ['league','tournament'].map(kind => {
            const forms = hostedChoices.filter(form => form.url.startsWith('/register/' + kind + '/'));
            return forms.length > 0 && <fieldset className={s.card} key={kind}><legend>{kind === 'league' ? 'Leagues' : 'Tournaments'}</legend>{forms.map(form => formChoice(form,true))}</fieldset>;
          }) : <p>No open league or tournament forms for this team.</p>}
          <button type="button" disabled={busy || !ready} onClick={() => void refreshForms()}>Refresh hosted competitions</button></>}{field('Join heading', content.joinHeading, v => change(c => { c.joinHeading = v; }))}{field('Join description', content.joinText, v => change(c => { c.joinText = v; }), true)}{imageControl('Join background', content.joinImage, p => change(c => { c.joinImage = p; }))}<h3>{teamPage ? 'Other registration forms' : 'Connect existing forms'}</h3><p className={s.hint}>Synced from this entity’s published forms. Form fields, availability and submissions stay in the existing registration workflow. Your button label stays yours.</p><button type="button" disabled={busy || !ready} onClick={() => void refreshForms()}>Refresh forms</button>{otherForms.length ? otherForms.map(form => formChoice(form)) : <p className={s.hint}>No other published forms are available.</p>}{linkFields('registrations')}<div className={s.tip}>Registration opens through the existing dedicated page. Payments, waivers and guardian checks stay in that workflow.</div></>}
        {panel === 'Gallery' && <><label className={s.field}>Gallery layout<select aria-label="Gallery layout" value={content.galleryLayout || ''} onChange={e => change(c => { if (e.target.value) c.galleryLayout = e.target.value as PageContent['galleryLayout']; else delete c.galleryLayout; })}><option value="">Template default</option><option value="slider">Horizontal slider</option><option value="stacked">Stacked photos</option>{content.galleryLayout === "row" && <option value="row">Clean rows</option>}{content.galleryLayout === "mosaic" && <option value="mosaic">Editorial mosaic</option>}<option value="staggered">Staggered columns</option></select></label><label className={s.check}><input type="checkbox" checked={content.galleryLightbox !== false} onChange={e => change(c => { c.galleryLightbox = e.target.checked; })} />Allow visitors to expand gallery images</label><p className={s.hint}>Publish only images you have permission to share, particularly images of minors. Up to 12 images.</p>{content.gallery.map((p, i) => <details key={`${p.id}-${i}`}><summary>Photo {i+1}{p.alt ? ' · '+p.alt : ''}</summary>{imageControl(`Gallery image ${i + 1}`, p, next => change(c => { if (next) c.gallery[i] = next; else c.gallery.splice(i, 1); }))}{field(`Caption ${i + 1}`, p.caption, v => change(c => { c.gallery[i].caption = v; }))}</details>)}{content.gallery.length < 12 && imageControl('New gallery image', null, p => { if (p) change(c => { c.gallery.push(p); }); })}</>}
        {panel === 'Links & resources' && linkFields('links')}
        {panel === 'Directory' && <p className={s.hint}>Directory lists published team sites in your school, club or league. You can also add a directory website using the section button above.</p>}
        {panel === 'Resources' && <><p className={s.hint}>Share useful public links here, such as a schedule, standings, brackets or team handbook.</p>{(state.context.resources || []).map(r=><button key={r.id} disabled={content.resources.some(l=>l.id===r.id)} onClick={()=>change(c=>{c.resources.push(r);})}>Add {r.label}</button>)}{linkFields('resources')}</>}
        {panel.startsWith('extra:') && content.extra.map((e,i)=>panel==='extra:'+e.id && <div key={e.id}>
          {field('Section heading',e.heading,v=>change(c=>{c.extra[i].heading=v;}))}
          {field('Section text',e.text,v=>change(c=>{c.extra[i].text=v;}),true)}
          {buttonEditor(e.heading,e.button,value=>change(c=>{if(value)c.extra[i].button=value;else delete c.extra[i].button;}))}
          <button onClick={()=>{change(c=>{const target='#extra-'+e.id;c.extra.splice(i,1);if(c.sectionOrder)c.sectionOrder=c.sectionOrder.filter(k=>k!==panel);if(c.menu)c.menu=c.menu.filter(l=>l.target!==target);if(c.headerButton?.target===target)delete c.headerButton;if(c.heroButton?.target===target)delete c.heroButton;});openPanel('Sections');}}>Remove custom section</button></div>)}
        {panel === 'Contact' && <>{Object.entries(content.contact).map(([k, v]) => <div key={k}>{field(k === 'email' ? 'Public email' : k === 'phone' ? 'Public phone' : k === 'heading' ? 'Contact heading' : 'Contact text', v, value => change(c => { c.contact[k as keyof PageContent['contact']] = value; }), k === 'text')}</div>)}<div className={s.tip}>Only enter contact details you want everyone to see. Your account email is never filled automatically.</div></>}
        {panel === 'Sponsors' && <>{content.sponsors.map((sp, i) => <details className={s.card} key={i}><summary>{sp.name || 'Sponsor '+(i+1)}</summary>{field('Sponsor name', sp.name, v => change(c => { c.sponsors[i].name = v; }))}{imageControl(`Sponsor logo ${i + 1}`, sp.image, p => change(c => { c.sponsors[i].image = p; }), true)}{field('Sponsor website (optional)', sp.url, v => change(c => { c.sponsors[i].url = v; }))}<button onClick={() => change(c => { c.sponsors.splice(i, 1); })}>Remove sponsor</button></details>)}<button disabled={content.sponsors.length >= 12} onClick={() => change(c => { c.sponsors.push({ name: '', image: null, url: '' }); })}>+ Add sponsor</button></>}
        {panel === 'Sections' && <><p className={s.hint}>Choose a section to edit it. Check the sections visitors should see. Empty sections appear once they have content.</p>
          <div className={s.outlineRow}><input type="checkbox" aria-label="Show hero" checked={content.heroVisible!==false} onChange={e=>change(c=>{c.heroVisible=e.target.checked;})}/><button className={s.openSection} onClick={()=>openPanel('Brand & hero')}>Hero image and headline</button></div>
          {outline.map((item,i)=><div className={s.outlineRow} key={item.key}>
            <input type="checkbox" aria-label={'Show '+item.label} checked={item.visible} onChange={e=>change(c=>showSection(c,item.key,e.target.checked))}/>
            <button className={s.openSection} onClick={()=>openPanel(sectionTools[item.key] || item.key)}>{item.label}</button>
            {[-1,1].map(step=><button type="button" key={step} aria-label={'Move '+item.label+(step<0?' up':' down')} disabled={i+step<0||i+step>=outline.length} onClick={()=>change(c=>{const keys=pageSections(c).map(s=>s.key);[keys[i],keys[i+step]]=[keys[i+step],keys[i]];c.sectionOrder=keys;})}>{step<0?<ArrowUp size={16}/>:<ArrowDown size={16}/>}</button>)}
          </div>)}<button type="button" disabled={content.extra.length>=4} onClick={addSection}>Add custom section</button></>}
        {panel === 'Page settings' && <>{localCopies.length > 0 && <section id={controlsId + '-recovery'} tabIndex={-1} className={s.recoveryList}><h3>Local recovery</h3><p>This browser keeps unencrypted copies for this account and page for seven days. Save your draft to use it on another device.</p>{localCopies.map(copy => <div key={copy.writer}><span>Local copy · {new Date(copy.updatedAt).toLocaleString()} · {copy.baseVersion === (state?.record?.version || 0) ? 'same saved version' : 'saved page has changed'}</span> <button type="button" disabled={busy || dirty} onClick={() => recoverLocal(copy)}>Recover local edits</button></div>)}</section>}{content.exampleDetails !== undefined && <label className={s.check}><input type="checkbox" checked={!content.exampleDetails} onChange={e => change(c => { c.exampleDetails = !e.target.checked; })} />I have reviewed and replaced the example team details</label>}{addressControl()}{field('Search title', content.title, v => change(c => { c.title = v; }))}{field('Search description', content.description, v => change(c => { c.description = v; }), true)}<h3>Unused uploads</h3><p className={s.hint}>Review your uploads that are absent from saved, live and previous revisions.</p><button onClick={() => void refreshUnusedUploads()}>Find my unused uploads</button>{unusedUploads.map(item => <div className={s.unusedUpload} key={item.id}>{imageUrls[item.id] && <img src={imageUrls[item.id]} alt="Unused upload preview" />}<small>{new Date(item.createdAt).toLocaleDateString()} · {Math.ceil(item.size / 1024)} KB</small><button aria-label={`Delete unused upload ${item.id}`} onClick={() => void removeUnusedUpload(item.id)}>Delete unused image</button></div>)}<h3>Footer branding</h3><label className={s.check}><input type="checkbox" checked={content.squadBrand} onChange={e => change(c => { c.squadBrand = e.target.checked; })} />Show The Squad branding</label><label className={s.check}><input type="checkbox" checked={content.gamedayBrand} onChange={e => change(c => { c.gamedayBrand = e.target.checked; })} />Show Gameday Sports branding</label><p className={s.hint}>Both choices are included. Your settings stay with this page across templates.</p>{state.context.canSetPolicy && <><h3>Organization publication policy</h3><label className={s.check}><input type="checkbox" checked={!state.approvalRequired} onChange={async e => { const n = epoch.current, direct = e.target.checked; setBusy(true); try { await request('/api/squad-pages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entity, action: 'policy', expectedVersion: state.record?.version || 0, direct }) }); if (n === epoch.current) setState({ ...state, approvalRequired: !direct }); } catch (error) { if (n === epoch.current) setError((error as Error).message); } finally { if (n === epoch.current) setBusy(false); } }} />Allow team administrators to publish directly</label><p className={s.hint}>Applies only to page publication. Default: exact saved revision needs owner/admin approval.</p></>}</>}
        {panel === 'Publishing' && <section ref={publicationRef} tabIndex={-1} className={s.publication} aria-label="Publication controls"><div><strong>{state.record?.status === 'published' ? 'Your page is live' : 'Private draft'}</strong><p>{!state.context.covered ? state.context.coverageReason : state.approvalRequired && !state.context.canApprove ? 'Owner/admin approval is required for each saved revision.' : 'Save, preview, then publish your exact revision.'}</p>{state.record?.status === 'published' && state.record.slug && <PublishedPageActions key={state.record.slug} slug={state.record.slug} />}{!state.record?.slug && addressControl()}</div><div className={s.publishActions}>{(!state.record || dirty) && <><p>Save this draft before publishing it.</p><button className={s.primary} disabled={busy} onClick={() => void action('save')}>Save this draft</button></>}{state.record && <>{!state.context.canApprove && <button disabled={busy || dirty} onClick={() => void action('submit')}>Request approval</button>}{state.context.canApprove && state.record.submittedRevision === state.record.draft.revision && <button disabled={busy || dirty} onClick={() => void action('approve')}>Approve revision {state.record.draft.revision}</button>}{state.record.status === 'published' && <button disabled={busy || dirty} onClick={() => void action('unpublish')}>Unpublish</button>}{state.record.previous && <button disabled={busy || dirty} onClick={() => void action('restore')}>Restore previous</button>}{state.context.covered && needsContentReview && <label className={s.check}><input type="checkbox" checked={reviewedRevision === reviewKey} onChange={e => setReviewedRevision(e.target.checked ? reviewKey : "")}/>I reviewed the sample details or editorial photos included in this revision.</label>}<button className={s.primary} disabled={busy || dirty || !content.slug || !state.context.covered || (needsContentReview && reviewedRevision !== reviewKey) || (!state.context.canApprove && state.approvalRequired && state.record.approval?.revision !== state.record.draft.revision)} onClick={() => void action('publish')}><Globe2 size={16} /> Publish revision {state.record.draft.revision}</button></>}</div></section>}
      </fieldset>{panel === "Design" && <>{ready && state && <div className={s.startingDesignEntry}><div><strong>See the updated starting design</strong><p>Compare a complete new design without replacing this draft.</p></div><a data-starting-design-review href={`${fictional ? '/squad-pages' : '/dashboard/public-page'}?entity=${encodeURIComponent(state.context.key)}&startingDesign=1`} target="_blank" rel="noopener noreferrer">Preview new starting design ↗</a></div>}
    {content && hasEditorialImages(content) && <div className={s.sampleNotice} role="note"><strong>Make it yours</strong><span>Built around your squad. Edit any text or image. Included sports photos are editorial.</span></div>}
    {content && hasSampleContent(content) && <div className={s.sampleNotice} role="note"><strong>{content.exampleDetails ? 'Editable example details' : 'Sample content'}</strong><span>{content.exampleDetails ? 'A complete starting page. Update example ages, location, season and contact to match your squad.' : 'Replace or remove placeholders before publishing.'}</span></div>}
</>}</aside>}
      <main className={s.previewPane} inert={compactWorkspace && mobileArea === 'edit' || undefined} aria-hidden={compactWorkspace && mobileArea === 'edit' || undefined}><div className={s.previewToolbar}><span><span className={s.liveDot} /> LIVE PREVIEW <small>Private · only you can see this draft</small></span><div>{(['desktop', 'tablet', 'mobile'] as const).map(device => <button key={device} aria-label={`${device[0].toUpperCase()}${device.slice(1)} preview`} aria-pressed={previewDevice === device} onClick={() => setPreviewDevice(device)}>{device === 'desktop' ? <Laptop size={17} /> : device === 'tablet' ? <Tablet size={17} /> : <Smartphone size={17} />}<span>{device[0].toUpperCase()}{device.slice(1)}</span></button>)}</div></div><div className={s.previewCanvas}><DraftPreview anchor={previewAnchor} hidden={compactWorkspace && mobileArea === "edit"} key={state.context.key} content={content} context={state.context} images={imageUrls} device={previewDevice} /></div></main>
    </div>}
  </div>{onlyPreview && ready && content && state && createPortal(<div ref={fullPreviewRef} role="dialog" aria-modal="true" tabIndex={-1} className={s.fullPagePreview} aria-label="Full-page draft preview">
    <header className={s.fullPreviewToolbar}><button type="button" autoFocus onClick={() => { setOnlyPreview(false); requestAnimationFrame(() => previewReturn.current?.focus({ preventScroll: true })); }}>← Back to editor</button><span>Private draft preview · {dirty ? 'includes unsaved changes' : 'current draft'} · nothing is saved or published</span></header>
    <PageView content={content} images={p => imageUrls[p.id] || ''} context={state.context} preview />
  </div>, document.body)}</>;
  return phoneWorkspace ? createPortal(editor, document.body) : editor;
}
