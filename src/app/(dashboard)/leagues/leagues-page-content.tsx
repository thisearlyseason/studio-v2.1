"use client";
import { LeagueTeamActivities } from '@/components/events/LeagueTeamActivities';
import { DismissibleGuide } from '@/components/guidance/DismissibleGuide';
import { useClockFormat } from '@/hooks/use-clock-format';
import { formatActivityTime } from '@/lib/format-activity-time';
import { gameAttention, fixtureInputTime } from '@/lib/activity-priorities';
import { canHostBasicLeague } from '@/lib/dashboard-route-policy';

import { PageEntityScope, PublicPageEntry } from '@/components/squad-pages/entity-context';
import {gameResultSummary} from '@/lib/game-result-summary';
import OrganizerGuide from '@/components/guidance/OrganizerGuide';
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Shield, 
  Trophy, 
  UserPlus, 
  Plus, 
  Search, 
  Clock, 
  CheckCircle2, 
  Zap, 
  Loader2,
  Activity,
  MapPin,
  ChevronRight,
  ChevronLeft,
  Edit3,
  Building,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Calendar as CalendarIcon,
  CalendarDays,
  Trash2,
  Info,
  ArrowRight,
  Download,
  Settings,
  Timer,
  Globe,
  LayoutGrid,
  ExternalLink,
  Users,
  Share2,
  AlertCircle,
  FileText,
  Copy,
  X,
  Link2 as LinkIcon
} from 'lucide-react';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogTrigger,
  DialogDescription, 
  DialogFooter,
  DialogClose
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { LocationAutocomplete } from '@/components/ui/LocationAutocomplete';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFirestore, useCollection, useDoc, useMemoFirebase, useUser, useAuth } from '@/firebase';
import { collection, query, orderBy, where, doc, getDoc, updateDoc, limit } from '@/firebase/season-firestore';
import { cn } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';
import { generateIntelligentLeagueSchedule } from '@/lib/intelligent-scheduler';
import { addSquadBranding, addSquadFooter } from '@/lib/pdf-utils';
import { Calendar } from '@/components/ui/calendar';
import { format, isSameDay, startOfDay, endOfDay } from 'date-fns';
import { calendarEventDate } from '@/lib/calendar-event-date';
import { DateRange } from 'react-day-picker';
import { jsPDF } from 'jspdf';

function formatLeagueScheduleDate(value: unknown, pattern: string): string {
  const date = calendarEventDate(value);
  return date ? format(date, pattern) : 'Date unavailable';
}
import { useTeam, League, TournamentGame, Field, Facility, LeagueArchiveWaiver } from '@/components/providers/team-provider';
import { AccessRestricted } from '@/components/layout/AccessRestricted';
import { Select, SelectContent, SelectItem,  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SquadIdentity } from '@/components/SquadIdentity';
import { getFacilityFieldName } from '@/lib/facility-rename';
import { canResolveLeagueGame } from '@/lib/public-league-scoring';
import { authHeader, getAuthToken } from '@/lib/client-auth';
import { EventSafetyPanel } from '@/components/safety/event-safety-panel';
import {
  getLeagueCloneSuccessCopy,
  getLeagueDeploymentLabel,
  type LeagueCloneResult,
} from '@/lib/server-league-cloning';
import { leagueLifecycleClientPolicy, stageManualLeagueTeam } from '@/lib/league-lifecycle-client-policy';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

const DAYS_OF_WEEK = [
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
  { id: 0, label: 'Sun' },
];

function FacilityFieldLoader({ facilityId, selectedFields, onToggleField }: { facilityId: string, selectedFields: string[], onToggleField: (identifier: string, legacyName: string) => void }) {
  const db = useFirestore();
  const q = useMemoFirebase(() => db ? query(collection(db, 'facilities', facilityId, 'fields'), orderBy('name', 'asc')) : null, [db, facilityId]);
  const { data: fields } = useCollection<Field>(q);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-6">
      {fields?.filter(field => (field as Field & {isActive?:boolean;is_active?:boolean}).isActive !== false && (field as Field & {is_active?:boolean}).is_active !== false).map(field => {
        const identifier = `${facilityId}:${field.name}`;
        const isSelected =
          selectedFields.includes(identifier) || selectedFields.includes(field.name);
        return (
          <div
            key={field.id}
            className={cn(
              "p-3 rounded-xl border-2 transition-all cursor-pointer flex items-center justify-between group",
              isSelected ? "border-primary bg-primary/5 shadow-sm" : "border-muted hover:border-muted-foreground/20"
            )}
            onClick={() => onToggleField(identifier, field.name)}
          >
            <span className="text-[10px] font-black uppercase tracking-widest truncate">{field.name}</span>
            {isSelected ? <CheckCircle2 className="h-3.5 w-3.5 text-primary" /> : <div className="h-3.5 w-3.5 rounded-full border-2 border-muted group-hover:border-muted-foreground/30" />}
          </div>
        );
      })}
    </div>
  );
}

