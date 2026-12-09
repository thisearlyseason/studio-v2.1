
"use client";

import { useClockFormat } from '@/hooks/use-clock-format';
import { formatActivityTime } from '@/lib/format-activity-time';
import { PasswordInput } from '@/components/ui/password-input';


import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { TeamEvent, TournamentGame } from '@/components/providers/team-provider';
import { usePublicPortal } from '@/hooks/use-public-portal';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Trophy, CheckCircle2, ShieldCheck, Loader2, Info, ArrowRight, ShieldAlert, Zap, Lock, AlertCircle, Clock, MapPin, X, ChevronLeft, MessageSquare } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import BrandLogo from '@/components/BrandLogo';
import { cn } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';
import { SquadIdentity } from '@/components/SquadIdentity';
import { PortalStatus } from '@/components/public/PortalStatus';
import {
  hasCompletedBracketDescendant,
  isTournamentGameScorable,
  validateBracketScoreSubmission,
} from '@/lib/scheduler-utils';

export default function PublicScorekeeperEntryPage() {
  const clockMode = useClockFormat();
  const { teamId, eventId, gameId } = useParams();
  const router = useRouter();
  const portalUrl = teamId && eventId ? `/api/public/portals?kind=tournament&purpose=scorekeeper&teamId=${encodeURIComponent(teamId as string)}&eventId=${encodeURIComponent(eventId as string)}` : null;
  const { data: event, isLoading, error, status, retry } = usePublicPortal<TeamEvent & { requiresCode?: boolean; lifecycleVersion?: number; scheduleVersion?: number; credentialVersion?: number }>(portalUrl);

  const game = useMemo(() => {
    return event?.tournamentGames?.find(g => g.id === gameId);
  }, [event, gameId]);

  const [score1, setScore1] = useState<string>('');
  const [score2, setScore2] = useState<string>('');
  const [selectedTeam, setSelectedTeam] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isDisputeOpen, setIsDisputeOpen] = useState(false);
  const [disputeNotes, setDisputeNotes] = useState('');
  const requestIds = useRef(new Map<string, string>());
  const requestIdFor = (key: string) => {
    const prior = requestIds.current.get(key);
    if (prior) return prior;
    const created = crypto.randomUUID();
    requestIds.current.set(key, created);
    return created;
  };

  // Sync score state once game data loads (useState initial value runs before data arrives)
  React.useEffect(() => {
    if (game) {
      setScore1(game.score1 != null ? game.score1.toString() : '0');
      setScore2(game.score2 != null ? game.score2.toString() : '0');
    }
  }, [game?.id]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setPin(sessionStorage.getItem(`scorer_verified_${eventId}`) || '');
    }
  }, [eventId]);

  // If this event uses a scoring code, bounce unauthenticated visitors back to the hub gate
  useEffect(() => {
    if (!event) return;
    const hasCode = !!event.requiresCode;
    if (!hasCode) return;
    const verified = typeof window !== 'undefined' && sessionStorage.getItem(`scorer_verified_${eventId}`) !== null;
    if (!verified) router.replace(`/tournaments/scorekeeper/${teamId}/${eventId}`);
  }, [event, eventId, teamId, router]);

  if (isLoading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!event) return <PortalStatus status={status} message={error} onRetry={retry} />;
  if (!game) return <PortalStatus status={404} title="Match Inactive" message="This match is no longer available in the tournament schedule." />;

  const hasCompletedDownstream = hasCompletedBracketDescendant(event.tournamentGames || [], game.id);
  if (!isTournamentGameScorable(game)) {
    const title = game.isConditional ? 'Match Not Active' : 'Awaiting Participants';
    const message = game.isConditional
      ? 'This match will open only if the tournament result requires it.'
      : 'Both teams must be resolved through bracket progression before this match can be scored.';
    return (
      <div className="min-h-screen bg-muted/10 flex items-center justify-center p-6">
        <Card className="max-w-md w-full text-center p-10 rounded-4xl border-none shadow-xl bg-white">
          <AlertCircle className="h-12 w-12 mx-auto mb-5 text-primary" />
          <h1 className="text-2xl font-black uppercase tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground mt-3 leading-relaxed">{message}</p>
          <Button className="mt-6 rounded-xl font-black uppercase text-[10px] tracking-widest" onClick={() => router.push(`/tournaments/scorekeeper/${teamId}/${eventId}`)}>
            <ChevronLeft className="h-4 w-4 mr-2" /> Back to Schedule
          </Button>
        </Card>
      </div>
    );
  }

  const handleSubmit = async () => {
    // Use explicit empty-string check so a score of 0 is valid
    if (!selectedTeam || isSubmitting) return;
    const parsedScore1 = score1.trim() === '' ? 0 : parseInt(score1, 10);
    const parsedScore2 = score2.trim() === '' ? 0 : parseInt(score2, 10);
    if (!Number.isFinite(parsedScore1) || !Number.isFinite(parsedScore2)) return;
    const validation = validateBracketScoreSubmission(
      event.tournamentGames || [],
      game.id,
      parsedScore1,
      parsedScore2
    );
    if (!validation.valid) {
      toast({ title: 'Result Not Accepted', description: validation.message, variant: 'destructive' });
      return;
    }
    setIsSubmitting(true);
    try {
      const sessionCode = typeof window !== 'undefined' ? sessionStorage.getItem(`scorer_verified_${eventId}`) : null;
      const response = await fetch('/api/public/portals/action', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'tournament', action: 'score', requestId: requestIdFor(`score:${game.id}:${game.gameVersion || 0}:${parsedScore1}:${parsedScore2}:${selectedTeam}`), teamId, eventId, gameId, score1: parsedScore1, score2: parsedScore2, explicitWinner: selectedTeam === game.team1 ? 'team1' : 'team2', code: pin || sessionCode || '', expectedLifecycleVersion: event.lifecycleVersion || 0, expectedScheduleVersion: event.scheduleVersion || 0, expectedGameVersion: game.gameVersion || 0, expectedCredentialVersion: event.credentialVersion || 0 }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Score could not be posted.');
      setIsSubmitted(true);
    } catch (err: any) {
      toast({ 
        title: "Submission Error", 
        description: err?.message || "Score could not be posted. Please retry.",
        variant: "destructive" 
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDispute = async () => {
    if (!disputeNotes.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const sessionCode = typeof window !== 'undefined' ? sessionStorage.getItem(`scorer_verified_${eventId}`) : null;
      const response = await fetch('/api/public/portals/action', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'tournament', action: 'dispute', requestId: requestIdFor(`dispute:${game.id}:${game.gameVersion || 0}:${disputeNotes.trim()}`), teamId, eventId, gameId, notes: disputeNotes, code: pin || sessionCode || '', expectedLifecycleVersion: event.lifecycleVersion || 0, expectedScheduleVersion: event.scheduleVersion || 0, expectedGameVersion: game.gameVersion || 0, expectedCredentialVersion: event.credentialVersion || 0 }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Dispute could not be filed.');
      toast({ title: "Dispute Logged", description: "The organizer has been alerted." });
      setIsDisputeOpen(false);
      router.push(`/tournaments/scorekeeper/${teamId}/${eventId}`);
    } catch (err) {
      toast({ title: "Dispute Failed", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSubmitted) {
    return (
      <div className="min-h-screen bg-muted/10 flex flex-col items-center justify-center p-6">
        <BrandLogo variant="light-background" className="h-10 w-40 mb-10" />
        <Card className="max-w-md w-full text-center p-10 rounded-[3rem] border-none shadow-2xl bg-white animate-in zoom-in-95 duration-500">
          <div className="bg-green-100 h-20 w-20 rounded-full flex items-center justify-center mx-auto mb-8">
            <CheckCircle2 className="h-10 w-10 text-green-600" />
          </div>
          <h2 className="text-3xl font-black uppercase tracking-tighter">Score Received</h2>
          <p className="text-muted-foreground font-bold uppercase tracking-widest text-[10px] mt-2 mb-8">Verification in progress</p>
          <div className="bg-primary/5 p-6 rounded-2xl border-2 border-dashed border-primary/20 text-left">
            <p className="text-[10px] font-black uppercase text-primary">Status</p>
            <p className="text-sm font-bold mt-1">Match result has been posted to the master ledger.</p>
          </div>
          <Button variant="ghost" className="mt-8 font-black uppercase text-xs" onClick={() => router.push(`/tournaments/scorekeeper/${teamId}/${eventId}`)}>Back to Matches</Button>
        </Card>
      </div>
    );
  }

  const currentScoreValidation = score1 !== '' && score2 !== ''
    ? validateBracketScoreSubmission(
        event.tournamentGames || [],
        game.id,
        parseInt(score1, 10),
        parseInt(score2, 10)
      )
    : null;

  return (
    <div className="min-h-screen bg-muted/10 flex flex-col items-center py-12 px-6">
      <BrandLogo variant="light-background" className="h-10 w-40 mb-10" />
      
      <div className="max-w-xl w-full space-y-6">
        <Button variant="ghost" onClick={() => router.push(`/tournaments/scorekeeper/${teamId}/${eventId}`)} className="font-black uppercase text-[10px] tracking-widest">
          <ChevronLeft className="h-4 w-4 mr-2" /> Back to Schedule
        </Button>

        <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white ring-1 ring-black/5">

          <CardHeader className="p-8 lg:p-10 pb-4">
            <div className="flex items-center gap-4 mb-4">
              <div className="bg-primary/10 p-3 rounded-2xl text-primary">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <div>
                <CardTitle className="text-2xl font-black uppercase tracking-tight">Post Result</CardTitle>
                <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Official Score Entry</CardDescription>
              </div>
            </div>
            <div className="bg-muted/30 p-6 rounded-2xl border-2 border-dashed space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{formatActivityTime(game.time, clockMode)}</span>
                {game.location && <span className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-1"><MapPin className="h-3 w-3" /> {game.location}</span>}
              </div>
              <div className="flex items-center justify-center gap-6">
                <div className="flex flex-col items-center gap-2">
                  <SquadIdentity 
                    teamId={game.team1Id} 
                    teamName={game.team1} 
                    logoUrl={event.tournamentTeamsData?.find(t => t.id === game.team1Id)?.logoUrl || event.tournamentTeamsData?.find(t => t.name === game.team1)?.logoUrl}
                    logoClassName="h-12 w-12 rounded-xl shadow-lg border-2" 
                    showNameWithLogo
                    horizontal
                    textClassName="font-black text-[10px] uppercase truncate max-w-[100px] text-center"
                  />
                </div>
                <span className="opacity-20 text-xs font-black">VS</span>
                <div className="flex flex-col items-center gap-2">
                  <SquadIdentity 
                    teamId={game.team2Id} 
                    teamName={game.team2} 
                    logoUrl={event.tournamentTeamsData?.find(t => t.id === game.team2Id)?.logoUrl || event.tournamentTeamsData?.find(t => t.name === game.team2)?.logoUrl}
                    logoClassName="h-12 w-12 rounded-xl shadow-lg border-2" 
                    showNameWithLogo
                    horizontal
                    textClassName="font-black text-[10px] uppercase truncate max-w-[100px] text-center"
                  />
                </div>
              </div>
            </div>
          </CardHeader>
          
          <CardContent className="p-8 lg:p-10 space-y-8">
            <div className="space-y-4">
              <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Submitter Identification</Label>
              <div className="grid grid-cols-2 gap-4">
                  <Button
                    variant={selectedTeam === game.team1 ? "default" : "outline"}
                    disabled={hasCompletedDownstream}
                  className={cn("h-24 rounded-2xl font-black text-xs uppercase flex flex-col gap-2 transition-all", selectedTeam === game.team1 ? "bg-primary shadow-lg" : "border-2 opacity-60")}
                  onClick={() => setSelectedTeam(game.team1)}
                >
                  <SquadIdentity 
                    teamId={game.team1Id} 
                    teamName={game.team1} 
                    logoUrl={event.tournamentTeamsData?.find(t => t.id === game.team1Id)?.logoUrl || event.tournamentTeamsData?.find(t => t.name === game.team1)?.logoUrl}
                    logoClassName="h-10 w-10 rounded-lg shadow-inner" 
                  />
                  <span>{game.team1} Rep</span>
                </Button>
                  <Button
                    variant={selectedTeam === game.team2 ? "default" : "outline"}
                    disabled={hasCompletedDownstream}
                  className={cn("h-24 rounded-2xl font-black text-xs uppercase flex flex-col gap-2 transition-all", selectedTeam === game.team2 ? "bg-primary shadow-lg" : "border-2 opacity-60")}
                  onClick={() => setSelectedTeam(game.team2)}
                >
                  <SquadIdentity 
                    teamId={game.team2Id} 
                    teamName={game.team2} 
                    logoUrl={event.tournamentTeamsData?.find(t => t.id === game.team2Id)?.logoUrl || event.tournamentTeamsData?.find(t => t.name === game.team2)?.logoUrl}
                    logoClassName="h-10 w-10 rounded-lg shadow-inner" 
                  />
                  <span>{game.team2} Rep</span>
                </Button>
              </div>
            </div>

            {selectedTeam && (
              <div className="space-y-6 animate-in slide-in-from-top-4 duration-300">
                <div className="grid grid-cols-2 gap-8">
                  <div className="space-y-3">
                    <Label className="text-[10px] font-black uppercase tracking-widest ml-1">{game.team1}</Label>
                    <Input 
                      type="number" 
                      placeholder="0"
                      min={0}
                      max={999}
                      disabled={hasCompletedDownstream}
                      value={score1} 
                      onChange={e => setScore1(e.target.value)} 
                      className="h-16 text-center font-black text-3xl rounded-2xl border-2 focus:border-primary bg-muted/10" 
                    />
                  </div>
                  <div className="space-y-3">
                    <Label className="text-[10px] font-black uppercase tracking-widest ml-1">{game.team2}</Label>
                    <Input 
                      type="number" 
                      placeholder="0"
                      min={0}
                      max={999}
                      disabled={hasCompletedDownstream}
                      value={score2} 
                      onChange={e => setScore2(e.target.value)} 
                      className="h-16 text-center font-black text-3xl rounded-2xl border-2 focus:border-primary bg-muted/10" 
                    />
                  </div>
                </div>
                {currentScoreValidation?.valid === false && (
                  <p className="text-center text-xs font-bold text-destructive">{currentScoreValidation.message}</p>
                )}

                <div className="space-y-3">
                  <Label className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                    <Lock className="h-3 w-3" /> Scorekeeper Operations Key
                  </Label>
                  <PasswordInput 
                     
                    placeholder="Enter access code" 
                    value={pin}
                    onChange={e => setPin(e.target.value)}
                    className="h-16 text-center font-black text-2xl tracking-[0.5em] rounded-2xl border-2"
                  />
                  <p className="text-[8px] font-bold text-muted-foreground uppercase text-center opacity-40">Contact your tournament organizer for the scorekeeper code.</p>
                </div>
              </div>
            )}
          </CardContent>

          <CardFooter className="p-8 lg:p-10 pt-0 flex flex-col gap-4">
            <Button 
              className="w-full h-16 rounded-2xl text-lg font-black shadow-xl shadow-primary/20 active:scale-95 transition-all"
              disabled={!selectedTeam || (event.requiresCode && !pin) || isSubmitting || currentScoreValidation?.valid === false}
              onClick={handleSubmit}
            >
              {isSubmitting ? <Loader2 className="h-6 w-6 animate-spin" /> : "Commit Score Result"}
            </Button>
            
            <div className="flex items-center gap-4 w-full">
              <div className="h-px bg-muted flex-1" />
              <span className="text-[8px] font-black uppercase text-muted-foreground">Or report issue</span>
              <div className="h-px bg-muted flex-1" />
            </div>

            <Button 
              variant="outline" 
              className="w-full h-14 rounded-2xl font-black uppercase text-xs tracking-widest border-2 text-destructive border-destructive/20 hover:bg-destructive/5"
              onClick={() => setIsDisputeOpen(true)}
            >
              <AlertCircle className="h-4 w-4 mr-2" /> Dispute Result
            </Button>
          </CardFooter>
        </Card>
      </div>

      <Dialog open={isDisputeOpen} onOpenChange={setIsDisputeOpen}>
        <DialogContent className="rounded-[2.5rem] p-0 border-none shadow-2xl overflow-hidden sm:max-w-md">

          <div className="p-8 space-y-6">
            <DialogHeader>
              <div className="flex items-center gap-3 mb-2">
                <div className="bg-red-100 p-2 rounded-xl text-red-600"><ShieldAlert className="h-5 w-5" /></div>
                <div className="text-[10px] font-black uppercase tracking-widest text-red-600">Dispute Escalation</div>
              </div>
              <DialogTitle className="text-2xl font-black uppercase tracking-tight">Flag Result Error</DialogTitle>
              <DialogDescription className="font-bold text-muted-foreground uppercase text-[10px] pt-1">This alerts the tournament organizer</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Dispute Narrative</Label>
              <Textarea 
                placeholder="Explain the discrepancy (e.g. incorrect final score, ineligible player)..."
                value={disputeNotes}
                onChange={e => setDisputeNotes(e.target.value)}
                className="min-h-[150px] rounded-2xl border-2 font-medium"
              />
            </div>
            <DialogFooter>
              <Button 
                className="w-full h-14 rounded-2xl font-black bg-red-600 hover:bg-red-700 text-white shadow-xl shadow-red-600/20"
                onClick={handleDispute}
                disabled={!disputeNotes.trim() || isSubmitting}
              >
                {isSubmitting ? <Loader2 className="h-5 w-5 animate-spin" /> : "File Official Dispute"}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      <p className="mt-12 text-[9px] font-black uppercase text-muted-foreground tracking-[0.3em] opacity-40">The Squad Compliance Ledger v1.0 • thesquad.pro</p>
    </div>
  );
}
