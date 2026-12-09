
"use client";

import {ArrivalLabel} from '@/components/events/ArrivalTime';
import { useAttendancePlayers } from '@/hooks/use-attendance-players';
import { useClockFormat } from '@/hooks/use-clock-format';
import { familyScheduleColors } from '@/lib/family-schedule-colors';
import { useFamilySchedule } from '@/hooks/use-family-schedule';
import { SchedulePrint } from '@/components/events/SchedulePrint';
import { EventDetailDialog as ActivityDetails } from "../events/EventDetailDialog";
import { ScheduleActivity } from "../events/ScheduleActivity";

import { ActivityKit } from '@/components/events/ActivityKit';
import { dateWindow, useScheduleWindow } from '@/hooks/use-schedule-window';
import { useActionReady } from '@/hooks/use-action-ready';
import { formatActivityTime } from '@/lib/format-activity-time';
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { eventDate, expandTournamentMatches } from '@/lib/team-home-events';
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  startOfWeek, 
  endOfWeek, 
  eachDayOfInterval, 
  isSameMonth, 
  isSameDay, 
  addDays,
  addMonths, 
  subMonths,
  isToday,
  isWithinInterval,
  startOfDay,
  endOfDay
} from 'date-fns';
import { 
  ChevronLeft, 
  ChevronRight, 
  Flag,
  Dumbbell,
  Calendar as CalendarIcon, 
  Filter, 
  LayoutGrid, 
  List, 
  MapPin, 
  Clock, 
  X,
  Info,
  CalendarDays,
  Users,
  Shield,
  Trophy,
  Zap,
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Trash2,
  Plus,
  ExternalLink,
  FileSignature,
  Loader2,
  Eye,
  Check,
  Copy,
  Smartphone,
  ChevronDown
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useTeam, TeamEvent, EventType } from '@/components/providers/team-provider';
import { downloadICS } from '@/lib/calendar-utils';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { 
  Dialog, 
  DialogClose,
  DialogContent, 
  DialogTitle,
  DialogHeader,
  DialogTrigger,
  DialogDescription,
  DialogFooter
} from '@/components/ui/dialog';
import { useToast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { WeatherPulse } from '@/components/WeatherPulse';
import { useCollection, useMemoFirebase } from '@/firebase';
import { collection, limit, orderBy, query } from '@/firebase/season-firestore';
import { rsvpParticipantId } from '@/lib/team-rsvp-policy';
import { calendarDateLabel, calendarEventIsComplete, calendarEventDate, calendarEventIsUpcoming } from '@/lib/calendar-event-date';

const EVENT_TYPE_ICONS: Record<EventType, typeof Flag> = { game: Flag, practice: Dumbbell, meeting: Users, tournament: Trophy, other: CalendarDays };

const EVENT_TYPE_COLORS: Record<EventType, string> = {
  game: 'bg-primary border-primary text-white',
  practice: 'bg-emerald-600 border-emerald-600 text-white',
  meeting: 'bg-amber-500 border-amber-500 text-white',
  tournament: 'bg-black border-black text-white',
  other: 'bg-slate-600 border-slate-600 text-white',
};

const formatDateRange = (start: string | Date, end?: string | Date) => {
  const startDate = calendarEventDate(start);
  if (!startDate) return 'Date unavailable';
  if (!end) return format(startDate, 'MMM dd');
  const endDate = calendarEventDate(end);
  if (!endDate) return format(startDate, 'MMM dd');
  if (isSameDay(startDate, endDate)) return format(startDate, 'MMM dd');
  
  if (startDate.getMonth() === endDate.getMonth()) {
    return `${format(startDate, 'MMM d')} - ${format(endDate, 'd')}`;
  }
  return `${format(startDate, 'MMM d')} - ${format(endDate, 'MMM d')}`;
};

// ─────────────────────────────────────────────────────────────────────────────
// Offline Schedule & Task List — Accordion CTA
// ─────────────────────────────────────────────────────────────────────────────
function ScheduleAppBanner({ onOpen }: { onOpen: () => void }) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div
      className="relative overflow-hidden rounded-3xl border border-white/10 transition-all duration-300"
      style={{ background: 'linear-gradient(135deg, #09090b 0%, #1c1030 40%, #0f172a 100%)' }}
    >
      {/* Decorative background orbs */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-16 -left-16 h-64 w-64 rounded-full opacity-20 blur-3xl" style={{ background: 'radial-gradient(circle, #7c3aed, transparent 70%)' }} />
        <div className="absolute -bottom-10 -right-10 h-48 w-48 rounded-full opacity-15 blur-3xl" style={{ background: 'radial-gradient(circle, #3b82f6, transparent 70%)' }} />
        <div className="absolute inset-0 opacity-5" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.3) 1px, transparent 1px)', backgroundSize: '32px 32px' }} />
      </div>

      {/* ── Always-visible accordion header ── */}
      <button
        onClick={() => setIsExpanded(prev => !prev)}
        className="relative z-10 w-full flex items-center justify-between gap-4 px-6 py-5 text-left group"
      >
        <div className="flex items-center gap-4 min-w-0">
          {/* Icon with pulse dot */}
          <div className="relative shrink-0">
            <div className="h-11 w-11 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center shadow-lg">
              <Smartphone className="h-5 w-5 text-white" />
            </div>
            <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-violet-500 border-2 border-black/30" />
            </span>
          </div>

          {/* Headline block */}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-0.5">
              <span className="inline-flex items-center gap-1 bg-violet-500/20 border border-violet-400/30 text-violet-300 text-[8px] font-black uppercase tracking-[0.2em] rounded-full px-2.5 py-0.5">
                <Zap className="h-2 w-2" /> New Feature
              </span>
              <span className="text-[8px] font-black uppercase tracking-widest text-white/30 hidden sm:inline">Installable · Works Offline</span>
            </div>
            <h2 className="text-base md:text-lg md:leading-7 font-black uppercase tracking-tight text-white leading-tight">
              Offline Schedule &amp; Task List
              <span className="ml-2 text-transparent bg-clip-text" style={{ backgroundImage: 'linear-gradient(90deg, #a78bfa, #60a5fa)' }}>— Always With You</span>
            </h2>
            <p className="text-[10px] text-white/40 mt-0.5 font-medium hidden sm:block">
              Tap to learn more about your free schedule app &amp; to-do list →
            </p>
          </div>
        </div>

        {/* Expand/collapse chevron */}
        <ChevronDown
          className={cn(
            'h-5 w-5 text-white/40 shrink-0 transition-transform duration-300',
            isExpanded && 'rotate-180'
          )}
        />
      </button>

      {/* ── Expandable body ── */}
      <div
        className={cn(
          'overflow-hidden transition-all duration-500 ease-in-out',
          isExpanded ? 'max-h-[900px] opacity-100' : 'max-h-0 opacity-0'
        )}
      >
        <div className="relative z-10 border-t border-white/10 px-6 pb-6 pt-5 flex flex-col md:flex-row items-start gap-6 md:gap-10">

          {/* Icon cluster */}
          <div className="shrink-0 flex items-center gap-3">
            <div className="relative">
              <div className="h-16 w-16 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/20 flex items-center justify-center shadow-2xl ring-1 ring-white/5">
                <Smartphone className="h-8 w-8 text-white" />
              </div>
              <span className="absolute -top-1 -right-1 flex h-4 w-4">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-4 w-4 bg-violet-500 border-2 border-black/30" />
              </span>
            </div>
            <div className="flex flex-col gap-2 opacity-60">
              <div className="h-8 w-8 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center"><CalendarDays className="h-4 w-4 text-violet-300" /></div>
              <div className="h-8 w-8 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center"><CheckCircle2 className="h-4 w-4 text-emerald-400" /></div>
            </div>
          </div>

          {/* Text content */}
          <div className="flex-1 min-w-0 space-y-4">
            <div>
              <h3 className="text-xl md:text-2xl font-black uppercase tracking-tighter text-white leading-tight">
                Your Schedule &amp; To-Dos,{' '}
                <span className="text-transparent bg-clip-text" style={{ backgroundImage: 'linear-gradient(90deg, #a78bfa, #60a5fa)' }}>Always With You</span>
              </h3>
              <p className="text-xs font-medium text-white/50 mt-1.5 leading-relaxed max-w-md">
                One app, two superpowers. Never miss a game and never forget a task — all synced live from the dashboard, even offline.
              </p>

              {/* To-Do callout strip */}
              <div className="mt-3 flex items-start gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3">
                <span className="text-2xl leading-none mt-0.5">✅</span>
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-emerald-300 leading-tight">Includes a Built-In To-Do List — Free!</p>
                  <p className="text-[11px] text-white/50 mt-0.5 leading-relaxed">Track gear, drills, and team tasks right inside the app. Check things off on game day, add new ones in seconds. No extra app needed.</p>
                </div>
              </div>
            </div>

            {/* Feature columns */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white/5 border border-violet-400/20 rounded-2xl p-3 space-y-1">
                <div className="flex items-center gap-2"><span className="text-base">📅</span><span className="text-[10px] font-black uppercase tracking-wider text-violet-300">My Schedule</span></div>
                <p className="text-[10px] text-white/40 leading-relaxed">Live-synced team events, game times, locations, and opponent details — all in one glance.</p>
              </div>
              <div className="bg-white/5 border border-emerald-400/20 rounded-2xl p-3 space-y-1">
                <div className="flex items-center gap-2"><span className="text-base">✅</span><span className="text-[10px] font-black uppercase tracking-wider text-emerald-300">To-Do List</span></div>
                <p className="text-[10px] text-white/40 leading-relaxed">Personal task manager built for athletes. Check off gear, drills, or team assignments on the go.</p>
              </div>
            </div>

            {/* Feature pills */}
            <div className="flex flex-wrap gap-2">
              <a href="/schedule-app?install=1" className="inline-flex items-center gap-1.5 bg-white/5 border border-white/10 text-white/80 hover:bg-white/15 text-[9px] font-black uppercase tracking-wide rounded-full px-3 py-1.5">📲 Install to Home Screen</a>
              {[{ icon: '🔌', label: 'Offline Ready' }, { icon: '🔄', label: 'Auto-Syncs' }, { icon: '🔔', label: 'Stay Updated' }].map(f => (
                <span key={f.label} className="inline-flex items-center gap-1.5 bg-white/5 border border-white/10 text-white/60 text-[9px] font-black uppercase tracking-wide rounded-full px-3 py-1.5">
                  <span>{f.icon}</span> {f.label}
                </span>
              ))}
            </div>
          </div>

          {/* CTA Buttons */}
          <div className="flex flex-col gap-3 shrink-0 w-full md:w-auto">
            <button
              onClick={onOpen}
              className="group relative overflow-hidden h-14 px-8 rounded-2xl font-black text-xs uppercase tracking-widest text-white transition-all duration-200 active:scale-95 shadow-2xl"
              style={{ background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 50%, #4f46e5 100%)' }}
            >
              <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-linear-to-r from-transparent via-white/20 to-transparent pointer-events-none" />
              <span className="relative flex items-center gap-2">
                <Smartphone className="h-4 w-4" />
                Open Schedule App
                <ArrowUpRight className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </span>
            </button>

            <a href="/schedule-app?install=1" className="flex items-center gap-2 justify-center p-3 rounded-2xl bg-white/5 hover:bg-white/15 border border-white/10">
              <span className="text-lg">📲</span>
              <span className="text-[9px] font-black uppercase tracking-wider text-white/50 text-center leading-relaxed">
                Install App to Home Screen<br />
                <span className="text-white/30 normal-case font-medium">Works offline on iOS &amp; Android</span>
              </span>
            </a>
          </div>
        </div>

        {/* Bottom ticker */}
        <div className="relative z-10 border-t border-white/5 bg-white/2 px-6 py-3 flex items-center gap-6 overflow-hidden">
          <div className="flex items-center gap-2 shrink-0">
            <div className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-[9px] font-black uppercase tracking-[0.2em] text-emerald-400">Live Sync Active</span>
          </div>
          <div className="flex items-center gap-8 overflow-hidden">
            <a href="/schedule-app?install=ios" className="text-[9px] font-black uppercase tracking-widest text-white/60 shrink-0">iOS Safari</a>
            <a href="/schedule-app?install=android" className="text-[9px] font-black uppercase tracking-widest text-white/60 shrink-0">Android Chrome</a>
            {['My Schedule', 'To-Do List', 'Offline Ready', 'Auto-Sync'].map((item, i) => (
              <span key={i} className="text-[9px] font-black uppercase tracking-widest text-white/20 shrink-0">{item}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}


function EventItem({ event, teams, labels, onClick, complete }: { complete: boolean; labels?: React.ReactNode; event: TeamEvent, teams: any[], onClick: () => void }) {
  const clockMode = useClockFormat();
  const team = teams.find(t => t.id === event.teamId);
  return (
    <Card 
      className="rounded-2xl border-none shadow-sm ring-1 ring-black/5 hover:shadow-lg transition-all cursor-pointer overflow-hidden group bg-white"
      data-calendar-event-id={event.id}
      data-calendar-event-team-id={event.teamId}
      onClick={onClick}
    >
      <div className={cn("h-1.5 w-full", EVENT_TYPE_COLORS[event.eventType || 'other'])} />
      <CardContent className="p-4 flex items-center gap-4">
        <div className="h-12 w-12 rounded-xl bg-muted/30 flex items-center justify-center shrink-0 border">
          <Avatar className="h-8 w-8 rounded-lg">
            <AvatarImage src={team?.teamLogoUrl} />
            <AvatarFallback className="font-black text-[10px] bg-white">{team?.name?.[0] || 'T'}</AvatarFallback>
          </Avatar>
        </div>
        <div className="min-w-0 flex-1">
          {labels}
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="outline" className="text-[7px] font-black uppercase px-1.5 h-4 border-none bg-muted/50">{event.eventType}</Badge>
            <span className="ml-auto text-base font-bold tabular-nums text-foreground">{formatActivityTime(event.startTime, clockMode)}</span>
            {event.isLeagueGame && (
              <Badge className={cn("text-[7px] font-black uppercase px-1.5 h-4 border-none", event.isHome ? "bg-primary text-white" : "bg-black text-white")}>
                {event.isHome ? 'HOME' : 'AWAY'}
              </Badge>
            )}
          </div>
          <h4 className="font-black text-sm uppercase truncate group-hover:text-primary transition-colors text-foreground">{event.title}</h4>
          <ArrivalLabel event={event}/>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            {complete && <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground"><Check aria-hidden="true" className="h-3 w-3" />Complete</span>}
            {event.location && (
              <p className="text-[9px] font-medium text-muted-foreground truncate uppercase flex items-center gap-1">
                <MapPin className="h-2 w-2" /> {event.location}
              </p>
            )}
            {/* League/Program label — most important for multi-league coaches */}
            {event.leagueName && (
              <span className="ml-auto shrink-0 text-[8px] font-black uppercase tracking-widest bg-primary/10 text-primary px-2 py-0.5 rounded-full border border-primary/20">
                {event.leagueName}
              </span>
            )}
            {!event.leagueName && team?.name && (
              <span className="ml-auto shrink-0 text-[8px] font-black uppercase tracking-widest bg-muted/60 text-muted-foreground px-2 py-0.5 rounded-full border">
                {team.name}
              </span>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}



function EventDetailDialog({ event, isOpen, onOpenChange }: { event: TeamEvent | null, isOpen: boolean, onOpenChange: (open: boolean) => void }) {
  const clockMode = useClockFormat();
  const isDemo = !!(event as any)?.isDemo;
  const { updateRSVP, user,  isParent, isPlayer, isStaff, members, teams, getMember } = useTeam();
  const myChildren = useAttendancePlayers();
  const [pendingStatus, setPendingStatus] = useState<Record<string, string>>({});

  if (!event) return null;

  const handleRSVP = async (participantId: string, status: string) => {
    setPendingStatus(prev => ({ ...prev, [participantId]: status }));
    try {
      await updateRSVP(event.id, status, event.teamId, participantId);
    } finally {
      // Clear pending status after a short delay to allow Firestore to sync
      setTimeout(() => {
        setPendingStatus(prev => {
          const next = { ...prev };
          delete next[participantId];
          return next;
        });
      }, 1000);
    }
  };

  const team = teams.find(t => t.id === event.teamId);
  const relevantParticipants = [
    // Guardian profile authority is child-only even when legacy memberships
    // also look player-like. Keep the participant identity aligned with the
    // authenticated team-member record used by the RSVP API.
    ...(isParent ? [] : [{ id: user?.id, name: 'You', isChild: false }]),
    ...(isParent ? (myChildren || []).filter(c => c.joinedTeamIds?.includes(event.teamId)).map(c => ({ id: rsvpParticipantId(c), name: c.firstName, isChild: true })) : [])
  ];

  const attendees = Object.entries(event.userRsvps || {}).filter(([id]) => isStaff || relevantParticipants.some(person => person.id === id)).map(([uid, status]) => {
    const member = getMember(uid);
    return { name: member?.name || 'Unknown', status, avatar: member?.avatar, position: member?.position };
  });

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent hideClose className="sm:max-w-4xl p-0 sm:rounded-[2.5rem] rounded-t-4xl border-none shadow-2xl bg-white text-foreground flex flex-col max-h-[92dvh] sm:max-h-[85vh] overflow-hidden">
        <DialogTitle className="sr-only">Event Details: {event.title}</DialogTitle>
        <div className="absolute right-3 top-3 z-50">
          <DialogClose aria-label="Close event details" className="activity-dialog-close">
              <X aria-hidden="true" size={20} strokeWidth={3} />
            </DialogClose>
        </div>
        <div className="flex flex-col lg:flex-row flex-1 overflow-y-auto lg:overflow-hidden">
          {/* LEFT PANEL: ELITE STATUS & RSVP */}
          <div className="w-full lg:w-2/5 flex flex-col text-white bg-black p-8 relative shrink-0 lg:h-full h-auto">
            <div className="absolute top-0 right-0 p-8 opacity-10 -rotate-12 pointer-events-none">
              <Zap className="h-48 w-48" />
            </div>
            
            <div className="space-y-6 relative z-10 lg:overflow-y-auto overflow-visible custom-scrollbar pr-2">
              <div className="flex gap-2 mb-4 flex-wrap">
                <Badge className="uppercase font-black tracking-widest text-[9px] h-6 px-3 bg-primary text-white border-none">{(event.eventType || 'other').toUpperCase()}</Badge>
                {event.isLeagueGame && (
                  <Badge className={cn("uppercase font-black tracking-widest text-[9px] h-6 px-3 border-none", event.isHome ? "bg-white text-black" : "bg-primary/20 text-white")}>
                    {event.isHome ? 'HOME' : 'AWAY'}
                  </Badge>
                )}
                {(event as any).leagueName && (
                  <Badge className="uppercase font-black tracking-widest text-[9px] h-6 px-3 bg-white/10 text-white border border-white/20">
                    {(event as any).leagueName}
                  </Badge>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-[10px] font-black uppercase text-primary tracking-[0.3em]">{team?.name || 'SQUAD OPERATIONS'}</p>
                <h2 className="text-4xl font-black tracking-tighter leading-tight uppercase italic">{event.title}</h2>
              </div>

              <div className="bg-white/5 p-5 rounded-4xl border border-white/10 space-y-4 font-bold text-sm shadow-inner mt-8">
                <div className="flex items-center gap-4 text-white/80"><CalendarDays className="h-5 w-5 text-primary" />{formatDateRange(event.date, event.endDate)}</div>
                <div className="flex items-center gap-4 text-white/80"><Clock className="h-5 w-5 text-primary" />{formatActivityTime(event.startTime, clockMode)}</div>
                <ArrivalLabel event={event}/>
                <div className="flex items-center gap-4 text-white/80"><MapPin className="h-5 w-5 text-primary" /><span className="truncate">{event.location}</span></div>
                <ActivityKit event={event} />
              </div>
              
              <div className="pt-8 border-t border-white/10 space-y-6">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-black uppercase text-white/40 tracking-[0.2em]">Attendance</p>
                  <Badge variant="outline" className="border-white/10 text-white/40 font-black text-[8px] h-5 uppercase">Status</Badge>
                </div>
                
                <div className="space-y-4">
                  {relevantParticipants.map((p) => {
                    const currentRsvp = pendingStatus[p.id || ''] || event.userRsvps?.[p.id || ''] || 'no_response';
                    const isPending = !!pendingStatus[p.id || ''];

                    return (
                      <div key={p.id || 'you'} className="space-y-4 p-5 bg-white/5 rounded-4xl border border-white/10 group hover:border-white/20 transition-all">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black uppercase text-primary tracking-widest flex items-center gap-2">
                            <span className={cn("h-1.5 w-1.5 rounded-full bg-primary inline-block", isPending && "animate-ping")} />
                            {p.name === 'You' ? 'Your RSVP' : `${p.name}'s RSVP`}
                          </span>
                          <Badge className={cn(
                            "text-[8px] font-black uppercase border-none h-5 px-3 shadow-lg transition-colors", 
                            currentRsvp === 'going' ? "bg-green-500 text-white" : 
                            currentRsvp === 'maybe' ? "bg-amber-400 text-black" : 
                            (currentRsvp === 'declined' || currentRsvp === 'no') ? "bg-red-500 text-white" : 
                            "bg-white/10 text-white/40"
                          )}>
                            {isPending && <Loader2 className="h-2 w-2 animate-spin mr-1 inline" />}
                            {currentRsvp === 'no' ? 'DECLINED' : currentRsvp.replace('_', ' ').toUpperCase()}
                          </Badge>
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                          <Button 
                            variant="outline" 
                            disabled={isPending}
                            className={cn(
                              "h-12 rounded-2xl font-black text-xs uppercase transition-all tracking-widest border-2", 
                              currentRsvp === 'going' ? "bg-green-600 border-none text-white shadow-xl shadow-green-600/20 active:scale-95" : "bg-white/5 border-white/10 hover:border-green-500/50 hover:bg-green-500/5"
                            )} 
                            onClick={() => handleRSVP(p.id!, 'going')}
                          >
                            Going
                          </Button>
                          <div className="grid grid-cols-2 gap-2">
                            <Button 
                              variant="outline" 
                              disabled={isPending}
                              className={cn(
                                "h-11 rounded-2xl font-black text-[10px] uppercase transition-all tracking-widest border-2", 
                                currentRsvp === 'maybe' ? "bg-amber-400 text-black border-none shadow-lg shadow-amber-400/20 active:scale-95" : "bg-white/5 border-white/10 hover:border-amber-400/50 hover:bg-amber-400/5"
                              )} 
                              onClick={() => handleRSVP(p.id!, 'maybe')}
                            >
                              Maybe
                            </Button>
                            <Button 
                              variant="outline" 
                              disabled={isPending}
                              className={cn(
                                "h-11 rounded-2xl font-black text-[10px] uppercase transition-all tracking-widest border-2", 
                                (currentRsvp === 'declined' || currentRsvp === 'no') ? "bg-red-600 text-white border-none shadow-lg shadow-red-600/20 active:scale-95" : "bg-white/5 border-white/10 hover:border-red-500/50 hover:bg-red-500/5"
                              )} 
                              onClick={() => handleRSVP(p.id!, 'declined')}
                            >
                              Decline
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: TABS & INTELLIGENCE */}
          <div className="flex-1 bg-white lg:overflow-hidden overflow-visible flex flex-col h-auto lg:h-full min-h-[500px] lg:min-h-0">
            <Tabs defaultValue="brief" className="flex flex-col h-full">
              <div className="shrink-0 px-4 pt-5 sm:px-8 sm:pt-8">
                <TabsList aria-label="Activity sections" className="grid h-auto w-full grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-1 rounded-2xl border bg-muted/50 p-1">
                  <TabsTrigger value="brief" className="min-h-11 min-w-0 whitespace-normal rounded-xl px-2 py-2 text-center text-xs font-semibold leading-tight data-[state=active]:bg-foreground data-[state=active]:text-background">Brief</TabsTrigger>
                  <TabsTrigger value="matches" className="min-h-11 min-w-0 whitespace-normal rounded-xl px-2 py-2 text-center text-xs font-semibold leading-tight data-[state=active]:bg-foreground data-[state=active]:text-background" disabled={!event.isTournament}>Matches</TabsTrigger>
                  <TabsTrigger value="roster" className="min-h-11 min-w-0 whitespace-normal rounded-xl px-2 py-2 text-center text-xs font-semibold leading-tight data-[state=active]:bg-foreground data-[state=active]:text-background">Attendance</TabsTrigger>
                </TabsList>
              </div>

              <div className="flex-1 lg:overflow-y-auto overflow-visible custom-scrollbar px-8 pb-8 pt-4">
                <TabsContent value="brief" className="space-y-8 mt-0 animate-in fade-in duration-300">
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="bg-primary/10 p-2 rounded-xl text-primary"><Info className="h-5 w-5" /></div>
                      <h3 className="text-xs font-black uppercase tracking-widest text-foreground">Event details</h3>
                    </div>
                    <div className="bg-muted/30 p-8 rounded-[2.5rem] border-2 border-dashed">
                      {event.isTournamentMatch ? (
                        <div className="space-y-4">
                           <div className="flex items-center justify-between border-b pb-4 border-muted">
                              <span className="text-[10px] font-black uppercase text-primary">Competition Bracket</span>
                              <span className="text-sm font-black uppercase text-foreground">{event.round || 'Tournament Match'}</span>
                           </div>
                           <div className="flex flex-col gap-1">
                              <span className="text-[10px] font-black uppercase text-muted-foreground">Scouting notes</span>
                              <p className="text-base font-medium text-foreground/80 leading-relaxed italic">
                                "Squad is scheduled for high-intensity bracket progression. Review tactical marks."
                              </p>
                           </div>
                        </div>
                      ) : (
                        <p className="text-base font-medium text-foreground/80 leading-relaxed italic">
                          "{event.description || 'No specific coordination notes provided for this deployment.'}"
                        </p>
                      )}
                    </div>
                  </div>

                  <WeatherPulse location={event.location} isDemo={isDemo} />
                </TabsContent>

                <TabsContent value="matches" className="space-y-6 mt-0 animate-in fade-in duration-300">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="bg-primary/10 p-2 rounded-xl text-primary"><Trophy className="h-5 w-5" /></div>
                      <h3 className="text-xs font-black uppercase tracking-widest text-foreground">Competition Itinerary</h3>
                    </div>
                    <Badge variant="outline" className="font-black text-[9px] border-primary/20 text-primary uppercase h-6 px-3">{event.tournamentGames?.length || 0} Matches</Badge>
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    {event.tournamentGames?.map((game: any) => (
                      <Card key={game.id} className="rounded-4xl border-none shadow-sm ring-1 ring-black/5 bg-white overflow-hidden p-6 space-y-4 transition-all hover:shadow-md group">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <Badge className="bg-black text-white border-none text-[8px] font-black uppercase px-2.5 h-6 tracking-widest">{formatActivityTime(game.time, clockMode)}</Badge>
                            {game.round && <Badge variant="outline" className="bg-muted text-foreground border-none text-[8px] font-black uppercase px-3 h-5">{game.round}</Badge>}
                          </div>
                          {game.isCompleted && (
                            <div className="flex items-center gap-1.5">
                              <div className="h-1.5 w-1.5 rounded-full bg-red-600 animate-pulse" />
                              <span className="text-[10px] font-black text-foreground uppercase tracking-wider">Final details</span>
                            </div>
                          )}
                        </div>
                        <div className="grid grid-cols-7 items-center gap-4 text-center">
                          <div className="col-span-3 min-w-0">
                            <p className="font-black text-[10px] uppercase truncate opacity-50 mb-1">{game.team1}</p>
                            <p className={cn("text-3xl font-black tracking-tighter", game.isCompleted && game.score1 > game.score2 ? "text-primary scale-110" : "text-foreground")}>{game.score1}</p>
                          </div>
                          <div className="col-span-1 opacity-10 font-black text-xs uppercase italic">vs</div>
                          <div className="col-span-3 min-w-0">
                            <p className="font-black text-[10px] uppercase truncate opacity-50 mb-1">{game.team2}</p>
                            <p className={cn("text-3xl font-black tracking-tighter", game.isCompleted && game.score2 > game.score1 ? "text-primary scale-110" : "text-foreground")}>{game.score2}</p>
                          </div>
                        </div>
                        {game.location && (
                          <div className="pt-4 border-t border-muted/50 flex items-center justify-center gap-2 group-hover:scale-105 transition-transform">
                            <MapPin className="h-3 w-3 text-primary opacity-50" />
                            <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest">{game.location}</span>
                          </div>
                        )}
                      </Card>
                    ))}
                    {(!event.tournamentGames || event.tournamentGames.length === 0) && (
                      <div className="text-center py-20 bg-muted/10 rounded-[2.5rem] border-2 border-dashed opacity-30">
                        <Trophy className="h-12 w-12 mx-auto mb-4" />
                        <p className="text-[10px] font-black uppercase tracking-widest italic">Game details are coming soon.</p>
                      </div>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="roster" className="space-y-6 mt-0 animate-in fade-in duration-300">
                  <div className="flex items-center gap-3">
                    <div className="bg-primary/10 p-2 rounded-xl text-primary"><Users className="h-5 w-5" /></div>
                    <h3 className="text-xs font-black uppercase tracking-widest text-foreground">Attendance Pulse</h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {attendees.length > 0 ? attendees.map((att, idx) => (
                      <div key={idx} className="flex items-center justify-between p-4 bg-muted/20 rounded-2xl border transition-all hover:bg-white hover:shadow-sm">
                        <span className="text-[10px] font-black uppercase truncate text-foreground pr-2">{att.name}</span>
                        <Badge className={cn(
                          "text-[7px] font-black uppercase border-none h-5 px-2 tracking-widest",
                          att.status === 'going' ? "bg-green-600 text-white" : 
                          att.status === 'maybe' ? "bg-amber-400 text-black" : 
                          (att.status === 'declined' || att.status === 'no') ? "bg-red-600 text-white" : 
                          "bg-muted text-muted-foreground"
                        )}>
                          {att.status === 'no' ? 'DECLINED' : att.status.toUpperCase()}
                        </Badge>
                      </div>
                    )) : (
                      <div className="col-span-full py-20 text-center opacity-30 italic text-[10px] font-black uppercase">No squad responses recorded.</div>
                    )}
                  </div>
                </TabsContent>
              </div>
            </Tabs>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CalendarSubscriptionDialog() {
  const { getCalendarFeedUrl } = useTeam();
  const { toast } = useToast();
  const [url, setUrl] = useState<string | null>(null);
  const [feedType, setFeedType] = useState<'team' | null>(null);
  const [loading, setLoading] = useState(false);
  const handleGenerate = async (type: 'team', action: 'create' | 'rotate' | 'revoke' = 'create') => {
    setLoading(true);
    try {
      const feedUrl = await getCalendarFeedUrl(type, undefined, undefined, action);
      if (feedUrl) {
        setUrl(feedUrl);
        setFeedType(type);
        toast({ title: 'Calendar link ready', description: 'Choose your calendar app below, or copy the link.' });
      } else if (action === 'revoke') {
        setUrl(null);
        setFeedType(null);
        toast({ title: 'Feed Revoked', description: 'This subscription link can no longer access your schedule.' });
      }
    } catch (e) {
      toast({ 
        title: "Calendar subscription failed",
        description: e instanceof Error ? e.message : 'Please try again.',
        variant: "destructive" 
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog onOpenChange={(open) => { if(!open) { setUrl(null); setFeedType(null); } }}>
      <DialogTrigger asChild>
        <Button variant="outline" className="rounded-xl h-11 border-2 font-black uppercase text-[10px] tracking-widest gap-2 text-foreground">
          <CalendarDays className="h-4 w-4" /> Subscribe
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl bg-white">

        <div className="p-8 space-y-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-8 opacity-5 -rotate-12 pointer-events-none">
            <Zap className="h-40 w-40 text-primary" />
          </div>
          
          <DialogHeader className="relative z-10">
            <DialogTitle className="text-3xl font-black uppercase tracking-tighter leading-none text-foreground">Synchronize Device</DialogTitle>
            <DialogDescription className="text-[10px] font-black uppercase tracking-widest text-primary pt-2">
              Cross-Platform Tactical Bridging
            </DialogDescription>
            <p className="text-xs font-medium text-muted-foreground leading-relaxed pt-2">
              Sync your squad's deployment schedule directly into iOS, Google, or Outlook calendars with a high-reliability encrypted feed.
            </p>
          </DialogHeader>

          <div className="space-y-6 relative z-10">
            {!url ? (
              <>
                <div className="space-y-2">
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Choose Your Feed</p>
                  <div className="grid grid-cols-1 gap-3">
                    <button
                      onClick={() => handleGenerate('team')}
                      disabled={loading}
                      className="group relative h-16 rounded-2xl bg-black text-white font-black uppercase text-[10px] tracking-widest shadow-xl shadow-black/10 active:scale-[0.98] transition-all flex items-center justify-between px-6 disabled:opacity-50"
                    >
                      <div className="flex items-center gap-3">
                        {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <CalendarDays className="h-5 w-5 text-primary" />}
                        <div className="text-left">
                          <p className="text-xs font-black">Current Squad</p>
                          <p className="text-[8px] font-medium opacity-50 normal-case">Events for your active team only</p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 opacity-40 group-hover:opacity-100 transition-opacity" />
                    </button>

                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-5">
                <div className="flex items-center gap-3">
                  <div className="h-8 w-8 rounded-full bg-green-500 flex items-center justify-center shrink-0">
                    <Check className="h-4 w-4 text-white" />
                  </div>
                  <div>
                    <p className="text-sm font-black uppercase text-foreground">Feed Ready</p>
                    <p className="text-[9px] font-medium text-muted-foreground">Tap your calendar app below to sync instantly</p>
                  </div>
                </div>

                <div className="space-y-3">
                  {/* Google Calendar */}
                  <a
                    href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(url)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-4 p-4 rounded-2xl border-2 hover:border-primary hover:bg-primary/2 transition-all active:scale-[0.98] cursor-pointer group"
                  >
                    <div className="h-10 w-10 rounded-xl bg-white shadow-md flex items-center justify-center shrink-0 border">
                      <svg viewBox="0 0 24 24" className="h-5 w-5"><path fill="#4285F4" d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12s4.48 10 10 10 10-4.48 10-10z"/><path fill="white" d="M12 6v6l4 2-4-8z" opacity="0"/><path fill="#34A853" d="M16.93 15.4L12 12V6h2v5.58l4.27 2.46-.34.59z" opacity="0"/><rect fill="#4285F4" x="10" y="10" width="4" height="4"/><path fill="#FBBC04" d="M6 8h12v2H6z"/><path fill="#34A853" d="M8 10h8v8H8z" opacity=".3"/><text x="12" y="17" textAnchor="middle" fill="white" fontSize="7" fontWeight="bold">G</text></svg>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-black uppercase text-foreground">Google Calendar</p>
                      <p className="text-[9px] text-muted-foreground font-medium">Opens Google Calendar directly — click "Add"</p>
                    </div>
                    <ExternalLink className="h-4 w-4 text-muted-foreground/40 group-hover:text-primary transition-colors shrink-0" />
                  </a>

                  {/* Apple / iOS Calendar */}
                  <a
                    href={`webcal://${url.replace(/^https?:\/\//, '')}`}
                    className="flex items-center gap-4 p-4 rounded-2xl border-2 hover:border-primary hover:bg-primary/2 transition-all active:scale-[0.98] cursor-pointer group"
                  >
                    <div className="h-10 w-10 rounded-xl bg-white shadow-md flex items-center justify-center shrink-0 border">
                      <CalendarDays className="h-5 w-5 text-blue-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-black uppercase text-foreground">Apple Calendar</p>
                      <p className="text-[9px] text-muted-foreground font-medium">iOS & macOS — tap "Subscribe" when prompted</p>
                    </div>
                    <ExternalLink className="h-4 w-4 text-muted-foreground/40 group-hover:text-primary transition-colors shrink-0" />
                  </a>

                  {/* Outlook */}
                  <a
                    href={`https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(url)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-4 p-4 rounded-2xl border-2 hover:border-primary hover:bg-primary/2 transition-all active:scale-[0.98] cursor-pointer group"
                  >
                    <div className="h-10 w-10 rounded-xl bg-white shadow-md flex items-center justify-center shrink-0 border">
                      <svg viewBox="0 0 24 24" className="h-5 w-5"><path fill="#0078D4" d="M12 2L2 7v10l10 5 10-5V7L12 2zm0 2.18L20 8v8l-8 4-8-4V8l8-3.82z"/><text x="12" y="16" textAnchor="middle" fill="#0078D4" fontSize="8" fontWeight="bold">O</text></svg>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-black uppercase text-foreground">Outlook Calendar</p>
                      <p className="text-[9px] text-muted-foreground font-medium">Microsoft Outlook — click "Import" when prompted</p>
                    </div>
                    <ExternalLink className="h-4 w-4 text-muted-foreground/40 group-hover:text-primary transition-colors shrink-0" />
                  </a>
                </div>

                {/* Manual fallback */}
                <div className="pt-2 border-t border-dashed">
                  <p className="text-[9px] font-black uppercase text-muted-foreground mb-2">Or copy URL manually</p>
                  <button type="button" onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(url);
                        toast({ title: 'Link copied' });
                      } catch {
                        toast({ title: 'Select the link below and copy it manually.' });
                      }
                    }}
                    className="flex items-center gap-2 p-3 bg-muted/30 rounded-xl border cursor-pointer hover:bg-muted/50 transition-colors"
                  >
                    <span>Copy calendar link</span>
                    <Copy className="h-3 w-3 shrink-0 text-muted-foreground" />
                  </button>
                  <input aria-label="Calendar subscription URL" readOnly value={url} onFocus={event => event.target.select()} className="mt-2 w-full rounded-lg border px-2 py-2 text-xs" />
                </div>

                <button
                  onClick={() => setUrl(null)}
                  className="w-full text-[9px] font-black uppercase text-muted-foreground/60 hover:text-muted-foreground transition-colors pt-2"
                >
                  ← Choose a different feed
                </button>
                {feedType && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <Button variant="outline" disabled={loading} onClick={() => handleGenerate(feedType, 'rotate')} className="h-10 rounded-xl font-black uppercase text-[9px] tracking-widest">
                      Rotate Link
                    </Button>
                    <Button variant="outline" disabled={loading} onClick={() => handleGenerate(feedType, 'revoke')} className="h-10 rounded-xl border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 font-black uppercase text-[9px] tracking-widest">
                      Revoke Feed
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── LEAGUE SCHEDULE BUTTON: View all teams' schedule for a specific competition ──
function LeagueScheduleButton({ events }: { events: TeamEvent[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  const competitions = useMemo(() => {
    const seen = new Set<string>();
    const comps: Array<{ id: string; name: string; type: 'league' | 'tournament'; leagueId?: string }> = [];
    events.forEach(e => {
      if (e.isLeagueGame && (e as any).leagueId && !seen.has((e as any).leagueId)) {
        seen.add((e as any).leagueId);
        comps.push({ id: (e as any).leagueId, name: (e as any).leagueName || 'League', type: 'league', leagueId: (e as any).leagueId });
      } else if (e.isTournament && !seen.has(e.id)) {
        seen.add(e.id);
        comps.push({ id: e.id, name: e.title, type: 'tournament' });
      }
    });
    return comps;
  }, [events]);

  if (competitions.length === 0) return null;

  const handleSelect = (comp: typeof competitions[0]) => {
    setOpen(false);
    if (comp.type === 'league') {
      router.push(`/leagues?leagueId=${comp.leagueId || comp.id}`);
    } else {
      router.push(`/competition?tournamentId=${comp.id}`);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="rounded-xl h-10 sm:h-11 border-2 font-black uppercase text-[10px] tracking-widest gap-2 text-foreground">
          <Trophy className="h-4 w-4" />
          <span className="hidden sm:inline">League Schedule</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md rounded-[2.5rem] p-0 border-none shadow-2xl overflow-hidden bg-white">
        <DialogTitle className="sr-only">Select Competition</DialogTitle>
        <div className="bg-black text-white p-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="bg-primary p-2 rounded-xl"><Trophy className="h-5 w-5 text-white" /></div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-primary">Squad Operations</p>
              <h2 className="text-2xl font-black uppercase tracking-tight leading-tight">League Schedule</h2>
            </div>
          </div>
          <p className="text-white/50 text-[11px] font-bold uppercase tracking-widest mt-2">Select a competition to view all teams' fixtures and scores</p>
        </div>
        <div className="p-6 space-y-3">
          {competitions.map(comp => (
            <button
              key={comp.id}
              onClick={() => handleSelect(comp)}
              className="w-full flex items-center justify-between p-5 rounded-3xl border-2 hover:border-primary hover:bg-primary/2 transition-all group text-left"
            >
              <div className="flex items-center gap-4">
                <div className="h-10 w-10 rounded-xl bg-muted/50 flex items-center justify-center shrink-0">
                  {comp.type === 'league' ? <Shield className="h-5 w-5 text-primary" /> : <Trophy className="h-5 w-5 text-primary" />}
                </div>
                <div>
                  <p className="font-black text-sm uppercase tracking-tight text-foreground group-hover:text-primary transition-colors">{comp.name}</p>
                  <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">{comp.type === 'league' ? 'League Hub' : 'Tournament'}</p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 text-muted-foreground/30 group-hover:text-primary group-hover:translate-x-1 transition-all" />
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function MasterCalendarPage() {
  const { activeTeam, user } = useTeam();
  return <TeamCalendar key={JSON.stringify([user?.id, activeTeam?.id])} />;
}

function TeamCalendar() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const clockMode = useClockFormat();
  const { user, teams, isParent, isStaff, members, activeTeam, db, updateRSVP } = useTeam();
  const myChildren = useAttendancePlayers();
  
  const [creatingActivity, setCreatingActivity] = useState(false);
  const isEventsPage = usePathname() === '/events';
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<Date | null>(new Date());
  const homeEventParams = useSearchParams();
  const requestedView = homeEventParams.get('view');
  const initialView = (requestedView === 'agenda' || (!requestedView && isEventsPage)) ? 'list' : requestedView === 'week' || requestedView === 'day' ? requestedView : 'month';
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day' | 'list'>(initialView);
  useEffect(() => { setViewMode(initialView); }, [initialView]);
  const anchor = selectedDay || currentDate;
  const shiftPeriod = (direction: number) => {
    const next = viewMode === 'day' || viewMode === 'week' ? addDays(anchor, direction * (viewMode === 'week' ? 7 : 1)) : addMonths(currentDate, direction);
    setCurrentDate(next);
    setSelectedDay(next);
  };
  const [selectedEventTypes, setSelectedEventTypes] = useState<EventType[]>(['game', 'practice', 'tournament', 'meeting', 'other']);
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [selectedChildIds, setSelectedChildIds] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [detailTeamId, setDetailTeamId] = useState<string | null>(null);
  useEffect(() => {
    const eventId = homeEventParams.get('event');
    if (eventId) { setActiveDetailedEventId(eventId); setDetailTeamId(homeEventParams.get('team')); }
  }, [homeEventParams]);
  const [activeDetailedEventId, setActiveDetailedEventId] = useState<string | null>(null);
  const handledReminderDeepLink = useRef<string | null>(null);

  const period = selectedDay || currentDate;
  const periodStart = format(viewMode === 'day' ? period : viewMode === 'week' ? startOfWeek(period) : startOfWeek(startOfMonth(currentDate)), 'yyyy-MM-dd');
  const periodEnd = format(viewMode === 'day' ? period : viewMode === 'week' ? endOfWeek(period) : endOfWeek(endOfMonth(currentDate)), 'yyyy-MM-dd');
  const resolveDeepLink = !!(homeEventParams.get('event') || homeEventParams.get('eventId'));
  const { data: activeTeamEvents, isLoading: eventsLoading, error: eventsError } = useScheduleWindow(
    db, activeTeam?.id, resolveDeepLink ? undefined : periodStart, periodEnd, true,
  );
  const recordedGamesQuery = useMemoFirebase(() => {
    if (!db || !activeTeam?.id) return null;
    const ledger = collection(db, 'teams', activeTeam.id, 'games');
    return resolveDeepLink ? query(ledger, orderBy('date', 'desc')) : query(ledger, dateWindow('date', periodStart, periodEnd));
  }, [db, activeTeam?.id, resolveDeepLink, periodStart, periodEnd]);
  const { data: recordedGames, isLoading: gamesLoading, error: gamesError } = useCollection<any>(recordedGamesQuery);
  useActionReady('calendar', user?.role, activeTeam?.id, !eventsLoading && !gamesLoading && !eventsError && !gamesError);


  useEffect(() => {
    if (!requestedView && typeof window !== 'undefined' && window.innerWidth < 768) {
      setViewMode('list');
    }
  }, []);

  const familyMaster = !isEventsPage && !!myChildren?.length;
  const familySchedule = useFamilySchedule(familyMaster);
  const scheduleEvents = familyMaster ? familySchedule.householdEvents : activeTeamEvents;
  const scheduleGames = familyMaster ? familySchedule.householdGames : recordedGames;
  const colors = useMemo(() => familyScheduleColors(myChildren || []), [myChildren]);

  const allEvents = useMemo(() => {
    const map = new Map<string, TeamEvent>();
    
    // Add standard events
    (scheduleEvents || []).forEach(e => {
      map.set(`${e.teamId}:${e.id}`, e);
    });

    // Scorekeeping stores finalized/manual results in the team's games ledger.
    // Surface those records in Schedule as completed games, including results
    // that were not linked to a pre-existing calendar event.
    (scheduleGames || []).forEach(game => {
      const recordedId = `recorded_game_${game.id}`;
      const teamId = familyMaster ? game.teamId : activeTeam?.id;
      if (!teamId) return;
      const linkedEvent = map.get(teamId + ':' + game.eventId) ||
        (scheduleEvents || []).find(e => e.teamId === teamId && e.sourceGameId === game.id);
      if (linkedEvent) {
        map.set(teamId + ':' + linkedEvent.id, { ...linkedEvent, isCompleted: true });
        return;
      }
      if (!game.date) return;
      map.set(teamId + ":" + recordedId, {
        id: recordedId,
        teamId,
        title: `Final: ${teams.find(t => t.id === teamId)?.name || 'Us'} ${game.myScore ?? 0}–${game.opponentScore ?? 0} ${game.opponent || 'Opponent'}`,
        date: game.date,
        startTime: game.startTime || '',
        location: game.location || '',
        description: game.notes || 'Final score recorded in Scorekeeping.',
        eventType: 'game',
        isCompleted: true,
        opponent: game.opponent || '',
        myScore: game.myScore,
        opponentScore: game.opponentScore,
        result: game.result,
        sourceGameId: game.id,
      } as TeamEvent);
    });

    for (const teamId of new Set((scheduleEvents || []).map(e => e.teamId))) {
      const team = teams.find(t => t.id === teamId) || { id: teamId };
      for (const match of expandTournamentMatches((scheduleEvents || []).filter(e => e.teamId === teamId), team)) {
        const key = match.teamId + ':' + match.id;
        if (!map.has(key)) map.set(key, match as TeamEvent);
      }
    }

    return Array.from(map.values());
  }, [scheduleEvents, scheduleGames, activeTeam, familyMaster, teams]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const eventId = params.get('eventId');
    const teamId = params.get('teamId');
    if (!eventId || !teamId) return;

    const linkKey = `${teamId}:${eventId}`;
    if (handledReminderDeepLink.current === linkKey) return;
    const linkedEvent = allEvents.find(event => event.id === eventId && event.teamId === teamId);
    if (!linkedEvent) return;

    handledReminderDeepLink.current = linkKey;
    setSelectedTeamIds(previous => previous.includes(teamId) ? previous : [teamId, ...previous]);
    const linkedDate = calendarEventDate(linkedEvent.date);
    if (linkedDate) {
      setCurrentDate(linkedDate);
      setSelectedDay(linkedDate);
    }
    setActiveDetailedEventId(linkedEvent.id);
  }, [allEvents]);

  const activeDetailedEvent = useMemo(() => {
    if (!activeDetailedEventId) return null;
    
    // 1. Check for exact match first (standard events)
    const exactMatch = allEvents.find(e => e.id === activeDetailedEventId && (!detailTeamId || e.teamId === detailTeamId));
    if (exactMatch) return exactMatch;

    // 2. Check for synthesized tournament match IDs
    // Format is usually [parentEventId]_match_[idx] or similar
    const parentEvent = allEvents.find(e => 
      e.isTournament && (!detailTeamId || e.teamId === detailTeamId) &&
      e.tournamentGames && 
      e.tournamentGames.some((g: any, idx: number) => (g.id === activeDetailedEventId || `${e.id}_match_${idx}` === activeDetailedEventId))
    );

    return parentEvent || null;
  }, [allEvents, activeDetailedEventId, detailTeamId]);

  const discoveryTeamIds = useMemo(() => {
    if (familyMaster) return familySchedule.teamIds;
    return activeTeam?.id ? [activeTeam.id] : [];
  }, [activeTeam?.id, familyMaster, familySchedule.teamIds]);

  // A family schedule is scoped through the already-authorized household
  // roster. Selecting an athlete narrows to that athlete's linked squads; it
  // never derives a child from arbitrary event data or exposes another family.
  const householdChildren = useMemo(() => (myChildren || []).flatMap(child => {
    const id = typeof child?.id === 'string' ? child.id : '';
    const teamIds = Array.isArray(child?.joinedTeamIds)
      ? child.joinedTeamIds.filter((teamId): teamId is string => !!teamId && (familyMaster || teamId === activeTeam?.id))
      : [];
    if (!id || teamIds.length === 0) return [];
    const name = [child.firstName, child.lastName].filter(Boolean).join(' ').trim() || 'Athlete';
    return [{ id, name, firstName: child.firstName?.trim() || 'Athlete', teamIds }];
  }), [myChildren, activeTeam?.id, familyMaster]);

  function childLabels(teamId: string) {
    if (!familyMaster) return null;
    return householdChildren.filter(child => child.teamIds.includes(teamId) && (!selectedChildIds.length || selectedChildIds.includes(child.id))).map(child =>
      <strong key={child.id} data-schedule-child={child.firstName}
        style={{color: colors.get(child.id)}} className="block break-words text-left text-xs font-bold leading-tight">
        {child.firstName} / {teams.find(team => team.id === teamId)?.name || 'Team'}
      </strong>);
  }

  const childTeamIds = useMemo(() => new Set(
    householdChildren
      .filter(child => selectedChildIds.includes(child.id))
      .flatMap(child => child.teamIds),
  ), [householdChildren, selectedChildIds]);

  useEffect(() => {
    if (discoveryTeamIds.length > 0 && selectedTeamIds.length === 0) {
      setSelectedTeamIds(discoveryTeamIds);
    }
  }, [discoveryTeamIds, selectedTeamIds.length, activeTeam?.id, isParent]);

  const filteredEvents = useMemo(() => {
    return allEvents.filter(event => {
      const matchesTeam = selectedTeamIds.includes(event.teamId);
      const matchesType = selectedEventTypes.includes(event.eventType as EventType || 'other');
      const matchesChild = selectedChildIds.length === 0 || childTeamIds.has(event.teamId);
      const matchesSearch = (event.title || '').toLowerCase().includes(searchTerm.toLowerCase());
      
      // TACTICAL FILTER: Filter out placeholder/TBD matches to ensure only confirmed deployments are visible
      const isConfirmed = !event.title?.includes('TBD VS TBD');
      
      return matchesTeam && matchesType && matchesChild && matchesSearch && isConfirmed;
    });
  }, [allEvents, selectedTeamIds, selectedEventTypes, selectedChildIds, childTeamIds, searchTerm]);

  const handleOpenScheduleApp = useCallback(() => {
    window.location.assign('/schedule-app');
  }, []);

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(monthStart);
  const calendarDays = useMemo(() => eachDayOfInterval({
    start: startOfWeek(startOfMonth(currentDate)),
    end: endOfWeek(endOfMonth(currentDate)),
  }), [currentDate]);

  const eventsByDay = useMemo(() => {
    const map: Record<string, TeamEvent[]> = {};
    if (!calendarDays.length) return map;
    const visibleDays = new Set(calendarDays.map(day => format(day, 'yyyy-MM-dd')));
    const first = calendarDays[0].getTime();
    const last = calendarDays[calendarDays.length - 1].getTime();
    const add = (key: string, event: TeamEvent) => {
      const rows = map[key] ||= [];
      if (!rows.some(row => row.id === event.id && row.teamId === event.teamId)) rows.push(event);
    };

    filteredEvents.forEach(event => {
      const start = calendarEventDate(event.date);
      const end = calendarEventDate(event.endDate || event.date);
      if (!start || !end) return;
      const startMs = startOfDay(start).getTime();
      const endMs = startOfDay(end).getTime();
      const lower = Math.max(first, Math.min(startMs, endMs));
      const upper = Math.min(last, Math.max(startMs, endMs));
      for (let day = new Date(lower); day.getTime() <= upper; day = addDays(day, 1)) {
        add(format(day, 'yyyy-MM-dd'), event);
      }
      if (event.isTournament && event.tournamentGames && event.tournamentGames.length > 0) {
        event.tournamentGames.forEach((game: any, idx: number) => {
          if (!game.date) return;

          // TACTICAL FILTER: Suppress placeholder matches and matches belonging to other squads
          const isTBD = (game.team1 || '').toLowerCase().includes('tbd') || (game.team2 || '').toLowerCase().includes('tbd');
          if (isTBD) return;

          const isMyGame = activeTeam && (
            game.team1Id === activeTeam.id ||
            game.team2Id === activeTeam.id ||
            game.team1 === activeTeam.teamName ||
            game.team2 === activeTeam.teamName
          );
          if (!isMyGame) return;

          const parsedGameDate = calendarEventDate(game.date);
          if (!parsedGameDate) return;
          const dayKey = format(parsedGameDate, 'yyyy-MM-dd');
          if (!visibleDays.has(dayKey)) return;
          const matchId = game.id || `${event.id}_match_${idx}`;
          add(dayKey, {
            ...event,
            id: matchId,
            title: `[Match] ${game.team1} vs ${game.team2}`,
            date: game.date,
            startTime: game.time,
            endTime: game.endTime,
            durationMinutes: game.durationMinutes || event.gameLength,
            isCompleted: game.isCompleted || game.status === 'final',
            location: game.location || event.location,
            eventType: 'tournament',
            isTournamentMatch: true,
            // Override parent endDate — this match belongs only on its exact game day
            endDate: game.date,
            round: game.round,
            parentTournamentId: event.id,
            matchTeamIds: [game.team1Id, game.team2Id].filter(Boolean)
          } as TeamEvent);
        });
      }

    });
    return map;
  }, [filteredEvents, calendarDays, activeTeam]);

  const selectedDayEvents = useMemo(() => {
    if (!selectedDay) return [];
    return eventsByDay[format(selectedDay, 'yyyy-MM-dd')] || [];
  }, [selectedDay, eventsByDay]);

  const focusedEvents = useMemo(() => {
    if (viewMode === 'month') return filteredEvents;
    const anchor = selectedDay || currentDate;
    const start = viewMode === 'list' ? startOfMonth(currentDate) : viewMode === 'day' ? startOfDay(anchor) : startOfWeek(anchor);
    const end = viewMode === 'list' ? endOfMonth(currentDate) : viewMode === 'day' ? endOfDay(anchor) : endOfWeek(anchor);
    return filteredEvents.filter(event => {
      const eventStartDate = calendarEventDate(event.date);
      const eventEndDate = calendarEventDate(event.endDate || event.date);
      if (!eventStartDate || !eventEndDate) return false;
      const eventStart = startOfDay(eventStartDate);
      const eventEnd = startOfDay(eventEndDate);
      return eventStart <= end && eventEnd >= start;
    });
  }, [viewMode, filteredEvents, selectedDay, currentDate]);

  const nextTournament = useMemo(() => {
    return allEvents
      .filter(e => e.isTournament || e.eventType === 'game')
      .filter(e => calendarEventIsUpcoming(e))
      .sort((a, b) => (calendarEventDate(a.date)?.getTime() || 0) - (calendarEventDate(b.date)?.getTime() || 0))[0];
  }, [allEvents]);

  return (
    <div className="space-y-8 pb-32">

      {/* ── OFFLINE SCHEDULE & TASK CTA — accordion, above calendar ── */}
      <ScheduleAppBanner onOpen={handleOpenScheduleApp} />

      {nextTournament && (
        <div className="relative group overflow-hidden rounded-[2.5rem] md:rounded-[3rem] border-2 shadow-2xl bg-black text-white p-7 md:p-9 flex flex-col md:flex-row items-center justify-between gap-6 md:gap-8">
          <div className="absolute top-0 right-0 p-12 opacity-5 -rotate-12 group-hover:scale-110 transition-transform duration-1000">
             <Trophy className="h-64 w-64" />
          </div>
          <div className="relative z-10 space-y-4 md:space-y-5 flex-1">
             <div className="flex flex-wrap items-center gap-2 md:gap-3">
               <Badge className="bg-primary text-white border-none font-black tracking-widest text-[10px] h-7 px-4 shadow-lg shadow-primary/20">NEXT FOCUS</Badge>
               <div className="flex items-center gap-2 text-white/40 font-black uppercase text-[10px] tracking-widest bg-white/5 px-3 py-1 rounded-full">
                  <Zap className="h-3 w-3 text-amber-500" /> High Intensity Conflict
               </div>
             </div>
             <div>
               <h3 className="text-3xl md:text-4xl font-black uppercase tracking-tighter leading-tight italic">{nextTournament.title}</h3>
               <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-3 opacity-70">
                 <div className="flex items-center gap-2 text-sm font-bold uppercase"><CalendarDays className="h-4 w-4" /> {formatDateRange(nextTournament.date, nextTournament.endDate)}</div>
                 <div className="flex items-center gap-2 text-sm font-bold uppercase"><MapPin className="h-4 w-4" /> {nextTournament.location}</div>
               </div>
             </div>
          </div>
          <div className="relative z-10 w-full md:w-auto shrink-0 flex flex-col items-center justify-center p-5 md:p-7 bg-white/5 backdrop-blur-xl rounded-[2.5rem] border border-white/10 ring-1 ring-white/5 space-y-3">
             <div className="text-center">
               <p className="text-[10px] font-black uppercase tracking-widest text-primary mb-1">Status Report</p>
               <p className="text-3xl font-black leading-none uppercase">Confirmed</p>
             </div>
              <Button className="w-full h-12 rounded-2xl bg-white text-black hover:bg-white/90 font-black uppercase text-xs tracking-widest shadow-xl px-10" onClick={() => { setDetailTeamId(nextTournament.teamId); setActiveDetailedEventId(nextTournament.id); }}>
                Examine Intel <ArrowUpRight className="ml-2 h-4 w-4" />
              </Button>
          </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <Badge className="bg-primary/10 text-primary border-none font-black uppercase text-[9px] h-6 px-3">{isParent ? "Household Hub" : "Squad Operations"}</Badge>
          <h1 className="text-4xl font-black uppercase tracking-tight text-foreground">{isEventsPage ? 'Events' : 'Master Calendar'}</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="bg-muted/50 p-1 rounded-xl border-2 flex items-center shadow-inner">
            <Button aria-label="Month" aria-pressed={viewMode === 'month'} variant={viewMode === 'month' ? 'default' : 'ghost'} size="sm" onClick={() => setViewMode('month')} className="h-9 px-2 sm:px-3 gap-1 rounded-lg font-black text-[10px] uppercase"><LayoutGrid className="h-3.5 w-3.5 sm:mr-2" /><span>Month</span></Button>
            <Button aria-label="Week" aria-pressed={viewMode === 'week'} variant={viewMode === 'week' ? 'default' : 'ghost'} size="sm" onClick={() => setViewMode('week')} className="h-9 px-2 sm:px-3 gap-1 rounded-lg font-black text-[10px] uppercase"><CalendarDays className="h-3.5 w-3.5 sm:mr-2" /><span>Week</span></Button>
            <Button aria-label="Day" aria-pressed={viewMode === 'day'} variant={viewMode === 'day' ? 'default' : 'ghost'} size="sm" onClick={() => setViewMode('day')} className="h-9 px-2 sm:px-3 gap-1 rounded-lg font-black text-[10px] uppercase"><CalendarIcon className="h-3.5 w-3.5 sm:mr-2" /><span>Day</span></Button>
            <Button aria-label="Agenda" aria-pressed={viewMode === 'list'} variant={viewMode === 'list' ? 'default' : 'ghost'} size="sm" onClick={() => setViewMode('list')} className="h-9 px-2 sm:px-3 gap-1 rounded-lg font-black text-[10px] uppercase"><List className="h-3.5 w-3.5 sm:mr-2" /><span>Agenda</span></Button>
          </div>
          {isStaff && <Button size="sm" onClick={() => setCreatingActivity(true)}>New activity</Button>}
          {/* League Schedule Button */}
          {allEvents.some(e => e.isLeagueGame || e.isTournament) && (
            <LeagueScheduleButton events={allEvents} />
          )}
          <SchedulePrint date={currentDate} master={!isEventsPage} agenda={viewMode === 'list'}
            selectedChildren={selectedChildIds} types={selectedEventTypes} search={searchTerm} autoOpen={homeEventParams.get('print') === '1'} />
          <CalendarSubscriptionDialog />
          <Button
            onClick={handleOpenScheduleApp}
            className="rounded-xl h-10 sm:h-11 border-2 font-black uppercase text-[10px] tracking-widest gap-2 bg-black text-white hover:bg-black/80 shadow-lg shadow-black/20 border-black"
          >
            <Smartphone className="h-4 w-4" /><span className="hidden sm:inline">Schedule App</span>
          </Button>
          <Popover>
            <PopoverTrigger asChild><Button aria-label="Filters" variant="outline" className="rounded-xl h-10 sm:h-11 border-2 font-black uppercase text-[10px] tracking-widest gap-2 text-foreground"><Filter className="h-4 w-4" /><span className="hidden sm:inline">Filters</span></Button></PopoverTrigger>
            <PopoverContent className="w-72 sm:w-80 max-h-(--radix-popover-content-available-height) overflow-y-auto overscroll-contain rounded-2xl shadow-2xl p-6" align="end">
              <div className="space-y-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-primary">Squad Enrollment</p>
                <div className="max-h-48 space-y-2 overflow-y-auto">
                  {discoveryTeamIds.map(tid => (
                    <div key={tid} data-calendar-team-id={tid} data-state={selectedTeamIds.includes(tid) ? 'checked' : 'unchecked'} className="flex items-center space-x-3 p-2 hover:bg-muted/5 rounded-lg transition-colors cursor-pointer" onClick={() => setSelectedTeamIds(prev => prev.includes(tid) ? prev.filter(id => id !== tid) : [...prev, tid])}>
                      <Checkbox checked={selectedTeamIds.includes(tid)} onCheckedChange={() => {}} />
                      <Label className="text-xs font-bold truncate uppercase text-foreground">{teams.find(t => t.id === tid)?.name || `Team ${tid.slice(-4)}`}</Label>
                    </div>
                  ))}
                </div>
                <div className="border-t pt-4 space-y-2">
                  <p className="text-[10px] font-black uppercase tracking-widest text-primary">Event Types</p>
                  {(['game', 'practice', 'tournament', 'meeting', 'other'] as EventType[]).map(type => (
                    <div key={type} className="flex items-center space-x-3 p-2 hover:bg-muted/5 rounded-lg transition-colors cursor-pointer" onClick={() => setSelectedEventTypes(prev => prev.includes(type) ? prev.filter(value => value !== type) : [...prev, type])}>
                      <Checkbox checked={selectedEventTypes.includes(type)} onCheckedChange={() => {}} />
                      <Label className="text-xs font-bold truncate uppercase text-foreground">{type}</Label>
                    </div>
                  ))}
                </div>
                {(isParent || familyMaster) && householdChildren.length > 0 && (
                  <div className="border-t pt-4 space-y-2">
                    <p className="text-[10px] font-black uppercase tracking-widest text-primary">Household Athletes</p>
                    {householdChildren.map(child => (
                      <div key={child.id} data-calendar-child-id={child.id} data-calendar-team-ids={child.teamIds.join(',')} data-state={selectedChildIds.includes(child.id) ? 'checked' : 'unchecked'} className="flex items-center space-x-3 p-2 hover:bg-muted/5 rounded-lg transition-colors cursor-pointer" onClick={() => setSelectedChildIds(prev => prev.includes(child.id) ? prev.filter(value => value !== child.id) : [...prev, child.id])}>
                        <Checkbox checked={selectedChildIds.includes(child.id)} onCheckedChange={() => {}} />
                        <Label className="text-xs font-bold truncate uppercase text-foreground">{child.name}</Label>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>


      <div className="overflow-x-auto rounded-[2.5rem]">
      <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white min-w-[320px]">
        <div className="bg-black text-white p-4 sm:p-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <div className="bg-primary p-2 rounded-xl text-white shadow-lg"><CalendarIcon className="h-5 w-5" /></div>
            <h2 className="text-2xl font-black uppercase tracking-tight">{viewMode === 'day' ? format(anchor, 'MMM d, yyyy') : viewMode === 'week' ? format(startOfWeek(anchor), 'MMM d') + ' – ' + format(endOfWeek(anchor), 'MMM d, yyyy') : format(currentDate, 'MMMM yyyy')}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size={viewMode === 'list' ? 'sm' : 'icon'} onClick={() => shiftPeriod(-1)} className="text-white hover:bg-white/10 rounded-full">
                  <ChevronLeft className="h-4 w-4" /> {viewMode === 'list' && <span>Previous month</span>}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                Previous {viewMode === 'list' ? 'month' : viewMode}
              </TooltipContent>
            </Tooltip>
            <Button variant="ghost" size="sm" onClick={() => { setCurrentDate(new Date()); setSelectedDay(new Date()); }} className="text-white hover:bg-white/10 font-black uppercase text-[10px] px-2 rounded-full">Today</Button>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size={viewMode === 'list' ? 'sm' : 'icon'} onClick={() => shiftPeriod(1)} className="text-white hover:bg-white/10 rounded-full">
                  {viewMode === 'list' && <span>Next month</span>} <ChevronRight className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                Next {viewMode === 'list' ? 'month' : viewMode}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        <CardContent className="p-0">
          {viewMode === 'month' ? (
            <div className="flex flex-col">
              <div className="grid grid-cols-7 border-b bg-muted/10 min-w-[400px]">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                  <div key={day} className="py-4 text-center text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground border-r last:border-r-0">{day}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 grid-rows-5 auto-rows-fr min-w-[400px] min-h-[400px] sm:min-h-[600px]">
                {calendarDays.map((day, i) => {
                  const dayKey = format(day, 'yyyy-MM-dd');
                  const dayEvents = eventsByDay[dayKey] || [];
                  const isCurrentMonth = isSameMonth(day, monthStart);
                  const isTodayDate = isToday(day);
                  const isSelected = selectedDay && isSameDay(day, selectedDay);

                  return (
                    <div key={i} className={cn("px-px py-2 md:p-2 border-r border-b min-h-[120px] transition-all cursor-pointer relative", !isCurrentMonth ? "bg-muted/5 opacity-30" : "bg-white", isTodayDate && "bg-primary/2", isSelected && "bg-primary/5 ring-2 ring-inset ring-primary/20")} onClick={() => { setSelectedDay(day); setCurrentDate(day); }}>
                      <div className="flex justify-between items-center mb-2">
                        <span className={cn("h-7 w-7 flex items-center justify-center rounded-full text-xs font-black transition-all", isTodayDate ? "bg-primary text-white" : (isSelected ? "bg-black text-white" : "text-muted-foreground"))}>{format(day, 'd')}</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                      {dayEvents.map(event => {
                          const type = event.isTournament ? 'tournament' : event.eventType || 'other';
                          const startLabel = formatActivityTime(event.startTime, clockMode);
                          const complete = calendarEventIsComplete(event, now);
                          const Icon = complete ? Check : EVENT_TYPE_ICONS[type as EventType] || CalendarDays;
                          return (
                          familyMaster ? <button key={event.teamId + ":" + event.id} type="button"
                            className="w-full min-w-0 rounded-md border bg-white px-1 py-1 text-left text-slate-800 hover:bg-slate-50"
                            onClick={e => { e.stopPropagation(); setSelectedDay(day); setDetailTeamId(event.teamId); setActiveDetailedEventId(event.id); }}>
                            {childLabels(event.teamId)}
                            <span className="block truncate text-[11px]" title={event.title}>{complete && <span aria-label="Complete">✓ </span>}{event.title}</span>
                            {event.startTime && <span className="block text-[10px]">{formatActivityTime(event.startTime, clockMode)}</span>}
                          </button> : <Tooltip key={event.teamId + ":" + event.id}>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                aria-label={`View ${event.title}, ${startLabel}${complete ? ", complete" : ""}`}
                                className={cn(
                                  "@container flex min-h-9 w-full min-w-0 flex-wrap items-center justify-start gap-x-0.5 py-1 rounded-lg px-0.5 shadow-sm hover:brightness-90 focus-visible:ring-2 focus-visible:ring-ring md:gap-x-1 md:px-2",
                                  EVENT_TYPE_COLORS[type as EventType] || EVENT_TYPE_COLORS.other
                                )}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedDay(day);
                                  setDetailTeamId(event.teamId); setActiveDetailedEventId(event.id);
                                }}
                              >
                                <Icon aria-hidden="true" className="h-4 w-4 shrink-0 md:h-5 md:w-5" />
                                <span className="min-w-0 flex-1 line-clamp-2 break-all text-left text-[11px] font-bold leading-tight md:block md:truncate md:text-xs">{event.title}</span>
                                <span className="w-full whitespace-nowrap text-left text-[10px] font-semibold leading-tight tabular-nums @[7rem]:w-auto">{startLabel}</span>
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="text-[10px] font-black">
                              <span className="opacity-60">{startLabel}</span> · {event.title}{complete && ' · Complete'}
                              <div className="text-[9px] opacity-50 mt-0.5">Click to view details</div>
                            </TooltipContent>
                          </Tooltip>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              {/* ── Scroll-hint tip: day event panel below ── */}
              <div className="px-6 pt-5 pb-3 border-t bg-muted/5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="bg-primary/10 p-1.5 rounded-lg">
                    <ChevronDown className="h-3.5 w-3.5 text-primary" />
                  </div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                    {selectedDayEvents.length > 0
                      ? <><span className="text-foreground">{selectedDayEvents.length} event{selectedDayEvents.length !== 1 ? 's' : ''}</span>{' '}&mdash; full details below
                      </>
                      : 'Click any day to see its events below'}
                  </p>
                </div>
                <Badge variant="outline" className="font-black text-[10px] uppercase text-foreground shrink-0">
                  {selectedDay ? format(selectedDay, 'MMM d') : 'No day selected'}
                </Badge>
              </div>
              <div className="px-8 pb-8 pt-4 bg-muted/5 space-y-6">
                <h3 className="text-xl font-black uppercase tracking-tight text-foreground">{selectedDay ? format(selectedDay, 'EEEE, MMMM do') : 'Select a day'}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {selectedDayEvents.length > 0
                    ? selectedDayEvents.map(event => <EventItem complete={calendarEventIsComplete(event, now)} key={event.teamId + ":" + event.id} labels={childLabels(event.teamId)} event={event} teams={teams} onClick={() => { setDetailTeamId(event.teamId); setActiveDetailedEventId(event.id); }} />)
                    : (
                      <div className="col-span-full py-8 text-center rounded-2xl border-2 border-dashed border-muted/30">
                        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-50">No events scheduled for this day</p>
                      </div>
                    )
                  }
                </div>
              </div>
            </div>
          ) : (
            <ScrollArea className="h-[600px]">
              <div className="p-6 space-y-10">
                {focusedEvents.length === 0 ? (
                  <div className="py-16 text-center rounded-2xl border-2 border-dashed border-muted/30">
                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-50">No scheduled events match these filters</p>
                  </div>
                ) : Object.entries(eventsByDay)
                  .filter(([dayKey]) => {
                    if (viewMode === 'list') return dayKey >= format(monthStart,'yyyy-MM-dd') && dayKey <= format(monthEnd,'yyyy-MM-dd');
                    if (viewMode === 'day') return dayKey === format(anchor,'yyyy-MM-dd');
                    return dayKey >= format(startOfWeek(anchor),'yyyy-MM-dd') && dayKey <= format(endOfWeek(anchor),'yyyy-MM-dd');
                  })
                  .sort(([a], [b]) => a.localeCompare(b)).map(([dayKey, dayEvents]) => {
                    const label = calendarDateLabel(dayKey);
                    if (!label) return null;
                    return (
                  <div key={dayKey} className="space-y-4">
                    <div className="flex items-center gap-4">
                      <div className="text-center w-12 shrink-0">
                        <p className="text-[10px] font-black uppercase text-primary leading-none">{label.month}</p>
                        <p className="text-3xl font-black tracking-tighter text-foreground">{label.day}</p>
                      </div>
                      <div className="h-px bg-muted flex-1" />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 ml-4 md:ml-16">
                      {dayEvents.map(event => <EventItem complete={calendarEventIsComplete(event, now)} key={event.teamId + ":" + event.id} labels={childLabels(event.teamId)} event={event} teams={teams} onClick={() => { setDetailTeamId(event.teamId); setActiveDetailedEventId(event.id); }} />)}
                    </div>
                  </div>
                    );
                  })}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>
      </div>

      {isStaff && creatingActivity ? (
        <ScheduleActivity key={activeTeam?.id} onDismiss={() => setCreatingActivity(false)} />
      ) : activeDetailedEvent && activeTeamEvents?.some(event => event.id === activeDetailedEvent.id) ? (
        isStaff ?
        <ScheduleActivity key={activeDetailedEvent.id} event={activeDetailedEvent} onDismiss={() => setActiveDetailedEventId(null)} />
        : <ActivityDetails key={activeDetailedEvent.id} event={activeDetailedEvent} open isAdmin={false} members={members} updateRSVP={updateRSVP} onOpenChange={open => { if (!open) setActiveDetailedEventId(null); }} />
      ) : <EventDetailDialog 
        event={activeDetailedEvent} 
        isOpen={!!activeDetailedEventId} 
        onOpenChange={(o) => !o && setActiveDetailedEventId(null)} 
      />}
    </div>
  );
}