function SeasonSchedulerDialog({ league, isOpen, onOpenChange }: { league: League, isOpen: boolean, onOpenChange: (o: boolean) => void }) {
  const pendingConfigurations = useRef(new Map<string, { requestId: string; expectedVersion: number; invalidateExisting: boolean }>());
  const { user: authUser } = useUser();
  const firebaseAuth = useAuth();
  const { db, updateLeague, updateLeagueSchedule, hasFeature, isSchoolMode } = useTeam();
  const leagueLabel = isSchoolMode ? 'Program' : 'League';
  const [isProcessing, setIsProcessing] = useState(false);
  const [step, setStep] = useState(1);
  const STEPS = ['Timeline', 'Parameters', 'Squads', 'Deploy'];
  
  const [newSquad, setNewSquad] = useState({ teamName: '', coachName: '', coachEmail: '' });
  const [config, setConfig] = useState({
    startDate: format(new Date(), 'yyyy-MM-dd'),
    endDate: format(new Date(Date.now() + 90 * 86400000), 'yyyy-MM-dd'),
    startTime: '18:00',
    endTime: '22:00',
    gameLength: '60',
    breakLength: '15',
    playDays: [1, 3] as number[],
    gamesPerTeam: '10',
    doubleHeaderOption: 'none' as 'none' | 'sameTeam' | 'differentTeams',
    selectedFields: [] as string[],
    blackoutDates: [] as Date[],
    blackoutDaysOfWeek: league.blackoutDaysOfWeek || [] as number[]
  });

  useEffect(() => {
    if (isOpen) {
      const sc = (league as any).schedulerConfig;
      setConfig({
        startDate: sc?.startDate || league.startDate || format(new Date(), 'yyyy-MM-dd'),
        endDate: sc?.endDate || league.endDate || format(new Date(Date.now() + 90 * 86400000), 'yyyy-MM-dd'),
        startTime: sc?.startTime || '18:00',
        endTime: sc?.endTime || '22:00',
        gameLength: sc?.gameLength || '60',
        breakLength: sc?.breakLength || '15',
        playDays: sc?.playDays || [1, 3] as number[],
        gamesPerTeam: sc?.gamesPerTeam || '10',
        doubleHeaderOption: (sc?.doubleHeaderOption || 'none') as 'none' | 'sameTeam' | 'differentTeams',
        selectedFields: sc?.selectedFields || [] as string[],
        blackoutDates: sc?.blackoutDates ? sc.blackoutDates.map((d: string) => new Date(d)) : [] as Date[],
        blackoutDaysOfWeek: sc?.blackoutDaysOfWeek || league.blackoutDaysOfWeek || [] as number[]
      });
    }
  }, [isOpen, league]);

  const facilitiesQuery = useMemoFirebase(() => {
    if (!db || !authUser?.uid) return null;
    return query(collection(db, 'facilities'), where('clubId', '==', authUser.uid));
  }, [db, authUser?.uid]);

  const { data: facilities } = useCollection<Facility>(facilitiesQuery);

  const leagueTeams = useMemo(() => {
    if (!league?.teams) return [];
    return Object.entries(league.teams)
      .filter(([_, t]) => t.status === 'accepted' || t.status === 'assigned')
      .map(([id, t]) => ({ 
        id, 
        name: t.teamName, 
        logoUrl: t.teamLogoUrl, 
        coachName: (t as any).coachName || '', 
        coachEmail: (t as any).coachEmail || '' 
      }));
  }, [league?.teams]);

  const totalRegisteredTeams = useMemo(() => {
    if (!league?.teams) return 0;
    return Object.keys(league.teams).length;
  }, [league?.teams]);

  const pendingTeamsCount = useMemo(() => {
    if (!league?.teams) return 0;
    return Object.values(league.teams).filter(t => t.status === 'pending').length;
  }, [league?.teams]);

  const handleAddSquad = async () => {
    if (!newSquad.teamName.trim()) {
      toast({ title: "Fields Required", description: "Enter a team name.", variant: "destructive" });
      return;
    }
    setIsProcessing(true);
    try {
      await stageManualLeagueTeam({
        leagueId: league.id,
        teamId: `manual_${crypto.randomUUID()}`,
        teamName: newSquad.teamName,
        coachName: newSquad.coachName,
        coachEmail: newSquad.coachEmail,
        inviteCode: crypto.randomUUID().replace(/-/g, '').slice(0, 8),
        createdAt: new Date().toISOString(),
        updateLeague: (leagueId, updates) => updateLeague(leagueId, updates as Partial<League>),
      });
      setNewSquad({ teamName: '', coachName: '', coachEmail: '' });
      toast({ title: "Squad Staged Successfully" });
    } catch (err) {
      console.error(err);
      toast({ title: "Failed to Stage Squad", variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleGenerate = async () => {
    if (!config.startDate || !config.selectedFields.length) {
      toast({ 
        title: "Config Required", 
        description: "Define timeline and select fields to lock in parameters.", 
        variant: "destructive" 
      });
      return;
    }

    const gameLength = Number(config.gameLength);
    const breakLength = Number(config.breakLength);
    const gamesPerTeam = Number(config.gamesPerTeam);
    if (
      !Number.isInteger(gameLength) || gameLength <= 0 ||
      !Number.isInteger(breakLength) || breakLength < 0 ||
      !Number.isInteger(gamesPerTeam) || gamesPerTeam <= 0 ||
      !config.startTime || !config.endTime || config.startTime >= config.endTime ||
      config.playDays.length === 0
    ) {
      toast({
        title: "Invalid Schedule Parameters",
        description: "Use positive whole-number match and game counts, non-negative breaks, at least one play day, and a valid daily time window.",
        variant: "destructive"
      });
      return;
    }

    setIsProcessing(true);
    try {
      const serializableConfig = {
        startDate: config.startDate,
        endDate: config.endDate,
        startTime: config.startTime,
        endTime: config.endTime,
        gameLength: config.gameLength,
        breakLength: config.breakLength,
        playDays: config.playDays,
        gamesPerTeam: config.gamesPerTeam,
        doubleHeaderOption: config.doubleHeaderOption,
        selectedFields: config.selectedFields,
        blackoutDates: config.blackoutDates.map(d => format(d, 'yyyy-MM-dd')),
        blackoutDaysOfWeek: config.blackoutDaysOfWeek
      };

      const previousConfig = (league as any).schedulerConfig || {};
      const scheduleDefinitionChanged = JSON.stringify(previousConfig) !== JSON.stringify(serializableConfig) ||
        league.startDate !== config.startDate || league.endDate !== config.endDate;
      const configurationKey = JSON.stringify([league.id, serializableConfig]);
      const configurationIdentity = pendingConfigurations.current.get(configurationKey) || {
        requestId: `league-configure-${crypto.randomUUID()}`, expectedVersion: league.lifecycleVersion ?? 0,
        invalidateExisting: scheduleDefinitionChanged && (league.schedule || []).length > 0,
      };
      pendingConfigurations.current.set(configurationKey, configurationIdentity);
      if (!firebaseAuth) throw new Error('Your session is unavailable. Refresh and try again.');
      const token = await getAuthToken(firebaseAuth);
      if (!token) throw new Error('Your session has expired. Sign in again.');
      const response = await fetch('/api/leagues/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader(token) },
        body: JSON.stringify({
          action: 'configure',
          ...configurationIdentity,
          leagueId: league.id,
          config: serializableConfig,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (response.ok || response.status < 500) pendingConfigurations.current.delete(configurationKey);
      if (!response.ok) throw new Error(payload.error || 'Unable to save the league schedule configuration.');

      toast({ 
        title: "Season Parameters Locked", 
        description: `Parameters for ${leagueLabel} saved successfully. You can now generate and deploy the schedule from the Schedule tab.` 
      });
      onOpenChange(false);
    } catch (err) {
      console.error(err);
      toast({ title: "Failed to Save", description: "Could not persist season configuration.", variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  const toggleDay = (dayId: number) => {
    setConfig(p => ({
      ...p,
      playDays: p.playDays.includes(dayId) ? p.playDays.filter(d => d !== dayId) : [...p.playDays, dayId]
    }));
  };

  const toggleSkipDay = (dayId: number) => {
    setConfig(p => ({
      ...p,
      blackoutDaysOfWeek: p.blackoutDaysOfWeek.includes(dayId) ? p.blackoutDaysOfWeek.filter(d => d !== dayId) : [...p.blackoutDaysOfWeek, dayId],
      // Ensure it's not also in playDays
      playDays: p.playDays.filter(d => d !== dayId)
    }));
  };

  const toggleField = (fieldIdentifier: string, legacyName: string) => {
    setConfig(p => ({
      ...p,
      selectedFields:
        p.selectedFields.includes(fieldIdentifier) || p.selectedFields.includes(legacyName)
          ? p.selectedFields.filter(field => field !== fieldIdentifier && field !== legacyName)
          : [...p.selectedFields, fieldIdentifier]
    }));
  };

  return (
    <Dialog open={isOpen} onOpenChange={(o) => { onOpenChange(o); if (!o) setStep(1); }}>
      <DialogContent hideClose className="max-w-[98vw] lg:max-w-[900px] rounded-[3rem] p-0 border border-white/10 shadow-2xl bg-[#050505] text-white max-h-[90vh] md:h-[90vh] flex flex-col overflow-y-auto md:overflow-hidden">
        <DialogTitle className="sr-only">Build your season schedule</DialogTitle>
        <DialogClose className="absolute right-6 top-6 z-50 h-10 w-10 rounded-full border border-white/20 bg-white/5 hover:bg-white/15 transition-all flex items-center justify-center backdrop-blur-sm">
          <X className="h-5 w-5 text-white" />
        </DialogClose>


        {/* Step Progress */}
        <div className="px-10 pt-10 pb-6 shrink-0">
          <div className="flex items-center gap-3 mb-8">
            <div className="border border-white/20 p-2.5 rounded-xl text-white"><Settings className="h-5 w-5" /></div>
            <div>
              <h2 className="text-xl font-black uppercase tracking-tight">Build your season schedule</h2>
              <p className="text-[9px] font-bold text-white/30 uppercase tracking-widest">Step {step} of {STEPS.length}: {STEPS[step - 1]}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {STEPS.map((label, i) => (
              <div key={label} className="flex items-center gap-2 flex-1">

                <span className={cn("text-[8px] font-black uppercase tracking-widest transition-colors shrink-0", i + 1 === step ? "text-primary" : i + 1 < step ? "text-white/40" : "text-white/20")}>{label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Step Content */}
        <ScrollArea showScrollHint scrollHintLabel="More season settings" className="flex-1 px-6 sm:px-10 pb-8 min-h-[300px] md:min-h-0">
          {step === 1 && (
            <div className="space-y-10 animate-in slide-in-from-right-4 duration-400">
              <section className="space-y-6">
                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Season Timeline</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="space-y-3"><Label className="text-[10px] font-black uppercase text-white/60 ml-1">Season Start</Label><Input type="date" value={config.startDate} onChange={e => setConfig({...config, startDate: e.target.value})} style={{ colorScheme: 'dark' }} className="h-14 rounded-xl bg-white/15 border-white/20 font-black text-white px-6" /></div>
                  <div className="space-y-3"><Label className="text-[10px] font-black uppercase text-white/60 ml-1">Season End</Label><Input type="date" value={config.endDate} onChange={e => setConfig({...config, endDate: e.target.value})} style={{ colorScheme: 'dark' }} className="h-14 rounded-xl bg-white/15 border-white/20 font-black text-white px-6" /></div>
                </div>
              </section>
              <section className="space-y-5 pt-6 border-t border-white/10">
                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Active Play Days</h3>
                <div className="flex flex-wrap gap-3">
                  {DAYS_OF_WEEK.map(day => (
                    <button key={day.id} onClick={() => toggleDay(day.id)} disabled={config.blackoutDaysOfWeek.includes(day.id)} className={cn("h-12 px-6 rounded-xl font-black text-[10px] uppercase border transition-all", config.playDays.includes(day.id) ? "bg-primary text-white border-primary" : "bg-white/5 text-white/60 border-white/10 hover:border-white/30", config.blackoutDaysOfWeek.includes(day.id) && "opacity-20 cursor-not-allowed border-dashed")}>{day.label}</button>
                  ))}
                </div>
              </section>
              <section className="space-y-5 pt-6 border-t border-white/10">
                <div className="flex items-center gap-3"><h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Recurring Skip Days</h3><Badge className="bg-primary/20 text-primary border border-primary/30 text-[8px] font-black uppercase py-0 px-2 h-5">Priority</Badge></div>
                <div className="flex flex-wrap gap-3">
                  {DAYS_OF_WEEK.map(day => (
                    <button key={day.id} onClick={() => toggleSkipDay(day.id)} className={cn("h-12 px-6 rounded-xl font-black text-[10px] uppercase border transition-all", config.blackoutDaysOfWeek.includes(day.id) ? "bg-white text-black border-white" : "bg-white/5 text-white/60 border-white/10 hover:border-white/30")}>{day.label}</button>
                  ))}
                </div>
              </section>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-10 animate-in slide-in-from-right-4 duration-400">
              <section className="space-y-6">
                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Execution Parameters</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-6">
                  <div className="space-y-3"><Label className="text-[10px] font-black uppercase text-white/60 ml-1">Daily Start</Label><Input type="time" value={config.startTime} onChange={e => setConfig({...config, startTime: e.target.value})} style={{ colorScheme: 'dark' }} className="h-14 rounded-xl bg-white/15 border-white/20 font-bold text-white px-4" /></div>
                  <div className="space-y-3"><Label className="text-[10px] font-black uppercase text-white/60 ml-1">Daily End</Label><Input type="time" value={config.endTime} onChange={e => setConfig({...config, endTime: e.target.value})} style={{ colorScheme: 'dark' }} className="h-14 rounded-xl bg-white/15 border-white/20 font-bold text-white px-4" /></div>
                  <div className="space-y-3"><Label className="text-[10px] font-black uppercase text-white/60 ml-1">Break (Min)</Label><Input type="number" min={0} step={1} value={config.breakLength} onChange={e => setConfig({...config, breakLength: e.target.value})} className="h-14 rounded-xl bg-white/15 border-white/20 font-bold text-white px-6" /></div>
                  <div className="space-y-3"><Label className="text-[10px] font-black uppercase text-white/60 ml-1">Match Length</Label><Input type="number" min={1} step={1} value={config.gameLength} onChange={e => setConfig({...config, gameLength: e.target.value})} className="h-14 rounded-xl bg-white/15 border-white/20 font-bold text-white px-6" /></div>
                  <div className="space-y-3"><Label className="text-[10px] font-black uppercase text-white/60 ml-1">Games / Team</Label><Input type="number" min={1} step={1} value={config.gamesPerTeam} onChange={e => setConfig({...config, gamesPerTeam: e.target.value})} className="h-14 rounded-xl bg-white/15 border-primary/50 font-black text-primary px-6" /></div>
                  <div className="space-y-3"><Label className="text-[10px] font-black uppercase text-white/60 ml-1">Double Headers</Label>
                    <Select value={config.doubleHeaderOption} onValueChange={(v: any) => setConfig({...config, doubleHeaderOption: v})}>
                      <SelectTrigger className="h-14 rounded-xl bg-white/15 border-white/20 font-bold text-white px-4"><SelectValue /></SelectTrigger>
                      <SelectContent className="rounded-xl bg-[#111] border-white/10 text-white">
                        <SelectItem value="none" className="font-bold focus:bg-white/10 focus:text-white">None</SelectItem>
                        <SelectItem value="sameTeam" className="font-bold focus:bg-white/10 focus:text-white">Same Opponent (Swap)</SelectItem>
                        <SelectItem value="differentTeams" className="font-bold focus:bg-white/10 focus:text-white">Different Opponents</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </section>
              <section className="space-y-5 pt-6 border-t border-white/10">
                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Venue Allocation</h3>
                <ScrollArea className="h-56 border border-white/10 rounded-4xl bg-white/5 p-6">
                  {facilities?.length ? facilities.map(f => (
                    <div key={f.id} className="space-y-4 mb-8 last:mb-0">
                      <div className="flex items-center gap-3 px-2"><Building className="h-4 w-4 text-primary" /><span className="text-xs font-black uppercase text-white">{f.name}</span></div>
                      <FacilityFieldLoader facilityId={f.id} selectedFields={config.selectedFields} onToggleField={toggleField} />
                    </div>
                  )) : <div className="py-12 text-center opacity-30 italic text-xs uppercase font-black text-white">No facilities found.</div>}
                </ScrollArea>
              </section>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-10 animate-in slide-in-from-right-4 duration-400">
              <section className="space-y-6">
                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Staged Squads Ledger</h3>
                <p className="text-[10px] font-medium text-white/40 leading-relaxed">
                  Below are the squads currently enrolled in this {leagueLabel.toLowerCase()}. You can stage additional squads manually here before finalizing the season details.
                </p>
                <div className="border border-white/10 rounded-4xl bg-white/5 p-6 max-h-60 overflow-y-auto space-y-3">
                  {leagueTeams.length > 0 ? (
                    leagueTeams.map((team: any) => (
                      <div key={team.id} className="flex items-center justify-between bg-white/5 p-4 rounded-xl border border-white/10">
                        <div>
                          <p className="text-sm font-black uppercase text-white">{team.name}</p>
                          <p className="text-[9px] font-bold text-white/40 uppercase mt-0.5">Coach: {team.coachName || 'N/A'} • {team.coachEmail || 'N/A'}</p>
                        </div>
                        <Badge className="bg-primary/20 text-primary border border-primary/30 text-[8px] font-black uppercase">Enrolled</Badge>
                      </div>
                    ))
                  ) : (
                    <div className="py-12 text-center opacity-30 italic text-xs uppercase font-black text-white">No squads enrolled yet.</div>
                  )}
                </div>
              </section>

              <section className="space-y-6 pt-6 border-t border-white/10">
                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Stage New Squad Manually</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label className="text-[9px] font-black uppercase text-white/60 ml-1">Team Name</Label>
                    <Input 
                      placeholder="e.g. Thunder" 
                      value={newSquad.teamName} 
                      onChange={e => setNewSquad({...newSquad, teamName: e.target.value})} 
                      className="h-12 rounded-xl bg-white/10 border-white/20 font-bold text-white px-4 text-xs" 
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[9px] font-black uppercase text-white/60 ml-1">Coach name (optional)</Label>
                    <Input 
                      placeholder="e.g. John Doe" 
                      value={newSquad.coachName} 
                      onChange={e => setNewSquad({...newSquad, coachName: e.target.value})} 
                      className="h-12 rounded-xl bg-white/10 border-white/20 font-bold text-white px-4 text-xs" 
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[9px] font-black uppercase text-white/60 ml-1">Coach email (optional)</Label>
                    <Input 
                      placeholder="e.g. coach@domain.com" 
                      type="email"
                      value={newSquad.coachEmail} 
                      onChange={e => setNewSquad({...newSquad, coachEmail: e.target.value})} 
                      className="h-12 rounded-xl bg-white/10 border-white/20 font-bold text-white px-4 text-xs" 
                    />
                  </div>
                </div>
                <Button 
                  onClick={handleAddSquad} 
                  disabled={isProcessing} 
                  className="w-full h-12 rounded-xl bg-primary text-white hover:bg-primary/90 font-black uppercase text-xs tracking-wider mt-2"
                >
                  {isProcessing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
                  Stage Squad
                </Button>
              </section>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-10 animate-in slide-in-from-right-4 duration-400">
              <section className="space-y-6">
                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Blackout Calendar</h3>
                <p className="text-[10px] font-medium text-white/40 leading-relaxed">Select specific dates where no {leagueLabel.toLowerCase()} matches should be scheduled.</p>
                <div className="bg-white rounded-2xl p-3 text-black flex justify-center shadow-2xl">
                  <Calendar mode="multiple" selected={config.blackoutDates} onSelect={(dates) => setConfig({...config, blackoutDates: dates || []})} className="mx-auto" />
                </div>
              </section>
              <section className="space-y-5 pt-6 border-t border-white/10">
                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Enrollment Status</h3>
                <div className="bg-primary/5 p-6 rounded-4xl border border-primary/20 space-y-4">
                  <div className="flex items-center gap-2 text-primary"><Info className="h-4 w-4" /><h4 className="text-[10px] font-black uppercase tracking-widest">Squad Count</h4></div>
                  <p className="text-[11px] font-bold text-white/60 uppercase">{totalRegisteredTeams} squads detected • {leagueTeams.length} Enrolled</p>
                  {leagueTeams.length < 2 && (
                    <div className="bg-red-500/10 p-4 rounded-2xl border border-red-500/20 flex items-start gap-3">
                      <ShieldAlert className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                      <p className="text-[10px] font-bold text-red-400">Minimum 2 accepted squads required to generate a season schedule.</p>
                    </div>
                  )}
                  {leagueTeams.length >= 2 && <div className="flex items-center gap-2 text-emerald-400 font-black text-[10px] uppercase"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> Ready to use</div>}
                </div>
              </section>
            </div>
          )}
        </ScrollArea>

        {/* Footer Navigation */}
        <div className="p-8 border-t border-white/10 bg-[#070707] flex items-center justify-between shrink-0 gap-4">
          <Button variant="ghost" className="text-white/40 hover:text-white font-black uppercase text-[10px] h-12 px-6" onClick={() => step > 1 ? setStep(s => s - 1) : onOpenChange(false)}>
            {step > 1 ? <><ChevronLeft className="h-4 w-4 mr-1" /> Back</> : 'Cancel'}
          </Button>
          {step < STEPS.length ? (
            <Button className="h-12 px-10 rounded-2xl bg-white text-black hover:bg-white/90 font-black uppercase text-xs tracking-widest" onClick={() => setStep(s => s + 1)}>
              Next: {STEPS[step]} <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          ) : (
            <Button className="h-16 px-14 rounded-2xl bg-white text-black hover:bg-white/90 font-black uppercase text-sm tracking-widest shadow-[0_0_30px_rgba(255,255,255,0.1)] flex items-center" onClick={handleGenerate} disabled={isProcessing || !hasFeature?.('league_generation')}>
              {isProcessing ? <Loader2 className="h-6 w-6 animate-spin mr-3" /> : <Sparkles className="h-6 w-6 mr-3" />}
              {!hasFeature?.('league_generation') ? 'Upgrade to Generate' : 'Prepare Season'}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}




function LeagueOverview({ organizer, 
  league, 
  schedule, 
  onOpenManualGame, 
  onOpenScheduler, 
  onDeploySchedule, 
  isDeployingSchedule = false 
}: { organizer: boolean;
  league: League, 
  schedule: TournamentGame[], 
  onOpenManualGame?: () => void, 
  onOpenScheduler?: () => void, 
  onDeploySchedule?: () => Promise<void>, 
  isDeployingSchedule?: boolean 
}) {
  const clockMode = useClockFormat();
  const { isStaff, user, submitLeagueMatchScore, resolveLeagueMatchDispute, activeTeam, teams } = useTeam();
  const canManageLeague = isStaff || user?.role === 'league_creator';
  const fixtureAuth = useAuth();
  const [fixture,setFixture] = useState<TournamentGame|null>(null);
  const [savingFixture,setSavingFixture] = useState(false);
  const [fixtureMessage,setFixtureMessage] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [teamFilter, setTeamFilter] = useState<string>('all');
  const [editingGame, setEditingGame] = useState<TournamentGame | null>(null);
  const [scoreForm, setScoreForm] = useState({ s1: '', s2: '' });
  const [resolutionOutcome, setResolutionOutcome] = useState<'uphold' | 'correct'>('uphold');
  const [resolutionReason, setResolutionReason] = useState('');
  const [isSavingScore, setIsSavingScore] = useState(false);
  const canResolve = canResolveLeagueGame({ actorUid: user?.id, actorRole: user?.role, creatorId: league.creatorId, tenantId: league.tenantId,
    ownedTeamId: activeTeam?.ownerUserId === user?.id ? activeTeam?.id : undefined, isDisputed: editingGame?.isDisputed });
  useEffect(() => { setResolutionReason(''); setResolutionOutcome('uphold'); }, [editingGame?.id]);


  // Logo map: activeTeam is the authoritative source (live Firestore doc merge).
  // teamsRaw/teamMemberships docs do NOT contain teamLogoUrl — only activeTeamDoc does.
  // Layer: activeTeam first → league.teams overrides (for external enrolled teams).
  // Also index by teamName so logo lookup works when game.team1Id doesn't match.
  const teamLogoMap = useMemo(() => {
    const map: Record<string, string> = {};
    // Layer 1: ALL of the user's own teams (sub-squads, active team, etc.)
    (teams || []).forEach(t => {
      if (t.id && t.teamLogoUrl) {
        map[t.id] = t.teamLogoUrl;
        if (t.name) map[t.name] = t.teamLogoUrl;
      }
    });
    // Layer 2: activeTeam override (freshest Firestore data)
    if (activeTeam?.id && activeTeam?.teamLogoUrl) {
      map[activeTeam.id] = activeTeam.teamLogoUrl;
      if (activeTeam.name) map[activeTeam.name] = activeTeam.teamLogoUrl;
    }
    // Layer 3: logos stored in the league document itself (set at enrollment/propagation time)
    if (league?.teams) {
      Object.entries(league.teams).forEach(([id, t]) => {
        if ((t as any).teamLogoUrl) {
          map[id] = (t as any).teamLogoUrl;
          if ((t as any).teamName) map[(t as any).teamName] = (t as any).teamLogoUrl;
        }
      });
    }
    return map;
  }, [league?.teams, activeTeam?.id, activeTeam?.teamLogoUrl, teams]);

  const gamesByDay = useMemo(() => {
    const map: Record<string, TournamentGame[]> = {};
    (schedule || []).forEach(g => {
      const d = g.date;
      if (!map[d]) map[d] = [];
      map[d].push(g);
    });
    return map;
  }, [schedule]);

  const gameDays = useMemo(() => Object.keys(gamesByDay).map(d => new Date(d + 'T12:00:00')), [gamesByDay]);

  const allTeams = useMemo(() => {
    const teams = new Set<string>();
    (schedule || []).forEach(g => { teams.add(g.team1); teams.add(g.team2); });
    return Array.from(teams).sort();
  }, [schedule]);

  const filteredSchedule = useMemo(() => {
    return (schedule || []).filter(g => {
      if (teamFilter !== 'all' && g.team1 !== teamFilter && g.team2 !== teamFilter) return false;
      if (dateRange?.from) {
        const gameDate = new Date(g.date + 'T12:00:00');
        if (gameDate < startOfDay(dateRange.from)) return false;
        if (dateRange.to && gameDate > endOfDay(dateRange.to)) return false;
      }
      return true;
    });
  }, [schedule, teamFilter, dateRange]);

  const handleUpdateScore = async () => {
    if (!editingGame || isSavingScore) return;
    if (editingGame.isDisputed && (!canResolve || !resolutionReason.trim())) return;
    if ((!editingGame.isDisputed || resolutionOutcome === 'correct') && (!scoreForm.s1 || !scoreForm.s2)) return;
    setIsSavingScore(true);
    try {
      if (editingGame.isDisputed) {
        await resolveLeagueMatchDispute(league.id, editingGame.id, resolutionOutcome, resolutionReason, editingGame.gameVersion ?? 0,
          Number(scoreForm.s1), Number(scoreForm.s2));
      } else {
        await submitLeagueMatchScore(league.id, editingGame.id, true, Number(scoreForm.s1), Number(scoreForm.s2), undefined, editingGame.gameVersion ?? 0);
      }
      setEditingGame(null);
      // The existing authoritative League subscription refreshes schedule and standings.
      toast({ title: editingGame.isDisputed ? 'Dispute Resolved' : 'Result Persisted' });
    } catch (error) {
      toast({ title: 'Result Not Saved', description: error instanceof Error ? error.message : 'Try again.', variant: 'destructive' });
    } finally { setIsSavingScore(false); }
  };

  const getDoubleHeaderLabel = (game: TournamentGame) => {
    const gamesOnDay = gamesByDay[game.date] || [];
    const t1Games = gamesOnDay.filter(g => g.team1 === game.team1 || g.team2 === game.team1);
    const t2Games = gamesOnDay.filter(g => g.team1 === game.team2 || g.team2 === game.team2);
    if (t1Games.length > 1 || t2Games.length > 1) return "DOUBLE HEADER";
    return null;
  };

  const exportSchedule = useCallback(() => {
    if (!schedule || schedule.length === 0) return;
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    addSquadBranding(doc, `${league.name} SCHEDULE`, "OFFICIAL COMPETITIVE FIXTURES LOG");
    
    doc.setTextColor(0, 0, 0); 
    doc.setFontSize(14); 
    doc.setFont("helvetica", "bold");
    doc.text(`Total Fixtures: ${schedule.length}`, 20, 70);
    
    doc.setFillColor(245, 245, 245); 
    doc.rect(20, 80, pageWidth - 40, 10, 'F');
    
    doc.setTextColor(100, 100, 100); 
    doc.setFontSize(8); 
    doc.text("DATE", 25, 86.5); 
    doc.text("MATCHUP", 60, 86.5); 
    doc.text("LOCATION", 140, 86.5); 
    doc.text("TIME", pageWidth - 25, 86.5, { align: 'right' });
    
    let y = 100; 
    doc.setTextColor(30, 30, 30); 
    doc.setFontSize(9);
    
    schedule.forEach(g => {
      if (y > 260) { 
        addSquadFooter(doc, undefined, league.name);
        doc.addPage(); 
        addSquadBranding(doc, `${league.name} SCHEDULE`, "OFFICIAL COMPETITIVE FIXTURES LOG");
        y = 70; 
      }
      doc.setFont("helvetica", "bold"); doc.text(formatLeagueScheduleDate(g.date, 'MMMM d, yyyy'), 25, y);
      doc.text(`${g.team1.toUpperCase()} vs ${g.team2.toUpperCase()}`, 60, y);
      doc.setFont("helvetica", "normal"); doc.text(g.location || 'TBD', 140, y);
      doc.setFont("helvetica", "bold"); doc.text(g.time, pageWidth - 25, y, { align: 'right' });
      doc.setDrawColor(245, 245, 245); doc.line(25, y + 4, pageWidth - 25, y+4); y += 12;
    });
    
    addSquadFooter(doc, undefined, league.name);
    doc.save(`SCHEDULE_${league.name.replace(/\s+/g, '_')}.pdf`);
    toast({ title: "Fixtures Ledger Exported" });
  }, [league, schedule]);

  if (!schedule || schedule.length === 0) {
    const hasConfig = !!(league as any).schedulerConfig;
    const config = (league as any).schedulerConfig;
    const enrolledTeams = Object.values(league.teams || {}).filter(t => t.status === 'accepted' || t.status === 'assigned');

    return (
      <div className="max-w-4xl mx-auto py-10 px-4 animate-in fade-in duration-500 text-foreground">
        <Card className="rounded-[3rem] border border-black/5 shadow-2xl overflow-hidden bg-white/80 backdrop-blur-md relative">

          <CardContent className="p-10 lg:p-14 space-y-10">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-8 border-b border-muted/50">
              <div className="space-y-2">
                <Badge className="bg-primary/10 text-primary border-none font-black text-[9px] uppercase px-3.5 py-1 rounded-full tracking-wider">
                  Scheduling Hub
                </Badge>
                <h3 className="text-3xl lg:text-4xl font-black uppercase tracking-tight">
                  Season Schedule Deployment
                </h3>
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest leading-relaxed">
                  Prepare, review, and lock your competitive fixtures
                </p>
              </div>
              <div className="bg-primary/5 p-4 rounded-3xl text-primary shrink-0 self-start md:self-center">
                <CalendarDays className="h-10 w-10" />
              </div>
            </div>

            {hasConfig ? (
              <div className="space-y-8">
                {/* Parameter Overview */}
                <div className="space-y-4">
                  <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Event settings</h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="p-5 rounded-2xl bg-muted/20 border border-muted/50 space-y-1">
                      <p className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Season Duration</p>
                      <p className="text-sm font-black uppercase text-foreground">
                        {formatLeagueScheduleDate(config.startDate, 'MMM d, yyyy')}
                      </p>
                      <p className="text-[9px] font-bold text-muted-foreground uppercase">
                        to {formatLeagueScheduleDate(config.endDate, 'MMM d, yyyy')}
                      </p>
                    </div>

                    <div className="p-5 rounded-2xl bg-muted/20 border border-muted/50 space-y-1">
                      <p className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Format Parameters</p>
                      <p className="text-sm font-black uppercase text-foreground">
                        {config.gamesPerTeam} Games / Squad
                      </p>
                      <p className="text-[9px] font-bold text-muted-foreground uppercase">
                        {config.gameLength}m Match • {config.breakLength}m Break
                      </p>
                    </div>

                    <div className="p-5 rounded-2xl bg-muted/20 border border-muted/50 space-y-1">
                      <p className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Weekly Play Window</p>
                      <p className="text-sm font-black uppercase text-foreground">
                        {formatActivityTime(config.startTime, clockMode)} – {formatActivityTime(config.endTime, clockMode)}
                      </p>
                      <p className="text-[9px] font-bold text-muted-foreground uppercase truncate">
                        {(config.playDays || []).map((d: number) => DAYS_OF_WEEK.find(day => day.id === d)?.label).filter(Boolean).join(', ')}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Allocated Fields */}
                  <div className="p-6 rounded-2xl bg-muted/10 border border-muted/30 space-y-3">
                    <div className="flex items-center gap-2 text-primary">
                      <Building className="h-4 w-4" />
                      <h5 className="text-[10px] font-black uppercase tracking-widest">Field Allocations</h5>
                    </div>
                    {config.selectedFields && config.selectedFields.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {config.selectedFields.map((field: string) => (
                          <Badge key={field} variant="outline" className="bg-white border-muted font-bold text-[9px] uppercase px-2.5 h-6">
                            {getFacilityFieldName(field)}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[10px] font-bold text-red-500 uppercase">No fields allocated. Adjust configuration.</p>
                    )}
                  </div>

                  {/* Registered Teams */}
                  <div className="p-6 rounded-2xl bg-muted/10 border border-muted/30 space-y-3">
                    <div className="flex items-center gap-2 text-primary">
                      <Users className="h-4 w-4" />
                      <h5 className="text-[10px] font-black uppercase tracking-widest">Roster Readiness</h5>
                    </div>
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-black uppercase text-foreground">
                        {enrolledTeams.length} Enrolled Squads
                      </p>
                      <span className="text-[9px] font-bold text-muted-foreground uppercase">
                        {Object.keys(league.teams || {}).length} Registered
                      </span>
                    </div>
                    {enrolledTeams.length < 2 && (
                      <div className="flex items-center gap-2 text-red-500 font-bold text-[9px] uppercase bg-red-50 p-2.5 rounded-lg border border-red-100 animate-pulse">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                        Minimum 2 accepted squads required.
                      </div>
                    )}
                  </div>
                </div>

                {canManageLeague && (
                  <div className="pt-6 flex flex-col sm:flex-row items-center gap-4">
                    <Button 
                      variant="outline"
                      className="w-full sm:w-auto h-16 px-10 rounded-2xl font-black uppercase text-xs border-2 text-foreground hover:bg-muted/10"
                      onClick={onOpenScheduler}
                    >
                      <Settings className="h-4 w-4 mr-2" /> Modify Setup
                    </Button>
                    <Button 
                      disabled={isDeployingSchedule || enrolledTeams.length < 2}
                      className="w-full sm:flex-1 h-16 rounded-2xl bg-black text-white hover:bg-black/90 font-black uppercase text-sm tracking-widest shadow-xl flex items-center justify-center gap-3 transition-all"
                      onClick={onDeploySchedule}
                    >
                      {isDeployingSchedule ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Sparkles className="h-5 w-5" />
                      )}
                      Deploy Season Schedule
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-6 py-4 text-foreground">
                <div className="bg-amber-50 border-2 border-amber-100 p-6 rounded-2xl flex items-start gap-4">
                  <ShieldAlert className="h-6 w-6 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-2">
                    <h4 className="text-sm font-black uppercase text-amber-800">Build your season schedule Settings Pending</h4>
                    <p className="text-xs font-medium text-amber-700/80 leading-relaxed">
                      The schedule cannot be generated because scheduling parameters, play days, timelines, and venues have not been initialized.
                    </p>
                  </div>
                </div>
                {canManageLeague && (
                  <Button 
                    className="w-full h-16 rounded-2xl bg-black text-white hover:bg-black/90 font-black uppercase text-sm tracking-widest shadow-lg flex items-center justify-center gap-2"
                    onClick={onOpenScheduler}
                  >
                    <Settings className="h-5 w-5" /> Configure Build your season schedule
                  </Button>
                )}
                {!canManageLeague && (
                  <p className="text-center text-xs font-bold text-muted-foreground uppercase tracking-wider">
                    The schedule for this season has not been published yet.
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {organizer && <section className="rounded-2xl border bg-card p-5 space-y-2"><h2 className="text-xl font-bold">Games needing attention</h2>
        {!schedule.some(g=>gameAttention(g)) && <p>No games need attention.</p>}
        {schedule.filter(g=>gameAttention(g)).map(g=><button key={g.id} type="button" className="block text-left underline" onClick={()=>{
          if (gameAttention(g).startsWith('Set')) { setFixture({...g,time:fixtureInputTime(g.time),resourceId:g.resourceId || (league.schedulerConfig?.selectedFields || []).find((id:string)=>getFacilityFieldName(id)===g.location)}); setFixtureMessage(''); }
          else {setEditingGame(g);setScoreForm({s1:String(g.score1 ?? ''),s2:String(g.score2 ?? '')});}
        }}>{g.team1} vs {g.team2} · {g.date || 'Date TBD'} · {gameAttention(g)}</button>)}
        {fixture && <form className="flex flex-wrap items-end gap-3" onSubmit={async e=>{
          e.preventDefault(); if (!fixtureAuth || savingFixture) return;
          setSavingFixture(true);
          try {
            const token = await getAuthToken(fixtureAuth);
            const response=await fetch('/api/leagues/schedule',{method:'POST',headers:{'Content-Type':'application/json',...authHeader(token)},body:JSON.stringify({action:'reschedule',leagueId:league.id,requestId:crypto.randomUUID(),expectedVersion:league.lifecycleVersion || 0,game:{id:fixture.id,date:fixture.date,time:fixture.time,location:getFacilityFieldName(fixture.resourceId || fixture.location || ''),resourceId:fixture.resourceId}})});
            const result=await response.json(); if (!response.ok) throw new Error(result.error || 'Unable to save fixture.');
            setFixture(null);setFixtureMessage('Fixture saved.');
          } catch(error){setFixtureMessage(error instanceof Error ? error.message : 'Unable to save fixture.');} finally {setSavingFixture(false);}
        }}><strong>{fixture.team1} vs {fixture.team2}</strong>{(['date','time'] as const).map(field=><label key={field}>{field==='date'?'Date':'Start time'}<Input required type={field} value={fixture[field] || ''} onChange={e=>setFixture({...fixture,[field]:e.target.value})}/></label>)}<label>Venue<select required className="block rounded border bg-background p-2" value={fixture.resourceId || ''} onChange={e=>setFixture({...fixture,resourceId:e.target.value,location:getFacilityFieldName(e.target.value)})}><option value="">Select field</option>{(league.schedulerConfig?.selectedFields || []).map((id:string)=><option key={id} value={id}>{getFacilityFieldName(id)}</option>)}</select></label><Button disabled={savingFixture}>Save fixture</Button><Button type="button" variant="outline" disabled={savingFixture} onClick={()=>setFixture(null)}>Cancel</Button></form>}
        <p role="status">{fixtureMessage}</p></section>}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-2">
        <div className="flex items-center gap-3"><Activity className="h-5 w-5 text-primary" /><h3 className="text-xl font-black uppercase text-foreground">Game management</h3></div>
        <div className="flex items-center gap-3 w-full sm:w-auto flex-wrap sm:flex-nowrap">
          <Select value={teamFilter} onValueChange={setTeamFilter}>
            <SelectTrigger className="w-full sm:w-[180px] h-11 rounded-xl border-2 font-black uppercase text-[10px] text-foreground">
              <SelectValue placeholder="View as team" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Full Schedule</SelectItem>
              {allTeams.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="outline" className="flex-1 sm:flex-none h-11 rounded-xl border-2 font-black uppercase text-[10px] text-foreground" onClick={exportSchedule}>
            <Download className="h-4 w-4 mr-2" /> Download Schedule
          </Button>
          {canManageLeague && (
            <Button variant="default" className="flex-1 sm:flex-none h-11 rounded-xl font-black uppercase text-[10px] shadow-lg shadow-primary/20 hover:scale-105 transition-all" onClick={onOpenManualGame}>
              <Plus className="h-4 w-4 mr-2" /> Add Exhibition
            </Button>
          )}
          <div className="bg-muted/50 p-1.5 rounded-2xl border-2 flex items-center shadow-inner mt-2 sm:mt-0 w-full sm:w-auto overflow-x-auto">
            <Button variant={viewMode === 'list' ? 'default' : 'ghost'} size="sm" onClick={() => setViewMode('list')} className="flex-1 h-9 px-6 rounded-xl font-black text-[10px] uppercase">Ledger</Button>
            <Button variant={viewMode === 'calendar' ? 'default' : 'ghost'} size="sm" onClick={() => setViewMode('calendar')} className="flex-1 h-9 px-6 rounded-xl font-black text-[10px] uppercase">Calendar</Button>
          </div>
        </div>
      </div>
      
      {viewMode === 'list' ? (
        <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white ring-1 ring-black/5">
          <CardContent className="p-0 text-foreground">
            <div className="overflow-x-auto">
              {/* ── PREMIUM FIXTURE CARD GRID ── */}
              <div className="divide-y divide-muted/40 min-w-[460px]">
                {filteredSchedule.map(game => {
                  const logo1 = teamLogoMap[game.team1Id || ''] || teamLogoMap[game.team1 || ''];
                  const logo2 = teamLogoMap[game.team2Id || ''] || teamLogoMap[game.team2 || ''];
                  return (
                    <div
                      key={game.id}
                      className="group px-6 py-5 flex items-center gap-4 hover:bg-muted/5 transition-colors"
                    >
                      {/* Date/Time */}
                      <div className="min-w-[90px] shrink-0 text-left">
                        <p className="font-black text-[11px] uppercase tracking-tight leading-none">{formatLeagueScheduleDate(game.date, 'MMM d, yyyy')}</p>
                        <p className="text-[10px] font-bold text-muted-foreground mt-0.5">{formatActivityTime(game.time, clockMode)}</p>
                        <div className="flex gap-1 mt-1">
                          {getDoubleHeaderLabel(game) && <Badge className="bg-primary/10 text-primary border-none text-[7px] h-4 font-black">DH</Badge>}
                          {game.isExhibition && <Badge variant="outline" className="text-[7px] h-4 font-black">Exhibition</Badge>}
                        </div>
                      </div>

                      {/* Fixture face-off */}
                      <div className="flex-1 flex items-center justify-center gap-3">
                        {/* Home team */}
                        <div className="flex-1 flex items-center justify-end gap-3 min-w-0">
                          <p className="font-black text-sm uppercase truncate text-primary">{game.team1}{gameResultSummary(game)?.side === 1 && <span className="block text-[10px] font-black text-emerald-800 mt-1">WINNER</span>}</p>
                          {logo1 ? (
                            <div className="h-14 w-14 shrink-0">
                              <img src={logo1} alt={game.team1} className="w-full h-full object-contain" />
                            </div>
                          ) : null}
                        </div>

                        {/* Score / VS */}
                        <div className="shrink-0 w-20 flex items-center justify-center">
                          {game.isCompleted ? (
                            <div className={cn("px-3 py-1.5 rounded-lg border-2 text-center", game.isDisputed ? "bg-red-50 border-red-200 text-red-600 animate-pulse" : "bg-black text-white border-black")}>
                              <span className="block text-[9px] font-black tracking-widest">{game.isDisputed ? "UNDER REVIEW" : "FINAL"}</span><span className="font-black text-sm tabular-nums">{game.score1} – {game.score2}</span>
                            </div>
                          ) : (
                            <span className="font-black text-[10px] uppercase tracking-[0.2em] text-muted-foreground/40">VS</span>
                          )}
                        </div>

                        {/* Away team */}
                        <div className="flex-1 flex items-center justify-start gap-3 min-w-0">
                          {logo2 ? (
                            <div className="h-14 w-14 shrink-0">
                              <img src={logo2} alt={game.team2} className="w-full h-full object-contain" />
                            </div>
                          ) : null}
                          <p className="font-black text-sm uppercase truncate">{game.team2}{gameResultSummary(game)?.side === 2 && <span className="block text-[10px] font-black text-emerald-800 mt-1">WINNER</span>}</p>
                        </div>
                      </div>

                      {/* Location + Edit */}
                      <div className="min-w-[100px] shrink-0 text-right flex flex-col items-end gap-1.5">
                        <p className="text-[10px] font-bold text-muted-foreground uppercase truncate">{game.location || 'TBD'}</p>
                        {canManageLeague && (
                          <Button variant="ghost" size="icon" className="h-7 w-7 rounded-lg opacity-100 lg:opacity-0 lg:group-hover:opacity-100" onClick={() => { setEditingGame(game); setScoreForm({ s1: (game.score1 ?? 0).toString(), s2: (game.score2 ?? 0).toString() }); }}>
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {filteredSchedule.length === 0 && (
                  <div className="px-8 py-12 text-center text-muted-foreground text-sm font-bold uppercase tracking-widest">
                    No matches found for current filters.
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-10">
          <div className="w-full flex justify-center">
            <Calendar 
              mode="range" 
              selected={dateRange} 
              onSelect={setDateRange}
              showOutsideDays={false}
              modifiers={{ hasGame: gameDays }}
              modifiersClassNames={{
                hasGame: "after:content-[''] after:absolute after:bottom-1 after:left-1/2 after:-translate-x-1/2 after:h-1 after:w-1 after:bg-primary after:rounded-full after:z-20",
              }}
              className="w-full max-w-4xl text-black"
            />
          </div>
          
          <div className="space-y-4 max-w-4xl mx-auto">
            <div className="flex items-center justify-between px-2">
              <h4 className="text-xl font-black uppercase tracking-tight">
                {dateRange?.from ? (dateRange.to ? `${format(dateRange.from, 'MMM d, yyyy')} - ${format(dateRange.to, 'MMM d, yyyy')}` : format(dateRange.from, 'MMMM d, yyyy')) : 'Select Date Range'}
              </h4>
              <Badge variant="outline" className="font-black text-[10px]">{filteredSchedule.length} MATCHES</Badge>
            </div>
            
            <div className="grid grid-cols-1 gap-4">
              {filteredSchedule.map(game => {
                const logo1 = teamLogoMap[game.team1Id || ''] || teamLogoMap[game.team1 || ''];
                const logo2 = teamLogoMap[game.team2Id || ''] || teamLogoMap[game.team2 || ''];
                return (
                  <Card
                    key={game.id}
                    className="rounded-4xl border-none shadow-md overflow-hidden bg-white ring-1 ring-black/5 hover:shadow-xl hover:ring-primary/20 transition-all cursor-pointer group"
                    onClick={() => canManageLeague && setEditingGame(game)}
                  >
                    {/* Meta strip */}
                    <div className="flex justify-between items-center px-6 pt-5 pb-3 border-b border-muted/30">
                      <p className="font-black text-[10px] uppercase tracking-widest text-muted-foreground">{formatLeagueScheduleDate(game.date, 'MMM d, yyyy')} · {formatActivityTime(game.time, clockMode)}</p>
                      <p className="font-bold text-[10px] uppercase text-muted-foreground truncate max-w-[120px]">{game.location || 'Venue TBD'}</p>
                    </div>

                    {/* Face-off */}
                    <div className="flex items-stretch">
                      {/* Home */}
                      <div className="flex-1 flex flex-col items-center justify-center gap-3 py-6 px-4">
                        {logo1 ? (
                          <div className="h-20 w-20">
                            <img src={logo1} alt={game.team1} className="w-full h-full object-contain" />
                          </div>
                        ) : null}
                        <p className="font-black text-xs uppercase tracking-tight text-center text-primary leading-tight max-w-[100px]">{game.team1}{gameResultSummary(game)?.side === 1 && <span className="block text-[10px] font-black text-emerald-800 mt-1">WINNER</span>}</p>
                      </div>

                      {/* VS / Score */}
                      <div className="flex flex-col items-center justify-center px-4 py-4 shrink-0">
                        {game.isCompleted ? (
                          <div className={cn("px-4 py-2 rounded-xl border-2 text-center", game.isDisputed ? "bg-red-50 border-red-200 text-red-600 animate-pulse" : "bg-black text-white border-black")}>
                            <span className="block text-[9px] font-black tracking-widest">{game.isDisputed ? "UNDER REVIEW" : "FINAL"}</span><span className="font-black text-xl tabular-nums">{game.score1} – {game.score2}</span>
                            {game.isDisputed && <p className="text-[7px] font-black uppercase mt-0.5 opacity-70">Disputed</p>}
                          </div>
                        ) : (
                          <span className="font-black text-[10px] uppercase tracking-[0.25em] text-muted-foreground/40">VS</span>
                        )}
                        {getDoubleHeaderLabel(game) && (
                          <Badge className="bg-primary/10 text-primary border-none text-[7px] h-4 font-black mt-2">DH</Badge>
                        )}
                      </div>

                      {/* Away */}
                      <div className="flex-1 flex flex-col items-center justify-center gap-3 py-6 px-4">
                        {logo2 ? (
                          <div className="h-20 w-20">
                            <img src={logo2} alt={game.team2} className="w-full h-full object-contain" />
                          </div>
                        ) : null}
                        <p className="font-black text-xs uppercase tracking-tight text-center leading-tight max-w-[100px]">{game.team2}{gameResultSummary(game)?.side === 2 && <span className="block text-[10px] font-black text-emerald-800 mt-1">WINNER</span>}</p>
                      </div>
                    </div>

                    {/* Footer */}
                    {game.isCompleted && (
                      <div className="px-6 py-3 border-t border-muted/30 flex items-center justify-between">
                        <span className="text-[8px] font-black uppercase text-muted-foreground/40">{gameResultSummary(game)?.label}</span>
                        <Badge className="bg-black text-white border-none text-[8px] h-5 font-black">FINAL</Badge>
                      </div>
                    )}
                  </Card>
                );
              })}
              {filteredSchedule.length === 0 && (
                <div className="py-24 text-center opacity-20 italic font-black uppercase text-sm border-2 border-dashed rounded-[3rem] bg-muted/10">
                  No matches scheduled for this window.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      
      <Dialog open={!!editingGame} onOpenChange={(o) => !o && setEditingGame(null)}>
        <DialogContent hideClose className="sm:max-w-md rounded-[2.5rem] p-0 overflow-y-auto max-h-[90vh] border-none shadow-2xl bg-white text-foreground">

          <div className="p-8 space-y-8">
            <DialogHeader>
              <div className="flex items-center gap-3">
                <div className="bg-primary/5 p-3 rounded-xl text-primary"><Activity className="h-5 w-5" /></div>
                <DialogTitle className="text-2xl font-black uppercase">Result Verification</DialogTitle>
              </div>
              <DialogDescription className="font-bold text-[10px] uppercase text-primary mt-1">
                {editingGame?.team1} vs {editingGame?.team2}
                {editingGame?.isDisputed && (
                  <div className="mt-4 p-4 rounded-xl bg-red-50 border-2 border-red-100 text-red-600">
                    <p className="text-[8px] font-black uppercase flex items-center gap-2 mb-1"><AlertCircle className="h-3 w-3" /> Reported Issue:</p>
                    <p className="text-xs font-medium italic lowercase leading-tight">{editingGame.disputeNotes || "Unofficial score entry disputed by squad representative."}</p>
                    {editingGame.reportedBy && <p className="text-[7px] font-black uppercase opacity-60 mt-3 pt-3 border-t border-red-100">Originally Posted By: {editingGame.reportedBy}</p>}
                  </div>
                )}
              </DialogDescription>
            </DialogHeader>
            {editingGame?.isDisputed && canResolve && <div className="space-y-3">
              <Label>Resolution</Label>
              <Select value={resolutionOutcome} onValueChange={value => setResolutionOutcome(value as 'uphold' | 'correct')}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="uphold">Uphold recorded result</SelectItem><SelectItem value="correct">Correct result</SelectItem></SelectContent>
              </Select>
              <Label htmlFor="league-resolution-reason">Resolution reason</Label>
              <Textarea id="league-resolution-reason" value={resolutionReason} onChange={event => setResolutionReason(event.target.value)} maxLength={2000} required />
            </div>}
            {editingGame?.isDisputed && !canResolve && <p>Only the League organizer can resolve this dispute.</p>}
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-3">
                <Label className="text-[10px] font-black uppercase opacity-60 ml-1">Home Score</Label>
                <Input type="number" disabled={editingGame?.isDisputed && resolutionOutcome === 'uphold'} value={scoreForm.s1} onChange={e => setScoreForm({...scoreForm, s1: e.target.value})} className="h-20 text-center text-4xl font-black rounded-3xl border-2 focus:ring-primary focus:border-primary transition-all" placeholder="0" />
              </div>
              <div className="space-y-3">
                <Label className="text-[10px] font-black uppercase opacity-60 ml-1">Guest Score</Label>
                <Input type="number" disabled={editingGame?.isDisputed && resolutionOutcome === 'uphold'} value={scoreForm.s2} onChange={e => setScoreForm({...scoreForm, s2: e.target.value})} className="h-20 text-center text-4xl font-black rounded-3xl border-2 focus:ring-primary focus:border-primary transition-all" placeholder="0" />
              </div>
            </div>
            <div className="flex gap-4">
              <Button variant="outline" className="flex-1 h-14 rounded-2xl font-black uppercase text-xs" onClick={() => setEditingGame(null)}>Cancel</Button>
              <Button className="flex-2 h-14 rounded-2xl text-lg font-black shadow-xl shadow-primary/20" onClick={handleUpdateScore} disabled={isSavingScore || (!!editingGame?.isDisputed && (!canResolve || !resolutionReason.trim()))}>{editingGame?.isDisputed ? 'Resolve Dispute' : 'Commit Result'}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ManualGameDialog({ league, isOpen, onOpenChange }: { league: League, isOpen: boolean, onOpenChange: (o: boolean) => void }) {
  const { addLeagueGame } = useTeam();
  const [isProcessing, setIsProcessing] = useState(false);
  const [form, setForm] = useState({
    date: format(new Date(), 'yyyy-MM-dd'),
    time: '18:00',
    location: '',
    resourceId: '',
    team1Id: '',
    team2Id: ''
  });

  const configuredFields = useMemo(() => {
    const fields = ((league as any).schedulerConfig?.selectedFields || []) as string[];
    return [...new Set(fields.filter(Boolean))].map(resourceId => ({
      resourceId,
      name: getFacilityFieldName(resourceId),
    }));
  }, [league]);

  const leagueTeams = useMemo(() => {
    if (!league?.teams) return [];
    return Object.entries(league.teams)
      .map(([id, t]) => ({ 
        id, 
        name: t.teamName, 
        status: t.status as string
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [league?.teams]);

  const handleSubmit = async () => {
    if (!form.team1Id || !form.team2Id || form.team1Id === form.team2Id) {
      toast({ title: "Invalid Matchup", description: "Select two different squads.", variant: "destructive" });
      return;
    }
    if (!form.date || !form.time || !form.location.trim()) {
      toast({ title: "Fixture Details Required", description: "Select a date, start time, and field or location.", variant: "destructive" });
      return;
    }
    setIsProcessing(true);
    try {
      const t1 = leagueTeams.find(t => t.id === form.team1Id);
      const t2 = leagueTeams.find(t => t.id === form.team2Id);
      
      await addLeagueGame(league.id, {
        ...form,
        resourceId: form.resourceId || `custom:${form.location.trim().toLowerCase()}`,
        team1: t1?.name,
        team2: t2?.name,
      });
      onOpenChange(false);
      toast({ title: "Match Appended", description: "Manual entry successfully synced." });
    } catch (error: any) {
      toast({
        title: "Fixture Conflict",
        description: error?.message || "The match could not be added.",
        variant: "destructive"
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent hideClose className="sm:max-w-md rounded-[2.5rem] p-0 overflow-y-auto max-h-[90vh] bg-white text-foreground shadow-2xl border-none">

        <div className="p-8 space-y-8">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="bg-primary/5 p-3 rounded-xl text-primary"><Plus className="h-5 w-5" /></div>
              <DialogTitle className="text-2xl font-black uppercase">Exhibition Match</DialogTitle>
            </div>
            <DialogDescription className="font-bold text-[10px] uppercase tracking-widest mt-1">Add a non-standings fixture without changing official game totals</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase">Home Squad</Label>
                <Select value={form.team1Id} onValueChange={(v) => setForm({...form, team1Id: v})}>
                  <SelectTrigger className="h-12 border-2 rounded-xl font-bold bg-white text-foreground">
                    <SelectValue placeholder="Select Home" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl bg-white border-2 border-muted shadow-2xl z-100">
                    {leagueTeams.length === 0 ? (
                      <div className="p-4 text-[10px] font-bold uppercase text-muted-foreground text-center">No squads found</div>
                    ) : (
                      leagueTeams.map(t => (
                        <SelectItem key={t.id} value={t.id} className="font-bold uppercase text-[10px] py-3 border-b last:border-0 border-muted/30">
                          <div className="flex items-center justify-between w-full gap-8">
                            <span>{t.name}</span>
                            <span className={cn(
                              "text-[8px] px-2 py-0.5 rounded-full border",
                              t.status === 'accepted' || t.status === 'assigned' ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" : "bg-amber-500/10 text-amber-600 border-amber-500/20"
                            )}>
                              {t.status}
                            </span>
                          </div>
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase">Guest Squad</Label>
                <Select value={form.team2Id} onValueChange={(v) => setForm({...form, team2Id: v})}>
                  <SelectTrigger className="h-12 border-2 rounded-xl font-bold bg-white text-foreground">
                    <SelectValue placeholder="Select Guest" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl bg-white border-2 border-muted shadow-2xl z-100">
                    {leagueTeams.length === 0 ? (
                      <div className="p-4 text-[10px] font-bold uppercase text-muted-foreground text-center">No squads found</div>
                    ) : (
                      leagueTeams.map(t => (
                        <SelectItem key={t.id} value={t.id} className="font-bold uppercase text-[10px] py-3 border-b last:border-0 border-muted/30">
                          <div className="flex items-center justify-between w-full gap-8">
                            <span>{t.name}</span>
                            <span className={cn(
                              "text-[8px] px-2 py-0.5 rounded-full border",
                              t.status === 'accepted' || t.status === 'assigned' ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" : "bg-amber-500/10 text-amber-600 border-amber-500/20"
                            )}>
                              {t.status}
                            </span>
                          </div>
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase">Match Date</Label>
                <Input type="date" value={form.date} onChange={e => setForm({...form, date: e.target.value})} className="h-12 border-2 font-black bg-white px-4 [&::-webkit-calendar-picker-indicator]:p-1" />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase">Start Time</Label>
                <Input type="time" value={form.time} onChange={e => setForm({...form, time: e.target.value})} className="h-12 border-2 font-bold bg-white" />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase">Location / Court</Label>
              {configuredFields.length > 0 ? (
                <Select
                  value={form.resourceId}
                  onValueChange={(resourceId) => {
                    const selected = configuredFields.find(field => field.resourceId === resourceId);
                    setForm({ ...form, resourceId, location: selected?.name || '' });
                  }}
                >
                  <SelectTrigger className="h-12 border-2 rounded-xl font-bold bg-white text-foreground">
                    <SelectValue placeholder="Select configured field" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl bg-white border-2 border-muted shadow-2xl z-100">
                    {configuredFields.map(field => (
                      <SelectItem key={field.resourceId} value={field.resourceId} className="font-bold uppercase text-[10px] py-3">
                        {field.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <LocationAutocomplete
                  value={form.location}
                  onChange={(location) => setForm({ ...form, location, resourceId: '' })}
                  placeholder="Search venue or enter address..."
                  inputClassName="h-12 border-2 font-bold bg-white"
                />
              )}
            </div>
          </div>

          <div className="flex gap-4 pt-4">
            <Button variant="outline" className="flex-1 h-14 rounded-2xl font-black uppercase text-xs" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button className="flex-2 h-14 rounded-2xl text-lg font-black shadow-xl shadow-primary/20 disabled:opacity-50" onClick={handleSubmit} disabled={isProcessing}>
              {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : "Append Fixture"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ManualPlayerDialog({ league, isOpen, onOpenChange }: { league: League, isOpen: boolean, onOpenChange: (o: boolean) => void }) {
  const [isProcessing, setIsProcessing] = useState(false);
  const { updateLeague } = useTeam();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: ''
  });

  const handleSubmit = async () => {
    if (!form.name.trim() || !form.email.trim()) {
      toast({ title: "Details Required", description: "Name and email are required.", variant: "destructive" });
      return;
    }
    setIsProcessing(true);
    try {
      const playerId = `manual_${Date.now()}`;
      const newRecruit = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        status: 'accepted',
        signedAt: new Date().toISOString(),
        manual: true
      };

      await updateLeague(league.id, {
        individualRecruitUpdate: { recruitId: playerId, recruit: newRecruit },
      } as any);

      onOpenChange(false);
      setForm({ name: '', email: '', phone: '' });
      toast({ title: "Player Appended", description: "Athlete added to the competitive player pool." });
    } catch (err) {
      console.error(err);
      toast({ title: "Failed to Add", description: "Could not add player to the pool.", variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent hideClose className="sm:max-w-md rounded-[2.5rem] p-0 overflow-y-auto max-h-[90vh] bg-white text-foreground shadow-2xl border-none">

        <div className="p-8 space-y-8">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="bg-primary/5 p-3 rounded-xl text-primary"><UserPlus className="h-5 w-5" /></div>
              <DialogTitle className="text-2xl font-black uppercase">Manual Player Entry</DialogTitle>
            </div>
            <DialogDescription className="font-bold text-[10px] uppercase tracking-widest mt-1">Append custom athlete to the player pool</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase">Athlete Name</Label>
              <Input placeholder="e.g. John Doe" value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="h-12 border-2 rounded-xl font-bold bg-white" />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase">Athlete Email</Label>
              <Input type="email" placeholder="e.g. john@example.com" value={form.email} onChange={e => setForm({...form, email: e.target.value})} className="h-12 border-2 rounded-xl font-bold bg-white" />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase">Phone Number (Optional)</Label>
              <Input placeholder="e.g. (555) 123-4567" value={form.phone} onChange={e => setForm({...form, phone: e.target.value})} className="h-12 border-2 rounded-xl font-bold bg-white" />
            </div>
          </div>

          <div className="flex gap-4 pt-4">
            <Button variant="outline" className="flex-1 h-14 rounded-2xl font-black uppercase text-xs" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button className="flex-2 h-14 rounded-2xl text-lg font-black shadow-xl shadow-primary/20" onClick={handleSubmit} disabled={isProcessing}>
              {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : "Append Athlete"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function LeaguesPageContent({ embedded = false }: { embedded?: boolean }) {
  const clockMode = useClockFormat();
  const { 
    activeTeam, isAccountTeamHub, user: userProfile, createLeague, isStaff, isSuperAdmin, isPro, purchasePro, isStarter,
    teams, removeTeamFromLeague, updateLeagueTeamDetails,
    isPrimaryClubAuthority, updateLeaguePin, isSchoolMode, updateLeague,
    updateLeagueSchedule
  } = useTeam();
  const db = useFirestore();
  const firebaseAuth = useAuth();
  const { user: authUser, isAuthResolved } = useUser();
  const router = useRouter();
  
  const leagueLabel = isSchoolMode ? 'Program' : 'League';
  const leaguesLabel = isSchoolMode ? 'Programs' : 'Leagues';
  const hasLeagueCreationAccess = activeTeam
    ? isStaff && canHostBasicLeague(activeTeam.planId, activeTeam.isPro)
    : isPrimaryClubAuthority || userProfile?.role === 'league_creator';
  const canManageLeagues = isStaff || userProfile?.role === 'league_creator';
  const lifecyclePolicy = leagueLifecycleClientPolicy({
    isDemo: userProfile?.isDemo === true,
    canManage: canManageLeagues,
  });

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isSeasonOpen, setIsSeasonOpen] = useState(false);
  const [isManualGameOpen, setIsManualGameOpen] = useState(false);
  const [isManualPlayerOpen, setIsManualPlayerOpen] = useState(false);
  const [isDeployingSchedule, setIsDeployingSchedule] = useState(false);

  const handleDeployLeagueSchedule = async () => {
    if (!activeLeague || !(activeLeague as any).schedulerConfig) return;
    const config = (activeLeague as any).schedulerConfig;

    const leagueTeams = Object.entries(activeLeague.teams || {})
      .filter(([_, t]) => t.status === 'accepted' || t.status === 'assigned')
      .map(([id, t]) => ({ id, name: t.teamName, logoUrl: t.teamLogoUrl }));

    if (leagueTeams.length < 2) {
      toast({ 
        title: "Deployment Locked", 
        description: "At least 2 enrolled squads are required to generate the season schedule.", 
        variant: "destructive" 
      });
      return;
    }

    if (activeLeague.requiredSquads && leagueTeams.length < activeLeague.requiredSquads) {
      const confirmProceed = window.confirm(`League requires ${activeLeague.requiredSquads} squads, but only ${leagueTeams.length} are enrolled. The generated schedule will be incomplete. Proceed anyway?`);
      if (!confirmProceed) return;
    }

    if (activeLeague.schedule && activeLeague.schedule.length > 0) {
      const confirmRedeploy = window.confirm("WARNING: A schedule has already been deployed for this season. Deploying a new schedule will completely erase all current matches, scores, and standings. This action CANNOT be undone. Are you sure you want to proceed?");
      if (!confirmRedeploy) return;
    }

    setIsDeployingSchedule(true);
    try {
      const { games: scheduleGames, report } = generateIntelligentLeagueSchedule({
        teams: leagueTeams,
        fields: config.selectedFields.map((resourceId: string) => ({
          id: resourceId,
          name: getFacilityFieldName(resourceId),
        })),
        startDate: config.startDate,
        endDate: config.endDate || undefined,
        startTime: config.startTime,
        endTime: config.endTime,
        gameLength: parseInt(config.gameLength),
        breakLength: parseInt(config.breakLength),
        playDays: config.playDays,
        gamesPerTeam: parseInt(config.gamesPerTeam),
        doubleHeaderOption: config.doubleHeaderOption,
        blackoutDates: (config.blackoutDates || []).map((d: string) => d),
        blackoutDaysOfWeek: config.blackoutDaysOfWeek || []
      });

      if (report.warnings.length > 0) {
        toast({ title: 'Schedule Warnings', description: report.warnings[0] });
      }

      if (!report.isValid || scheduleGames.length === 0) {
        toast({ 
          title: "Distribution Failure", 
          description: report.conflicts[0] || "Could not satisfy scheduling constraints. Check play days or field availability.",
          variant: "destructive" 
        });
        return;
      }

      if (!updateLeagueSchedule) return;
      await updateLeagueSchedule(activeLeague.id, scheduleGames);
      toast({ title: "Schedule Deployed", description: "Season schedule successfully generated and synced." });
    } catch (err: any) {
      console.error(err);
      toast({ title: "Failed to Deploy", description: err?.message || "An error occurred during schedule generation.", variant: "destructive" });
    } finally {
      setIsDeployingSchedule(false);
    }
  };

  const handleAssignPlayerToTeam = async (playerId: string, teamId: string) => {
    if (!activeLeague || !db) return;
    const team = activeLeague.teams?.[teamId];
    const player = activeLeague.individualRecruits?.[playerId];
    if (!team || !player) return;

    setIsProcessing(true);
    try {
      const { addDoc } = await import('firebase/firestore');
      await updateLeague(activeLeague.id, {
        individualRecruitUpdate: {
          recruitId: playerId,
          recruit: {
            ...player,
            teamName: team.teamName,
            teamCode: team.inviteCode || team.teamCode || team.code || '',
            status: 'assigned',
          },
        },
      } as any);

      const alertRef = collection(db, 'teams', teamId, 'alerts');
      await addDoc(alertRef, {
        title: "New Player Assigned",
        message: `Athlete ${player.name} (${player.email}) has been manually assigned to your squad by the league organizer.`,
        audience: 'coaches',
        targetUserId: null,
        createdAt: new Date().toISOString(),
        createdBy: authUser?.uid || 'league_architect'
      });

      toast({ 
        title: "Player Assigned", 
        description: `Successfully assigned ${player.name} to ${team.teamName} and dispatched alert to coaches.` 
      });
    } catch (err) {
      console.error(err);
      toast({ title: "Assignment Failed", description: "Could not allocate player to squad.", variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };


  const [leagueName, setLeagueName] = useState('');
  const [sport, setSport] = useState('');
  const [divisionTitle, setDivisionTitle] = useState('');
  const [stagedDivisions, setStagedDivisions] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeTab, setActiveTab] = useState<'portals' | 'teams' | 'players' | 'compliance' | 'schedule' | 'safety'>('teams');
  const [mounted, setMounted] = useState(false);
  const [loadingGraceExpired, setLoadingGraceExpired] = useState(false);
  const [selectedDivision, setSelectedDivision] = useState<string | null>(null);

  const [editingTeam, setEditingTeam] = useState<any>(null);
  const [editTeamForm, setEditTeamForm] = useState({ 
    teamName: '', 
    coachName: '', 
    coachEmail: '',
    coachPhone: '',
    origin: '',
    organizerNotes: '',
    inviteCode: '',
    division: '',
    wins: 0,
    losses: 0,
    ties: 0,
    points: 0
  });

  const [isEditLeagueOpen, setIsEditLeagueOpen] = useState(false);
  const [editLeagueForm, setEditLeagueForm] = useState({
    name: '', sport: '', description: '', startDate: '', endDate: '', ages: '', 
    contactEmail: '', contactPhone: '', registrationCost: '', twitter: '', instagram: '', paymentInstructions: '',
    slug: '', requiredSquads: '', blackoutDaysOfWeek: [] as number[], divisions: [] as string[]
  });
  const [duplicateTitle, setDuplicateTitle] = useState('');
  const [cloneDestination, setCloneDestination] = useState<'division' | 'league'>('division');
  const [isDuplicateOpen, setIsDuplicateOpen] = useState(false);
  const [duplicatingLeague, setDuplicatingLeague] = useState<League | null>(null);
  const [openingCloneName, setOpeningCloneName] = useState('');
  const [pendingLeagueDeletion, setPendingLeagueDeletion] = useState<{
    leagues: Array<{ leagueId: string; expectedVersion: number }>;
    name: string;
    divisionCount: number;
  } | null>(null);

  const ownedLeaguesQuery = useMemoFirebase(() => {
    if (!isAuthResolved || !db || !authUser?.uid || !isAccountTeamHub) return null;

    return query(
      collection(db, 'leagues'),
      where('creatorId', '==', authUser.uid),
      where('tenantId', '==', `profile:${authUser.uid}`),
      limit(isSuperAdmin ? 100 : canManageLeagues ? 50 : 20)
    );
  }, [isAuthResolved, db, authUser?.uid, isAccountTeamHub, canManageLeagues, isSuperAdmin]);

  const [memberLeagues, setMemberLeagues] = useState<League[]>([]);
  const [memberLeaguesLoading, setMemberLeaguesLoading] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setMemberLeagues([]);
    if (!isAuthResolved || !firebaseAuth || !authUser?.uid || !activeTeam?.id || isSuperAdmin) return;
    const refresh = async (initial = false) => {
      if (initial) setMemberLeaguesLoading(true);
      try {
        const token = await getAuthToken(firebaseAuth);
        const response = await fetch('/api/leagues/scoring?purpose=member&teamId=' + encodeURIComponent(activeTeam.id), {
          signal: controller.signal, headers: authHeader(token),
        });
        const result = await response.json();
        if (!controller.signal.aborted) setMemberLeagues(response.ok ? result.data : []);
      } catch { if (!controller.signal.aborted) setMemberLeagues([]); }
      finally { if (!controller.signal.aborted) setMemberLeaguesLoading(false); }
    };
    void refresh(true);
    const timer = setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 30000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [isAuthResolved, firebaseAuth, authUser?.uid, activeTeam?.id, isSuperAdmin]);

  const tenantLeaguesQuery = useMemoFirebase(() => {
    if (!isAuthResolved || !db || !activeTeam?.id || (!canManageLeagues && !isSuperAdmin)) return null;
    return query(
      collection(db, 'leagues'),
      where('tenantId', '==', activeTeam.id),
      limit(50)
    );
  }, [isAuthResolved, db, activeTeam?.id, canManageLeagues, isSuperAdmin]);

  const { data: ownedLeagues, isLoading: ownedLeaguesLoading } = useCollection<League>(ownedLeaguesQuery);
  const { data: tenantLeagues, isLoading: tenantLeaguesLoading } = useCollection<League>(tenantLeaguesQuery);
  const allLeagues = useMemo(() => {
    const merged = new Map<string, League>();
    [...(memberLeagues || []), ...(ownedLeagues || []), ...(tenantLeagues || [])].forEach(league => merged.set(league.id, league));
    const result = Array.from(merged.values());
    // Superadmin sees operational leagues by default; demo seed artifacts stay
    // out of the working list so they cannot be mistaken for real leagues.
    return isSuperAdmin
      ? result.filter(league => league.demoSeeded !== true && !league.id.startsWith('demo_'))
      : result;
  }, [ownedLeagues, memberLeagues, tenantLeagues, isSuperAdmin]);
  const leagueCreationLimitReached =
    userProfile?.isDemo === true &&
    userProfile.role === 'league_creator' &&
    allLeagues.some(league =>
      league.creatorId === authUser?.uid && league.demoSeeded !== true
    );
  const canCreateLeague = hasLeagueCreationAccess && lifecyclePolicy.create && !leagueCreationLimitReached;
  const isLeaguesLoading = ownedLeaguesLoading || memberLeaguesLoading || tenantLeaguesLoading;

  const canManageLeagueRecord = useCallback((league?: League) => {
    if (!league || (!canManageLeagues && !isSuperAdmin)) return false;
    if (activeTeam?.id) return league.tenantId === activeTeam.id;
    return isAccountTeamHub && (isSuperAdmin || league.creatorId === authUser?.uid);
  }, [isSuperAdmin, canManageLeagues, authUser?.uid, activeTeam?.id, isAccountTeamHub]);

  useEffect(() => {
    if (!isAuthResolved || !isLeaguesLoading) {
      setLoadingGraceExpired(false);
      return;
    }

    const timer = window.setTimeout(() => setLoadingGraceExpired(true), 8000);
    return () => window.clearTimeout(timer);
  }, [isAuthResolved, isLeaguesLoading]);
  const [selectedLeagueId, setSelectedLeagueId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const searchParams = useSearchParams();

  // Auto-open a specific league when navigated to with ?leagueId=
  useEffect(() => {
    const qLeagueId = searchParams?.get('leagueId');
    if (qLeagueId && allLeagues && allLeagues.length > 0) {
      const found = allLeagues.find(l => l.id === qLeagueId);
      if (found) setSelectedLeagueId(qLeagueId);
    }
  }, [searchParams, allLeagues]);

  const [isDeleting, setIsDeleting] = useState(false);
  const [newDivisionName, setNewDivisionName] = useState('');

  const leagues = useMemo(() => {
    if (!allLeagues) return [];
    return allLeagues.filter(l => showArchived ? l.isArchived : !l.isArchived);
  }, [allLeagues, showArchived]);

  const groupedLeagues = useMemo(() => {
    const groups: { name: string; items: League[] }[] = [];
    leagues.forEach(l => {
      let grp = groups.find(g => g.name.toLowerCase() === l.name.toLowerCase());
      if (!grp) {
        grp = { name: l.name, items: [] };
        groups.push(grp);
      }
      grp.items.push(l);
    });
    return groups;
  }, [leagues]);

  const activeLeagueRoot = useMemo(() => leagues.find(l => l.id === selectedLeagueId), [leagues, selectedLeagueId]);
  const activeLeaguePrivateRef = useMemoFirebase(() => (
    db && activeLeagueRoot && lifecyclePolicy.readPrivate && canManageLeagueRecord(activeLeagueRoot)
      ? doc(db, 'leagues', activeLeagueRoot.id, 'private', 'lifecycle')
      : null
  ), [db, activeLeagueRoot, lifecyclePolicy.readPrivate, canManageLeagueRecord]);
  const { data: activeLeaguePrivate } = useDoc<{
    contactEmail?: string;
    contactPhone?: string;
    teamContacts?: Record<string, Record<string, unknown>>;
    individualRecruits?: League['individualRecruits'];
  }>(activeLeaguePrivateRef);
  const activeLeague = useMemo(() => {
    if (!activeLeagueRoot) return undefined;
    return {
      ...activeLeagueRoot,
      teams: Object.fromEntries(Object.entries(activeLeagueRoot.teams || {}).map(([teamId, team]) => [
        teamId,
        { ...team, ...(activeLeaguePrivate?.teamContacts?.[teamId] || {}) },
      ])),
      individualRecruits: activeLeaguePrivate?.individualRecruits || {},
    } as League;
  }, [activeLeagueRoot, activeLeaguePrivate]);

  useEffect(() => {
    if (activeLeague && activeLeague.id === selectedLeagueId) setOpeningCloneName('');
  }, [activeLeague, selectedLeagueId]);

  // Logo resolution map: activeTeam is the authoritative source.
  // teamMembership docs lack teamLogoUrl — only activeTeamDoc (merged into activeTeam) is live.
  const teamLogoMap = useMemo(() => {
    const map: Record<string, string> = {};
    // Layer 1: ALL of the user's own squads (covers sub-squads and non-active teams)
    (teams || []).forEach(t => {
      if (t.id && t.teamLogoUrl) {
        map[t.id] = t.teamLogoUrl;
        if (t.name) map[t.name] = t.teamLogoUrl;
      }
    });
    // Layer 2: activeTeam override (always freshest)
    if (activeTeam?.id && activeTeam?.teamLogoUrl) {
      map[activeTeam.id] = activeTeam.teamLogoUrl;
      if (activeTeam.name) map[activeTeam.name] = activeTeam.teamLogoUrl;
    }
    // Layer 3: logos enrolled/propagated into the league document
    if (activeLeague?.teams) {
      Object.entries(activeLeague.teams).forEach(([id, t]) => {
        if ((t as any).teamLogoUrl) {
          map[id] = (t as any).teamLogoUrl;
          if ((t as any).teamName) map[(t as any).teamName] = (t as any).teamLogoUrl;
        }
      });
    }
    return map;
  }, [activeLeague, activeTeam?.id, activeTeam?.teamLogoUrl, teams]);

  const waiversQuery = useMemoFirebase(() => {
    if (!db || !activeLeague?.id) return null;
    return collection(db, 'leagues', activeLeague.id, 'archived_waivers');
  }, [db, activeLeague?.id]);
  const { data: waiversData } = useCollection<LeagueArchiveWaiver>(waiversQuery);
  const waivers = useMemo(() => waiversData || [], [waiversData]);
  const portalConfigsQuery = useMemoFirebase(() => {
    if (!db || !activeLeague?.id) return null;
    return collection(db, 'leagues', activeLeague.id, 'registration');
  }, [db, activeLeague?.id]);
  const { data: portalConfigs } = useCollection<any>(portalConfigsQuery);
  const portalEnabled = useCallback((id: string) => portalConfigs?.find(config => config.id === id)?.is_active === true, [portalConfigs]);

  const [leaguePin, setLeaguePin] = useState('');

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (!isCreateOpen) {
      setLeagueName('');
      setDivisionTitle('');
      setStagedDivisions([]);
      setSport('');
    } else {
      setSport(activeTeam?.sport || 'General');
    }
  }, [isCreateOpen, activeTeam?.sport]);

  useEffect(() => {
    setLeaguePin('');
  }, [selectedLeagueId]);

  const handleSavePin = async () => {
    if (!activeLeague) return;
    const normalizedPin = leaguePin.trim();
    if (normalizedPin.length < 4) {
      toast({ title: "PIN Required", description: "Use at least 4 characters for scorekeeper access.", variant: "destructive" });
      return;
    }
    await updateLeaguePin(activeLeague.id, normalizedPin);
    toast({ title: "Operations Key Updated" });
  };

  const handleToggleActive = async (val: boolean) => {
    if (!activeLeague) return;
    await updateLeague(activeLeague.id, { is_active: val });
    toast({ title: val ? "Portal Access Activated" : "Portal Access Deactivated" });
  };

  const sortedStandings = useMemo(() => {
    if (!activeLeague || !activeLeague.teams) return [];
    return Object.entries(activeLeague.teams)
      .map(([id, stats]) => {
        // Prioritize: teamLogoMap (all layers merged), then stats field, then activeTeam direct match
        const teamLogoUrl = teamLogoMap[id]
          || teamLogoMap[(stats as any).teamName || '']
          || (stats as any).teamLogoUrl
          || (activeTeam?.id === id ? activeTeam?.teamLogoUrl : undefined);
        return { id, ...stats, teamLogoUrl };
      })
      .filter(team => !selectedDivision || team.division === selectedDivision)
      .sort((a, b) => b.points - a.points || b.wins - a.wins);
  }, [activeLeague, selectedDivision, teamLogoMap, activeTeam?.id, activeTeam?.teamLogoUrl]);

  const exportStandings = useCallback(() => {
    if (!activeLeague || sortedStandings.length === 0) return;
    const doc = new jsPDF();
    addSquadBranding(doc, "OFFICIAL STANDINGS", `${activeLeague.name.toUpperCase()} COMPETITIVE HUB`);
    
    const pageWidth = doc.internal.pageSize.getWidth();
    doc.setTextColor(0, 0, 0); doc.setFontSize(14); doc.setFont("helvetica", "bold"); doc.text("COMPETITIVE LOG: " + activeLeague.id.slice(-8), 20, 70);
    doc.setFillColor(245, 245, 245); doc.rect(20, 80, pageWidth - 40, 10, 'F');
    doc.setTextColor(100, 100, 100); doc.setFontSize(8); doc.text("RANK", 25, 86.5); doc.text("SQUAD", 45, 86.5); doc.text("WINS", 110, 86.5); doc.text("LOSSES", 135, 86.5); doc.text("POINTS", pageWidth - 30, 86.5, { align: 'right' });
    let y = 100; doc.setTextColor(30, 30, 30); doc.setFontSize(10);
    sortedStandings.forEach((t, i) => {
      doc.text(`${i + 1}`, 25, y); doc.setFont("helvetica", "bold"); doc.text(t.teamName.toUpperCase(), 45, y); doc.setFont("helvetica", "normal"); doc.text(`${t.wins}`, 110, y); doc.text(`${t.losses}`, 135, y); doc.setFont("helvetica", "bold"); doc.text(`${t.points}`, pageWidth - 30, y, { align: 'right' });
      doc.setDrawColor(245, 245, 245); doc.line(25, y + 4, pageWidth - 25, y + 4); y += 12;
    });
    doc.save(`STANDINGS_${activeLeague.name.replace(/\s+/g, '_')}.pdf`);
  }, [activeLeague, sortedStandings]);

  const exportPersonnelLog = useCallback(() => {
    if (!activeLeague?.individualRecruits) return;
    const recruits = Object.entries(activeLeague.individualRecruits);
    if (recruits.length === 0) return;
    const doc = new jsPDF();
    addSquadBranding(doc, "INSTITUTIONAL PERSONNEL LOG", "PERSONNEL & PORTAL PIPELINE");
    
    const pageWidth = doc.internal.pageSize.getWidth();
    doc.setTextColor(0, 0, 0); doc.setFontSize(14); doc.text(`Participating Members: ${recruits.length}`, 20, 70);
    doc.setFillColor(245, 245, 245); doc.rect(20, 80, pageWidth - 40, 10, 'F');
    doc.setTextColor(100, 100, 100); doc.setFontSize(8); doc.text("NAME", 25, 86.5); doc.text("EMAIL", 85, 86.5); doc.text("STATUS", 150, 86.5); doc.text("VERIFIED", pageWidth - 25, 86.5, { align: 'right' });
    let y = 100; doc.setTextColor(30, 30, 30); doc.setFontSize(9);
    recruits.forEach(([id, p]) => {
      doc.setFont("helvetica", "bold"); doc.text(p.name.toUpperCase(), 25, y); doc.setFont("helvetica", "normal"); doc.text(p.email, 85, y); doc.text(p.status.toUpperCase(), 150, y); doc.text(p.signedAt ? 'YES' : 'NO', pageWidth - 25, y, { align: 'right' });
      doc.line(25, y + 4, pageWidth - 25, y + 4); y += 12;
    });
    doc.save(`PERSONNEL_LOG_${activeLeague.id.slice(-8)}.pdf`);
  }, [activeLeague]);

  const exportWaiver = useCallback((waiver: LeagueArchiveWaiver) => {
    const doc = new jsPDF();
    addSquadBranding(doc, "WAIVER & AGREEMENT", "OFFICIAL COMPETITIVE RECORD");
    
    const pageWidth = doc.internal.pageSize.getWidth();
    doc.setTextColor(0, 0, 0); doc.setFontSize(10); doc.setFont("helvetica", "bold"); doc.text(`DOCUMENT ID: ${waiver.id}`, 20, 55);
    doc.setFont("helvetica", "normal"); doc.text(`SIGNED AT: ${format(new Date(waiver.signedAt), (clockMode === '24' ? 'MMMM d, yyyy @ HH:mm' : 'MMMM d, yyyy @ h:mm a'))}`, 20, 62);
    doc.text(`TYPE: ${waiver.type.toUpperCase()}`, 20, 69);
    
    doc.setDrawColor(230, 230, 230); doc.line(20, 75, pageWidth - 20, 75);
    
    doc.setFontSize(12); doc.setFont("helvetica", "bold"); doc.text("PARTICIPANT DETAILS", 20, 85);
    doc.setFontSize(10); doc.setFont("helvetica", "normal");
    
    let y = 95;
    Object.entries(waiver.answers).forEach(([key, value]) => {
      if (key === 'manual_enrollment' || key === 'signature_date' || key === 'waiver_signed_text') return;
      
      const cleanKey = key.replace(/_/g, ' ').toUpperCase();
      let cleanValue = value;
      if (typeof value === 'object' && value !== null) {
        cleanValue = JSON.stringify(value);
      } else if (value === true) cleanValue = 'YES';
      else if (value === false) cleanValue = 'NO';
      
      doc.setFont("helvetica", "bold"); doc.text(`${cleanKey}:`, 20, y);
      doc.setFont("helvetica", "normal"); 
      const splitValue = doc.splitTextToSize(String(cleanValue), pageWidth - 85);
      doc.text(splitValue, 65, y);
      
      y += (splitValue.length * 5) + 3;
      if (y > 270) { 
        doc.addPage(); 
        addSquadBranding(doc, "WAIVER & AGREEMENT", "OFFICIAL COMPETITIVE RECORD");
        y = 60; 
      }
    });
    
    y = Math.min(y + 15, 275);
    doc.setDrawColor(0, 0, 0); doc.line(20, y, 100, y);
    doc.setFontSize(8); doc.text("AUTHORIZED DIGITAL SIGNATURE", 20, y + 5);
    doc.setFontSize(14); doc.setFont("times", "italic"); doc.text(waiver.signer, 25, y - 5);
    
    doc.save(`WAIVER_${waiver.title.replace(/\s+/g, '_')}_${waiver.id.slice(-6)}.pdf`);
  }, []);

  const exportAllWaivers = useCallback(() => {
    if (!activeLeague || waivers.length === 0) return;
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    
    waivers.forEach((waiver, index) => {
      if (index > 0) doc.addPage();
      addSquadBranding(doc, "WAIVER ARCHIVE", waiver.title.toUpperCase());
      
      doc.setTextColor(0, 0, 0); doc.setFontSize(10); doc.setFont("helvetica", "bold"); doc.text(`DOCUMENT ID: ${waiver.id}`, 20, 55);
      doc.setFont("helvetica", "normal"); doc.text(`SIGNED AT: ${format(new Date(waiver.signedAt), (clockMode === '24' ? 'MMMM d, yyyy @ HH:mm' : 'MMMM d, yyyy @ h:mm a'))}`, 20, 62);
      doc.text(`TYPE: ${waiver.type.toUpperCase()}`, 20, 69);
      
      doc.setDrawColor(230, 230, 230); doc.line(20, 75, pageWidth - 20, 75);
      doc.setFontSize(12); doc.setFont("helvetica", "bold"); doc.text("PARTICIPANT DETAILS", 20, 85);
      doc.setFontSize(10); doc.setFont("helvetica", "normal");
      
      let y = 95;
      Object.entries(waiver.answers).forEach(([key, value]) => {
        if (key === 'manual_enrollment' || key === 'signature_date' || key === 'waiver_signed_text') return;
        const cleanKey = key.replace(/_/g, ' ').toUpperCase();
        let cleanValue = value;
        if (typeof value === 'object' && value !== null) cleanValue = JSON.stringify(value);
        else if (value === true) cleanValue = 'YES';
        else if (value === false) cleanValue = 'NO';
        
        doc.setFont("helvetica", "bold"); doc.text(`${cleanKey}:`, 20, y);
        doc.setFont("helvetica", "normal"); 
        const splitValue = doc.splitTextToSize(String(cleanValue), pageWidth - 85);
        doc.text(splitValue, 65, y);
        y += (splitValue.length * 5) + 3;
        if (y > 270) { 
          doc.addPage(); 
          addSquadBranding(doc, "WAIVER ARCHIVE", waiver.title.toUpperCase());
          y = 60; 
        }
      });
      
      y = Math.min(y + 15, 275);
      doc.setDrawColor(0, 0, 0); doc.line(20, y, 100, y);
      doc.setFontSize(8); doc.text("AUTHORIZED DIGITAL SIGNATURE", 20, y + 5);
      doc.setFontSize(14); doc.setFont("times", "italic"); doc.text(waiver.signer, 25, y - 5);
    });
    
    doc.save(`${activeLeague.name.replace(/\s+/g, '_')}_WAIVER_ARCHIVE.pdf`);
  }, [activeLeague, waivers]);

  // A cold auth handoff can occasionally leave a Firestore listener pending.
  // Valid free accounts should always recover to a useful empty state.
  const showLoading = !mounted || !isAuthResolved || (isLeaguesLoading && !loadingGraceExpired);

  const handleEditLeague = () => {
    if (!activeLeague) return;
    setEditLeagueForm({
      name: activeLeague.name || '',
      sport: activeLeague.sport || '',
      description: activeLeague.description || '',
      startDate: activeLeague.startDate || '',
      endDate: activeLeague.endDate || '',
      ages: activeLeague.ages || '',
      contactEmail: activeLeaguePrivate?.contactEmail || activeLeague.contactEmail || '',
      contactPhone: activeLeaguePrivate?.contactPhone || activeLeague.contactPhone || '',
      registrationCost: activeLeague.registrationCost || '',
      twitter: activeLeague.socialLinks?.twitter || '',
      instagram: activeLeague.socialLinks?.instagram || '',
      paymentInstructions: activeLeague.paymentInstructions || '',
      slug: activeLeague.slug || '',
      requiredSquads: activeLeague.requiredSquads?.toString() || '',
      blackoutDaysOfWeek: activeLeague.blackoutDaysOfWeek || [],
      divisions: activeLeague.divisions || []
    });
    setIsEditLeagueOpen(true);
  };

  const pendingScheduleClears = useRef(new Map<string, { requestId: string; expectedVersion: number }>());
  const clearLeagueScheduleOnServer = useCallback(async (
    leagueId: string,
    mode: 'archive' | 'purge'
  ) => {
    if (!firebaseAuth) throw new Error('Your session is unavailable. Refresh and try again.');
    const clearKey = `${leagueId}:${mode}`;
    let clearIdentity = pendingScheduleClears.current.get(clearKey);
    if (!clearIdentity) {
      if (!db) throw new Error('League data is unavailable.');
      const league = await getDoc(doc(db, 'leagues', leagueId));
      if (!league.exists()) throw new Error('League not found.');
      clearIdentity = { requestId: `league-clear-${crypto.randomUUID()}`, expectedVersion: league.data().lifecycleVersion ?? 0 };
      pendingScheduleClears.current.set(clearKey, clearIdentity);
    }
    const token = await getAuthToken(firebaseAuth);
    if (!token) throw new Error('Your session has expired. Sign in again.');
    const response = await fetch('/api/leagues/schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader(token) },
      body: JSON.stringify({ action: 'clear', leagueId, ...clearIdentity, mode }),
    });
    const payload = await response.json().catch(() => ({}));
    if (response.ok || response.status < 500) pendingScheduleClears.current.delete(clearKey);
    if (!response.ok) throw new Error(payload.error || 'Unable to clear the league schedule.');
  }, [db, firebaseAuth]);

  const handleArchiveLeague = async () => {
    if (!activeLeague) return;
    if (!window.confirm(`Are you sure you want to archive ${activeLeague.name}? It will be removed from active dashboards but remain in the Historical Archives.`)) return;
    setIsProcessing(true);
    try {
      if (!firebaseAuth) throw new Error('Your session is unavailable. Refresh and try again.');
      const token = await getAuthToken(firebaseAuth);
      if (!token) throw new Error('Your session has expired. Sign in again.');
      const response = await fetch('/api/leagues/lifecycle', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeader(token) },
        body: JSON.stringify({
          action: 'archive',
          requestId: `league-archive-${crypto.randomUUID()}`,
          leagueId: activeLeague.id,
          expectedVersion: activeLeague.lifecycleVersion ?? 0,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Unable to archive the league.');
      setSelectedLeagueId(null);
      setIsEditLeagueOpen(false);
      toast({ title: "Hub Archived", description: "League moved to historical storage." });
    } catch (error: any) {
      toast({
        title: "Archive Failed",
        description: error?.message || "The league could not be archived.",
        variant: "destructive"
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDeleteLeagueId = (league: League, name: string) => {
    setPendingLeagueDeletion({
      leagues: [{ leagueId: league.id, expectedVersion: league.lifecycleVersion ?? 0 }],
      name,
      divisionCount: 1,
    });
  };

  const handleDeleteLeagueGroup = (items: League[], name: string) => {
    setPendingLeagueDeletion({
      leagues: items.map(item => ({ leagueId: item.id, expectedVersion: item.lifecycleVersion ?? 0 })),
      name,
      divisionCount: items.length,
    });
  };

  const confirmLeagueDeletion = async () => {
    if (!pendingLeagueDeletion) return;
    setIsProcessing(true);
    try {
      const token = await getAuthToken(firebaseAuth);
      const response = await fetch('/api/leagues/lifecycle', {
        method: 'DELETE', headers: { 'Content-Type': 'application/json', ...authHeader(token) },
        body: JSON.stringify({
          action: 'delete',
          requestId: `league-delete-${crypto.randomUUID()}`,
          leagues: pendingLeagueDeletion.leagues,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Unable to delete the league.');
      if (selectedLeagueId && pendingLeagueDeletion.leagues.some(league => league.leagueId === selectedLeagueId)) {
        setSelectedLeagueId(null);
      }
      toast({
        title: 'League Deleted',
        description: pendingLeagueDeletion.divisionCount > 1
          ? `Removed all ${pendingLeagueDeletion.divisionCount} divisions.`
          : 'The league and its connected records were removed.',
      });
      setPendingLeagueDeletion(null);
    } catch (error: any) {
      toast({ title: 'Delete Failed', description: error.message, variant: 'destructive' });
    } finally { setIsProcessing(false); }
  };

  const handleUnarchiveLeague = async (leagueId: string) => {
    setIsProcessing(true);
    try {
      await updateLeague(leagueId, { isArchived: false });
      toast({ title: "Hub Restored", description: "League returned to active operations." });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleAddDivision = () => {
    if (!newDivisionName.trim()) return;
    const current = editLeagueForm.divisions || [];
    if (current.includes(newDivisionName.trim())) {
      toast({ title: "Duplicate Division", variant: "destructive" });
      return;
    }
    setEditLeagueForm({
      ...editLeagueForm,
      divisions: [...current, newDivisionName.trim()]
    });
    setNewDivisionName('');
  };

  const handleRemoveDivision = (name: string) => {
    setEditLeagueForm({
      ...editLeagueForm,
      divisions: (editLeagueForm.divisions || []).filter(d => d !== name)
    });
  };

  const handleSaveLeague = async () => {
    if (!activeLeague || !db) return;
    setIsProcessing(true);
    try {
      await updateLeague(activeLeague.id, {
        name: editLeagueForm.name,
        sport: editLeagueForm.sport,
        description: editLeagueForm.description,
        startDate: editLeagueForm.startDate,
        endDate: editLeagueForm.endDate,
        ages: editLeagueForm.ages,
        contactEmail: editLeagueForm.contactEmail,
        contactPhone: editLeagueForm.contactPhone,
        registrationCost: editLeagueForm.registrationCost,
        paymentInstructions: editLeagueForm.paymentInstructions,
        socialLinks: {
          twitter: editLeagueForm.twitter,
          instagram: editLeagueForm.instagram
        },
        slug: editLeagueForm.slug,
        requiredSquads: editLeagueForm.requiredSquads ? parseInt(editLeagueForm.requiredSquads) : null,
        blackoutDaysOfWeek: editLeagueForm.blackoutDaysOfWeek
      });
      setIsEditLeagueOpen(false);
    } finally { setIsProcessing(false); }
  };

  const handleDuplicateLeague = async () => {
    if (!duplicatingLeague || !duplicateTitle.trim() || !firebaseAuth || !authUser?.uid) {
      toast({ title: "Inaccessible Auth State", description: "Authorization required for institutional replication.", variant: "destructive" });
      return;
    }
    setIsProcessing(true);
    try {
      const token = await getAuthToken(firebaseAuth);
      if (!token) throw new Error('Your session has expired. Please sign in again.');
      const response = await fetch('/api/leagues/lifecycle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader(token) },
        body: JSON.stringify({
          action: 'clone',
          requestId: `league-clone-${crypto.randomUUID()}`,
          leagueId: duplicatingLeague.id,
          destination: cloneDestination,
          name: duplicateTitle.trim(),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Unable to clone this league.');
      if (
        typeof payload.leagueId !== 'string' ||
        (payload.destination !== 'division' && payload.destination !== 'league') ||
        typeof payload.name !== 'string' ||
        typeof payload.divisionTitle !== 'string' ||
        payload.status !== 'setup'
      ) {
        throw new Error('The clone was created, but its destination could not be opened. Refresh the league list to find it.');
      }
      const cloneResult = payload as LeagueCloneResult;
      const successCopy = getLeagueCloneSuccessCopy(cloneResult);

      setIsDuplicateOpen(false);
      setDuplicateTitle('');
      setDuplicatingLeague(null);
      setOpeningCloneName(cloneResult.destination === 'division' ? cloneResult.divisionTitle : cloneResult.name);
      setSelectedLeagueId(cloneResult.leagueId);
      toast(successCopy);
      
    } catch (e: any) {
      console.error("[Leagues] Duplication failed:", e);
      toast({ title: "Replication Failed", description: e.message, variant: 'destructive' });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCreateLeague = async () => {
    if (!leagueName.trim()) {
      toast({
        title: `${leagueLabel} Title Required`,
        description: `Enter a title before deploying this ${leagueLabel.toLowerCase()}.`,
        variant: 'destructive',
      });
      return;
    }
    setIsProcessing(true);
    try {
      const customSport = sport.trim() || activeTeam?.sport || 'General';
      if (stagedDivisions.length > 0) {
        for (const div of stagedDivisions) {
          await createLeague(leagueName, div, customSport);
        }
      } else {
        await createLeague(leagueName, divisionTitle.trim() || undefined, customSport);
      }
      setIsCreateOpen(false); 
      setLeagueName(''); 
      setDivisionTitle('');
      setSport('');
      setStagedDivisions([]);
      toast({ title: `${leagueLabel} Established` });
    } catch (e: any) {
      console.error("[Leagues] Creation failed:", e);
      toast({ title: "Creation Failed", description: e.message, variant: 'destructive' });
    } finally { 
      setIsProcessing(false); 
    }
  };

  const handleEditTeam = (team: any) => {
    setEditingTeam(team);
    setEditTeamForm({
      teamName: team.teamName,
      coachName: team.coachName || '',
      coachEmail: team.coachEmail || '',
      coachPhone: team.coachPhone || '',
      origin: team.origin || '',
      organizerNotes: team.organizerNotes || '',
      inviteCode: team.inviteCode || team.teamCode || team.code || '',
      wins: team.wins || 0,
      losses: team.losses || 0,
      ties: team.ties || 0,
      points: team.points || 0,
      division: team.division || ''
    });
  };

  const handleSaveTeamUpdate = async () => {
    if (!activeLeague || !editingTeam) return;
    setIsProcessing(true);
    try {
      console.log("[Leagues] Updating team:", editingTeam.id, editTeamForm);
      await updateLeagueTeamDetails(activeLeague.id, editingTeam.id, editTeamForm);
      setEditingTeam(null);
      toast({ title: "Standings Synchronized", description: "The squad metadata has been updated successfully." });
    } catch (e: any) {
      console.error("[Leagues] Error updating team:", e);
      toast({ title: "Update Failed", description: e.message, variant: 'destructive' });
    } finally {
      setIsProcessing(false);
    }
  };

  if (showLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-32 text-center animate-in fade-in duration-700">
        <div className="bg-primary/10 p-8 rounded-[3rem] shadow-xl mb-6"><Loader2 className="h-12 w-12 animate-spin text-primary" /></div>
        <p className="text-xl font-black uppercase tracking-tight text-foreground">Loading your leagues...</p>
      </div>
    );
  }

  return (
    <div className="space-y-10 pb-20 text-foreground">
      <OrganizerGuide kind="league" />
      {!embedded ? (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1">
            <Badge className="bg-primary/10 text-primary border-none font-black uppercase text-[9px] h-6 px-3">Competition Management</Badge>
            <h1 className="text-4xl md:text-5xl font-black tracking-tighter uppercase leading-none">{leaguesLabel}</h1>
          </div>
          <div className="flex gap-2">
            {allLeagues.some(l => l.isArchived) || showArchived ? (
              <Button variant="ghost" size="sm" onClick={() => setShowArchived(!showArchived)} className="h-14 px-6 rounded-2xl border-2 font-black uppercase text-[10px] tracking-widest flex items-center gap-2">
                 <Clock className="h-4 w-4" />
                 {showArchived ? 'View active leagues' : 'View archived leagues'}
              </Button>
            ) : null}
            {!activeLeague && hasLeagueCreationAccess && lifecyclePolicy.create && (
              <Button disabled={leagueCreationLimitReached} className="h-14 px-8 rounded-2xl text-lg font-black shadow-xl shadow-primary/20" onClick={() => setIsCreateOpen(true)}>
                <Plus className="h-5 w-5 mr-2" /> {leagueCreationLimitReached ? `${leagueLabel} Limit Reached` : `Create ${leagueLabel}`}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex justify-end gap-2">
          {allLeagues.some(l => l.isArchived) || showArchived ? (
            <Button variant="ghost" size="sm" onClick={() => setShowArchived(!showArchived)} className="h-11 px-5 rounded-2xl border-2 font-black uppercase text-[10px] tracking-widest flex items-center gap-2">
               <Clock className="h-4 w-4" />
               {showArchived ? 'Active Hubs' : 'Archived Hubs'}
            </Button>
          ) : null}
          {!activeLeague && hasLeagueCreationAccess && lifecyclePolicy.create && (
            <Button disabled={leagueCreationLimitReached} className="h-11 px-6 rounded-2xl font-black shadow-xl shadow-primary/20 text-xs" onClick={() => setIsCreateOpen(true)}>
              <Plus className="h-4 w-4 mr-2" /> {leagueCreationLimitReached ? `${leagueLabel} Limit Reached` : `Create ${leagueLabel}`}
            </Button>
          )}
        </div>
      )}

      {leagues && leagues.length > 0 && (
        <div className="flex flex-col gap-8">
          {!selectedLeagueId && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6 lg:gap-8 animate-in fade-in duration-500">
              {groupedLeagues.map((group) => {
                const hasDivisions = group.items.length > 1 || group.items.some(l => l.divisionTitle);
                
                if (!hasDivisions) {
                  const league = group.items[0];
                  return (
                    <Card 
                      key={league.id} 
                      className="rounded-4xl border-none shadow-xl overflow-hidden bg-white flex flex-col group transition-all hover:shadow-2xl hover:ring-2 hover:ring-primary/10 cursor-pointer"
                      onClick={() => setSelectedLeagueId(league.id)}
                    >

                      <CardContent className="p-5 sm:p-8 lg:p-10 space-y-6 sm:space-y-8 flex-1">
                        <div className="flex justify-between items-start">
                          <div className="bg-primary/5 p-5 rounded-3xl text-primary shadow-inner">
                            <Trophy className="h-10 w-10" />
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge
                              variant="outline"
                              className={cn(
                                'font-black text-[9px] h-7 px-3 uppercase',
                                getLeagueDeploymentLabel(league) === 'Schedule live'
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700'
                                  : 'border-amber-500/30 bg-amber-500/10 text-amber-700'
                              )}
                            >
                              {getLeagueDeploymentLabel(league)}
                            </Badge>
                            <Badge variant="secondary" className="bg-black text-white border-none font-black text-[10px] h-7 px-4 shadow-lg uppercase">
                              {league.sport}
                            </Badge>
                            {lifecyclePolicy.delete && canManageLeagueRecord(league) && (
                              <Button
                                aria-label={`Delete ${league.name}`}
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0 rounded-lg text-muted-foreground hover:bg-red-500 hover:text-white"
                                onClick={(e) => { e.stopPropagation(); handleDeleteLeagueId(league, league.name); }}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </div>
                        <div className="space-y-1 min-w-0">
                          <h3 className="text-xl sm:text-2xl font-black uppercase tracking-tight group-hover:text-primary transition-colors leading-tight wrap-break-word overflow-hidden">{league.name}</h3>
                          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">
                            {Object.keys(league.teams || {}).length} squads • ID: {(league.slug || league.id).toUpperCase()}
                          </p>
                        </div>
                        <div className="pt-4 border-t flex flex-col sm:flex-row justify-between items-center gap-3">
                           <div className="flex gap-1.5 overflow-hidden w-full sm:w-auto justify-center sm:justify-start">
                             <div className="h-8 w-8 rounded-lg bg-muted/20 flex items-center justify-center shrink-0"><Users className="h-4 w-4 opacity-40" /></div>
                             <div className="h-8 w-8 rounded-lg bg-muted/20 flex items-center justify-center shrink-0"><Zap className="h-4 w-4 opacity-40" /></div>
                           </div>
                           <div className="flex gap-2 w-full sm:w-auto">
                             {lifecyclePolicy.clone && canManageLeagueRecord(league) && (
                               <Button 
                                 variant="outline" 
                                 size="sm" 
                                 className="h-9 px-4 rounded-xl border-2 font-black uppercase text-[9px] tracking-widest hover:bg-black hover:text-white transition-all flex-1 sm:flex-none"
                                 onClick={(e) => {
                                   e.stopPropagation();
                                   setDuplicatingLeague(league);
                                   setCloneDestination('division');
                                   setDuplicateTitle('Main Division Copy');
                                   setIsDuplicateOpen(true);
                                 }}
                               >
                                 <Copy className="h-3.5 w-3.5 mr-2" /> Clone
                               </Button>
                             )}
                             {league.isArchived ? (
                               <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); handleUnarchiveLeague(league.id); }} className="h-9 rounded-xl text-[9px] font-black uppercase hover:bg-green-600 hover:text-white transition-all text-green-600 border border-green-600/20 px-4 flex-1 sm:flex-none">Restore Hub</Button>
                             ) : (
                               <Button variant="ghost" size="sm" className="h-9 rounded-xl text-[9px] font-black uppercase group-hover:bg-primary group-hover:text-white transition-all px-4 flex-1 sm:flex-none border-2 border-transparent group-hover:border-primary">Select Hub</Button>
                             )}
                           </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                }

                const primaryLeague = group.items[0];
                return (
                  <Card 
                    key={group.name} 
                    className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white flex flex-col group transition-all col-span-1 sm:col-span-2 xl:col-span-3 border border-black/5"
                  >

                    <CardContent className="p-6 sm:p-8 lg:p-10 space-y-8 flex-1">
                      <div className="flex justify-between items-start">
                        <div className="space-y-3">
                          <div className="flex items-center gap-3">
                            <div className="bg-primary/5 p-4 rounded-[1.25rem] text-primary shadow-inner">
                              <Trophy className="h-7 w-7" />
                            </div>
                            <div>
                              <h3 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-black">{group.name}</h3>
                              <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">
                                {group.items.length} divisions • {group.items.filter(item => getLeagueDeploymentLabel(item) === 'Schedule live').length} with schedules • {group.items.reduce((acc, curr) => acc + Object.keys(curr.teams || {}).length, 0)} total squads
                              </p>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary" className="bg-black text-white border-none font-black text-[10px] h-7 px-4 shadow-lg uppercase">{primaryLeague.sport}</Badge>
                          {lifecyclePolicy.delete && canManageLeagueRecord(primaryLeague) && (
                            <Button aria-label={`Delete entire league ${group.name}`} variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-muted-foreground hover:bg-red-500 hover:text-white" onClick={() => handleDeleteLeagueGroup(group.items, group.name)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {group.items.map((divLeague) => {
                          const divisionName = divLeague.divisionTitle || "Main Division";
                          let badgeBg = "bg-primary/10 text-primary border-primary/20 hover:bg-primary/20";
                          if (divisionName.toLowerCase().includes("gold") || divisionName.toLowerCase().includes("varsity")) {
                            badgeBg = "bg-amber-500/10 text-amber-600 border-amber-500/20 hover:bg-amber-500/20";
                          } else if (divisionName.toLowerCase().includes("silver") || divisionName.toLowerCase().includes("jv") || divisionName.toLowerCase().includes("junior")) {
                            badgeBg = "bg-slate-400/10 text-slate-600 border-slate-400/20 hover:bg-slate-400/20";
                          } else if (divisionName.toLowerCase().includes("bronze") || divisionName.toLowerCase().includes("freshman")) {
                            badgeBg = "bg-orange-700/10 text-orange-700 border-orange-700/20 hover:bg-orange-700/20";
                          }
                          
                          return (
                            <div 
                              key={divLeague.id}
                              onClick={() => setSelectedLeagueId(divLeague.id)}
                              className="rounded-[1.75rem] border-2 border-black/5 hover:border-primary/20 bg-muted/5 hover:bg-primary/2 p-5 space-y-4 transition-all duration-300 cursor-pointer flex flex-col justify-between group/div"
                            >
                              <div className="space-y-3">
                                <div className="flex justify-between items-start gap-2">
                                  <div className="flex flex-wrap gap-2">
                                    <Badge className={`border font-black text-[9px] h-6 px-3 uppercase tracking-wider ${badgeBg}`}>
                                      {divisionName}
                                    </Badge>
                                    <Badge
                                      variant="outline"
                                      className={cn(
                                        'font-black text-[8px] h-6 px-2.5 uppercase',
                                        getLeagueDeploymentLabel(divLeague) === 'Schedule live'
                                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700'
                                          : 'border-amber-500/30 bg-amber-500/10 text-amber-700'
                                      )}
                                    >
                                      {getLeagueDeploymentLabel(divLeague)}
                                    </Badge>
                                  </div>
                                  {lifecyclePolicy.delete && canManageLeagueRecord(divLeague) && (
                                    <Button
                                      aria-label={`Delete ${divLeague.name} ${divisionName}`}
                                      variant="ghost"
                                      size="sm" 
                                      className="h-7 w-7 p-0 rounded-lg hover:bg-red-500 hover:text-white text-muted-foreground/60 transition-all opacity-0 group-hover/div:opacity-100"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDeleteLeagueId(divLeague, `${divLeague.name} (${divisionName})`);
                                      }}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                </div>
                                <div className="space-y-1">
                                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">
                                    {Object.keys(divLeague.teams || {}).length} squads enrolled
                                  </p>
                                  <p className="text-[9px] text-muted-foreground/60 font-mono">
                                    ID: {(divLeague.slug || divLeague.id).toUpperCase()}
                                  </p>
                                </div>
                              </div>
                              <div className="pt-3 border-t border-black/5 flex items-center justify-between gap-2">
                                <div className="flex gap-2">
                                  {lifecyclePolicy.clone && canManageLeagueRecord(divLeague) && (
                                    <Button 
                                      variant="outline" 
                                      size="sm" 
                                      className="h-8 px-3 rounded-lg border-2 font-black uppercase text-[8px] tracking-wider hover:bg-black hover:text-white transition-all"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setDuplicatingLeague(divLeague);
                                        setCloneDestination('division');
                                        setDuplicateTitle(`${divisionName} Copy`);
                                        setIsDuplicateOpen(true);
                                      }}
                                    >
                                      <Copy className="h-3 w-3 mr-1" /> Clone
                                    </Button>
                                  )}
                                </div>
                                <Button
                                  variant="ghost"
                                  size="sm" 
                                  className="h-8 rounded-lg text-[8px] font-black uppercase border border-primary/20 text-primary group-hover/div:bg-primary group-hover/div:text-white transition-all px-3"
                                >
                                  Select Hub
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
              {canCreateLeague && (
              <Card 
                className="rounded-[3rem] border-2 border-dashed border-muted bg-transparent flex flex-col items-center justify-center p-12 group hover:border-primary/40 transition-all cursor-pointer min-h-[250px]"
                onClick={() => setIsCreateOpen(true)}
              >
                <Plus className="h-12 w-12 text-muted-foreground group-hover:text-primary transition-all mb-4" />
                <p className="text-xs font-black uppercase text-muted-foreground group-hover:text-primary">New {leagueLabel} Hub</p>
              </Card>
              )}
            </div>
          )}
        </div>
      )}

      {selectedLeagueId && !activeLeague ? (
        <div className="flex min-h-[280px] flex-col items-center justify-center rounded-[3rem] border-2 border-dashed bg-muted/10 px-6 text-center">
          <Loader2 className="mb-5 h-10 w-10 animate-spin text-primary" />
          <h3 className="text-2xl font-black uppercase">Opening {openingCloneName || leagueLabel}</h3>
          <p className="mt-2 max-w-md text-sm font-medium text-muted-foreground">
            The new setup has been saved. It will open here as soon as the league list refreshes.
          </p>
        </div>
      ) : selectedLeagueId && activeLeague ? (
        <div className="space-y-8 animate-in slide-in-from-right-4 duration-500">
          <PageEntityScope entity={{ kind: 'league', id: selectedLeagueId }} />
          <div className="flex items-center gap-3 mb-4 min-w-0">
            <Button aria-label="Back to leagues" variant="ghost" size="icon" onClick={() => setSelectedLeagueId(null)} className="rounded-full h-10 w-10 md:h-12 md:w-12 border-2 hover:bg-muted shrink-0 text-black border-black"><ChevronLeft className="h-5 w-5 md:h-6 md:w-6" /></Button>
            <div className="bg-primary/5 px-3 py-2 rounded-xl text-primary font-black uppercase text-[10px] tracking-widest border border-primary/10 flex items-center gap-1.5 min-w-0 overflow-hidden">
              <span className="truncate">Active Context: {activeLeague.name}</span>
              {activeLeague.divisionTitle && (
                <span className="text-muted-foreground/80 shrink-0">• {activeLeague.divisionTitle}</span>
              )}
            </div>
            <Badge
              variant="outline"
              className={cn(
                'shrink-0 font-black text-[9px] uppercase',
                getLeagueDeploymentLabel(activeLeague) === 'Schedule live'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-700'
              )}
            >
              {getLeagueDeploymentLabel(activeLeague)}
            </Badge>
          </div>
          <Card className="rounded-4xl md:rounded-[2.5rem] border-none shadow-2xl overflow-hidden bg-black text-white p-5 md:p-10 relative group">
            <div className="absolute top-0 right-0 p-6 md:p-10 opacity-10 -rotate-12 pointer-events-none group-hover:scale-110 transition-transform duration-700"><ShieldCheck className="h-32 w-32 md:h-48 md:w-48" /></div>
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-5 md:gap-8 relative z-10">
              <div className="flex items-center gap-4 md:gap-6 min-w-0">
                <div className="bg-primary p-3 md:p-5 rounded-2xl md:rounded-3xl shadow-xl shrink-0"><Trophy className="h-7 w-7 md:h-10 md:w-10 text-white" /></div>
              <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-2xl md:text-4xl font-black uppercase tracking-tight leading-none wrap-break-word">{activeLeague.name}</h2>
                    {activeLeague.divisionTitle && (
                      <Badge className="bg-primary text-white border-none font-black text-[10px] h-6 px-3.5 uppercase tracking-wider">
                        {activeLeague.divisionTitle}
                      </Badge>
                    )}
                    <Badge variant="outline" className="border-white/20 text-white font-black text-[8px] h-5 px-2">ACTIVE HUB</Badge>
                  </div>
                  <p className="text-white/60 text-[10px] font-bold uppercase tracking-widest mt-2">{activeLeague.sport} • {Object.keys(activeLeague.teams || {}).length} Participating Squads</p>
                  {/* Editable League ID/Slug */}
                  <div className="flex flex-wrap items-center gap-2 mt-3">
                    <div className="flex items-center gap-1.5 bg-white/10 border border-white/20 rounded-lg px-3 h-9 max-w-full overflow-hidden">
                      <LinkIcon className="h-3 w-3 text-white/40 shrink-0" />
                      {canManageLeagueRecord(activeLeague) ? (
                        <input
                          defaultValue={activeLeague.slug || activeLeague.id}
                          onBlur={async (e) => {
                            const newSlug = e.target.value.trim().toLowerCase().replace(/\s+/g, '-');
                            if (newSlug && newSlug !== (activeLeague.slug || activeLeague.id)) {
                              try {
                                await updateLeague(activeLeague.id, { slug: newSlug });
                                toast({ title: 'League ID Updated', description: `Portal URL now uses: ${newSlug}` });
                              } catch (err) {
                                toast({ title: 'Update Failed', variant: 'destructive' });
                              }
                            }
                          }}
                          className="bg-transparent text-white/80 font-black text-[10px] uppercase tracking-widest outline-none w-32 md:w-40 placeholder:text-white/30 border-b border-white/20 focus:border-primary pb-0.5"
                          placeholder="league-slug"
                        />
                      ) : (
                        <span className="text-white/60 font-black text-[10px] uppercase tracking-widest truncate max-w-[120px] md:max-w-none">{activeLeague.slug || activeLeague.id}</span>
                      )}
                      <button
                        aria-label="Copy league ID"
                        onClick={() => { navigator.clipboard.writeText(activeLeague.slug || activeLeague.id); toast({ title: 'League ID Copied' }); }}
                        className="text-white/30 hover:text-white transition-colors ml-1 shrink-0"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="text-white/30 text-[8px] font-bold uppercase tracking-widest hidden sm:inline">League ID / Slug</span>
                  </div>
                </div>
              </div>
              {canManageLeagueRecord(activeLeague) && (
                <div className="flex flex-wrap gap-2 justify-start md:justify-end w-full md:w-auto">
                  <Button 
                    aria-label="Copy public registration link"
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}/register/league/${activeLeague.slug || activeLeague.id}?protocol=team_config`);
                      toast({ title: "Public Link Copied", description: "The registration portal link is ready to share." });
                    }} 
                    variant="ghost" 
                    size="icon" 
                    className="h-10 w-10 md:h-12 md:w-12 rounded-xl border-white/20 border hover:bg-white/10 text-white transition-all"
                  >
                    <Share2 className="h-4 w-4 md:h-5 md:w-5" />
                  </Button>
                  <Button aria-label={`Edit ${leagueLabel.toLowerCase()}`} onClick={handleEditLeague} variant="ghost" size="icon" className="h-10 w-10 md:h-12 md:w-12 rounded-xl border-white/20 border hover:bg-white/10 text-white transition-all"><Settings className="h-4 w-4 md:h-5 md:w-5" /></Button>
                  <Button onClick={() => setIsSeasonOpen(true)} variant="outline" className="rounded-xl h-10 md:h-12 px-4 md:px-6 border-white/20 bg-white/5 text-white hover:bg-white hover:text-black transition-all flex items-center gap-2 text-xs">
                    Build your season schedule
                  </Button>
                  {activeLeague.schedulerConfig && (
                    <Button 
                      onClick={handleDeployLeagueSchedule} 
                      disabled={isDeployingSchedule}
                      className="rounded-xl h-10 md:h-12 px-4 md:px-6 bg-primary text-white hover:bg-primary/90 hover:text-white transition-all flex items-center gap-2 font-black uppercase text-xs shadow-xl"
                    >
                      {isDeployingSchedule ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                      <span className="hidden sm:inline">Deploy Season Schedule</span>
                      <span className="sm:hidden">Deploy</span>
                    </Button>
                  )}
                  {!isStarter && (
                  <Button 
                    variant="default" 
                    className="rounded-xl h-10 md:h-12 px-4 md:px-6 font-black uppercase text-xs shadow-xl flex items-center gap-2 hover:text-black transition-all"
                    onClick={() => router.push(`/leagues/registration/${activeLeague.id}`)}
                  >
                    <FileText className="h-4 w-4" />
                    <span className="hidden sm:inline">Portal Architect</span>
                    <span className="sm:hidden">Portal</span>
                  </Button>
                  )}
                </div>
              )}
            </div>
          </Card>


            <div className="flex flex-col sm:flex-row items-baseline justify-between gap-4">
              <div className="flex flex-col gap-4 w-full">
                <div className="bg-muted/50 p-1.5 rounded-2xl border-2 inline-flex shadow-inner overflow-x-auto max-w-full no-scrollbar">
                  <Button 
                    variant={activeTab === 'teams' ? 'default' : 'ghost'} 
                    className="rounded-xl font-black text-[10px] uppercase px-8 transition-all shrink-0 flex items-center gap-2" 
                    onClick={() => setActiveTab('teams')}
                  >
                    Teams
                    {activeTab === 'teams' && canManageLeagueRecord(activeLeague) && (
                      <span 
                        onClick={(e) => { 
                          e.stopPropagation(); 
                          router.push(`/leagues/registration/${activeLeague.id}?protocol=team_config`); 
                        }} 
                        className="bg-white text-primary text-[8px] font-black uppercase px-2 py-0.5 rounded-full hover:scale-105 transition-all shadow-sm shrink-0"
                      >
                        + Add Teams
                      </span>
                    )}
                  </Button>
                  <Button variant={activeTab === 'schedule' ? 'default' : 'ghost'} className="rounded-xl font-black text-[10px] uppercase px-8 transition-all shrink-0" onClick={() => setActiveTab('schedule')}>Schedule</Button>
                  {canManageLeagues && <Button variant={activeTab === 'players' ? 'default' : 'ghost'} className="rounded-xl font-black text-[10px] uppercase px-8 transition-all shrink-0" onClick={() => setActiveTab('players')}>Players</Button>}
                  {canManageLeagues && !isStarter && <Button variant={activeTab === 'portals' ? 'default' : 'ghost'} className="rounded-xl font-black text-[10px] uppercase px-8 transition-all shrink-0" onClick={() => setActiveTab('portals')}>Portals</Button>}
                  {canManageLeagues && <Button variant={activeTab === 'safety' ? 'default' : 'ghost'} className="rounded-xl font-black text-[10px] uppercase px-8 transition-all shrink-0" onClick={() => setActiveTab('safety')}>Safety</Button>}
                  {canManageLeagues && !isStarter && <Button variant={activeTab === 'compliance' ? 'default' : 'ghost'} className="rounded-xl font-black text-[10px] uppercase px-8 transition-all shrink-0" onClick={() => setActiveTab('compliance')}>Compliance</Button>}
                </div>
                
                {activeTab === 'teams' && activeLeague.divisions && activeLeague.divisions.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2">
                    <Button 
                      variant={!selectedDivision ? 'secondary' : 'ghost'} 
                      size="sm" 
                      onClick={() => setSelectedDivision(null)}
                      className="h-8 rounded-xl font-black text-[9px] uppercase px-4 shrink-0 transition-all"
                    >
                      All Tiers
                    </Button>
                    {activeLeague.divisions.map((d: string) => (
                      <Button 
                        key={d}
                        variant={selectedDivision === d ? 'secondary' : 'ghost'} 
                        size="sm" 
                        onClick={() => setSelectedDivision(d)}
                        className="h-8 rounded-xl font-black text-[9px] uppercase px-4 shrink-0 transition-all"
                      >
                        {d} Division
                      </Button>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex gap-2 w-full sm:w-auto mt-2 sm:mt-0">
              {activeTab === 'teams' && (
                <Button variant="outline" className="flex-1 sm:flex-none h-11 rounded-xl border-2 font-black uppercase text-[10px]" onClick={exportStandings}>
                  <Download className="h-4 w-4 mr-2" /> Download Standings
                </Button>
              )}
              {activeTab === 'players' && (
                <Button variant="outline" className="flex-1 sm:flex-none h-11 rounded-xl border-2 font-black uppercase text-[10px]" onClick={exportPersonnelLog}>
                  <Download className="h-4 w-4 mr-2" /> Download Personnel Log
                </Button>
              )}
            </div>
          </div>

          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)} className="mt-0">
            <TabsContent value="teams" className="mt-0 animate-in fade-in duration-500">
              <Card className="rounded-4xl md:rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white ring-1 ring-black/5">
                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-muted/30 text-[9px] font-black uppercase tracking-widest border-b"><tr><th className="px-4 md:px-10 py-4 md:py-5">Squad Rank</th><th className="px-3 md:px-4 py-4 md:py-5 text-center">Portal Code</th><th className="px-3 md:px-4 py-4 md:py-5 text-center">Record</th><th className="px-3 md:px-4 py-4 md:py-5 text-center">PTS</th><th className="px-3 md:px-4 py-4 md:py-5 text-center">Compliance</th><th className="px-4 md:px-10 py-4 md:py-5 text-right text-primary">Actions</th></tr></thead>
                      <tbody className="divide-y divide-muted/50">{sortedStandings.map((team, idx) => (
                        <tr key={team.id} className="hover:bg-primary/5 transition-colors group">
                          <td className="px-4 md:px-10 py-4 md:py-6">
                            <div className="flex items-center gap-4">
                              <span className="text-xs font-black text-muted-foreground/40 w-6">{idx + 1}</span>
                              <SquadIdentity 
                                teamId={team.id} 
                                teamName={team.teamName} 
                                logoUrl={team.teamLogoUrl || teamLogoMap[team.id]}
                                logoClassName="h-10 w-10 rounded-xl shadow-sm border-2"
                                showNameWithLogo
                                horizontal
                                textClassName="font-black text-sm uppercase truncate text-foreground"
                              />
                              <div>
                                <div className="flex items-center gap-2">
                                  {team.division && <Badge className="bg-primary/5 text-primary border-none text-[7px] font-black uppercase px-2 h-4">{team.division}</Badge>}
                                </div>
                                <p className="text-[8px] font-bold text-muted-foreground uppercase opacity-60">{team.coachName || 'Staff Managed'}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-6 text-center">
                            {(team.inviteCode || team.teamCode || team.code) ? (
                              <Badge variant="outline" className="border-primary/20 text-primary font-black text-[9px] h-6 px-3">{team.inviteCode || team.teamCode || team.code}</Badge>
                            ) : (
                              <span className="text-[10px] font-bold text-muted-foreground/30">—</span>
                            )}
                          </td>
                          <td className="px-4 py-6 text-center font-bold text-sm">
                            <div className="flex items-center justify-center gap-1">
                              <span className="text-green-600">{team.wins}</span>
                              <span className="opacity-20">/</span>
                              <span className="text-red-600">{team.losses}</span>
                              <span className="opacity-20">/</span>
                              <span className="text-muted-foreground/60">{team.ties || 0}</span>
                            </div>
                          </td>
                          <td className="px-4 py-6 text-center font-black text-primary">{team.points}</td>
                          <td className="px-4 py-6 text-center">
                            {team.signedAt ? (
                              <div className="space-y-0.5 text-center">
                                <Badge className="bg-green-100 text-green-700 border-none font-black text-[7px] h-4">SIGNED</Badge>
                                <p className="text-[6px] font-bold text-muted-foreground uppercase">{format(new Date(team.signedAt), (clockMode === '24' ? 'MMM d, HH:mm' : 'MMM d, p'))}</p>
                              </div>
                            ) : (
                              <Badge variant="outline" className={cn("text-[7px] font-black uppercase border-dashed", (team.manual || team.id.startsWith('manual_')) ? "text-amber-600 border-amber-200 bg-amber-50" : "opacity-30")}>
                                {(team.manual || team.id.startsWith('manual_')) ? "WAIVER PENDING" : "PENDING"}
                              </Badge>
                            )}
                          </td>
                          <td className="px-4 md:px-10 py-4 md:py-6 text-right">
                            <div className="flex items-center justify-end gap-4">
                              {canManageLeagueRecord(activeLeague) && (
                                <div className="flex gap-1 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
                                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg hover:bg-primary/10 text-primary" onClick={() => handleEditTeam(team)}>
                                    <Edit3 className="h-4 w-4" />
                                  </Button>
                                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg hover:bg-destructive/10 text-destructive" onClick={() => removeTeamFromLeague(activeLeague.id, team.id)}>
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              )}
                              <span className="font-black text-lg text-primary w-12">{team.points}</span>
                            </div>
                          </td>
                        </tr>
                      ))}</tbody>
                    </table>
                </div>
              </Card>
            </TabsContent>
            <TabsContent value="schedule" className="mt-0 animate-in fade-in duration-500">
              <LeagueTeamActivities league={activeLeague} />
              <LeagueOverview organizer={canManageLeagueRecord(activeLeague)} 
                league={activeLeague} 
                schedule={activeLeague.schedule || []} 
                onOpenManualGame={() => setIsManualGameOpen(true)} 
                onOpenScheduler={() => setIsSeasonOpen(true)} 
                onDeploySchedule={handleDeployLeagueSchedule}
                isDeployingSchedule={isDeployingSchedule}
              />
            </TabsContent>
            <TabsContent value="players" className="mt-0 animate-in fade-in duration-500">
              <div className="space-y-6">
                <div className="flex items-center justify-between px-2">
                  <div className="flex items-center gap-3"><Users className="h-5 w-5 text-primary" /><h3 className="text-xl font-black uppercase text-foreground">Personnel Hub</h3></div>
                  <div className="flex items-center gap-3">
                    {canManageLeagueRecord(activeLeague) && (
                      <Button 
                        variant="outline" 
                        onClick={() => setIsManualPlayerOpen(true)}
                        className="rounded-xl h-10 px-6 font-black uppercase text-[10px] flex items-center gap-1.5"
                      >
                        <Plus className="h-4 w-4" /> Add Player
                      </Button>
                    )}
                    <Link href={`/leagues/registration/${activeLeague.id}?protocol=player_config`}>
                      <Button variant="outline" className="rounded-xl h-10 px-6 font-black uppercase text-[10px]">Open Athlete Pipeline</Button>
                    </Link>
                  </div>
                </div>
                <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white ring-1 ring-black/5">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-muted/30 text-[9px] font-black uppercase tracking-widest border-b"><tr><th className="px-4 md:px-10 py-4 md:py-5">Athlete Name</th><th className="px-3 md:px-4 py-4 md:py-5 text-center">Portal Code</th><th className="px-3 md:px-4 py-4 md:py-5 text-center">Status</th><th className="px-3 md:px-4 py-4 md:py-5 text-center">Compliance</th><th className="px-4 md:px-10 py-4 md:py-5 text-right">Contact</th></tr></thead>
                      <tbody className="divide-y divide-muted/50">
                        {Object.entries(activeLeague.individualRecruits || {}).map(([id, p]) => (
                          <tr key={id} className="hover:bg-primary/5 transition-colors group">
                            <td className="px-4 md:px-10 py-4 md:py-6">
                              <div className="flex items-center gap-4">
                                <div className="h-10 w-10 rounded-xl bg-primary/5 flex items-center justify-center text-primary"><UserPlus className="h-5 w-5" /></div>
                                <div className="space-y-1">
                                  <span className="font-black text-sm uppercase truncate text-foreground block">{p.name}</span>
                                  {p.teamName ? (
                                    <p className="text-[7px] font-black text-emerald-600 uppercase flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Affiliation: {p.teamName}
                                    </p>
                                  ) : (
                                    canManageLeagueRecord(activeLeague) && (
                                      <div onClick={(e) => e.stopPropagation()}>
                                        <Select
                                          onValueChange={(tId) => handleAssignPlayerToTeam(id, tId)}
                                          disabled={isProcessing}
                                        >
                                          <SelectTrigger className="h-8 rounded-lg border font-black text-[8px] uppercase w-40 bg-white text-foreground">
                                            <SelectValue placeholder="Assign to Team..." />
                                          </SelectTrigger>
                                          <SelectContent className="rounded-xl bg-white border shadow-2xl z-100">
                                            {Object.entries(activeLeague.teams || {})
                                              .filter(([_, t]) => t.status === 'accepted' || t.status === 'assigned')
                                              .map(([tId, t]) => (
                                                <SelectItem key={tId} value={tId} className="font-bold uppercase text-[9px]">
                                                  {t.teamName}
                                                </SelectItem>
                                              ))}
                                            {Object.entries(activeLeague.teams || {}).filter(([_, t]) => t.status === 'accepted' || t.status === 'assigned').length === 0 && (
                                              <div className="p-3 text-[8px] font-bold uppercase text-muted-foreground text-center">No enrolled teams</div>
                                            )}
                                          </SelectContent>
                                        </Select>
                                      </div>
                                    )
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-3 md:px-4 py-4 md:py-6 text-center font-bold text-xs">
                              {(p.teamCode || p.inviteCode || p.code) ? (
                                <Badge variant="outline" className="border-primary/20 text-primary font-black text-[9px] h-6 px-3">{p.teamCode || p.inviteCode || p.code}</Badge>
                              ) : (
                                <span className="text-[10px] font-bold text-muted-foreground/30">—</span>
                              )}
                            </td>
                            <td className="px-3 md:px-4 py-4 md:py-6 text-center">
                              <Badge className={cn("border-none font-black text-[8px] uppercase px-3 h-6", p.status === 'pending' ? "bg-amber-100 text-amber-700" : "bg-green-100 text-green-700")}>{p.status}</Badge>
                            </td>
                            <td className="px-3 md:px-4 py-4 md:py-6 text-center">
                              {p.signedAt ? (
                                <div className="space-y-0.5">
                                  <Badge className="bg-black/5 text-black border-none font-black text-[7px] h-4">SIGNED</Badge>
                                  <p className="text-[6px] font-bold text-muted-foreground uppercase">{format(new Date(p.signedAt), (clockMode === '24' ? 'MMM d, HH:mm' : 'MMM d, p'))}</p>
                                </div>
                              ) : <span className="text-[8px] font-bold text-muted-foreground uppercase opacity-40 italic">Pending</span>}
                            </td>
                            <td className="px-4 md:px-10 py-4 md:py-6 text-right">
                              <div className="flex items-center justify-end gap-2">
                                {p.signedAt && activeLeague && (
                                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg hover:bg-primary/10 text-primary" onClick={() => exportWaiver({ 
                                    id: id, 
                                    title: p.name, 
                                    signer: p.name, 
                                    signedAt: p.signedAt!, 
                                    waiverText: `Official ${leagueLabel} Participation Waiver`,
                                    registrationId: (activeLeague as any).id || selectedLeagueId || '',
                                    answers: { name: p.name, email: p.email, phone: p.phone, status: p.status, type: 'individual' }, 
                                    type: 'individual' 
                                  })}>
                                    <Download className="h-4 w-4" />
                                  </Button>
                                )}
                                <span className="font-bold text-[10px] text-muted-foreground uppercase">{p.email}</span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {(!activeLeague.individualRecruits || Object.keys(activeLeague.individualRecruits).length === 0) && (
                      <div className="py-24 text-center opacity-20 italic font-black uppercase text-xs">No active personnel applicants detected.</div>
                    )}
                  </div>
                </Card>
              </div>
            </TabsContent>
            
            <TabsContent value="compliance" className="mt-0 animate-in fade-in duration-500">
               <div className="space-y-6">
                <div className="flex items-center justify-between px-2">
                  <div className="flex items-center gap-3"><ShieldCheck className="h-5 w-5 text-primary" /><h3 className="text-xl font-black uppercase text-foreground">Compliance Archive</h3></div>
                  <Button variant="outline" onClick={exportAllWaivers} className="rounded-xl h-10 px-6 font-black uppercase text-[10px] flex items-center gap-2">
                    <Download className="h-3 w-3" /> Download Full Archive
                  </Button>
                </div>
                <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white ring-1 ring-black/5">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-muted/30 text-[9px] font-black uppercase tracking-widest border-b"><tr><th className="px-4 md:px-10 py-4 md:py-5">Document Title</th><th className="px-3 md:px-4 py-4 md:py-5">Type</th><th className="px-3 md:px-4 py-4 md:py-5">Signer</th><th className="px-3 md:px-4 py-4 md:py-5">Signed Date</th><th className="px-4 md:px-10 py-4 md:py-5 text-right">Actions</th></tr></thead>
                      <tbody className="divide-y divide-muted/50">
                        {waivers.map((waiver) => (
                          <tr key={waiver.id} className="hover:bg-primary/5 transition-colors group">
                            <td className="px-4 md:px-10 py-4 md:py-6">
                              <div className="flex items-center gap-4">
                                <div className="h-10 w-10 rounded-xl bg-primary/5 flex items-center justify-center text-primary"><FileText className="h-5 w-5" /></div>
                                <span className="font-black text-sm uppercase truncate text-foreground">{waiver.title}</span>
                              </div>
                            </td>
                            <td className="px-4 py-6 text-[10px] font-black uppercase text-muted-foreground">{waiver.type}</td>
                            <td className="px-4 py-6 font-black text-xs uppercase">{waiver.signer}</td>
                            <td className="px-4 py-6 text-[10px] font-bold text-muted-foreground uppercase">{format(new Date(waiver.signedAt), (clockMode === '24' ? 'MMM d, HH:mm' : 'MMM d, h:mm a'))}</td>
                            <td className="px-4 md:px-10 py-4 md:py-6 text-right">
                              {!isStarter && (
                              <Button variant="ghost" size="icon" className="h-10 w-10 rounded-xl hover:bg-primary/10 text-primary" onClick={() => exportWaiver(waiver)}>
                                <Download className="h-5 w-5" />
                              </Button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {waivers.length === 0 && (
                      <div className="py-24 text-center opacity-20 italic font-black uppercase text-xs">No signed compliance documents archived yet.</div>
                    )}
                  </div>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="portals" className="mt-0 animate-in fade-in duration-500">
              <PublicPageEntry entity={{ kind: 'league', id: selectedLeagueId }} className="mb-4" />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                <Card className="rounded-[2.5rem] border-none shadow-xl bg-orange-600 text-white p-8 space-y-4 group transition-all">
                  <div className="flex items-center justify-between">
                    <Badge className="bg-white text-orange-600 border-none font-black text-[8px] h-5 px-2">SQUAD ARCHITECT</Badge>
                  </div>
                  <h4 className="text-2xl font-black uppercase tracking-tight leading-none">Team Registration</h4>
                  <p className="text-xs text-white/80 font-medium leading-relaxed italic">Public portal for new squads to join the roster.</p>
                  {!portalEnabled('team_config') && <div className="rounded-xl border border-white/20 bg-black/20 p-3 text-[10px] font-bold">This feature is disabled. Open Portal Architect and enable Team Registration before sharing it.</div>}
                  <div className="flex gap-2">
                    <Button disabled={!portalEnabled('team_config')} variant="outline" className="flex-1 h-12 rounded-xl bg-white/10 border-white/20 text-white hover:bg-white/20" onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/register/league/${activeLeague.inviteCode || activeLeague.id}?protocol=team_config`); toast({ title: "Portal Link Copied" }); }}>Copy Link <Share2 className="ml-2 h-3 w-3" /></Button>
                    <Button variant="outline" className="h-12 w-12 rounded-xl bg-white/10 border-white/20 text-white hover:bg-white/20" onClick={() => router.push(`/leagues/registration/${activeLeague.id}?protocol=team_config`)}><Settings className="h-4 w-4" /></Button>
                  </div>
                </Card>

                <Card className="rounded-[2.5rem] border-none shadow-xl bg-blue-600 text-white p-8 space-y-4 group transition-all">
                  <Badge className="bg-white text-blue-600 border-none font-black text-[8px] h-5 px-2">ATHLETE PIPELINE</Badge>
                  <h4 className="text-2xl font-black uppercase tracking-tight leading-none">Athlete Pipeline</h4>
                  <p className="text-xs text-white/80 font-medium leading-relaxed italic">Public portal for athletes seeking squad placement.</p>
                  {!portalEnabled('player_config') && <div className="rounded-xl border border-white/20 bg-black/20 p-3 text-[10px] font-bold">This feature is disabled. Open Portal Architect and enable Athlete Pipeline before using it.</div>}
                  <div className="flex gap-2">
                    <Button disabled={!portalEnabled('player_config')} variant="outline" className="flex-1 h-12 rounded-xl bg-white/10 border-white/20 text-white hover:bg-white/20" onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/register/league/${activeLeague.inviteCode || activeLeague.id}?protocol=player_config`); toast({ title: "Portal Link Copied" }); }}>Copy Link <Share2 className="ml-2 h-3 w-3" /></Button>
                   <Button variant="outline" className="h-12 w-12 rounded-xl bg-white/10 border-white/20 text-white hover:bg-white/20" onClick={() => router.push(`/leagues/registration/${activeLeague.id}?protocol=player_config`)}><Settings className="h-4 w-4" /></Button>
                  </div>
                </Card>

                <Card className="rounded-[2.5rem] border-none shadow-xl bg-black text-white p-8 space-y-4 group transition-all">
                  <Badge className="bg-primary text-white border-none font-black text-[8px] h-5 px-2">SECURITY</Badge>
                  <h4 className="text-2xl font-black uppercase tracking-tight leading-none">Operations Key</h4>
                  <p className="text-xs text-white/60 font-medium leading-relaxed italic">Required for public scorekeepers to post official results.</p>
                  <div className="flex items-center gap-2">
                    <Input 
                      placeholder="SET 4+ CHARACTER PIN"
                      value={leaguePin} 
                      onChange={e => setLeaguePin(e.target.value)}
                      className="h-12 rounded-xl bg-white/10 border-white/20 text-white placeholder:text-white/20 font-black text-center tracking-[0.2em]"
                    />
                    <Button variant="default" className="h-12 px-6 rounded-xl font-black uppercase text-[10px]" onClick={handleSavePin}>SAVE</Button>
                  </div>
                </Card>
                
                 <Card className="rounded-[2.5rem] border-none shadow-xl bg-purple-600 text-white p-8 space-y-4 group transition-all">
                  <Badge className="bg-white text-purple-600 border-none font-black text-[8px] h-5 px-2">COMPLIANCE HUB</Badge>
                  <h4 className="text-2xl font-black uppercase tracking-tight leading-none">Waiver Portal</h4>
                  <p className="text-xs text-white/80 font-medium leading-relaxed italic">Public portal for standalone liability and agreement signing.</p>
                  {!portalEnabled('waiver_config') && <div className="rounded-xl border border-white/20 bg-black/20 p-3 text-[10px] font-bold">This feature is disabled. Open Portal Architect and enable Waiver Portal before sharing it.</div>}
                  <div className="flex gap-2">
                    <Button disabled={!portalEnabled('waiver_config')} variant="outline" className="flex-1 h-12 rounded-xl bg-white/10 border-white/20 text-white hover:bg-white/20" onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/register/league/${activeLeague.inviteCode || activeLeague.id}?protocol=waiver_config`); toast({ title: "Portal Link Copied" }); }}>Copy Link <Share2 className="ml-2 h-3 w-3" /></Button>
                    <Button variant="outline" className="h-12 w-12 rounded-xl bg-white/10 border-white/20 text-white hover:bg-white/20" onClick={() => router.push(`/leagues/registration/${activeLeague.id}?protocol=waiver_config`)}><Settings className="h-4 w-4" /></Button>
                  </div>
                </Card>

                <Card className="rounded-[2.5rem] border-none shadow-xl bg-muted/5 p-8 space-y-4 group transition-all border-2 border-dashed border-black/5">
                  <Badge className="bg-black text-white border-none font-black text-[8px] h-5 px-2">PUBLIC VIEW</Badge>
                  <h4 className="text-2xl font-black uppercase tracking-tight leading-none text-black">Spectator Hub</h4>
                  <p className="text-xs text-muted-foreground font-medium leading-relaxed italic">Real-time standings access for fans and players.</p>
                  <Button variant="outline" className="w-full h-12 rounded-xl bg-black/5 border-black/10 text-black hover:bg-black/10" onClick={() => window.open(`/leagues/spectator/${activeLeague.id}`, '_blank')}>Open Live View <ExternalLink className="ml-2 h-3 w-3" /></Button>
                </Card>

                <Card className="rounded-[2.5rem] border-none shadow-xl bg-muted/5 p-8 space-y-4 group transition-all border-2 border-dashed border-black/5">
                  <Badge className="bg-primary text-white border-none font-black text-[8px] h-5 px-2">OPERATIONS</Badge>
                  <h4 className="text-2xl font-black uppercase tracking-tight leading-none text-black">Scorekeeper Hub</h4>
                  <p className="text-xs text-muted-foreground font-medium leading-relaxed italic">Result entry portal for field generals to post scores.</p>
                  <Button variant="outline" className="w-full h-12 rounded-xl bg-black/5 border-black/10 text-black hover:bg-black/10" onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/leagues/scorekeeper/${activeLeague.slug || activeLeague.id}`); toast({ title: "Scorekeeper URL Copied" }); }}>Copy Entry Link <Share2 className="ml-2 h-3 w-3" /></Button>
                </Card>
              </div>
            </TabsContent>
            <TabsContent value="safety" className="mt-0 animate-in fade-in duration-500">
              <EventSafetyPanel kind="league" eventId={activeLeague.id} eventName={activeLeague.name} divisions={activeLeague.divisions || (activeLeague.divisionTitle ? [activeLeague.divisionTitle] : [])} />
            </TabsContent>
          </Tabs>
        </div>
      ) : (
        <LeagueEmptyState first={leagues.length === 0}>
        <div className="text-center py-24 bg-muted/10 border-2 border-dashed rounded-[3rem] space-y-6 text-foreground">
          <div className="bg-white w-20 h-20 rounded-4xl flex items-center justify-center mx-auto shadow-xl"><Shield className="h-10 w-10 text-primary opacity-20" /></div>
          <div className="space-y-2">
            <h3 className="text-2xl font-black uppercase">{leagues.length > 0 ? `Select a ${leagueLabel}` : 'No Competitive Enrollment'}</h3>
            <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest max-sm:px-4 max-w-sm mx-auto leading-relaxed">
              {leagues.length > 0
                ? `Choose an existing ${leagueLabel.toLowerCase()} above to manage it.`
                : `Create your first ${leagueLabel.toLowerCase()} to begin the competitive season.`}
            </p>
          </div>
          {canCreateLeague && leagues.length === 0 && (
            <Button onClick={() => setIsCreateOpen(true)} variant="outline" className="rounded-full px-10 h-12 border-2 font-black uppercase text-xs">Create Free {leagueLabel}</Button>
          )}
        </div>
        </LeagueEmptyState>
      )}

      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="rounded-[2.5rem] sm:max-w-md p-0 overflow-y-auto max-h-[90vh] bg-white text-foreground">

          <div className="p-10 space-y-8">
            <DialogHeader>
              <DialogTitle className="text-3xl font-black uppercase">Create {leagueLabel}</DialogTitle>
              <DialogDescription>
                Set the competition name, sport, and optional divisions.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="create-league-title" className="text-[10px] font-black uppercase">{leagueLabel} Title</Label>
                <Input id="create-league-title" placeholder="e.g. State Varsity Premier" value={leagueName} onChange={e => setLeagueName(e.target.value)} className="h-14 rounded-2xl border-2 font-black" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="create-league-sport" className="text-[10px] font-black uppercase">Sport Type</Label>
                <Input id="create-league-sport" placeholder="e.g. Basketball, Soccer" value={sport} onChange={e => setSport(e.target.value)} className="h-14 rounded-2xl border-2 font-black" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="create-league-division" className="text-[10px] font-black uppercase">Divisions <span className="text-muted-foreground font-normal">(Optional)</span></Label>
                <div className="flex gap-2">
                  <Input 
                    id="create-league-division"
                    placeholder="Press enter or click Add to stage multiple" 
                    value={divisionTitle} 
                    onChange={e => setDivisionTitle(e.target.value)} 
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (divisionTitle.trim()) {
                          if (!stagedDivisions.includes(divisionTitle.trim())) {
                            setStagedDivisions([...stagedDivisions, divisionTitle.trim()]);
                          }
                          setDivisionTitle('');
                        }
                      }
                    }}
                    className="h-14 rounded-2xl border-2 font-black flex-1" 
                  />
                  <Button 
                    type="button"
                    onClick={() => {
                      if (divisionTitle.trim()) {
                        if (!stagedDivisions.includes(divisionTitle.trim())) {
                          setStagedDivisions([...stagedDivisions, divisionTitle.trim()]);
                        }
                        setDivisionTitle('');
                      }
                    }}
                    className="h-14 rounded-2xl px-6 font-black uppercase text-xs"
                  >
                    Add
                  </Button>
                </div>
              </div>
              {stagedDivisions.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {stagedDivisions.map((div, idx) => (
                    <Badge 
                      key={idx} 
                      className="bg-primary/10 text-primary border-none font-black text-[10px] h-8 px-3.5 rounded-full flex items-center gap-1.5 uppercase tracking-wider"
                    >
                      {div}
                      <button 
                        type="button" 
                        aria-label={`Remove ${div} division`}
                        onClick={() => setStagedDivisions(stagedDivisions.filter(d => d !== div))}
                        className="hover:text-red-500 transition-colors"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>
            <DialogFooter><Button className="w-full h-16 rounded-2xl text-lg font-black shadow-xl" onClick={handleCreateLeague} disabled={isProcessing || !leagueName.trim()}>{isProcessing ? <Loader2 className="h-6 w-6 animate-spin" /> : "Deploy Hub"}</Button></DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editingTeam} onOpenChange={(o) => !o && setEditingTeam(null)}>
        <DialogContent className="rounded-[2.5rem] sm:max-w-md p-0 overflow-y-auto max-h-[90vh] bg-white text-foreground">

          <div className="p-8 lg:p-10 space-y-8">
            <DialogHeader>
              <div className="flex items-center gap-3 mb-2">
                <div className="bg-primary/5 p-3 rounded-2xl text-primary"><ShieldCheck className="h-6 w-6" /></div>
                <div>
                  <DialogTitle className="text-2xl font-black uppercase tracking-tight leading-none">Sync Squad Info</DialogTitle>
                  <DialogDescription className="font-bold text-primary uppercase text-[10px] mt-1">Standings Metadata Sync</DialogDescription>
                </div>
              </div>
            </DialogHeader>
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-2 col-span-1">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Team Name</Label>
                  <Input value={editTeamForm.teamName} onChange={e => setEditTeamForm({...editTeamForm, teamName: e.target.value})} className="h-12 rounded-xl border-2 font-bold focus:border-primary/20" />
                </div>
                <div className="space-y-2 col-span-1">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Origin</Label>
                  <Input value={editTeamForm.origin} onChange={e => setEditTeamForm({...editTeamForm, origin: e.target.value})} className="h-12 rounded-xl border-2 font-bold" placeholder="e.g. Toronto, ON" />
                </div>
                <div className="space-y-2 col-span-1">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Portal Code</Label>
                  <Input value={editTeamForm.inviteCode || ''} onChange={e => setEditTeamForm({...editTeamForm, inviteCode: e.target.value.toUpperCase()})} className="h-12 rounded-xl border-2 font-black text-center tracking-widest" maxLength={6} placeholder="AUTO" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Primary Coach / Contact</Label>
                  <Input value={editTeamForm.coachName} onChange={e => setEditTeamForm({...editTeamForm, coachName: e.target.value})} className="h-12 rounded-xl border-2 font-bold" />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Contact Email</Label>
                  <Input type="email" value={editTeamForm.coachEmail} onChange={e => setEditTeamForm({...editTeamForm, coachEmail: e.target.value})} className="h-12 rounded-xl border-2 font-bold" />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Wins</Label>
                  <Input type="number" value={editTeamForm.wins} onChange={e => setEditTeamForm({...editTeamForm, wins: parseInt(e.target.value) || 0})} className="h-12 rounded-xl border-2 font-bold text-center" />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Losses</Label>
                  <Input type="number" value={editTeamForm.losses} onChange={e => setEditTeamForm({...editTeamForm, losses: parseInt(e.target.value) || 0})} className="h-12 rounded-xl border-2 font-bold text-center" />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Ties</Label>
                  <Input type="number" value={editTeamForm.ties} onChange={e => setEditTeamForm({...editTeamForm, ties: parseInt(e.target.value) || 0})} className="h-12 rounded-xl border-2 font-bold text-center" />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Points</Label>
                  <Input type="number" value={editTeamForm.points} onChange={e => setEditTeamForm({...editTeamForm, points: parseInt(e.target.value) || 0})} className="h-12 rounded-xl border-2 font-black text-center text-primary" />
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Division Assignment</Label>
                <Select value={editTeamForm.division || 'none'} onValueChange={v => setEditTeamForm({...editTeamForm, division: v === 'none' ? '' : v})}>
                  <SelectTrigger className="h-12 rounded-xl border-2 font-black uppercase text-[10px]">
                    <SelectValue placeholder="--- UNASSIGNED ---" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="none" className="font-bold uppercase text-[9px]">Unassigned / General</SelectItem>
                    {activeLeague?.divisions?.map((d: string) => (
                      <SelectItem key={d} value={d} className="font-bold uppercase text-[9px]">{d} Division</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Contact Phone</Label>
                <Input value={editTeamForm.coachPhone} onChange={e => setEditTeamForm({...editTeamForm, coachPhone: e.target.value})} className="h-12 rounded-xl border-2 font-bold" />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Organizer Internal Notes</Label>
                <Textarea value={editTeamForm.organizerNotes} onChange={e => setEditTeamForm({...editTeamForm, organizerNotes: e.target.value})} className="rounded-xl border-2 font-medium min-h-[80px]" placeholder="Special notes about this squad..." />
              </div>
            </div>
            <DialogFooter>
              <Button 
                disabled={isProcessing}
                className="w-full h-14 rounded-2xl text-lg font-black shadow-xl" 
                onClick={handleSaveTeamUpdate}
              >
                {isProcessing ? <Loader2 className="h-6 w-6 animate-spin mr-2" /> : 'Commit Changes'}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isEditLeagueOpen} onOpenChange={setIsEditLeagueOpen}>
        <DialogContent hideClose className="max-w-[98vw] lg:max-w-[1600px] rounded-[3rem] p-0 border border-white/10 shadow-2xl bg-[#050505] text-white max-h-[95vh] lg:h-[95vh] flex flex-col overflow-y-auto lg:overflow-hidden">
          <DialogTitle className="sr-only">{leagueLabel} Profile</DialogTitle>
          <DialogDescription className="sr-only">
            Edit league identity, season details, registration settings, and contact information.
          </DialogDescription>
          <DialogClose className="absolute right-6 top-6 z-50 h-10 w-10 rounded-full border border-white/20 bg-white/5 hover:bg-white/15 transition-all flex items-center justify-center backdrop-blur-sm">
            <X className="h-5 w-5 text-white" />
            <span className="sr-only">Close</span>
          </DialogClose>

          
          <div className="flex flex-1 overflow-y-auto lg:overflow-hidden">
            {/* Left Navigation Matrix */}
            <div className="w-[320px] bg-[#0a0a0a] border-r border-white/5 p-10 flex flex-col hidden lg:flex relative">
              <div className="absolute inset-0 bg-[url('/grid.svg')] opacity-10" />
              <div className="relative z-10 flex items-center gap-4 mb-20">
                <div className="border border-white/20 p-3 rounded-xl shadow-[0_0_15px_rgba(255,255,255,0.1)] text-white"><Globe className="h-5 w-5" /></div>
                <div>
                   <h2 className="text-xl font-black uppercase tracking-tight">{leagueLabel}<br/>Profile</h2>
                </div>
              </div>
              
              <div className="relative z-10 space-y-8 flex-1">
                <div className="relative pl-8 transition-all duration-300 cursor-pointer opacity-100">
                  <div className="absolute left-0 top-1 bottom-1 w-[2px] bg-primary shadow-[0_0_10px_rgba(var(--primary),0.8)]" />
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-primary mb-1">Configuration</h4>
                  <h3 className="text-sm font-black uppercase tracking-tight mb-1">Identity & Settings</h3>
                  <p className="text-[9px] font-bold uppercase tracking-widest text-white/40">Define Foundational Parameters</p>
                </div>
              </div>
              
              <div className="mt-auto border-t border-white/10 pt-8 relative z-10">
                 <div className="flex items-center gap-2 text-emerald-500 font-black text-[9px] uppercase tracking-[0.2em]"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Studio Engine Online</div>
              </div>
            </div>

            {/* Right Content Execution Area */}
            <div className="flex-1 flex flex-col overflow-y-auto lg:overflow-hidden relative">
              <div className="absolute top-10 right-10 opacity-5 pointer-events-none w-64 h-64"><Trophy className="w-full h-full" /></div>
              
              <ScrollArea className="flex-1 px-8 lg:px-16 pt-16 pb-32 min-h-[300px] lg:min-h-0">
                <div className="max-w-3xl mx-auto space-y-12">
                  <div className="space-y-12 animate-in slide-in-from-right-4 duration-500">
                    <div>
                      <Badge className="bg-primary/20 text-primary border border-primary/30 uppercase font-black tracking-widest text-[8px] mb-4">Base Configuration</Badge>
                      <h3 className="text-4xl font-black uppercase tracking-tighter mb-2 text-white">{leagueLabel} Profile</h3>
                      <p className="text-sm font-bold opacity-40 uppercase tracking-widest">{activeLeague?.name} • Public Context</p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      <div className="space-y-3">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-white/60 ml-2">Registration Slug</Label>
                        <Input value={editLeagueForm.slug} onChange={e => setEditLeagueForm({...editLeagueForm, slug: e.target.value})} className="h-14 rounded-xl bg-white/15 border-white/20 font-black text-white placeholder:text-white/30 uppercase focus-visible:ring-primary px-6 shadow-inner" placeholder="my-premier-league" />
                        <p className="text-[8px] text-white/40 ml-2 font-bold italic">Custom URL: /register/league/{editLeagueForm.slug || 'id'}</p>
                      </div>
                      <div className="space-y-3">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-white/60 ml-2">Required Squads</Label>
                        <Input type="number" value={editLeagueForm.requiredSquads} onChange={e => setEditLeagueForm({...editLeagueForm, requiredSquads: e.target.value})} className="h-14 rounded-xl bg-white/15 border-white/20 font-black text-white focus-visible:ring-primary px-6 shadow-inner" placeholder="8" />
                        <p className="text-[8px] text-white/40 ml-2 font-bold italic">Triggers validation warnings in Build your season schedule.</p>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      <div className="space-y-3">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-white/60 ml-2">{leagueLabel} Name</Label>
                        <Input value={editLeagueForm.name} onChange={e => setEditLeagueForm({...editLeagueForm, name: e.target.value})} className="h-14 rounded-xl bg-white/15 border-white/20 font-black text-white focus-visible:ring-primary px-6 shadow-inner" />
                      </div>
                      <div className="space-y-3">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-white/60 ml-2">Type of Sport</Label>
                        <Input value={editLeagueForm.sport} onChange={e => setEditLeagueForm({...editLeagueForm, sport: e.target.value})} className="h-14 rounded-xl bg-white/15 border-white/20 font-bold text-white focus-visible:ring-primary px-6 shadow-inner" />
                      </div>
                    </div>
                    
                    <div className="space-y-3">
                      <Label className="text-[10px] font-black uppercase tracking-widest text-white/60 ml-2">Description</Label>
                      <Textarea value={editLeagueForm.description} onChange={e => setEditLeagueForm({...editLeagueForm, description: e.target.value})} className="rounded-2xl bg-white/15 border-white/20 font-medium text-white focus-visible:ring-primary px-6 py-4 shadow-inner min-h-[100px]" placeholder={`Detailed description of the ${leagueLabel.toLowerCase()}...`} />
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
                      <div className="space-y-3 col-span-2 md:col-span-1">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-white/60 ml-2">Start Date</Label>
                        <Input type="date" value={editLeagueForm.startDate} onChange={e => setEditLeagueForm({...editLeagueForm, startDate: e.target.value})} style={{ colorScheme: 'dark' }} className="h-14 rounded-xl bg-white/15 border-white/20 font-bold text-white focus-visible:ring-primary px-4 shadow-inner" />
                      </div>
                      <div className="space-y-3 col-span-2 md:col-span-1">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-white/60 ml-2">End Date</Label>
                        <Input type="date" value={editLeagueForm.endDate} onChange={e => setEditLeagueForm({...editLeagueForm, endDate: e.target.value})} style={{ colorScheme: 'dark' }} className="h-14 rounded-xl bg-white/15 border-white/20 font-bold text-white focus-visible:ring-primary px-4 shadow-inner" />
                      </div>
                      <div className="space-y-3 col-span-2 md:col-span-1">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-white/60 ml-2">Ages / Divisions</Label>
                        <Input value={editLeagueForm.ages} onChange={e => setEditLeagueForm({...editLeagueForm, ages: e.target.value})} className="h-14 rounded-xl bg-white/15 border-white/20 font-bold text-white focus-visible:ring-primary px-4 shadow-inner" placeholder="e.g. U14 - U18" />
                      </div>
                      <div className="space-y-3 col-span-2 md:col-span-1">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-white/60 ml-2">Season Cost</Label>
                        <Input value={editLeagueForm.registrationCost} onChange={e => setEditLeagueForm({...editLeagueForm, registrationCost: e.target.value})} className="h-14 rounded-xl bg-white/15 border-white/20 font-bold text-white focus-visible:ring-primary px-4 shadow-inner" placeholder="$500/Team" />
                      </div>
                    </div>

                    <div className="space-y-3">
                      <Label className="text-[10px] font-black uppercase tracking-widest text-white/60 ml-2">Offline Payment Instructions</Label>
                      <Textarea value={editLeagueForm.paymentInstructions} onChange={e => setEditLeagueForm({...editLeagueForm, paymentInstructions: e.target.value})} className="rounded-2xl bg-white/15 border-white/20 font-medium text-white focus-visible:ring-primary px-6 py-4 shadow-inner min-h-[80px]" placeholder="E-transfer to accounts@league.com with your team name..." />
                      <p className="text-[10px] text-white/40 ml-2 font-bold">These instructions will be shown during registration. Online payments coming soon.</p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-8 border-t border-white/10">
                      <div className="space-y-3">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-white/60 ml-2">Contact Email</Label>
                        <Input type="email" value={editLeagueForm.contactEmail} onChange={e => setEditLeagueForm({...editLeagueForm, contactEmail: e.target.value})} className="h-14 rounded-xl bg-white/15 border-white/20 font-bold text-white focus-visible:ring-primary px-6 shadow-inner" placeholder="hq@league.com" />
                      </div>
                      <div className="space-y-3">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-white/60 ml-2">Contact Phone</Label>
                        <Input type="tel" value={editLeagueForm.contactPhone} onChange={e => setEditLeagueForm({...editLeagueForm, contactPhone: e.target.value})} className="h-14 rounded-xl bg-white/15 border-white/20 font-bold text-white focus-visible:ring-primary px-6 shadow-inner" placeholder="(555) 123-4567" />
                      </div>
                      <div className="space-y-3">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-white/60 ml-2">Twitter (X) Link</Label>
                        <Input type="url" value={editLeagueForm.twitter} onChange={e => setEditLeagueForm({...editLeagueForm, twitter: e.target.value})} className="h-14 rounded-xl bg-white/15 border-white/20 font-bold text-white focus-visible:ring-primary px-6 shadow-inner" placeholder="https://x.com/yourleague" />
                      </div>
                      <div className="space-y-3">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-white/60 ml-2">Instagram Link</Label>
                        <Input type="url" value={editLeagueForm.instagram} onChange={e => setEditLeagueForm({...editLeagueForm, instagram: e.target.value})} className="h-14 rounded-xl bg-white/15 border-white/20 font-bold text-white focus-visible:ring-primary px-6 shadow-inner" placeholder="https://instagram.com/yourleague" />
                      </div>
                    </div>

                    <div className="space-y-5 pt-8 border-t border-white/10 font-black relative">
                      {/* Coming Soon overlay — Division Architect is not yet active */}
                      <div className="absolute inset-0 z-10 rounded-2xl flex flex-col items-center justify-center gap-3 pointer-events-all cursor-not-allowed" style={{backdropFilter:'blur(2px)', background:'rgba(0,0,0,0.55)'}}>
                        <span className="text-[9px] font-black uppercase tracking-[0.25em] text-white/40">Feature In Development</span>
                        <span className="bg-amber-400 text-black text-[9px] font-black uppercase tracking-widest px-4 py-1.5 rounded-full shadow-lg">Coming Soon</span>
                      </div>
                      <fieldset disabled aria-label="Division Architect — Coming Soon" className="pointer-events-none select-none">
                      <div>
                        <Label className="text-[10px] font-black uppercase tracking-widest text-primary ml-2">Division Architect</Label>
                        <p className="text-[10px] font-medium text-white/40 italic leading-relaxed px-2">Define competitive tiers (e.g. Gold, Silver, U12) to partition squads and participants.</p>
                      </div>
                      
                      <div className="flex gap-4">
                        <Input 
                          placeholder="New Division Title..." 
                          value={newDivisionName} 
                          onChange={e => setNewDivisionName(e.target.value)} 
                          className="h-14 flex-1 rounded-xl bg-white/15 border-white/20 font-bold text-white focus-visible:ring-primary px-6 shadow-inner"
                          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddDivision())}
                        />
                        <Button type="button" onClick={handleAddDivision} variant="outline" className="h-14 px-8 rounded-xl font-black uppercase text-[10px] border-white/20 text-white hover:bg-white/10 hover:text-white">Add</Button>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-2">
                        {(editLeagueForm.divisions || []).map((div, i) => (
                          <Badge key={i} className="bg-white/10 text-white border-white/20 px-4 py-2 rounded-xl font-black text-[10px] uppercase flex items-center gap-2">
                            {div}
                            <button onClick={() => handleRemoveDivision(div)} className="text-white/40 hover:text-red-500 transition-colors">
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))}
                        {(editLeagueForm.divisions || []).length === 0 && (
                          <div className="py-8 w-full border-2 border-dashed border-white/10 rounded-2xl text-center">
                            <p className="text-[10px] font-bold text-white/40 uppercase tracking-widest italic">No divisions defined. Single-tier hub active.</p>
                          </div>
                        )}
                      </div>
                      </fieldset>
                    </div>

                    {(lifecyclePolicy.archive || lifecyclePolicy.delete) && (
                    <div className="pt-12 border-t border-white/10 space-y-6">
                      <div className="flex items-center justify-between">
                         <div className="space-y-1">
                           <h4 className="text-xl font-black uppercase tracking-tight text-red-500">Danger Zone</h4>
                           <p className="text-[9px] font-bold text-white/40 uppercase tracking-widest">Historical Operations & Decommissioning</p>
                         </div>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="p-6 rounded-4xl bg-white/5 border border-white/10 flex flex-col justify-between gap-6">
                           <div className="space-y-2">
                             <p className="text-[10px] font-black uppercase tracking-widest text-white">Archive League Hub</p>
                             <p className="text-[10px] font-medium text-white/40 leading-relaxed italic">Move this league to the historical archives. It will stay in your database but hidden from active squads.</p>
                           </div>
                           <Button variant="outline" className="h-12 border-white/20 text-red-400 hover:bg-red-500/10 hover:text-red-400 font-black uppercase text-[10px]" onClick={handleArchiveLeague}>
                             Archive Environment
                           </Button>
                        </div>

                        <div className="p-6 rounded-4xl bg-red-500/5 border border-red-500/20 flex flex-col justify-between gap-6">
                           <div className="space-y-2">
                             <p className="text-[10px] font-black uppercase tracking-widest text-red-500">Decommission Entire Season</p>
                             <p className="text-[10px] font-medium text-red-500/60 leading-relaxed italic">Warning: This will purge all active matches and standings. Registration data and waivers will remain archived.</p>
                           </div>
                           <Button variant="destructive" className="h-12 bg-red-600 hover:bg-red-700 text-white font-black uppercase text-[10px]" onClick={async () => {
                             if (!activeLeague) return;
                             if (!window.confirm(`CRITICAL: You are about to purge all matches and standings for ${activeLeague.name}. This action cannot be reversed. Continue?`)) return;
                             setIsProcessing(true);
                             try {
                               await clearLeagueScheduleOnServer(activeLeague.id, 'purge');
                               setIsEditLeagueOpen(false);
                               toast({ title: "Season Purged", description: "Operational environment reset." });
                             } catch (error: any) {
                               toast({
                                 title: "Season Purge Failed",
                                 description: error?.message || "The season could not be purged.",
                                 variant: "destructive"
                               });
                             } finally { setIsProcessing(false); }
                           }}>
                             Authorize Purge
                           </Button>
                        </div>
                      </div>
                    </div>
                    )}
                  </div>
                </div>
              </ScrollArea>
              
              <div className="p-8 border-t border-white/10 bg-[#070707] flex justify-end items-center shrink-0">
                <Button 
                  disabled={isProcessing} 
                  className="h-16 px-14 rounded-2xl bg-white text-black hover:bg-white/90 font-black uppercase text-sm tracking-widest shadow-[0_0_30px_rgba(255,255,255,0.1)] transition-all flex items-center" 
                  onClick={handleSaveLeague}
                >
                  {isProcessing ? <Loader2 className="mr-3 h-5 w-5 animate-spin" /> : `Commit ${leagueLabel} Profile`}
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isDuplicateOpen}
        onOpenChange={(open) => {
          if (!open && isProcessing) return;
          setIsDuplicateOpen(open);
          if (!open) {
            setDuplicatingLeague(null);
            setDuplicateTitle('');
            setCloneDestination('division');
          }
        }}
      >
        <DialogContent className="rounded-[2.5rem] sm:max-w-lg p-0 overflow-y-auto max-h-[90vh] bg-white text-foreground">

          <div className="p-8 sm:p-10 space-y-7">
            <DialogHeader>
              <div className="flex items-center gap-3 mb-2">
                <div className="bg-primary/5 p-3 rounded-2xl text-primary"><Copy className="h-6 w-6" /></div>
                <DialogTitle className="text-3xl font-black uppercase">Clone Division</DialogTitle>
              </div>
              <DialogDescription className="font-medium text-sm leading-relaxed text-muted-foreground">
                Copy <strong className="text-foreground">{duplicatingLeague?.divisionTitle || 'Main Division'}</strong> from{' '}
                <strong className="text-foreground">{duplicatingLeague?.name || 'this league'}</strong>. Only this selected division will be cloned.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3">
              <Label className="text-[10px] font-black uppercase tracking-widest">1. Choose where to create it</Label>
              <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Clone destination">
                <button
                  type="button"
                  role="radio"
                  aria-checked={cloneDestination === 'division'}
                  onClick={() => {
                    setCloneDestination('division');
                    setDuplicateTitle(`${duplicatingLeague?.divisionTitle || 'Main Division'} Copy`);
                  }}
                  className={cn(
                    'rounded-2xl border-2 p-4 text-left transition-colors',
                    cloneDestination === 'division' ? 'border-primary bg-primary/5' : 'border-muted hover:border-primary/30'
                  )}
                >
                  <span className="block text-sm font-black">Add to this league</span>
                  <span className="mt-1 block text-[10px] font-medium leading-relaxed text-muted-foreground">
                    Create a new division inside {duplicatingLeague?.name || 'the current league'}.
                  </span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={cloneDestination === 'league'}
                  onClick={() => {
                    setCloneDestination('league');
                    setDuplicateTitle(`${duplicatingLeague?.name || 'League'} Copy`);
                  }}
                  className={cn(
                    'rounded-2xl border-2 p-4 text-left transition-colors',
                    cloneDestination === 'league' ? 'border-primary bg-primary/5' : 'border-muted hover:border-primary/30'
                  )}
                >
                  <span className="block text-sm font-black">Create a new league</span>
                  <span className="mt-1 block text-[10px] font-medium leading-relaxed text-muted-foreground">
                    Start a separate league based on this selected division.
                  </span>
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <Label htmlFor="clone-destination-name" className="text-[10px] font-black uppercase tracking-widest">
                2. {cloneDestination === 'division' ? 'Name the new division' : 'Name the new league'}
              </Label>
              <Input 
                id="clone-destination-name"
                placeholder={cloneDestination === 'division' ? 'e.g. U14 Silver' : 'e.g. Regional League 2027'}
                value={duplicateTitle} 
                onChange={e => setDuplicateTitle(e.target.value)} 
                className="h-14 rounded-2xl border-2 font-black" 
                autoFocus
              />
            </div>

            <div className="rounded-2xl border-2 border-primary/15 bg-primary/5 p-4 text-[11px] leading-relaxed text-muted-foreground">
              <p className="font-black text-foreground">You are creating</p>
              <p className="mt-1 text-sm font-bold text-foreground">
                {cloneDestination === 'division'
                  ? `A new “${duplicateTitle.trim() || 'unnamed'}” division inside “${duplicatingLeague?.name || 'this league'}”.`
                  : `A separate “${duplicateTitle.trim() || 'unnamed'}” league based on “${duplicatingLeague?.divisionTitle || 'Main Division'}”.`}
              </p>
              <p className="mt-3 font-black text-foreground">Copied into the new setup</p>
              <p className="mt-1">League details, registration form fields, and scheduling settings.</p>
              <p className="mt-3 font-black text-foreground">Not copied</p>
              <p className="mt-1">Teams, registrations already submitted, players, schedules, games, results, and standings.</p>
              <p className="mt-3 rounded-xl bg-amber-500/10 px-3 py-2 font-bold text-amber-800">
                The new item appears in your regular league list as “Setup — no schedule.” There is no separate Drafts page.
              </p>
            </div>

            <DialogFooter>
              <div className="grid w-full gap-2 sm:grid-cols-[auto_1fr]">
                <DialogClose asChild>
                  <Button type="button" variant="outline" className="h-14 rounded-2xl px-6 font-black" disabled={isProcessing}>
                    Cancel
                  </Button>
                </DialogClose>
                <Button className="h-14 rounded-2xl font-black" onClick={handleDuplicateLeague} disabled={isProcessing || !duplicateTitle.trim()}>
                  {isProcessing
                    ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Creating new setup…</>
                    : cloneDestination === 'division' ? 'Create & Open Division' : 'Create & Open League'}
                </Button>
              </div>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={pendingLeagueDeletion !== null}
        onOpenChange={(open) => {
          if (!open && !isProcessing) setPendingLeagueDeletion(null);
        }}
      >
        <AlertDialogContent className="rounded-2xl border-none shadow-2xl bg-white">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-black uppercase">Delete League Permanently?</AlertDialogTitle>
            <AlertDialogDescription className="font-medium text-muted-foreground">
              Only dependency-free setup leagues can be permanently deleted. If this league has divisions,
              registrations, redemptions, teams, or schedule data, archive it instead. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isProcessing} className="rounded-xl font-black">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isProcessing}
              onClick={(event) => {
                event.preventDefault();
                void confirmLeagueDeletion();
              }}
              className="rounded-xl bg-destructive text-white hover:bg-destructive/90 font-black"
            >
              {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Delete Permanently'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {activeLeague && <SeasonSchedulerDialog league={activeLeague} isOpen={isSeasonOpen} onOpenChange={setIsSeasonOpen} />}
      {activeLeague && <ManualGameDialog league={activeLeague} isOpen={isManualGameOpen} onOpenChange={setIsManualGameOpen} />}
      {activeLeague && <ManualPlayerDialog league={activeLeague} isOpen={isManualPlayerOpen} onOpenChange={setIsManualPlayerOpen} />}
    </div>
  );
}

function LeaguesPageGuard() {
  const { isStaff, user } = useTeam();
  if (!isStaff && user?.role !== 'league_creator') return <AccessRestricted />;
  return <LeaguesPageContent />;
}

export default function LeaguesPage() {
  return <LeaguesPageGuard />;
}

function LeagueEmptyState({ first, children }: { first: boolean; children: React.ReactNode }) {
  return first ? <DismissibleGuide id="first-league-enrollment">{children}</DismissibleGuide> : <>{children}</>;
}
