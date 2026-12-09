"use client";

import { teamShareLink } from '@/lib/team-share-link';
import React, { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { canConnectYouth } from '@/lib/family-connection-eligibility';
import { OptionalParentEmail, validFamilyEmail, afterPlayerJoin, parentRosterNote } from "@/components/family-connections";
import { TeamJoinRole, type TeamJoinChoice } from '@/components/team-join-role';
import { useTeam } from '@/components/providers/team-provider';
import { useAuth } from '@/firebase';
import { authHeader, getAuthToken } from '@/lib/client-auth';
import { 
  Users, 
  ShieldCheck, 
  ArrowRight, 
  Loader2, 
  Hash, 
  Trophy,
  UserPlus,
  CalendarDays,
  Copy
} from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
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

type InvitePreview = {
  teamId: string;
  teamName: string;
};

type TournamentPreview = {
  teamId: string;
  eventId: string;
  title: string;
};

export default function JoinTeamPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const auth = useAuth();
  const { user, activeTeam, myChildren, joinTeamWithCode, isParent, isStaff } = useTeam();
  
  const [teamCode, setTeamCode] = useState('');
  const [leagueCode, setLeagueCode] = useState('');
  const [tournamentLink, setTournamentLink] = useState('');
  const [choice, setChoice] = useState<TeamJoinChoice>('');
  const [selectedId, setSelectedId] = useState<string>('');
  const [isJoining, setIsJoining] = useState(false);
  const [isResolvingInvite, setIsResolvingInvite] = useState(false);
  const [invitePreview, setInvitePreview] = useState<InvitePreview | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isResolvingTournament, setIsResolvingTournament] = useState(false);
  const [tournamentPreview, setTournamentPreview] = useState<TournamentPreview | null>(null);

  const hasChildren = myChildren.length > 0;

  const [parentEmail, setParentEmail] = useState<string | null>(null);
  const canConnect = choice === 'player' && canConnectYouth(user) && !(user as {parentId?: string} | null)?.parentId;
  const effectivePlayerId = choice === 'child' ? selectedId : choice && user ? `p_${user.id}` : '';

  const addChildHref = useCallback(() => {
    const code = teamCode.trim().toUpperCase();
    if (code) sessionStorage.setItem('squad-family-join-return', '/teams/join#code='+encodeURIComponent(code));
    const returnTo = '/teams/join';
    return `/family?addChild=1&returnTo=${encodeURIComponent(returnTo)}`;
  }, [teamCode]);

  const resolveInvite = useCallback(async (rawCode: string, openConfirmation = true) => {
    const normalizedCode = rawCode.trim().toUpperCase();
    if (!normalizedCode || !auth.currentUser) return;
    setIsResolvingInvite(true);
    try {
      const token = await getAuthToken(auth);
      const response = await fetch(
        '/api/teams/join',
        { method:'POST',headers:{...authHeader(token),'Content-Type':'application/json'},body:JSON.stringify({action:'preview',code:normalizedCode}) }
      );
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Unable to verify this squad.');
      setTeamCode(normalizedCode);
      setInvitePreview({ teamId: payload.teamId, teamName: payload.teamName });
      if (openConfirmation) setIsConfirmOpen(true);
    } catch (error: any) {
      setInvitePreview(null);
      toast({
        title: 'Could not open this invitation',
        description: `${error.message || 'The team could not be verified.'} Check the link or ask your coach for a current invitation.`,
        variant: 'destructive',
      });
    } finally {
      setIsResolvingInvite(false);
    }
  }, [auth]);

  useEffect(() => {
    const linkedCode = (searchParams.get('code') || new URLSearchParams(window.location.hash.slice(1)).get('code') || '').trim().toUpperCase();
    if (!linkedCode || !user?.id) return;
    setTeamCode(linkedCode);
    void resolveInvite(linkedCode);
  }, [resolveInvite, searchParams, user?.id]);

  useEffect(() => {
    const childId = searchParams.get('playerId');
    if (childId && myChildren.some(child => child.id === childId)) {
      setSelectedId(childId);
      setChoice('child');
    }
  }, [myChildren, searchParams]);

  const handleReviewTeam = async () => {
    await resolveInvite(teamCode);
  };

  const handleJoinTeam = async () => {
    if (!teamCode.trim() || !invitePreview) return;
    if (!effectivePlayerId) {
      toast({ title: "Identification Required", description: "Please select which player is joining.", variant: "destructive" });
      return;
    }
    setIsJoining(true);
    try {
      const success = await joinTeamWithCode(teamCode.trim().toUpperCase(), effectivePlayerId, choice === 'parent' ? 'Parent' : 'Player');
      if (success) {
        setIsConfirmOpen(false);
        if (auth.currentUser) sessionStorage.setItem('squad-joined-tour-' + auth.currentUser.uid, '1');
        toast({title: 'Joined ' + invitePreview.teamName, description: 'Your team schedule is ready to open.'});
        router.replace(auth.currentUser ? await afterPlayerJoin(auth.currentUser, canConnect ? parentEmail : null) : '/events');
      } else {
        toast({
          title: 'Enrollment Failed',
          description: 'Unable to join this squad.',
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({title:'Could not join team', description:error instanceof Error ? error.message : 'Please try again.', variant:'destructive'});
    } finally {
      setIsJoining(false);
    }
  };

  const handleGoToLeague = () => {
    if (!leagueCode.trim() || !activeTeam?.id) return;
    const params = new URLSearchParams({
      protocol: 'team_config',
      squadId: activeTeam.id,
      squadName: activeTeam.name,
    });
    if (activeTeam.teamLogoUrl) params.set('squadLogoUrl', activeTeam.teamLogoUrl);
    router.push(`/register/league/${encodeURIComponent(leagueCode.trim())}?${params.toString()}`);
  };

  const handleGoToTournament = () => {
    const match = tournamentLink.trim().match(/register\/tournament\/([^/?#]+)\/([^/?#]+)/i);
    if (!activeTeam?.id) return;
    const destination = match
      ? { teamId: match[1], eventId: match[2] }
      : tournamentPreview;
    if (!destination) {
      toast({ title: 'Tournament code or ID required', description: 'Enter the organizer’s tournament code, tournament ID, or registration link.', variant: 'destructive' });
      return;
    }
    const params = new URLSearchParams({
      protocol: 'team_config',
      squadId: activeTeam.id,
      squadName: activeTeam.name,
    });
    if (activeTeam.teamLogoUrl) params.set('squadLogoUrl', activeTeam.teamLogoUrl);
    router.push(`/register/tournament/${encodeURIComponent(destination.teamId)}/${encodeURIComponent(destination.eventId)}?${params.toString()}`);
  };

  const handleResolveTournament = async () => {
    const input = tournamentLink.trim();
    if (!input) return;
    const match = input.match(/register\/tournament\/([^/?#]+)\/([^/?#]+)/i);
    if (match) {
      setTournamentPreview({ teamId: match[1], eventId: match[2], title: 'Tournament registration link' });
      return;
    }
    setIsResolvingTournament(true);
    setTournamentPreview(null);
    try {
      const token = await getAuthToken(auth);
      const response = await fetch(
        `/api/tournaments/resolve?code=${encodeURIComponent(input)}`,
        { headers: authHeader(token) }
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Tournament code or ID not found.');
      setTournamentPreview(payload.tournament);
    } catch (error) {
      toast({
        title: 'Tournament Not Found',
        description: error instanceof Error ? error.message : 'Check the tournament code or ID and try again.',
        variant: 'destructive',
      });
    } finally {
      setIsResolvingTournament(false);
    }
  };

  const handleCopyInviteLink = async () => {
    const code = activeTeam?.code || activeTeam?.teamCode || activeTeam?.inviteCode || '';
    if (!code) return;
    await navigator.clipboard.writeText(teamShareLink(window.location.origin, activeTeam!.id, code));
    toast({ title: 'Team invite link copied', description: 'Send this link to athletes or parents.' });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-8 animate-in fade-in duration-500">
      <div className="text-center space-y-2">
        <h1 className="text-4xl font-black uppercase tracking-tight">Join & Invite</h1>
        <p className="text-muted-foreground font-bold uppercase tracking-widest text-[10px]">Choose what you are joining</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border-2 border-primary/20 bg-primary/5 p-5"><UserPlus className="h-5 w-5 text-primary mb-3" /><p className="font-black uppercase text-sm">Join a team</p><p className="text-xs text-muted-foreground mt-1">Use your coach&apos;s squad code. Choose parent or player.</p></div>
        <div className="rounded-2xl border-2 border-black/10 bg-white p-5"><Trophy className="h-5 w-5 text-primary mb-3" /><p className="font-black uppercase text-sm">Join a league as a team</p><p className="text-xs text-muted-foreground mt-1">Team staff submit the team registration.</p></div>
        <div className="rounded-2xl border-2 border-black/10 bg-white p-5"><CalendarDays className="h-5 w-5 text-primary mb-3" /><p className="font-black uppercase text-sm">Join a tournament as a team</p><p className="text-xs text-muted-foreground mt-1">Use the tournament code, ID, or registration link.</p></div>
      </div>

      <div className={cn("grid gap-8", isStaff ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1 max-w-xl mx-auto")}>

        {/* Every signed-in account may enroll itself as an ordinary player. */}
        <Card className={cn("rounded-[2.5rem] border-none shadow-xl overflow-hidden ring-1 ring-black/5 bg-white flex flex-col", isStaff && "lg:col-span-2")}>

            <CardHeader className="p-8 lg:p-10">
              <div className="flex items-center gap-4 mb-2">
                <div className="bg-primary/10 p-3 rounded-2xl text-primary">
                  <Users className="h-6 w-6" />
                </div>
                <div>
                  <CardTitle className="text-2xl font-black uppercase tracking-tight leading-none">Join Team</CardTitle>
                  <CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Enter the code from your coach, then confirm the team and your role.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-8 lg:p-10 pt-0 flex-1 space-y-6">

              {/* Squad code input */}
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Squad Code</Label>
                <div className="relative">
                  <Hash className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="8-20 CHARACTER CODE"
                    value={teamCode}
                    onChange={e => setTeamCode(e.target.value.toUpperCase())}
                    maxLength={20}
                    className="h-14 pl-10 text-xl font-black tracking-widest rounded-2xl border-2 border-primary/20"
                  />
                </div>
                <p className="text-[9px] font-bold text-muted-foreground uppercase italic ml-1">
                  Use the code in your invitation.
                </p>
              </div>
            </CardContent>
            <CardFooter className="p-8 lg:p-10 pt-0">
              <Button
                className="w-full h-14 rounded-2xl text-lg font-black shadow-xl shadow-primary/20"
                onClick={handleReviewTeam}
                disabled={isJoining || isResolvingInvite || !teamCode.trim()}
              >
                {isJoining || isResolvingInvite
                  ? <Loader2 className="h-6 w-6 animate-spin" />
                  : "Review Team"}
              </Button>
            </CardFooter>
          </Card>

        {/* League and tournament enrollment always act on the active squad. */}
        {isStaff ? (
          <>
            <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden ring-1 ring-black/5 bg-black text-white flex flex-col">

              <CardHeader className="p-8 lg:p-10">
                <div className="flex items-center gap-4 mb-2">
                  <div className="bg-primary p-3 rounded-2xl text-white shadow-lg shadow-primary/20"><Trophy className="h-6 w-6" /></div>
                  <div>
                    <CardTitle className="text-2xl font-black uppercase tracking-tight leading-none">Join League As Team</CardTitle>
                    <CardDescription className="text-[10px] font-bold text-white/60 uppercase tracking-widest mt-1">Register {activeTeam?.name || 'the current squad'}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-8 lg:p-10 pt-0 flex-1 space-y-6">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-white/60 ml-1">League ID / Slug</Label>
                  <Input placeholder="e.g. winter-varsity-2024" value={leagueCode} onChange={e => setLeagueCode(e.target.value)} className="h-14 text-base font-bold rounded-2xl border-none bg-white/10 text-white placeholder:text-white/20" />
                </div>
                <div className="bg-white/5 p-5 rounded-2xl border border-white/10">
                  <p className="text-[10px] font-black uppercase tracking-widest text-primary">Current Squad</p>
                  <p className="mt-2 text-sm font-bold">{activeTeam?.name || 'Select a squad before registering'}</p>
                </div>
              </CardContent>
              <CardFooter className="p-8 lg:p-10 pt-0"><Button variant="secondary" className="w-full h-14 rounded-2xl text-lg font-black bg-white text-black hover:bg-white/90 shadow-xl" onClick={handleGoToLeague} disabled={!leagueCode.trim() || !activeTeam}><span>Open League Registration</span><ArrowRight className="ml-2 h-5 w-5" /></Button></CardFooter>
            </Card>

            <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden ring-1 ring-black/5 bg-white flex flex-col">

              <CardHeader className="p-8 lg:p-10">
                <div className="flex items-center gap-4 mb-2">
                  <div className="bg-primary/10 p-3 rounded-2xl text-primary"><CalendarDays className="h-6 w-6" /></div>
                  <div><CardTitle className="text-2xl font-black uppercase tracking-tight leading-none">Join Tournament As Team</CardTitle><CardDescription className="text-[10px] font-bold uppercase tracking-widest mt-1">Register {activeTeam?.name || 'the current squad'}</CardDescription></div>
                </div>
              </CardHeader>
              <CardContent className="p-8 lg:p-10 pt-0 flex-1 space-y-6">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Tournament Code, ID, or Registration Link</Label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      placeholder="e.g. CUP-2026 or teamId:eventId"
                      value={tournamentLink}
                      onChange={event => {
                        setTournamentLink(event.target.value);
                        setTournamentPreview(null);
                      }}
                      className="h-14 min-w-0 flex-1 text-sm font-bold rounded-2xl border-2"
                    />
                    <Button type="button" variant="outline" onClick={handleResolveTournament} disabled={!tournamentLink.trim() || isResolvingTournament} className="h-14 rounded-2xl font-black uppercase text-[10px]">
                      {isResolvingTournament ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Find Tournament'}
                    </Button>
                  </div>
                  {tournamentPreview && <p className="text-xs font-bold text-green-700">Found: {tournamentPreview.title}</p>}
                </div>
                <div className="bg-primary/5 p-5 rounded-2xl border border-primary/10"><p className="text-[10px] font-black uppercase tracking-widest text-primary">Current Squad</p><p className="mt-2 text-sm font-bold">{activeTeam?.name || 'Select a squad before registering'}</p></div>
              </CardContent>
              <CardFooter className="p-8 lg:p-10 pt-0"><Button className="w-full h-14 rounded-2xl text-lg font-black" onClick={handleGoToTournament} disabled={!tournamentPreview || !activeTeam}><span>Open Tournament Registration</span><ArrowRight className="ml-2 h-5 w-5" /></Button></CardFooter>
            </Card>
          </>
        ) : null}
      </div>

      {isStaff && activeTeam && (
        <Card className="rounded-4xl border-primary/20 bg-primary/5">
          <CardContent className="p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div><p className="font-black uppercase tracking-tight">Invite parents and players to {activeTeam.name}</p><p className="text-xs text-muted-foreground mt-1">Recipients choose their role when they join.</p></div>
            <Button onClick={handleCopyInviteLink} className="h-11 rounded-xl font-black uppercase text-[10px] shrink-0"><Copy className="h-4 w-4 mr-2" /> Copy Team Invite Link</Button>
          </CardContent>
        </Card>
      )}

      <div className="bg-primary/5 p-8 rounded-[3rem] border-2 border-dashed border-primary/20 text-center space-y-4">
        <div className="bg-white w-12 h-12 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
          <ShieldCheck className="h-6 w-6 text-primary" />
        </div>
        <div className="space-y-1">
          <h4 className="text-lg font-black uppercase tracking-tight">Need a Squad Code?</h4>
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-sm mx-auto">
            Contact your organization lead to receive your unique coordination code.
          </p>
        </div>
      </div>

      <AlertDialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <AlertDialogContent className="w-[calc(100%-1.5rem)] rounded-2xl border-t-4 border-t-primary bg-card p-5 sm:p-7">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-2xl font-black uppercase tracking-tight">
              Join {invitePreview?.teamName || 'this squad'}?
            </AlertDialogTitle>
            <AlertDialogDescription className="font-medium">
              Choose how you want to join this team.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <TeamJoinRole value={choice} onChange={setChoice} allowParent={user?.role !== 'youth_player'} allowChild={isParent || hasChildren} />
          {choice === 'parent' && <p className="rounded-xl bg-muted p-3 text-sm">{parentRosterNote}</p>}
          {canConnect && <OptionalParentEmail value={parentEmail} onChange={setParentEmail} />}
          {choice === 'child' && (hasChildren ? (
            <label className="grid gap-2 text-sm font-semibold">
              Player joining the team
              <select className="rounded-md border p-2" value={selectedId} onChange={event => setSelectedId(event.target.value)}>
                <option value="">Select a player</option>
                {myChildren.map(child => <option key={child.id} value={child.id}>{child.firstName} {child.lastName}</option>)}
              </select>
            </label>
          ) : (
            <Button variant="outline" onClick={() => router.push(addChildHref())}>Add a child to join this team</Button>
          ))}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isJoining}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={event => { event.preventDefault(); void handleJoinTeam(); }} disabled={isJoining || !effectivePlayerId || (canConnect && parentEmail !== null && !validFamilyEmail(parentEmail))}>
              {isJoining ? <Loader2 className="h-4 w-4 animate-spin" /> : choice === 'parent' ? 'Join as Parent' : 'Join as Player'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
