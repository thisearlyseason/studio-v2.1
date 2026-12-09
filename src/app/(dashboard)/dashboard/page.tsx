"use client";
import { FamilyConnections } from "@/components/family-connections";
import { useClockFormat } from '@/hooks/use-clock-format';
import { formatActivityTime } from '@/lib/format-activity-time';
import { FamilyTimeline, RolePriorities } from '@/components/team-home/activity-priorities';
import { useActionReady } from '@/hooks/use-action-ready';
import { schoolInstitutionLandingAllowed, returningFromScorekeeper } from '@/lib/dashboard-institution-context';

import { homeWinRate } from '@/lib/team-home-events';
import { ModernTeamHome } from '@/components/team-home/modern-team-home';
import React, { useMemo, useEffect, useState } from 'react';
import { useTeam } from '@/components/providers/team-provider';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Trophy, 
  ShieldCheck, 
  CalendarDays, 
  Users, 
  Zap, 
  Plus, 
  UserPlus, 
  ClipboardCheck, 
  HandHelping, 
  PiggyBank, 
  Activity,
  ChevronRight,
  TrendingUp,
  FileText,
  MapPin,
  ArrowRight,
  Star,
  MessageCircle,
  CreditCard,
  Dumbbell,
  User
} from 'lucide-react';
import { isStoreDistribution } from '@/lib/app-distribution';
import { useRouter } from 'next/navigation';
import { format, isSameDay, isSameMonth, isValid, parseISO } from 'date-fns';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, limit } from '@/firebase/season-firestore';
import { usePendingWaivers } from '@/hooks/use-pending-waivers';
import { cn } from '@/lib/utils';
import { calendarEventDate, calendarEventIsUpcoming } from '@/lib/calendar-event-date';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

function toDateObj(d: any): Date | null {
  if (!d) return null;
  if (d instanceof Date) return d;
  if (d.toDate && typeof d.toDate === 'function') return d.toDate();
  const calendarDate = calendarEventDate(d);
  if (calendarDate) return calendarDate;
  try { return parseISO(d); } catch { return new Date(d); }
}

