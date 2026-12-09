'use client';
/* eslint-disable @next/next/no-img-element -- Authenticated draft blobs and the width-limited page media loader require direct image URLs. */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useClockFormat } from '@/hooks/use-clock-format';
import { formatActivityTime } from '@/lib/format-activity-time';
import { pageSections } from '@/lib/squad-pages/section-layout';
import { PageText } from './page-text';
import { PageVideo } from './page-video';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowDown, ArrowUp, ArrowUpRight, Expand, Menu, X, ChevronLeft, ChevronRight, Users, MapPin, CalendarDays, Trophy } from 'lucide-react';
import { type PageContent, type Photo, type SectionButton, sectionFragments, pageVideoEmbed, textOn } from '@/lib/squad-pages/model';
import { sampleImageUrl, isSamplePlaceholder } from '@/lib/squad-pages/sample-content';
import styles from './pages.module.css';
import { starterImageUrl, editorialImageUrl, type PublicIdentity } from '@/lib/squad-pages/starter-content';
export type PublicContext = { entries?: import("@/lib/squad-pages/model").CalendarEntry[]; joinUrl?: string; identity?: PublicIdentity; forms: { id: string; label: string; url: string; active: boolean }[]; directory: { name: string; url: string }[] };
export function PageView({ content: c, images: suppliedImages, context, preview = false, previewDocument, localReview = false }: { content: PageContent; images: (p: Photo) => string; context: PublicContext; preview?: boolean; previewDocument?: Document; localReview?: boolean }) {
  const clockMode = useClockFormat();
  const gradient = c.heroGradient;
  const directions = {left:'to right', right:'to left', top:'to bottom', bottom:'to top'} as const;
  const shade = gradient && `rgba(0,0,0,${1-gradient.transparency/100})`;
  const gradientPaint = gradient?.position === 'center' ? `radial-gradient(ellipse at center, ${shade}, transparent 85%)`
    : gradient ? `linear-gradient(${directions[gradient.position]}, ${shade}, transparent 85%)` : undefined;
  const video = pageVideoEmbed(c.videoUrl);
  const rgb = (colour: string) => colour.slice(1).match(/../g)!.map(value => parseInt(value, 16));
  const luminance = (values: number[]) => values.map(value => { const channel = value / 255; return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4; }).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
  const headingBackground = c.template === 'simple' ? c.background || '#ffffff' : '#666666';
  const backgroundLight = luminance(rgb(headingBackground)), toward = textOn(headingBackground) === '#000000' ? 0 : 255, originalAccent = rgb(c.secondary);
  let headingAccent = c.secondary;
  // Large headline accents retain the closest brand shade meeting3:1 contrast.
  for (let step = 0; step <= 50; step++) {
    const candidate = originalAccent.map(value => Math.round(value + (toward - value) * step / 50)), light = luminance(candidate);
    if ((Math.max(light, backgroundLight) + .05) / (Math.min(light, backgroundLight) + .05) >= 3.1 || step === 50) { headingAccent = '#' + candidate.map(value => value.toString(16).padStart(2, '0')).join(''); break; }
  }
  const images = (p: Photo) => sampleImageUrl(p.id) || starterImageUrl(p.id, context.identity) || suppliedImages(p);
  const [activeLink, setActiveLink] = useState<{ url: string; label: string } | null>(null);
  const linkReturn = useRef<HTMLAnchorElement | null>(null);
  const linkDialog = useRef<HTMLDivElement | null>(null), galleryDialog = useRef<HTMLDivElement | null>(null);
  const [dialogNode, setDialogNode] = useState<HTMLDivElement | null>(null);
  const linkNode = useCallback((node: HTMLDivElement | null) => { linkDialog.current = node; if (node) setDialogNode(node); }, []);
  const galleryNode = useCallback((node: HTMLDivElement | null) => { galleryDialog.current = node; if (node) setDialogNode(node); }, []);
  const pageRef = useRef<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDetailsElement | null>(null);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<number | null>(null); const galleryReturn = useRef<HTMLButtonElement | null>(null);
  const galleryOpen = lightbox !== null, linkOpen = activeLink !== null;
  useEffect(() => { if (lightbox !== null && (c.galleryLightbox === false || !c.gallery[lightbox])) setLightbox(null); }, [c.galleryLightbox, c.gallery, lightbox]);
  // Radix portals render into the frame, but keyboard events belong to that frame's document.
  useEffect(() => {
    if (!linkOpen && !galleryOpen) return; const dialog = dialogNode; if (!dialog?.isConnected) return;
    const doc = dialog.ownerDocument;
    const controls = () => [...dialog.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(node => node.getClientRects().length > 0);
    const frame = window.requestAnimationFrame(() => (controls()[0] || dialog).focus());
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (linkOpen) setActiveLink(null); else setLightbox(null); return; }
      if (event.key !== 'Tab') return; event.preventDefault(); event.stopPropagation(); const targets = controls(); if (!targets.length) { dialog.focus(); return; }
      const current = targets.indexOf(doc.activeElement as HTMLElement), next = (current + (event.shiftKey ? -1 : 1) + targets.length) % targets.length; targets[next].focus();
    };
    doc.addEventListener('keydown', key, true); return () => { window.cancelAnimationFrame(frame); doc.removeEventListener('keydown', key, true); };
  }, [linkOpen, galleryOpen, previewDocument, dialogNode]);
  function restoreFocus(target: HTMLElement | null) { const view = target?.ownerDocument.defaultView; if (!target || !view) return; window.requestAnimationFrame(() => window.setTimeout(() => { if (target.isConnected) { const menu = target.closest('details'); const destination = menu && !menu.open ? menu.querySelector('summary') : target; destination?.focus({ preventScroll: true }); } }, 0)); }
  useEffect(() => {
    const page = pageRef.current;
    if (!page || previewDocument || typeof IntersectionObserver === 'undefined' || typeof Element.prototype.animate !== 'function') return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduce.matches) return;
    const animations = new Set<Animation>();
    const cancel = () => { animations.forEach(animation => animation.cancel()); animations.clear(); };
    let observer: IntersectionObserver | undefined;
    try {
      observer = new IntersectionObserver(entries => entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        observer?.unobserve(entry.target);
        if (reduce.matches) return;
        // Nothing is hidden before observation: unsupported/failed observers
        // and no-JS rendering retain the complete readable page.
        try { const animation = entry.target.animate([{ opacity: .7, transform: 'translateY(12px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 540, easing: 'cubic-bezier(.2,.7,.2,1)' });
        animations.add(animation); animation.onfinish = () => animations.delete(animation); } catch { /* Animation failure leaves the content fully visible. */ }
      }), { threshold: .12 });
      page.querySelectorAll('section > div, section > p, footer').forEach(element => observer?.observe(element));
    } catch { cancel(); observer?.disconnect(); }
    const changed = () => { if (reduce.matches) { cancel(); observer?.disconnect(); } };
    reduce.addEventListener('change', changed);
    return () => { cancel(); observer?.disconnect(); reduce.removeEventListener('change', changed); };
  }, [c.template, previewDocument]);
  const formActive = (id?: string) => !id || context.forms.some(f => f.id === id && f.active);
  const join = c.teamRegistration && context.joinUrl ? [{id:"team-registration", label:"Join the team", url:context.joinUrl, formId:undefined}] : [];
  const registrations = [...join, ...c.registrations.filter(l => l.label && l.url && (!l.formId || context.forms.some(f => f.id === l.formId && f.url === l.url)))], first = registrations.find(l => formActive(l.formId)), second = c.links.find(l => l.label && l.url);
  const sampleRegistrations = c.registrations.filter(isSamplePlaceholder);
  function placeholder(l: { id: string; label: string }) { return <span key={l.id} className={styles.closed} aria-disabled="true">{l.label} · Not connected</span>; }
  function photo(p: Photo | null, logo = false, priority = false) { if (!p || !images(p)) return null; return <img src={images(p)} alt={p.alt} className={`${styles.photo} ${logo ? styles.logoImage : ''}`} srcSet={!sampleImageUrl(p.id) && !starterImageUrl(p.id, context.identity) && !images(p).startsWith('blob:') ? [480, 960, 1440].map(w => `${images(p)}&w=${w} ${w}w`).join(', ') : undefined} sizes={logo ? '150px' : '(max-width: 700px) 100vw, 65vw'} style={{ objectPosition: logo ? 'center' : `${p.x}% ${p.y}%`, '--photo-size': (p.size ?? 100) / 100, ...(!logo && p.zoom !== undefined ? { scale: String(p.zoom / 100), transformOrigin: `${p.x}% ${p.y}%` } : {}) } as CSSProperties} loading={priority ? 'eager' : 'lazy'} decoding="async" />; }
  function link(url: string, label: string, primary = false) { return <a href={url} className={primary ? styles.cta : styles.secondary} target={/^https?:/.test(url) ? '_blank' : undefined} rel="noopener noreferrer">{label}<ArrowUpRight size={17} aria-hidden /></a>; }
  const renderSectionButton = (button?: SectionButton) => button?.label.trim() && /^https?:\/\//i.test(button.url) ? <div className={styles.actions}>{link(button.url,button.label,true)}</div> : null;
  const galleryTrack = useRef<HTMLDivElement>(null);
  const [slide, setSlide] = useState(0);
  const currentSlide = Math.min(slide, Math.max(0,c.gallery.length-1));
  useEffect(() => { setSlide(0); if (galleryTrack.current) galleryTrack.current.scrollLeft = 0; }, [c.galleryLayout,c.gallery.length]);
  function showSlide(index: number) {
    const track = galleryTrack.current;
    if (track) track.scrollTo({left:index * track.clientWidth});
  }
  const filled = (id: string) => ({ about: !!c.about || !!c.aboutImage, details: Object.values(c.details).some(Boolean), registration: registrations.length > 0 || sampleRegistrations.length > 0 || c.exampleDetails !== undefined && !!c.joinText, directory: context.directory.length > 0 || c.menu?.some(item => item.visible && item.target === "#section-directory") || c.directorySelected === true, gallery: c.gallery.length > 0, links: c.links.some(l => l.label && l.url || isSamplePlaceholder(l)), contact: !!c.contact.email || !!c.contact.phone || !!c.contact.text, sponsors: c.sponsors.some(s => s.name || s.image), resources: (c.resources || []).some(l => l.label && l.url || isSamplePlaceholder(l)) })[id];
  const detailEntries = Object.entries(c.details).filter(([key, value]) => value && (key !== 'sport' || !c.details.ages || !c.details.location || !c.details.season));
  const showAboutImage = !!c.aboutImage && (c.template !== 'simple' || c.simpleAboutImage !== false);
  const layout = pageSections(c);
  const sections = c.sections.filter(s => s.visible && (filled(s.id) || !!s.button?.label || !!c.sectionNotes?.[s.id]));
  const destinations = [
    ...sections.map(section => ({id:section.id, label:section.heading, target:'#section-' + section.id, visible:true})),
    ...(video && c.videoVisible !== false ? [{id:'video',label:'Video',target:'#section-video',visible:true}] : []),
    ...(c.calendarVisible !== false && c.calendarTypes?.length ? [{id:'calendar', label:'Calendar', target:'#section-calendar', visible:true}] : []),
    ...c.extra.filter(section => section.visible && (section.heading || section.text || section.button?.label)).map(section => ({id:section.id, label:section.heading, target:'#extra-' + section.id, visible:true})),
  ];
  const rank = (target: string) => layout.findIndex(s=> (s.key.startsWith('extra:') ? '#extra-'+s.key.slice(6) : '#section-'+s.key)===target);
  destinations.sort((a,b)=>rank(a.target)-rank(b.target));
  const available = (target: string) => !target.startsWith('#') || ['#page-top','#page-footer'].includes(target) || destinations.some(d => d.target === target);
  const fragments = sectionFragments(c.extra);
  const headerButton = c.headerButton ? c.headerButton.visible && available(c.headerButton.target) ? {url:fragments.get(c.headerButton.target) ?? c.headerButton.target, label:c.headerButton.label} : null : first;
  const menu = (c.menu ?? destinations).filter(item => item.visible && item.label && item.target && available(item.target)).map(item => ({...item, target:fragments.get(item.target) ?? item.target}));
  const events = (context.entries || []).filter(event => c.calendarTypes?.includes(event.type));
  const [calendarPage, setCalendarPage] = useState(1);
  const calendarHeading = useRef<HTMLHeadingElement>(null);
  function turnCalendarPage(page: number) {
    setCalendarPage(page);
    requestAnimationFrame(() => {
      calendarHeading.current?.focus({preventScroll:true});
      calendarHeading.current?.scrollIntoView({block:'start'});
    });
  }
  const calendarPages = Math.max(1, Math.ceil(events.length / 15));
  const currentPage = Math.min(calendarPage, calendarPages);
  const calendarFilter = c.calendarTypes?.join(',');
  useEffect(() => { setCalendarPage(1); }, [calendarFilter]);
  const visibleEvents = events.slice((currentPage - 1) * 15, currentPage * 15);
  const sectionKey = sections.map(s => s.id).join(',');
  useEffect(() => {
    const page = pageRef.current;
    if (!page || typeof IntersectionObserver === 'undefined') return;
    const view = page.ownerDocument.defaultView || window;
    const targets = [...page.querySelectorAll<HTMLElement>('[data-page-section]')];
    try {
    const visibleSections = new Set<Element>();
    const hero = page.querySelector<HTMLElement>('#page-top');
    let heroVisible = !!hero && hero.getBoundingClientRect().bottom > 0 && hero.getBoundingClientRect().top < view.innerHeight;
    const updateNavigation = () => {
      const visible = [...visibleSections].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      setActiveSection(heroVisible ? null : visible[0]?.id || null);
    };
    const navigation = new view.IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) visibleSections.add(entry.target);
        else visibleSections.delete(entry.target);
      }
      updateNavigation();
    }, { rootMargin: '-10% 0px -55% 0px', threshold: 0 });
    const heroNavigation = new view.IntersectionObserver(entries => {
      heroVisible = entries.some(entry => entry.isIntersecting);
      updateNavigation();
    }, { threshold: 0 });
    targets.filter(target => target.id).forEach(target => navigation.observe(target));
    if (hero) heroNavigation.observe(hero);
    updateNavigation();
    return () => { navigation.disconnect(); heroNavigation.disconnect(); };
    } catch { /* Optional navigation observation must not affect page visibility. */ }
  }, [sectionKey, c.template, c.extra, previewDocument]);
  // Radix's title/description checks and modal focus scope use the parent
  // document. Keep each preview dialog and its semantic title together there,
  // positioned inside the native preview pane rather than in the iframe.
  const dialogContainer = previewDocument?.defaultView?.frameElement?.parentElement;
  const overlayStyle: CSSProperties | undefined = dialogContainer ? { position: 'absolute' } : undefined;
  const galleryStyle: CSSProperties | undefined = dialogContainer ? { position: 'absolute', width: 'min(94%, 1100px)', maxHeight: '94%' } : undefined;
  const destinationStyle: CSSProperties | undefined = dialogContainer ? { position: 'absolute', width: 'min(90%, 520px)', maxHeight: '85%' } : undefined;
  function frameStyle(p: Photo | null) { return { '--photo-size': (p?.size ?? 100) / 100 } as CSSProperties; }
  function closeMenu() { if (menuRef.current) menuRef.current.open = false; }
  return <article data-page-preview={preview || localReview || undefined} data-page-motion={previewDocument ? undefined : "enabled"} ref={pageRef} className={`${styles.page} ${styles[c.template]} ${c.background ? styles.customBackground : ''}`} onClickCapture={event => { if (!preview && !localReview) return; const target = (event.target as Element).closest('a'); const url = target?.getAttribute('href'); if (url && !url.startsWith('#')) { event.preventDefault(); linkReturn.current = target as HTMLAnchorElement; setActiveLink({ url, label: target?.textContent?.trim() || target?.getAttribute('aria-label') || 'Link destination' }); } }} style={{ ...(c.background ? { '--page-background': c.background, '--page-foreground': textOn(c.background) } : {}), '--ink': c.primary, '--accent': c.secondary, '--heading-accent': headingAccent, '--on-ink': textOn(c.primary), '--on-accent': textOn(c.secondary) } as CSSProperties}>
    <header className={styles.pageHeader}><a href="#page-top" className={styles.identity}>{photo(c.logo, true, true)}<span>{c.name}</span></a><nav aria-label="Page sections">{menu.map(item => <a key={item.id} href={item.target} target={/^https?:/.test(item.target) ? '_blank' : undefined} rel="noopener noreferrer" aria-current={activeSection === item.target ? 'location' : undefined}>{item.label}</a>)}</nav><details ref={menuRef} className={styles.mobileNav} onKeyDown={e => { if (e.key === 'Escape') { closeMenu(); menuRef.current?.querySelector('summary')?.focus(); } }}><summary className={styles.menuLabel}><Menu size={19} aria-hidden /><span>Explore</span></summary><nav className={styles.mobileMenu} aria-label="Mobile page sections">{menu.map(item => <a key={item.id} href={item.target} target={/^https?:/.test(item.target) ? '_blank' : undefined} rel="noopener noreferrer" aria-current={activeSection === item.target ? 'location' : undefined} onClick={closeMenu}>{item.label}<ArrowUpRight size={16} aria-hidden /></a>)}{headerButton && <div onClick={closeMenu}>{link(headerButton.url, headerButton.label, true)}</div>}</nav></details>{headerButton && <div className={styles.headerAction}>{link(headerButton.url, headerButton.label, true)}</div>}</header>
    {c.heroVisible === false ? <span id="page-top" /> : <section id="page-top" style={frameStyle(c.hero)} className={`${styles.hero} ${!c.hero ? styles.noImage : ''}`}><div className={styles.heroPhoto} data-custom-gradient={gradient ? "true" : undefined}>{photo(c.hero, false, true)}{(gradient || c.template !== 'simple') && c.hero && <span aria-hidden className={styles.overlay} style={{ background: gradientPaint ?? `rgba(0,0,0,${Math.max(.6, c.hero.overlay)})` }} />}</div><div className={styles.heroCopy}><p className={styles.eyebrow}>{c.details.sport || c.name}{c.details.season && ` / ${c.details.season}`}</p><h1>{(c.headline || c.name).split('\n').map((line, index) => <span key={index} className={index ? styles.headlineAccent : styles.headlineLine}><PageText inlineOnly text={line}/></span>)}</h1>{c.intro && <div className={styles.lead}><PageText text={c.intro}/></div>}<div className={styles.actions}>{c.heroButton ? c.heroButton.visible && available(c.heroButton.target) && link(fragments.get(c.heroButton.target) ?? c.heroButton.target,c.heroButton.label,true) : <>{first && link(first.url, first.label, true)}{!first && c.exampleDetails !== undefined && link(sections.some(section => section.id === 'registration') ? '#section-registration' : sections[0] ? `#section-${sections[0].id}` : '#page-footer', sections.some(section => section.id === 'registration') ? 'Join the squad' : 'Explore the squad', true)}{!first && sampleRegistrations.map(placeholder)}{second && link(second.url, second.label)}</>}</div><a className={styles.explore} href={sections[0] ? `#section-${sections[0].id}` : '#page-footer'}><ArrowDown size={18} aria-hidden /> Explore {c.name}</a></div></section>}
    {c.exampleDetails && <p className={styles.exampleNote}>Editable example details · update ages, location, season and contact before sharing.</p>}
    {[c.hero, c.aboutImage, c.joinImage, ...c.gallery].some(p => p && /^squad-editorial-(?:athlete-|indoor-|team-huddle|baseball-)/.test(p.id)) && <p className={styles.stockNote}>Illustrative stock sports photography · athletes shown are not {c.name} members.</p>}
    <div className={styles.sections}>{layout.filter(item=>item.visible).map(item=>{
      if (item.key==='video') return video && <section key="video" id="section-video" data-page-section className={styles.section}><PageVideo key={video} src={video} title={c.name + " video"} previewDocument={previewDocument}/>{c.sectionNotes?.video && <Formatted text={c.sectionNotes.video}/>}</section>;
      if (item.key==='calendar') return !!c.calendarTypes?.length && <section key="calendar" data-page-section id="section-calendar" className={styles.section}><h2 tabIndex={-1} ref={calendarHeading}>Team calendar</h2>{c.sectionNotes?.calendar && <Formatted text={c.sectionNotes.calendar}/>} {events.length ? <><ul className={styles.agenda}>{visibleEvents.map((event,i) => <li key={i}><time dateTime={event.date}>{new Intl.DateTimeFormat('en', {month:'short', day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(event.date+'T12:00:00Z'))}</time><strong>{event.title}</strong><span>{formatActivityTime(event.time, clockMode)}</span></li>)}</ul>{calendarPages > 1 && <nav aria-label="Calendar pages" className={styles.calendarPages}><button type="button" disabled={currentPage === 1} onClick={() => turnCalendarPage(currentPage - 1)}>Previous</button><span aria-live="polite">Page {currentPage} of {calendarPages}</span><button type="button" disabled={currentPage === calendarPages} onClick={() => turnCalendarPage(currentPage + 1)}>Next</button></nav>}</> : <p>No upcoming events in the selected categories.</p>}{renderSectionButton(c.calendarButton)}</section>;
      if (item.key.startsWith('extra:')) {
        const e=c.extra.find(e=>'extra:'+e.id===item.key);
        return e && (e.heading || e.text || e.button?.label) ? <section data-page-section id={fragments.get("#extra-"+e.id)?.slice(1)} className={styles.section} key={e.id}><span id={`extra-${e.id}`} aria-hidden="true" /><h2>{e.heading}</h2><Formatted text={e.text} />{renderSectionButton(e.button)}</section> : null;
      }
      const s=sections.find(section=>section.id===item.key);
      if (!s) return null;
      return <section data-page-section id={`section-${s.id}`} className={`${styles.section} ${styles[s.id]}`} key={s.id}>
      {s.id === 'about' && <div className={`${styles.aboutGrid} ${!showAboutImage ? styles.noAboutImage : ''}`}><div><p className={styles.eyebrow}>{s.heading}</p><h2>{c.aboutHeading || s.heading}</h2><Formatted text={c.about} /></div>{showAboutImage && c.aboutImage && <div className={styles.photoFrame} style={frameStyle(c.aboutImage)}>{photo(c.aboutImage)}</div>}</div>}
      {s.id === 'details' && <><p className={styles.eyebrow}>{s.heading}</p><div className={styles.detailGrid}>{detailEntries.map(([k, v]) => <div key={k}>{k === 'ages' ? <Users className={styles.detailIcon} aria-hidden /> : ['location', 'venue'].includes(k) ? <MapPin className={styles.detailIcon} aria-hidden /> : ['season', 'dates', 'deadline'].includes(k) ? <CalendarDays className={styles.detailIcon} aria-hidden /> : <Trophy className={styles.detailIcon} aria-hidden />}<span>{k === 'ages' ? 'Age group' : k}</span><strong>{v}</strong>{c.detailNotes?.[k as 'ages' | 'location' | 'season'] && <div className={styles.detailNote}><PageText text={c.detailNotes[k as 'ages' | 'location' | 'season'] || ''}/></div>}</div>)}</div></>}
      {s.id === 'registration' && <div className={styles.joinCard} style={frameStyle(c.joinImage)}>{c.joinImage && <div className={styles.joinPhoto}>{photo(c.joinImage)}<span className={styles.overlay} style={{ background: `rgba(${c.template === 'simple' ? '255,255,255' : '0,0,0'},${Math.max(c.template === 'simple' ? .78 : .55, c.joinImage.overlay)})` }} /></div>}<div className={styles.joinCopy}><p className={styles.eyebrow}>{s.heading}</p><h2>{c.joinHeading || s.heading}</h2><Formatted text={c.joinText} /><div className={styles.actions}>{registrations.map(l => <span key={l.id}>{formActive(l.formId) ? link(l.url, l.label, true) : <span className={styles.closed}>{l.label} · Registration closed</span>}</span>)}{sampleRegistrations.map(placeholder)}{!registrations.length && !sampleRegistrations.length && c.exampleDetails !== undefined && link(sections.some(section => section.id === 'contact') ? '#section-contact' : sections.some(section => section.id === 'about') ? '#section-about' : '#page-footer', sections.some(section => section.id === 'contact') ? 'Get in touch' : 'Explore the squad', true)}</div></div></div>}
      {s.id === 'directory' && <><h2>{s.heading}</h2><div className={styles.directoryGrid}>{!context.directory.length && !c.sectionNotes?.directory && <p>No team sites have been listed yet.</p>}{context.directory.map(d => <a key={d.url} href={d.url}>{d.name}<ArrowUpRight size={20} /></a>)}</div></>}
      {s.id === 'gallery' && <><div className={styles.sectionHeading}><h2>{s.heading}</h2><span>{c.gallery.length.toString().padStart(2, '0')} {c.gallery.some(p => editorialImageUrl(p.id)) ? 'perspectives' : 'moments'}</span></div><div ref={galleryTrack} onScroll={c.galleryLayout === 'slider' ? e => { const track=e.currentTarget; if(track.clientWidth) setSlide(Math.round(track.scrollLeft / track.clientWidth)); } : undefined} className={`${styles.galleryGrid} ${c.galleryLayout ? styles['gallery' + c.galleryLayout] : styles.galleryDefault}`}>{c.gallery.map((p, i) => <figure key={`${p.id}-${i}`} style={frameStyle(p)}>{c.galleryLightbox !== false ? <button aria-label={`Open image ${i + 1}: ${p.alt || p.caption || 'Gallery image'}`} onClick={e => { galleryReturn.current = e.currentTarget; setLightbox(i); }}>{photo(p)}<span className={styles.galleryHint} aria-hidden><Expand size={16} /></span></button> : <div className={styles.galleryStill}>{photo(p)}</div>}{p.caption && <figcaption><PageText inlineOnly text={p.caption}/></figcaption>}</figure>)}</div>{c.galleryLayout === 'slider' && c.gallery.length > 1 && <nav aria-label="Gallery photos" className={styles.calendarPages}><button type="button" disabled={currentSlide === 0} onClick={() => showSlide(currentSlide-1)}>Previous photo</button><span aria-live="polite">{currentSlide+1} of {c.gallery.length}</span><button type="button" disabled={currentSlide === c.gallery.length-1} onClick={() => showSlide(currentSlide+1)}>Next photo</button></nav>}</>}
      {(s.id === 'links' || s.id === 'resources') && <><h2>{s.heading}</h2><div className={styles.linksGrid}>{(s.id === 'resources' ? c.resources || [] : c.links).filter(l => l.label && l.url || isSamplePlaceholder(l)).map(l => <div key={l.id}>{isSamplePlaceholder(l) ? placeholder(l) : link(l.url, l.label)}</div>)}</div></>}
      {s.id === 'contact' && <div className={styles.contactGrid}><h2>{c.contact.heading || s.heading}</h2><div><Formatted text={c.contact.text} />{c.contact.email && <a href={`mailto:${encodeURIComponent(c.contact.email).replace(/%40/g, '@')}`}>{c.contact.email}</a>}{c.contact.phone && <p>{c.contact.phone}</p>}</div></div>}
      {s.id === 'sponsors' && <><p className={styles.eyebrow}>{s.heading}</p><div className={styles.sponsorGrid}>{c.sponsors.map((sponsor, i) => <div key={i}>{photo(sponsor.image, true)}{sponsor.url ? link(sponsor.url, sponsor.name || sponsor.image?.alt || 'Visit sponsor') : <strong>{sponsor.name}</strong>}</div>)}</div></>}
    {c.sectionNotes?.[s.id] && <Formatted text={c.sectionNotes[s.id]}/>}
    {renderSectionButton(s.button)}</section>;
    })}</div>
    <footer id="page-footer" className={styles.pageFooter}><a href="#page-top" className={styles.identity}>{photo(c.logo, true)}<span>{c.name}</span></a><nav className={styles.footerNav} aria-label="Footer page sections">{menu.map(item => <a key={item.id} href={item.target} target={/^https?:/.test(item.target) ? '_blank' : undefined} rel="noopener noreferrer">{item.label}</a>)}</nav>{(c.squadBrand || c.gamedayBrand) && <div className={styles.powered}><small>Powered by</small>{c.squadBrand && <a href="https://thesquad.pro" target="_blank" rel="noopener noreferrer" aria-label="The Squad (opens in new tab)"><img src="/squad-pages/squad-official.png" alt="The Squad" /></a>}{c.gamedayBrand && <a href="https://gamedaysports.pro" target="_blank" rel="noopener noreferrer" aria-label="Gameday Sports (opens in new tab)"><img className={styles.gamedayLogo} src="/squad-pages/gameday-on-light.png" alt="Gameday Sports" /></a>}</div>}<a className={styles.backTop} href="#page-top">Back to top<ArrowUp size={16} aria-hidden /></a></footer>
    <Dialog.Root open={activeLink !== null} onOpenChange={open => { if (!open) setActiveLink(null); }}><Dialog.Portal container={dialogContainer || undefined}><Dialog.Overlay className={styles.lightboxOverlay} style={overlayStyle} /><Dialog.Content aria-modal="true" ref={linkNode} className={styles.linkDialog} style={destinationStyle} onCloseAutoFocus={event => { event.preventDefault(); restoreFocus(linkReturn.current); }}><Dialog.Title>{localReview ? 'Fictional link preview' : 'Draft link preview'}</Dialog.Title><Dialog.Description>This button opens the destination below on your published page. Previewing it here keeps your draft and account safe.</Dialog.Description><strong>{activeLink?.label}</strong><code>{activeLink?.url}</code><p>{activeLink?.url.startsWith('/register/') || activeLink?.url.startsWith('/events/register/') ? 'This uses the existing registration workflow. Local review does not submit registrations, run payments or change membership.' : 'External websites, email and account actions are not opened from this local draft preview.'}</p><Dialog.Close>Back to page</Dialog.Close></Dialog.Content></Dialog.Portal></Dialog.Root>
    <Dialog.Root open={lightbox !== null} onOpenChange={open => { if (!open) setLightbox(null); }}><Dialog.Portal container={dialogContainer || undefined}><Dialog.Overlay className={styles.lightboxOverlay} style={overlayStyle} /><Dialog.Content aria-modal="true" ref={galleryNode} className={styles.lightbox} style={galleryStyle} onCloseAutoFocus={e => { e.preventDefault(); restoreFocus(galleryReturn.current); }} onKeyDown={e => { if (lightbox === null) return; if (e.key === 'ArrowRight') setLightbox((lightbox + 1) % c.gallery.length); if (e.key === 'ArrowLeft') setLightbox((lightbox + c.gallery.length - 1) % c.gallery.length); }}><Dialog.Title className={styles.srOnly}>Gallery image {lightbox === null ? '' : lightbox + 1}</Dialog.Title><Dialog.Description className={styles.srOnly}>Use arrow keys to browse images. Escape closes the gallery.</Dialog.Description><Dialog.Close className={styles.close} aria-label="Close gallery"><X /></Dialog.Close>{lightbox !== null && c.gallery[lightbox] && <div className={styles.lightboxBody} style={dialogContainer ? { maxHeight: Math.max(0, dialogContainer.clientHeight * .94 - 64) } : undefined}><img src={images(c.gallery[lightbox])} alt={c.gallery[lightbox].alt} /><p><PageText inlineOnly text={c.gallery[lightbox].caption}/></p><div className={styles.lightboxControls}><button aria-label="Previous image" onClick={() => setLightbox((lightbox + c.gallery.length - 1) % c.gallery.length)}><ChevronLeft /></button><span>{lightbox + 1} / {c.gallery.length}</span><button aria-label="Next image" onClick={() => setLightbox((lightbox + 1) % c.gallery.length)}><ChevronRight /></button></div></div>}</Dialog.Content></Dialog.Portal></Dialog.Root>
  </article>;
}
function Formatted({text}:{text:string}) { return <div className={styles.prose}><PageText text={text}/></div>; }
