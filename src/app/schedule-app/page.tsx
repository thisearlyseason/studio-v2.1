'use client';
import {ArrivalLabel} from '@/components/events/ArrivalTime';
import { useClockFormat } from '@/hooks/use-clock-format';
import { formatActivityTime } from '@/lib/format-activity-time';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { syncFromFirestore, SyncEvent, SyncResult, watchScheduleUser } from './sync';
import { loadScopedTodos, saveScopedTodos, type ScheduleTodo } from './storage';

import { TodoSyncPanel } from './todo-sync-panel';
import { verifyTasksBeforeExit } from './exit';

const THEME_KEY = 'squad_schedule_theme';

type TodoItem = ScheduleTodo;
type Tab = 'schedule' | 'todos';
type Theme = 'dark' | 'light';

const RED = '#C41230';
const EVENT_COLORS: Record<string, string> = {
  game: RED, practice: '#7c3aed', tournament: '#f59e0b', meeting: '#3b82f6', other: '#6b7280',
};
const EVENT_LABELS: Record<string, string> = {
  game: 'Game', practice: 'Practice', tournament: 'Tournament', meeting: 'Meeting', other: 'Other',
};

function fmt(d: string) {
  try { return new Date(d + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); } catch { return d; }
}
function todayStr() { return new Date().toISOString().slice(0, 10); }
function genId() { return Math.random().toString(36).slice(2, 10); }