function UniversalAccountDashboard() {
  const clockMode = useClockFormat();
  const { 
    user, activeTeam, activeTeamEvents, 
    householdBalance, isYouth, isParent, isPlayer,
    myChildren, teams,
    isPrimaryClubAuthority, isSchoolMode, isEliteClubMode, isStaff, isSuperAdmin, getMember,
    alerts, seenAlertIds, isTeamsLoading, games
  } = useTeam();
  const router = useRouter();
  const db = useFirestore();
  const [mounted, setMounted] = useState(false);
  const hasLeagueMembership = Boolean(
    activeTeam?.leagueIds && Object.keys(activeTeam.leagueIds).length > 0
  );

  useEffect(() => { setMounted(true); }, []);

  // League creators use competition even before creating a squad.
  // Institution admins redirect only in hub mode; a selected squad keeps its dashboard.
  useEffect(() => {
    if (isStoreDistribution || returningFromScorekeeper()) return;
    if (user?.role === 'league_creator') {
      router.replace('/competition');
      return;
    }
    if (isTeamsLoading || teams.length === 0) return;
    const isSchoolInstitutionMode = isSchoolMode && schoolInstitutionLandingAllowed(activeTeam, isPrimaryClubAuthority, user?.id, user, isSuperAdmin ? 'superadmin' : undefined);
    const isEliteHubMode = isEliteClubMode && !activeTeam;
    if (isSchoolInstitutionMode || isEliteHubMode) {
      router.replace('/club');
    }
  }, [isSchoolMode, isPrimaryClubAuthority, isSuperAdmin, isEliteClubMode, activeTeam, user, router, isTeamsLoading, teams.length]);

  const winRate = useMemo(() => homeWinRate(games), [games]);

  const { pendingDocs } = usePendingWaivers();
  const pendingWaiversCount = pendingDocs.length;
  const hasUnreadAlert = alerts.some(alert => !seenAlertIds.includes(alert.id));
  // Create a state to control the dialog so it doesn't get stuck if the user cancels
  const [showWaiverModal, setShowWaiverModal] = useState(false);
  
  useEffect(() => {
    if (pendingWaiversCount > 0 && !hasUnreadAlert) {
      setShowWaiverModal(true);
    } else {
      setShowWaiverModal(false);
    }
  }, [pendingWaiversCount, hasUnreadAlert]);

  const volQuery = useMemoFirebase(() => {
    if (!db || !activeTeam?.id) return null;
    return query(collection(db, 'teams', activeTeam.id, 'volunteers'), limit(5));
  }, [db, activeTeam?.id]);
  const { data: volunteers } = useCollection(volQuery);

  const fundQuery = useMemoFirebase(() => {
    if (!db || !activeTeam?.id) return null;
    return query(collection(db, 'teams', activeTeam.id, 'fundraising'), limit(5));
  }, [db, activeTeam?.id]);
  const { data: fundraisers } = useCollection(fundQuery);

  const quickActions = isParent
    ? [
        { label: 'Family Schedule', href: '/calendar', icon: CalendarDays },
        { label: 'Payments', href: '/family/payments', icon: CreditCard },
        { label: 'Waivers', href: '/files', icon: FileText },
        { label: 'Volunteer', href: '/volunteers', icon: HandHelping },
      ]
    : isPlayer
      ? [
          { label: 'My Schedule', href: '/calendar', icon: CalendarDays },
          { label: 'Team Chat', href: '/chats', icon: MessageCircle },
          { label: 'Practice', href: '/practice', icon: Dumbbell },
          { label: 'My Profile', href: '/roster', icon: User },
        ]
      : [
          { label: 'Manage Schedule', href: '/events', icon: CalendarDays },
          { label: 'Manage Roster', href: '/roster', icon: Users },
          { label: 'Team Chat', href: '/chats', icon: MessageCircle },
          { label: 'Attendance', href: '/coaches-corner/attendance', icon: ClipboardCheck },
        ];

  const upcomingItinerary = useMemo(() => {
    const list = activeTeamEvents || [];
    const rawGames = isParent ? games : [];
    
    const synthesizedGames = rawGames.map(g => ({
       ...g,
       teamId: activeTeam?.id,
       eventType: 'game',
       title: g.title || `Match: ${g.team1} vs ${g.team2}`,
       startTime: g.startTime || g.time,
       id: g.id || `game_${g.date}_${g.time || g.startTime}`
    }));

    const expandedTournamentMatches: any[] = [];
    list.forEach(e => {
      if (e.isTournament && e.tournamentGames && e.tournamentGames.length > 0) {
        // Look up the name of the team this event is scoped to
        const eventTeam = (teams || []).find(t => t.id === e.teamId);
        const eventTeamName = eventTeam?.name;

        e.tournamentGames.forEach((game: any, idx: number) => {
          if (!game.date) return;
          const isTBD = (game.team1 || '').toLowerCase().includes('tbd') || (game.team2 || '').toLowerCase().includes('tbd');
          if (isTBD) return;

          // Only include matches that involve the scoped team for this itinerary
          const involvesTeam = game.team1Id === e.teamId || game.team2Id === e.teamId || 
                               (eventTeamName && (game.team1 === eventTeamName || game.team2 === eventTeamName));
          
          if (!involvesTeam) return;

          expandedTournamentMatches.push({
            ...e,
            id: game.id || `${e.id}_match_${idx}`,
            title: `[Match] ${game.team1} vs ${game.team2}`,
            date: game.date,
            startTime: game.time,
            location: game.location || e.location,
            eventType: 'tournament',
            isTournamentMatch: true,
            round: game.round
          });
        });
      }
    });

    const allSourceEvents = [...list, ...synthesizedGames, ...expandedTournamentMatches];
    const now = new Date();
    const filteredEvents = allSourceEvents.filter(e => {
        if (!e.date) return false;
        const d = toDateObj(e.date);
        if (!d || !isValid(d)) return false;
        return calendarEventIsUpcoming({
          date: e.date,
          endDate: e.isTournamentMatch ? e.date : e.endDate,
          startTime: e.startTime,
        }, now);
    });

    const uniqueEventsMap = new Map<string, any>();
    filteredEvents.forEach(e => {
        if (!uniqueEventsMap.has(e.id)) uniqueEventsMap.set(e.id, e);
    });

    return Array.from(uniqueEventsMap.values())
        .sort((a, b) => {
            const dA = toDateObj(a.date);
            const dB = toDateObj(b.date);
            return (dA?.getTime() || 0) - (dB?.getTime() || 0);
        })
        .slice(0, 6);
  }, [isParent, activeTeamEvents, activeTeam?.id, teams, games]);

  useActionReady('account', user?.role, activeTeam?.id || user?.id, mounted && !isTeamsLoading);
  if (!mounted || !user) return (
    <div className="flex flex-col items-center justify-center py-20 animate-pulse">
      <div className="h-12 w-12 bg-primary/10 rounded-full mb-4" />
      <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest">Loading Dashboard...</p>
    </div>
  );

  return (
    <div className="space-y-10 pb-20 animate-in fade-in duration-700">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1">
          <Badge className="bg-primary/10 text-primary border-none font-black uppercase text-[9px] h-6 px-3">Overview</Badge>
          <h1 className="text-4xl md:text-5xl font-black uppercase tracking-tighter leading-none text-foreground">Dashboard</h1>
          <p className="text-muted-foreground font-bold uppercase tracking-[0.2em] text-[10px] ml-1">{activeTeam?.name || 'Your account'} • {(activeTeam && isStaff && getMember(user.id)?.position) || user.role?.replace(/_/g, ' ')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!isYouth && (
            <>
              <Button onClick={() => router.push('/teams/new')} variant="outline" className="rounded-xl h-12 border-2 font-black uppercase text-[10px] text-foreground">
                <Plus className="h-4 w-4 mr-2" /> New Team
              </Button>
              <Button onClick={() => router.push('/teams/join')} className="rounded-xl h-12 px-6 font-black uppercase text-[10px] shadow-lg shadow-primary/20">
                <UserPlus className="h-4 w-4 mr-2" /> Join with Code
              </Button>
            </>
          )}
        </div>
      </header>

      <section aria-labelledby="quick-actions-heading" className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 id="quick-actions-heading" className="text-xs font-black uppercase tracking-widest text-foreground">Next Actions</h2>
          <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">{isParent ? 'Family' : isPlayer ? 'Player' : 'Coach'} shortcuts</span>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {quickActions.map((action) => (
            <Button
              key={action.href}
              variant="outline"
              onClick={() => router.push(action.href)}
              className="h-14 justify-start rounded-xl border-2 px-3 sm:px-4 font-black uppercase text-[10px] tracking-wider text-foreground hover:border-primary hover:text-primary"
            >
              <action.icon className="h-4 w-4 mr-2 sm:mr-3 text-primary shrink-0" />
              <span className="min-w-0 whitespace-normal text-left leading-tight">{action.label}</span>
            </Button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <Card className="rounded-4xl sm:rounded-[2.5rem] shadow-xl bg-primary text-white p-5 sm:p-8 space-y-2 relative overflow-hidden group">
          <TrendingUp className="absolute -right-4 -bottom-4 h-24 w-24 opacity-10 -rotate-12 group-hover:scale-110 transition-transform duration-700" />
          <p className="text-[9px] sm:text-[10px] font-black uppercase tracking-[0.2em] opacity-60">Win Rate</p>
          <p className="text-3xl sm:text-5xl font-black">{winRate}%</p>
        </Card>
        <Card className="rounded-4xl sm:rounded-[2.5rem] shadow-xl bg-black text-white p-5 sm:p-8 space-y-2 relative overflow-hidden group">
          <ClipboardCheck className="absolute -right-4 -bottom-4 h-24 w-24 opacity-10 -rotate-12 group-hover:scale-110 transition-transform duration-700" />
          <p className="text-[9px] sm:text-[10px] font-black uppercase tracking-[0.2em] opacity-60">Compliance</p>
          <div className="flex items-baseline gap-1"><p className="text-3xl sm:text-5xl font-black">{pendingWaiversCount}</p><span className="text-sm font-black text-primary uppercase">Pending</span></div>
        </Card>
        <Card className="rounded-4xl sm:rounded-[2.5rem] shadow-xl bg-white p-5 sm:p-8 space-y-2 ring-1 ring-black/5 relative overflow-hidden group">
          <Zap className="absolute -right-4 -bottom-4 h-24 w-24 text-primary opacity-5 -rotate-12 group-hover:scale-110 transition-transform duration-700" />
          <p className="text-[9px] sm:text-[10px] font-black uppercase text-muted-foreground">Community</p>
          <div className="flex items-baseline gap-1"><p className="text-3xl sm:text-5xl font-black text-primary">{(volunteers?.length || 0) + (fundraisers?.length || 0)}</p><span className="text-sm font-black text-foreground uppercase">Open</span></div>
        </Card>
        {isYouth ? (
          <Card className="rounded-4xl sm:rounded-[2.5rem] shadow-xl bg-muted/20 p-5 sm:p-8 space-y-2 relative overflow-hidden group">
            <Star className="absolute -right-4 -bottom-4 h-24 w-24 text-primary opacity-5 -rotate-12 group-hover:scale-110 transition-transform duration-700" />
            <p className="text-[9px] sm:text-[10px] font-black uppercase text-muted-foreground">Portals</p>
            <div className="flex items-baseline gap-1">
              <p className="text-xl sm:text-3xl font-black text-foreground">Active</p>
              <span className="text-[8px] font-black uppercase text-primary tracking-widest bg-primary/10 px-2 py-0.5 rounded-full ml-2">Visible</span>
            </div>
          </Card>
        ) : (
          <Card className="rounded-4xl sm:rounded-[2.5rem] shadow-xl bg-muted/20 p-5 sm:p-8 space-y-2">
            <p className="text-[9px] sm:text-[10px] font-black uppercase text-muted-foreground">Team balance</p>
            <p className="text-2xl sm:text-3xl font-black text-foreground">${householdBalance.toLocaleString()}</p>
            <Button variant="ghost" size="sm" className="h-6 px-2 text-[8px] font-black uppercase border mt-2 text-foreground" onClick={() => router.push('/family/payments')}>Payment Details</Button>
          </Card>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          <section data-onboarding-schedule className="space-y-6">
            <div className="flex items-center justify-between px-2">
              <div className="flex items-center gap-3">
                <CalendarDays className="h-5 w-5 text-primary" />
                <h3 className="text-xl font-black uppercase text-foreground">
                  {isParent ? "Family Schedule" : "Upcoming Schedule"}
                </h3>
              </div>
              <Button variant="ghost" className="text-[10px] font-black uppercase tracking-widest text-foreground hover:bg-primary/5 hover:text-primary rounded-full px-4" onClick={() => router.push('/calendar')}>
                Full Schedule <ChevronRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </div>
            
            <div className="space-y-4">
              {upcomingItinerary.length > 0 ? upcomingItinerary.map((event) => {
                const startD = toDateObj(event.date);
                if (!startD) return null;
                // For individual tournament match cards, use game.date as a single day — don't inherit the tournament's multi-day endDate
                const endD = (event.isTournamentMatch || !event.endDate) ? startD : (toDateObj(event.endDate) || startD);
                const isMultiDay = !isSameDay(startD, endD);
                
                const team = (teams || []).find(t => t.id === event.teamId);
                const participants = isParent ? [
                  ...(myChildren || []).filter(c => c.joinedTeamIds?.includes(event.teamId)).map(c => c.firstName),
                  ...((teams || []).some(t => t.id === event.teamId) ? ['You'] : [])
                ] : [];

                return (
                  <Card key={event.id} className="rounded-4xl border-none shadow-sm ring-1 ring-black/5 hover:shadow-lg hover:-translate-y-1 transition-all group overflow-hidden bg-white cursor-pointer" onClick={() => router.push('/calendar')}>
                    <div className="flex items-stretch h-28">
                      <div className={cn(
                        "w-24 bg-muted/30 flex flex-col items-center justify-center border-r shrink-0 transition-colors group-hover:bg-primary/5",
                        isMultiDay && "w-28"
                      )}>
                        {!isSameMonth(startD, endD) ? (
                          <div className="flex flex-col items-center">
                            <span className="text-[8px] font-black uppercase opacity-40 text-foreground leading-none">{format(startD, 'MMM')} - {format(endD, 'MMM')}</span>
                            <div className="flex items-center gap-1 mt-1">
                              <span className="text-xl font-black text-foreground leading-none">{format(startD, 'dd')}</span>
                              <span className="text-xs font-black opacity-20">-</span>
                              <span className="text-xl font-black text-primary leading-none">{format(endD, 'dd')}</span>
                            </div>
                          </div>
                        ) : (
                          <>
                            <span className="text-[8px] font-black uppercase opacity-40 text-foreground">{format(startD, 'MMM')}</span>
                            <div className="flex items-center gap-1">
                              <span className="text-3xl font-black text-foreground">{format(startD, 'dd')}</span>
                              {isMultiDay && (
                                <>
                                  <span className="text-sm font-black opacity-20">-</span>
                                  <span className="text-3xl font-black text-primary">{format(endD, 'dd')}</span>
                                </>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                      <div className="flex-1 p-6 flex flex-col justify-center min-w-0">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <Badge className="bg-primary/10 text-primary border-none text-[8px] uppercase font-black px-2 h-5">{event.eventType}</Badge>
                            <span className="text-[10px] font-black uppercase text-muted-foreground truncate max-w-[120px]">{team?.name || 'Your Squad'}</span>
                          </div>
                          <div className="flex gap-1 shrink-0">
                            {participants.map((p, idx) => (
                              <Badge key={p} className={cn(
                                "h-4 px-2 text-[7px] border-none font-black uppercase tracking-tighter",
                                p === 'You' ? "bg-black text-white" : idx % 2 === 0 ? "bg-primary text-white" : "bg-amber-500 text-black"
                              )}>
                                {p}
                              </Badge>
                            ))}
                          </div>
                        </div>
                        <h4 className="font-black text-base uppercase truncate group-hover:text-primary transition-colors text-foreground">{event.title}</h4>
                        <div className="flex items-center justify-between mt-1">
                          <p className="text-[10px] font-medium text-muted-foreground flex items-center gap-1 opacity-60">
                            <MapPin className="h-3 w-3" /> {event.location || 'Location TBD'}
                          </p>
                          <span className="text-[10px] font-black tracking-tight text-foreground/80">{formatActivityTime(event.startTime, clockMode)}</span>
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              }) : (
                <div className="flex flex-col items-center justify-center py-12 px-6 bg-muted/5 rounded-[2.5rem] border-2 border-dashed border-muted/20 text-center space-y-4">
                  <CalendarDays className="h-10 w-10 text-primary/40" />
                  <div>
                    <h4 className="text-lg font-black uppercase tracking-tight text-muted-foreground">No Upcoming Events</h4>
                    <p className="text-[10px] font-bold text-muted-foreground/60 uppercase tracking-widest mt-1">Scheduled events will appear here</p>
                  </div>
                  <Button
                    className="h-11 rounded-full px-7 text-[10px] font-black uppercase tracking-widest"
                    onClick={() => router.push(
                      activeTeam
                        ? (isStaff ? '/events' : '/calendar')
                        : (user.role === 'coach' ? '/teams/new' : '/teams/join')
                    )}
                  >
                    {activeTeam
                      ? (isStaff ? 'Schedule First Event' : 'Open Schedule')
                      : (user.role === 'coach' ? 'Create Your Team' : 'Join a Team')}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>

            {upcomingItinerary.length > 0 && (
              <div className="flex justify-center pt-2">
                <Button
                  variant="outline"
                  className="rounded-full h-11 px-8 font-black uppercase text-[10px] tracking-widest border-2 hover:bg-primary hover:text-white hover:border-primary transition-all"
                  onClick={() => router.push('/calendar')}
                >
                  <CalendarDays className="h-3.5 w-3.5 mr-2" /> View Full Schedule
                </Button>
              </div>
            )}
          </section>
          <section className="space-y-4">
            <div className="flex items-center gap-3 px-2"><HandHelping className="h-5 w-5 text-primary" /><h3 className="text-xl font-black uppercase text-foreground">Community Opportunities</h3></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Card className="rounded-4xl border-none shadow-md bg-white p-6 space-y-4">
                <p className="text-[10px] font-black uppercase text-foreground">Volunteer Opportunities</p>
                {volunteers && volunteers.length > 0 ? volunteers.slice(0, 2).map((v: any) => (
                  <div key={v.id} className="flex items-center justify-between gap-4">
                    <p className="text-xs font-black uppercase truncate text-foreground">{v.title}</p>
                    <Button size="sm" variant="ghost" className="h-7 text-[8px] font-black border uppercase" onClick={() => router.push('/volunteers')}>Claim</Button>
                  </div>
                )) : (
                  <div className="text-center py-4 bg-muted/10 rounded-xl border border-dashed"><p className="text-[10px] font-bold text-muted-foreground uppercase">No open opportunities</p></div>
                )}
              </Card>
              <Card className="rounded-4xl border-none shadow-md bg-white p-6 space-y-4">
                <p className="text-[10px] font-black uppercase text-foreground">Active Fundraising</p>
                {fundraisers && fundraisers.length > 0 ? fundraisers.slice(0, 2).map((f: any) => (
                  <div key={f.id} className="flex items-center justify-between gap-4">
                    <p className="text-xs font-black uppercase truncate text-foreground">{f.title}</p>
                    <Button size="sm" variant="ghost" className="h-7 text-[8px] font-black border uppercase" onClick={() => router.push('/fundraising')}>Join</Button>
                  </div>
                )) : (
                  <div className="text-center py-4 bg-muted/10 rounded-xl border border-dashed"><p className="text-[10px] font-bold text-muted-foreground uppercase">No active campaigns</p></div>
                )}
              </Card>
            </div>
          </section>
        </div>
        <aside className="space-y-8">
          {!hasLeagueMembership && (
            <Card className="rounded-4xl bg-black text-white p-8 space-y-6 relative overflow-hidden group">
              <ShieldCheck className="absolute top-0 right-0 p-6 opacity-10 -rotate-12 h-32 w-32 group-hover:scale-110 transition-transform duration-700" />
              <h3 className="text-2xl font-black uppercase tracking-tight">Join a League</h3>
              <p className="text-xs text-white/60 font-medium leading-relaxed">Enter the league code from your organizer to connect your account to its schedule and standings.</p>
              <Button onClick={() => router.push('/teams/join')} className="w-full h-12 rounded-xl bg-white text-black font-black uppercase text-[10px] shadow-xl">Enter League Code <ArrowRight className="ml-2 h-5 w-5" /></Button>
            </Card>
          )}
          <Card className="rounded-4xl shadow-xl bg-white p-6 space-y-4 ring-1 ring-black/5"><div className="flex items-center gap-2"><FileText className="h-4 w-4 text-primary" /><CardTitle className="text-[10px] font-black uppercase text-foreground">Waivers and Documents</CardTitle></div><p className="text-[10px] font-medium text-muted-foreground leading-relaxed">Review required liability and media-release documents before game day.</p><Button onClick={() => router.push('/files')} variant="outline" className="w-full h-10 rounded-xl font-black uppercase text-[10px] border-2">Review Documents</Button></Card>
        </aside>
      </div>

      <AlertDialog open={showWaiverModal} onOpenChange={setShowWaiverModal}>
        <AlertDialogContent className="rounded-4xl border-none shadow-2xl p-8 max-w-md">
          <AlertDialogHeader>
            <div className="mx-auto bg-red-100 p-4 rounded-full w-max mb-4">
              <ShieldCheck className="h-8 w-8 text-red-600" />
            </div>
            <AlertDialogTitle className="text-2xl font-black uppercase tracking-tight text-center">Action Required</AlertDialogTitle>
            <AlertDialogDescription className="text-center font-medium text-muted-foreground mt-2">
              You have <span className="font-black text-foreground">{pendingWaiversCount} unsigned institutional document(s)</span> requiring immediate attention.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-8 flex-col sm:flex-col gap-3">
            <AlertDialogAction asChild className="w-full h-14 rounded-xl text-sm font-black uppercase text-white tracking-widest bg-red-600 hover:bg-red-700 active:scale-[0.98] transition-all">
              <Button onClick={() => router.push('/files')}>Review & Sign Now</Button>
            </AlertDialogAction>
            <AlertDialogCancel className="w-full h-12 rounded-xl text-xs font-bold uppercase tracking-widest border-none hover:bg-muted transition-all">
              Remind Me Later
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function TeamHomePage() {
  const { user, activeTeam, isParent, isStaff, isMembersLoading, homeDataStatus } = useTeam();
  useActionReady('squad', user?.role, activeTeam?.id, isStaff && !isMembersLoading && !homeDataStatus.eventsLoading && !homeDataStatus.eventsError);
  const modern = user?.homeScreenLayout === 'modern';
  return <>
    {activeTeam && isStaff && !user?.isDemo && <a className="mb-3 flex min-h-12 items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-sm font-semibold" href="/team">
      <span>Open team <span className="block text-xs font-normal text-muted-foreground">{activeTeam?.name}</span></span><ChevronRight aria-hidden="true" className="h-4 w-4" />
    </a>}
    {user && !user.isDemo && <FamilyConnections compact key={user.id} />}
    {modern && activeTeam ? <ModernTeamHome key={`${user?.id}:${activeTeam.id}`} /> : <UniversalAccountDashboard />}
    {modern && activeTeam ? (isParent && <FamilyTimeline key={user?.id}/>) : <RolePriorities key={user?.id}/>}
  </>;
}