export default function ScheduleApp() {
  const clockMode = useClockFormat();
  const [tab, setTab] = useState<Tab>('schedule');
  const [events, setEvents] = useState<SyncEvent[]>([]);
  const [todos, setTodos] = useState<TodoItem[]>([]);
  const [storageUserId, setStorageUserId] = useState('');
  const [todosHydrated, setTodosHydrated] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [syncSource, setSyncSource] = useState<string>('');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncTeamId, setSyncTeamId] = useState<string>('');
  const [teamName, setTeamName] = useState<string>('');
  const [theme, setTheme] = useState<Theme>('light');
  const [showInstall, setShowInstall] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<(Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }) | null>(null);
  const [guide, setGuide] = useState('');
  const [installed, setInstalled] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<SyncEvent | null>(null);
  const [newText, setNewText] = useState('');
  const defaultDue = useRef(todayStr());
  const [newDue, setNewDue] = useState(defaultDue.current);
  const [addOpen, setAddOpen] = useState(false);
  const [exitError, setExitError] = useState('');
  const [cloudExitBlocked, setCloudExitBlocked] = useState(false);
  const textRef = useRef<HTMLInputElement>(null);
  const isIOS = typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);

  async function installSchedule() {
    if (installPrompt) {
      setInstallPrompt(null);
      try {
        await installPrompt.prompt();
        if ((await installPrompt.userChoice).outcome === 'accepted') {
          setInstalled(true);
          setShowInstall(false);
          return;
        }
      } catch { /* The browser may have withdrawn the prompt. */ }
    }
    setShowInstall(true);
  }

  const syncRequest = useRef(0);
  const doSync = useCallback(async () => {
    const request = ++syncRequest.current;
    setSyncing(true);
    setSyncError(null);
    try {
      const result: SyncResult = await syncFromFirestore();
      if (request !== syncRequest.current) return;
      setEvents(result.events);
      setSyncSource(result.source);
      setTeamName(result.teamName || '');
      setSyncTeamId(result.teamId || '');
      if (!result.userId) {
        setStorageUserId('');
        setTodos([]);
      }
      if (result.error) setSyncError(result.error);
      setLastSync(new Date().toISOString());
    } finally {
      if (request === syncRequest.current) setSyncing(false);
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    try {
      const t = localStorage.getItem(THEME_KEY) as Theme;
      if (t === 'light' || t === 'dark') setTheme(t);
    } catch {}
    const intent = new URLSearchParams(window.location.search).get('install');
    if (intent) { setGuide(intent); setShowInstall(true); }
    const onInstalled = () => { setInstalled(true); setInstallPrompt(null); };
    const h = (e: Event) => { e.preventDefault(); setInstallPrompt(e as NonNullable<typeof installPrompt>); };
    window.addEventListener('beforeinstallprompt', h);
    window.addEventListener('appinstalled', onInstalled);
    if (window.matchMedia('(display-mode: standalone)').matches || (window as Window & { webkit?: { messageHandlers?: { squadNativeDocuments?: unknown } } }).webkit?.messageHandlers?.squadNativeDocuments) setInstalled(true);
    const refreshScope = () => {
      setEvents([]);
      setSelectedEvent(null);
      setSyncTeamId('');
      setTeamName('');
      void doSync();
    };
    const onTeamChange = (event: StorageEvent) => {
      if (!event.key || event.key === 'sf_session_team_id') refreshScope();
    };
    window.addEventListener('storage', onTeamChange);
    const unsubscribeAuth = watchScheduleUser(user => {
      refreshScope();
      setTodosHydrated(false);
      if (!user) {
        setStorageUserId('');
        setTodos([]);
      } else {
        setTodos(loadScopedTodos(localStorage, user.uid));
        setStorageUserId(user.uid);
      }
      setTodosHydrated(true);
    });
    return () => {
      ++syncRequest.current;
      window.removeEventListener('storage', onTeamChange);
      unsubscribeAuth();
      window.removeEventListener('beforeinstallprompt', h);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [doSync]);

  useEffect(() => {
    if (!mounted || !todosHydrated || !storageUserId) return;
    try { saveScopedTodos(localStorage, storageUserId, todos); } catch {}
  }, [todos, mounted, storageUserId, todosHydrated]);

  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch {}
  };

  const dark = theme === 'dark';
  const bg = dark ? '#09090b' : '#f4f4f5';
  const surface = dark ? '#18181b' : '#ffffff';
  const border = dark ? '#27272a' : '#e4e4e7';
  const text = dark ? '#fafafa' : '#09090b';
  const muted = dark ? '#71717a' : '#71717a';
  const cardBg = dark ? '#18181b' : '#ffffff';

  const upcoming = events
    .filter(e => { const d = new Date(e.date + 'T00:00:00'); const now = new Date(); const max = new Date(); max.setDate(now.getDate() + 90); return d >= new Date(now.toDateString()) && d <= max; })
    .sort((a, b) => a.date.localeCompare(b.date));

  const pending = todos.filter(t => !t.completed).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const done = todos.filter(t => t.completed);

  const addTodo = () => {
    if (!storageUserId || !todosHydrated || !newText.trim()) return;
    setTodos(p => [...p, { id: genId(), text: newText.trim(), dueDate: newDue || todayStr(), completed: false, createdAt: new Date().toISOString() }]);
    setNewText(''); defaultDue.current = todayStr(); setNewDue(defaultDue.current); setAddOpen(false);
  };

  const leaveSchedule = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (newText || newDue !== defaultDue.current || cloudExitBlocked) {
      event.preventDefault();
      setExitError('Finish or clear your unfinished task and wait for any current operation before returning. Nothing has been discarded.');
      setTab('todos');
      if (newText || newDue !== defaultDue.current) {
        setAddOpen(true);
        requestAnimationFrame(() => textRef.current?.focus());
      }
      return;
    }
    try {
      if (storageUserId) verifyTasksBeforeExit(localStorage, storageUserId, todos);
    } catch {
      event.preventDefault();
      setExitError('Device tasks are not confirmed saved. Stay here and review before leaving.');
    }
  };

  const S = {
    root: { minHeight: '100dvh', background: bg, color: text, fontFamily: 'Inter, system-ui, sans-serif', transition: 'background 0.3s, color 0.3s' } as React.CSSProperties,
    header: { background: dark ? 'rgba(9,9,11,0.97)' : 'rgba(255,255,255,0.97)', backdropFilter: 'blur(12px)', borderBottom: `2px solid ${RED}`, position: 'sticky' as const, top: 0, zIndex: 50, padding: '12px 16px' },
    btn: (accent?: string) => ({ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 20, border: `1px solid ${accent || border}`, background: accent ? accent + '22' : 'transparent', color: accent || text, cursor: 'pointer', fontSize: 11, fontWeight: 800, textTransform: 'uppercase' as const, letterSpacing: '0.08em' }),
    card: { background: cardBg, borderTopWidth: 1, borderRightWidth: 1, borderBottomWidth: 1, borderLeftWidth: 1, borderStyle: 'solid', borderTopColor: border, borderRightColor: border, borderBottomColor: border, borderLeftColor: border, borderRadius: 16, padding: '14px 16px', marginBottom: 10, cursor: 'pointer' } as React.CSSProperties,
    input: { width: '100%', background: dark ? '#09090b' : '#f4f4f5', border: `1px solid ${border}`, borderRadius: 10, padding: '10px 12px', color: text, fontSize: 14, boxSizing: 'border-box' as const },
  };

  if (!mounted) return null;

  return (
    <div style={S.root}>
      <style>{`.schedule-exit:focus-visible{outline:3px solid ${RED};outline-offset:3px}@keyframes spin{to{transform:rotate(360deg)}} @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.5}}`}</style>
      <div style={{ height: 'env(safe-area-inset-top)' }} />

      {/* Header */}
      <header style={S.header}>
        <nav aria-label="Schedule navigation" style={{ maxWidth: 600, margin: '0 auto 8px' }}>
          <a href="/dashboard" onClick={leaveSchedule} className="schedule-exit" aria-describedby={exitError ? 'schedule-exit-error' : undefined} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '0 12px', border: `1px solid ${border}`, borderRadius: 12, color: text, fontSize: 14, fontWeight: 800, textDecoration: 'none' }}>
            <span aria-hidden="true">←</span> Back to Squad
          </a>
          <a href="/events?print=1" style={{ marginLeft: 16, color: text, fontSize: 14, fontWeight: 700 }}>Print schedule</a>
          {exitError && <p id="schedule-exit-error" role="alert" style={{ margin: '8px 0 0', fontSize: 14 }}>{exitError}</p>}
        </nav>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', maxWidth: 600, margin: '0 auto' }}>
          <div>
            <p style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.15em', textTransform: 'uppercase', color: RED, margin: 0 }}>{teamName || 'Squad'}</p>
            <h1 style={{ fontSize: 20, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '-0.02em', margin: 0 }}>My Schedule</h1>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {/* Theme toggle */}
            <button onClick={toggleTheme} style={{ ...S.btn(), padding: '8px 12px', fontSize: 16 }} title="Toggle theme">
              {dark ? '☀️' : '🌙'}
            </button>

            {/* Sync */}
            <button onClick={doSync} disabled={syncing} style={{ ...S.btn(RED), opacity: syncing ? 0.7 : 1 }}>
              <span style={{ display: 'inline-block', animation: syncing ? 'spin 1s linear infinite' : 'none', fontSize: 13 }}>🔄</span>
              <span>{syncing ? 'Syncing…' : 'Sync'}</span>
            </button>

            {/* Install */}
            {!installed && (
              <button onClick={installSchedule} style={S.btn('#22c55e')}>
                <span style={{ fontSize: 13 }}>📲</span><span>Install</span>
              </button>
            )}
          </div>
        </div>

        {/* Sync status bar */}
        <div style={{ maxWidth: 600, margin: '6px auto 0' }}>
          {syncing ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: '#7c3aed' }}>
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#7c3aed', animation: 'pulse 1s ease infinite' }} />
              Fetching events from Firestore…
            </div>
          ) : lastSync ? (
            <div style={{ fontSize: 11, color: syncSource === 'firestore' ? '#22c55e' : '#f59e0b' }}>
              <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: 'currentColor', marginRight: 6, verticalAlign: 'middle' }} />
              {syncSource === 'firestore'
                ? `✓ Live · ${events.length} event${events.length !== 1 ? 's' : ''} · synced ${new Date(lastSync).toLocaleTimeString(undefined, { hour12: clockMode === '12' })}`
                : syncSource === 'cache'
                ? `Offline cache · ${events.length} event${events.length !== 1 ? 's' : ''}`
                : 'No data — sign in first'}
              {syncError && <span style={{ color: '#ef4444', marginLeft: 8 }}>⚠ {syncError}</span>}
              {syncTeamId && <span style={{ color: muted, marginLeft: 8, fontFamily: 'monospace' }}>team:{syncTeamId.slice(0, 8)}…</span>}
            </div>
          ) : null}
        </div>
      </header>

      {/* Tabs */}
      <div style={{ maxWidth: 600, margin: '0 auto', padding: '12px 16px 0' }}>
        <div style={{ display: 'flex', gap: 8, background: dark ? '#27272a' : '#e4e4e7', borderRadius: 14, padding: 4 }}>
          {([['schedule', '📅', 'My Schedule'], ['todos', '✅', 'To-Do List']] as [Tab, string, string][]).map(([t, icon, label]) => (
            <button key={t} onClick={() => setTab(t)} style={{
              flex: 1, padding: '10px 12px', borderRadius: 10, border: 'none',
              background: tab === t ? (dark ? '#09090b' : '#fff') : 'transparent',
              color: tab === t ? (dark ? '#fff' : '#09090b') : muted,
              fontWeight: 800, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.08em',
              cursor: 'pointer', transition: 'all 0.18s',
              boxShadow: tab === t ? '0 1px 6px rgba(0,0,0,0.15)' : 'none',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            }}>
              <span style={{ fontSize: 14 }}>{icon}</span>
              <span>{label}</span>
              {t === 'todos' && pending.length > 0 && (
                <span style={{ background: RED, color: '#fff', borderRadius: 10, padding: '1px 7px', fontSize: 10, fontWeight: 900 }}>{pending.length}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <main style={{ maxWidth: 600, margin: '0 auto', padding: '16px 16px 32px' }}>

        {/* SCHEDULE TAB */}
        {tab === 'schedule' && (
          <div>
            {syncing && upcoming.length === 0 && (
              <div style={{ textAlign: 'center', padding: '60px 0', color: muted }}>
                <div style={{ width: 40, height: 40, border: '3px solid #7c3aed', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 16px' }} />
                <p style={{ fontSize: 14, fontWeight: 700 }}>Fetching your events…</p>
              </div>
            )}
            {!syncing && upcoming.length === 0 && (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: muted }}>
                <p style={{ fontSize: 48, margin: '0 0 12px' }}>📅</p>
                <p style={{ fontSize: 18, fontWeight: 900, textTransform: 'uppercase', color: text, margin: '0 0 8px' }}>No Upcoming Events</p>
                <p style={{ fontSize: 13, lineHeight: 1.6, margin: '0 0 20px' }}>
                  {syncSource === 'none' ? 'Sign into the app to sync your schedule.' : 'No events in the next 90 days.'}
                </p>
                <button onClick={doSync} style={{ ...S.btn('#7c3aed'), margin: '0 auto', padding: '12px 24px' }}>
                  <span style={{ animation: syncing ? 'spin 1s linear infinite' : 'none', display: 'inline-block' }}>🔄</span> Try Syncing
                </button>
              </div>
            )}
            {upcoming.map(ev => {
              const color = EVENT_COLORS[ev.eventType] || EVENT_COLORS.other;
              const isToday = ev.date === todayStr();
              return (
                <div key={ev.id} onClick={() => setSelectedEvent(ev)}
                  style={{ ...S.card, borderLeftWidth: 4, borderTopColor: color, borderRightColor: color, borderBottomColor: color, borderLeftColor: color, background: isToday ? (dark ? '#1a0a0a' : '#fff5f5') : cardBg }}>
                  {isToday && <div style={{ fontSize: 10, fontWeight: 900, color: RED, textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 4 }}>● TODAY</div>}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ flex: 1 }}>
                      <p style={{ fontSize: 15, fontWeight: 800, margin: '0 0 4px', color: text }}>{ev.title}</p>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 11, color: muted }}>📅 {fmt(ev.date)}</span>
                        {ev.startTime && <span style={{ fontSize: 11, color: muted }}>🕐 {formatActivityTime(ev.startTime, clockMode)}</span>}
                        {ev.location && <span style={{ fontSize: 11, color: muted }}>📍 {ev.location}</span>}
                      </div>
                    </div>
                    <span style={{ fontSize: 9, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em', background: color + '22', color, borderRadius: 6, padding: '3px 8px', flexShrink: 0 }}>{EVENT_LABELS[ev.eventType] || ev.eventType}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TODOS TAB */}
          <div hidden={tab !== 'todos'}>
            {process.env.NEXT_PUBLIC_SCHEDULE_TODOS_SYNC_ENABLED === 'true' && <TodoSyncPanel onExitBlockedChange={setCloudExitBlocked} dark={dark} />} 
            <details open={process.env.NEXT_PUBLIC_SCHEDULE_TODOS_SYNC_ENABLED !== 'true' ? true : undefined} style={{ marginTop: 20 }}>
              <summary style={{ display: process.env.NEXT_PUBLIC_SCHEDULE_TODOS_SYNC_ENABLED === 'true' ? 'list-item' : 'none', padding: '14px 0', cursor: 'pointer', fontWeight: 700, color: text }}>Older tasks on this device ({todos.length})</summary>
            <div style={{ borderTop: `2px solid ${border}`, paddingTop: 20, marginTop: 24, marginBottom: 16 }}>
              <h2 style={{ fontSize: 20, fontWeight: 850, color: text, margin: '0 0 6px' }}>Device-only tasks</h2>
              <p style={{ fontSize: 14, color: dark ? '#d4d4d8' : muted, margin: 0 }}>Saved on this device. Not shared automatically.</p>
            </div>
            {!storageUserId && (
              <div style={{ ...S.card, marginBottom: 16 }}>
                <p style={{ color: text }}>Sign in to keep a private task list on this device.</p>
                <a href="/login?returnTo=%2Fschedule-app" style={{ color: dark ? '#c4b5fd' : '#6d28d9', fontWeight: 800 }}>Sign in to manage tasks</a>
              </div>
            )}
            {storageUserId && todosHydrated && !addOpen && (
              <button onClick={() => { setAddOpen(true); setTimeout(() => textRef.current?.focus(), 100); }} style={{ width: '100%', padding: '14px', background: '#7c3aed', border: 'none', borderRadius: 14, color: '#fff', fontSize: 13, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 16 }}>
                <span aria-hidden="true" style={{ fontSize: 18 }}>＋</span> Add device-only task
              </button>
            )}
            {storageUserId && todosHydrated && addOpen && (
              <div style={{ ...S.card, marginBottom: 16 }}>
                <p style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: muted, margin: '0 0 8px' }}>New Task</p>
                <input ref={textRef} value={newText} onChange={e => setNewText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addTodo(); if (e.key === 'Escape') setAddOpen(false); }} placeholder="What needs to get done?" style={{ ...S.input, marginBottom: 10 }} />
                <input type="date" value={newDue} onChange={e => setNewDue(e.target.value)} style={{ ...S.input, marginBottom: 10 }} min={todayStr()} />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={addTodo} style={{ flex: 1, padding: '10px', background: '#7c3aed', border: 'none', borderRadius: 10, color: '#fff', fontWeight: 800, cursor: 'pointer', fontSize: 13 }}>Add</button>
                  <button onClick={() => setAddOpen(false)} style={{ flex: 1, padding: '10px', background: 'transparent', border: `1px solid ${border}`, borderRadius: 10, color: muted, fontWeight: 800, cursor: 'pointer', fontSize: 13 }}>Cancel</button>
                </div>
              </div>
            )}
            {pending.length > 0 && (
              <div style={{ marginBottom: 20 }}>
                <p style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: muted, margin: '0 0 10px' }}>Pending · {pending.length}</p>
                {pending.map(item => {
                  const overdue = new Date(item.dueDate + 'T23:59:59') < new Date();
                  return (
                    <div key={item.id} style={{ ...S.card, borderTopColor: overdue ? '#ef444460' : border, borderRightColor: overdue ? '#ef444460' : border, borderBottomColor: overdue ? '#ef444460' : border, borderLeftColor: overdue ? '#ef444460' : border }}>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                        <input type="checkbox" checked={false} onChange={() => setTodos(p => p.map(t => t.id === item.id ? { ...t, completed: true } : t))} style={{ marginTop: 2, accentColor: '#7c3aed', width: 16, height: 16, cursor: 'pointer', flexShrink: 0 }} />
                        <div style={{ flex: 1 }}>
                          <p style={{ fontSize: 14, fontWeight: 600, margin: '0 0 2px', color: text }}>{item.text}</p>
                          <p style={{ fontSize: 11, color: overdue ? '#ef4444' : muted, margin: 0 }}>{overdue ? '⚠ Overdue · ' : '📅 '}{item.dueDate}</p>
                        </div>
                        <button onClick={() => setTodos(p => p.filter(t => t.id !== item.id))} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 16, padding: '0 4px' }}>×</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {done.length > 0 && (
              <div>
                <p style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: muted, margin: '0 0 10px' }}>Completed · {done.length}</p>
                {done.map(item => (
                  <div key={item.id} style={{ ...S.card, opacity: 0.5 }}>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <input type="checkbox" checked={true} onChange={() => setTodos(p => p.map(t => t.id === item.id ? { ...t, completed: false } : t))} style={{ accentColor: '#22c55e', width: 16, height: 16, cursor: 'pointer', flexShrink: 0 }} />
                      <p style={{ fontSize: 14, textDecoration: 'line-through', margin: 0, flex: 1, color: muted }}>{item.text}</p>
                      <button onClick={() => setTodos(p => p.filter(t => t.id !== item.id))} style={{ background: 'none', border: 'none', color: muted, cursor: 'pointer', fontSize: 16 }}>×</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {pending.length === 0 && done.length === 0 && (
              <div style={{ textAlign: 'center', padding: '40px 0', color: muted }}>
                <p style={{ fontSize: 36, margin: '0 0 12px' }}>✅</p>
                <p style={{ fontSize: 16, fontWeight: 800, color: text, margin: '0 0 6px' }}>All Clear</p>
                <p style={{ fontSize: 13 }}>No tasks yet. Add one above.</p>
              </div>
            )}
            </details>
          </div>
      </main>

      {/* Event Detail Modal */}
      {selectedEvent && (() => {
        const ev = selectedEvent;
        const color = EVENT_COLORS[ev.eventType] || EVENT_COLORS.other;
        return (
          <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px 16px' }} onClick={() => setSelectedEvent(null)}>
            <div style={{ width: '100%', maxWidth: 480, background: dark ? '#111' : '#fff', borderRadius: 24, overflow: 'hidden', maxHeight: '88dvh', overflowY: 'auto', boxShadow: '0 24px 80px rgba(0,0,0,0.6)' }} onClick={e => e.stopPropagation()}>
              {/* Modal top bar */}
              <div style={{ background: '#09090b', borderBottom: `3px solid ${RED}`, padding: '16px 20px 14px', position: 'sticky', top: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 9, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.15em', background: color + '22', color, borderRadius: 6, padding: '3px 10px' }}>{EVENT_LABELS[ev.eventType] || ev.eventType}</span>
                  <button onClick={() => setSelectedEvent(null)} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: '#fff', width: 32, height: 32, borderRadius: '50%', cursor: 'pointer', fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
                </div>
                <h2 style={{ color: '#fff', fontSize: 20, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '-0.01em', margin: '10px 0 0' }}>{ev.title}</h2>
              </div>
              {/* Modal body */}
              <div style={{ padding: '20px 20px 28px' }}>
                {/* Key details */}
                <div style={{ background: dark ? '#1a1a1a' : '#f4f4f5', borderRadius: 14, padding: '14px 16px', marginBottom: 16 }}>
                  <div style={{ display: 'grid', gap: 12 }}>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                      <span style={{ fontSize: 18 }}>📅</span>
                      <div>
                        <p style={{ margin: 0, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: muted }}>Date</p>
                        <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: text }}>
                          {fmt(ev.date)}{ev.endDate && ev.endDate !== ev.date ? ` – ${fmt(ev.endDate)}` : ''}
                        </p>
                      </div>
                    </div>
                    {ev.startTime && (
                      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                        <span style={{ fontSize: 18 }}>🕐</span>
                        <div>
                          <p style={{ margin: 0, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: muted }}>Time</p>
                          <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: text }}>{formatActivityTime(ev.startTime, clockMode)}</p>
                          <ArrivalLabel event={ev}/>
                        </div>
                      </div>
                    )}
                    {ev.location && (
                      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                        <span style={{ fontSize: 18 }}>📍</span>
                        <div>
                          <p style={{ margin: 0, fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: muted }}>Location</p>
                          <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: text }}>{ev.location}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                {/* Match info */}
                {(ev.opponent || ev.isHome !== undefined || ev.leagueName) && (
                  <div style={{ background: dark ? '#1a1a1a' : '#f4f4f5', borderRadius: 14, padding: '14px 16px', marginBottom: 16 }}>
                    <p style={{ margin: '0 0 10px', fontSize: 10, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em', color: RED }}>Match Details</p>
                    {ev.opponent && <p style={{ margin: '0 0 6px', fontSize: 14, color: text }}>⚔️ <strong>vs {ev.opponent}</strong></p>}
                    {ev.isHome !== undefined && <p style={{ margin: '0 0 6px', fontSize: 13, color: muted }}>{ev.isHome ? '🏠 Home Game' : '✈️ Away Game'}</p>}
                    {ev.leagueName && <p style={{ margin: 0, fontSize: 13, color: muted }}>🏆 {ev.leagueName}{ev.division ? ` · ${ev.division}` : ''}</p>}
                  </div>
                )}
                {/* Description */}
                {ev.description && (
                  <div style={{ background: dark ? '#1a1a1a' : '#f4f4f5', borderRadius: 14, padding: '14px 16px', marginBottom: 16 }}>
                    <p style={{ margin: '0 0 6px', fontSize: 10, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em', color: muted }}>Notes</p>
                    <p style={{ margin: 0, fontSize: 14, color: text, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{ev.description}</p>
                  </div>
                )}
                {/* Extra details */}
                {(ev.ages || ev.registrationCost || ev.contactEmail || ev.contactPhone) && (
                  <div style={{ background: dark ? '#1a1a1a' : '#f4f4f5', borderRadius: 14, padding: '14px 16px', marginBottom: 16 }}>
                    <p style={{ margin: '0 0 10px', fontSize: 10, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em', color: muted }}>Info</p>
                    {ev.ages && <p style={{ margin: '0 0 6px', fontSize: 13, color: text }}>👥 Ages: {ev.ages}</p>}
                    {ev.registrationCost && <p style={{ margin: '0 0 6px', fontSize: 13, color: text }}>💰 Cost: {ev.registrationCost}</p>}
                    {ev.contactEmail && <p style={{ margin: '0 0 6px', fontSize: 13, color: text }}>✉️ {ev.contactEmail}</p>}
                    {ev.contactPhone && <p style={{ margin: 0, fontSize: 13, color: text }}>📞 {ev.contactPhone}</p>}
                  </div>
                )}
                <button onClick={() => setSelectedEvent(null)} style={{ width: '100%', padding: '14px', background: RED, border: 'none', borderRadius: 14, color: '#fff', fontSize: 13, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em', cursor: 'pointer' }}>Close</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── PWA Footer ── */}
      <footer style={{
        borderTop: `1px solid ${border}`,
        background: dark ? '#0a0a0a' : '#f9f9f9',
        padding: '28px 20px',
        paddingBottom: 'calc(28px + env(safe-area-inset-bottom))',
        marginTop: 24,
      }}>
        <div style={{ maxWidth: 600, margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>

          {/* Logo wordmark */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {/* Icon mark */}
            <div style={{
              width: 32, height: 32, borderRadius: 8,
              background: RED,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: `0 4px 12px ${RED}55`,
            }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2L2 7l10 5 10-5-10-5z"/>
                <path d="M2 17l10 5 10-5"/>
                <path d="M2 12l10 5 10-5"/>
              </svg>
            </div>
            {/* Wordmark */}
            <div>
              <p style={{ margin: 0, fontSize: 16, fontWeight: 900, letterSpacing: '-0.03em', textTransform: 'uppercase', color: text, lineHeight: 1 }}>
                The Squad
              </p>
              <p style={{ margin: 0, fontSize: 8, fontWeight: 800, letterSpacing: '0.2em', textTransform: 'uppercase', color: RED, lineHeight: 1.4 }}>
                CHAMPIONSHIP PLATFORM
              </p>
            </div>
          </div>

          {/* Divider */}
          <div style={{ width: 40, height: 2, borderRadius: 2, background: RED, opacity: 0.4 }} />

          {/* Tagline */}
          <div style={{ textAlign: 'center' }}>
            <p style={{ margin: '0 0 4px', fontSize: 13, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '-0.01em', color: text }}>
              Championship Operations
            </p>
            <p style={{ margin: 0, fontSize: 11, color: muted, fontWeight: 500, lineHeight: 1.6 }}>
              Built for athletes. Powered by your team.
            </p>
          </div>

          {/* Feature pills */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
            {['📅 Live Schedule', '✅ Task List', '🔌 Works Offline', '📲 Installable'].map(label => (
              <span key={label} style={{
                fontSize: 9, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em',
                color: muted, background: dark ? '#ffffff08' : '#00000008',
                border: `1px solid ${border}`, borderRadius: 20, padding: '4px 10px',
              }}>{label}</span>
            ))}
          </div>

          {/* Bottom links + copyright */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, paddingTop: 4 }}>
            <a
              href="https://www.thesquad.pro"
              target="_blank"
              rel="noopener noreferrer"
              style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.12em', color: RED, textDecoration: 'none' }}
            >
              thesquad.pro ↗
            </a>
            <p style={{ margin: 0, fontSize: 9, color: muted, fontWeight: 600 }}>
              © 2026 The Squad by Gameday Sports<br />team@thesquad.pro
            </p>
          </div>
        </div>
      </footer>

      {/* Install dialog */}
      {showInstall && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 999, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', padding: 16, justifyContent: 'center' }} onClick={() => setShowInstall(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="install-dialog-title" style={{ width: '100%', maxHeight: '100%', overflowY: 'auto', maxWidth: 480, background: surface, borderRadius: 24, padding: '28px 24px', border: `1px solid ${border}` }} onClick={e => e.stopPropagation()}>
            <p id="install-dialog-title" style={{ fontSize: 18, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '-0.02em', margin: '0 0 6px', textAlign: 'center', color: text }}>Add to Home Screen</p>
            <p style={{ fontSize: 12, color: muted, textAlign: 'center', margin: '0 0 24px' }}>Install for offline access</p>
            {installed ? <p style={{ textAlign: 'center', color: text }}>Your schedule is available in this installed app.</p> :
              installPrompt && guide !== 'ios' && guide !== 'android' ? <button style={S.btn('#22c55e')} onClick={installSchedule}>Install Schedule App</button> :
              (guide === 'ios' || (guide !== 'android' && isIOS)) ? (
              [{ n: '1', i: '⬆️', t: 'Tap the Share button in Safari' }, { n: '2', i: '➕', t: 'Tap "Add to Home Screen"' }, { n: '3', i: '✅', t: 'Tap "Add"' }].map(s => (
                <div key={s.n} style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 16 }}>
                  <div style={{ width: 30, height: 30, borderRadius: '50%', background: RED, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 900, color: '#fff', flexShrink: 0 }}>{s.n}</div>
                  <p style={{ margin: 0, fontSize: 13, color: text }}><span style={{ marginRight: 6 }}>{s.i}</span>{s.t}</p>
                </div>
              ))
            ) : (
              <p style={{ textAlign: 'center', color: muted, fontSize: 13 }}>{guide === 'android' || /android/i.test(navigator.userAgent) ? 'Open this schedule in Chrome. Tap the menu (⋮), then Add to Home screen and Install or Create shortcut.' : 'In Chrome or Edge, open the browser menu and choose the option to install this page as an app. In Safari on Mac, choose File → Add to Dock.'}</p>
            )}
            <button onClick={() => setShowInstall(false)} style={{ width: '100%', marginTop: 20, background: 'transparent', border: `1px solid ${border}`, borderRadius: 14, height: 44, color: muted, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
