
"use client";
import { generateTeamJoinCode } from '@/lib/team-join-code';
import { teamShareLink } from '@/lib/team-share-link';
import { CoachInvites } from '@/components/coach-invites';
import { TeamWelcomeBuilder } from '@/components/team-welcome-builder';
import { prepareTeamLogo } from '@/lib/prepare-team-logo';
import { TeamCover } from '@/components/team-home/team-cover';
import { CoverEditor } from '@/components/team-home/cover-editor';

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import OrganizerGuide from '@/components/guidance/OrganizerGuide';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Camera, 
  Edit3, 
  Hash, 
  Globe,
  Loader2,
  Users,
  MessageSquare,
  ShieldAlert,
  ClipboardList,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Target,
  AlertTriangle,
  RotateCcw,
  Save,
  Plus,
  Terminal,
  Zap,
  PenTool,
  MapPin,
  Package,
  Shield,
  Mail,
  Phone,
  Copy,
  ChevronRight
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { useTeam, Team, RegistrationEntry } from '@/components/providers/team-provider';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription, 
  DialogFooter
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from '@/hooks/use-toast';
import { deleteField, doc, updateDoc } from '@/firebase/season-firestore';
import { cn } from '@/lib/utils';
import {uploadScopedMedia,deleteScopedMedia,mediaPathFromUrl} from '@/lib/media-client';
import { useUser, useAuth } from '@/firebase';
import { authHeader, getAuthToken } from '@/lib/client-auth';
import Link from 'next/link';
import { GameStatSettings } from '@/components/game-stats/TeamGameStats';
import { hasCoachesCornerEntitlement } from '@/lib/coaches-corner-entitlement';

export default function TeamProfilePage() {
  const { user: authUser } = useUser();
  const firebaseAuth = useAuth();
  const { 
    activeTeam, setActiveTeam, teams, user, members, updateTeamDetails, firebaseUser,
    isSuperAdmin, plans, updateTeamPlan, isStaff, hasFeature, 
    respondToAssignment, db, updateTeamCode, propagateLogoToLeagues
  } = useTeam();
  const canAccessCoachesCorner = hasCoachesCornerEntitlement(activeTeam, isSuperAdmin);

  
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isPlanOpen, setIsPlanOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isUpdatingLogo, setIsUpdatingLogo] = useState(false);
  const [logoRevision, setLogoRevision] = useState(0);
  const logoSource = activeTeam?.teamLogoUrl?.startsWith('/api/media?path=') && logoRevision
    ? `${activeTeam.teamLogoUrl}&v=${logoRevision}` : activeTeam?.teamLogoUrl;
  const [savingPlan, setSavingPlan] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [isCodeEditOpen, setIsCodeEditOpen] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const updateParentAccess = async (updates: {
    parentChatEnabled?: boolean;
    parentCommentsEnabled?: boolean;
    parentFeedEnabled?: boolean;
  }) => {
    if (!activeTeam?.id || !firebaseAuth) return;
    try {
      const token = await getAuthToken(firebaseAuth);
      if (!token) throw new Error('Your session has expired.');
      const response = await fetch('/api/teams/parent-access', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeader(token) },
        body: JSON.stringify({ teamId: activeTeam.id, ...updates }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Unable to update parent access.');
      setActiveTeam({ ...activeTeam, ...updates });
      toast({ title: 'Parent Access Updated' });
    } catch (error: any) {
      toast({ title: 'Access Update Failed', description: error.message, variant: 'destructive' });
    }
  };

  const [assignmentState, setAssignmentState] = useState<{
    teamId: string | null;
    userId: string | null;
    entries: RegistrationEntry[];
    status: 'idle' | 'loading' | 'ready' | 'error';
    error: string | null;
  }>({ teamId: null, userId: null, entries: [], status: 'idle', error: null });
  const canLoadAssignments = Boolean(firebaseAuth && authUser?.uid && !authUser.isAnonymous &&
    activeTeam?.id && !activeTeam.isDemo && isStaff && hasFeature?.('league_registration'));
  const assignmentScopeMatches = canLoadAssignments && assignmentState.teamId === activeTeam?.id &&
    assignmentState.userId === authUser?.uid;
  const assignments = assignmentScopeMatches ? assignmentState.entries : [];
  const assignmentError = assignmentScopeMatches ? assignmentState.error : null;
  const isAssignmentsLoading = canLoadAssignments &&
    (!assignmentScopeMatches || assignmentState.status === 'loading' || assignmentState.status === 'idle');
  const refreshAssignments = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    refreshAssignments.current = async () => {};
    if (!canLoadAssignments || !firebaseAuth || !activeTeam?.id || !authUser?.uid) {
      setAssignmentState({ teamId: null, userId: null, entries: [], status: 'idle', error: null });
      return;
    }
    let cancelled = false;
    const scope = { teamId: activeTeam.id, userId: authUser.uid };
    const loadAssignments = async () => {
      setAssignmentState({ ...scope, entries: [], status: 'loading', error: null });
      try {
        const token = await getAuthToken(firebaseAuth);
        if (cancelled) return;
        if (!token) throw new Error('Your session has expired. Sign in again to load league assignments.');
        const response = await fetch(`/api/leagues/assignments?teamId=${encodeURIComponent(scope.teamId)}`, {
          headers: authHeader(token),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(typeof payload?.error === 'string' ? payload.error : 'Unable to load league assignments.');
        if (!Array.isArray(payload?.assignments)) throw new Error('Unable to read league assignments. Please try again.');
        if (!cancelled) setAssignmentState({ ...scope, entries: payload.assignments, status: 'ready', error: null });
      } catch (error) {
        if (cancelled) return;
        console.error('[TeamProfile] Failed to load league assignments:', error);
        setAssignmentState({ ...scope, entries: [], status: 'error',
          error: error instanceof Error ? error.message : 'Unable to load league assignments.' });
      }
    };
    refreshAssignments.current = loadAssignments;
    void loadAssignments();
    return () => { cancelled = true; refreshAssignments.current = async () => {}; };
  }, [activeTeam?.id, authUser?.uid, canLoadAssignments, firebaseAuth]);

  const handleAssignmentResponse = async (entry: RegistrationEntry, status: 'accepted' | 'declined') => {
    const updated = await respondToAssignment(entry.league_id, entry.id, status, {
      lifecycleVersion: entry.lifecycleVersion ?? 0, assignmentVersion: entry.assignmentVersion ?? 0,
    });
    if (updated) {
      await refreshAssignments.current();
    }
  };

  const [editForm, setEditForm] = useState({
    name: '',
    sport: '',
    description: '',
    contactEmail: '',
    contactPhone: '',
    schoolId: ''
  });

  const availableSchools = useMemo(() => {
    return teams.filter(t => t.type === 'school');
  }, [teams]);

  useEffect(() => {
    setMounted(true);
    if (activeTeam) {
      setEditForm({
        name: activeTeam.name || '',
        sport: activeTeam.sport || '',
        description: activeTeam.description || '',
        contactEmail: activeTeam.contactEmail || '',
        contactPhone: activeTeam.contactPhone || '',
        schoolId: activeTeam.schoolId || ''
      });

    }
  }, [activeTeam]);

  const recruitmentUrl = useMemo(() => {
    if (!activeTeam) return '';
    const inviteCode = activeTeam.code || activeTeam.teamCode || activeTeam.inviteCode || '';
    return teamShareLink(window.location.origin, activeTeam.id, inviteCode);
  }, [activeTeam]);

  const handleCopyRecruitmentUrl = async () => {
    try {
      await navigator.clipboard.writeText(recruitmentUrl);
      toast({ title: "Link Copied", description: "Recruitment URL copied to clipboard." });
    } catch (e) {
      toast({ title: "Copy Failed", variant: "destructive" });
    }
  };

  if (!mounted || !activeTeam) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center animate-pulse">
        <div className="h-12 w-12 bg-primary/10 rounded-full mb-4" />
        <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest">Accessing squad data...</p>
      </div>
    );
  }

  const isAdmin = isStaff || isSuperAdmin;
  const activePlan = plans.find(p => p.id === activeTeam.planId);
  const currentTeamTier = activeTeam.isPro === true || (activeTeam.isPro == null && ['team', 'pro', 'squad_pro', 'squad_pro_demo', 'elite', 'league', 'school', 'squad_organization'].includes(activeTeam.planId || '')) ? 'team' : 'free';
  const teamPlanLabel = activePlan?.name || (activeTeam.planId === 'squad_organization' ? 'Squad Organization' : activeTeam.isPro ? 'Pro' : 'Starter');

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (activeTeam.ownerUserId!==user?.id && !isSuperAdmin) {
      toast({ title: 'Owner Access Required', description: 'Only the squad owner can update branding.', variant: 'destructive' });
      e.target.value = '';
      return;
    }
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    setIsUpdatingLogo(true);
    try {
      const logo = await prepareTeamLogo(file);
      const uploaded = await uploadScopedMedia(`teams/${activeTeam.id}/branding/logo`, logo, await getAuthToken(firebaseAuth));
      setLogoRevision(revision => revision + 1);
      void propagateLogoToLeagues(activeTeam.id, uploaded.url);
      toast({ title: 'Team logo saved' });
    } catch (error) {
      toast({ title: 'Logo could not be saved', description: error instanceof Error ? error.message : 'Try again.', variant: 'destructive' });
    } finally {
      setIsUpdatingLogo(false);
    }
  };

  const handleLogoDelete = async () => {
    if ((activeTeam.ownerUserId!==user?.id && !isSuperAdmin) || !activeTeam?.id || !db) return;
    setIsUpdatingLogo(true);
    try {
      const objectPath=mediaPathFromUrl(activeTeam.teamLogoUrl||'');
      if(objectPath)await deleteScopedMedia(objectPath,await getAuthToken(firebaseAuth));
      await updateDoc(doc(db, 'teams', activeTeam.id), { teamLogoUrl: deleteField() });
      setActiveTeam({ ...activeTeam, teamLogoUrl: '' });
      toast({ title: 'Squad Branding Removed', description: 'The default no-logo identity is restored.' });
    } catch {
      toast({ title: 'Branding Removal Failed', variant: 'destructive' });
    } finally {
      setIsUpdatingLogo(false);
    }
  };

  const handleCodeUpdate = async () => {
    if (newCode.length < 8 || newCode.length > 20) {
      toast({ title: "Incompatible Length", description: "Identity codes must be between 8 and 20 characters.", variant: "destructive" });
      return;
    }
    
    setIsProcessing(true);
    try {
      if (activeTeam?.id) {
        await updateTeamCode(activeTeam.id, newCode);
        toast({ title: "Identity Formalized", description: "Your unique squad code is now active." });
        setIsCodeEditOpen(false);
      }
    } catch (e) {
      toast({ title: "Could not change the team code", description:e instanceof Error?e.message:undefined, variant: "destructive" });
    } finally {
      setIsProcessing(false);
    }
  };

  const lastUpdate = activeTeam?.lastCodeEditedAt ? new Date(activeTeam.lastCodeEditedAt).getTime() : 0;
  const isLocked = (Date.now() - lastUpdate) < (24 * 60 * 60 * 1000);
  const hoursLeft = Math.max(0, Math.ceil((24 * 60 * 60 * 1000 - (Date.now() - lastUpdate)) / (60 * 60 * 1000)));

  const handleSaveDetails = async () => {
    try {
      await updateTeamDetails(editForm);
      setIsEditOpen(false);
    } catch (error) {
      toast({ title: "Error", variant: "destructive" });
    }
  };

  const handleUpdatePlan = async () => {
    if (!isSuperAdmin || !activeTeam || savingPlan || !['team', 'free'].includes(selectedPlanId)) return;
    setSavingPlan(true);
    try {
      await updateTeamPlan(activeTeam.id, selectedPlanId);
      setIsPlanOpen(false);
    } catch (error) {
      toast({ title: 'Team plan update failed', description: error instanceof Error ? error.message : 'Please try again.', variant: 'destructive' });
    } finally {
      setSavingPlan(false);
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-muted/20 p-6 rounded-[2.5rem] border border-black/5">
        <div>
          <h2 className="text-xs font-black uppercase tracking-[0.3em] text-muted-foreground mb-3 ml-1">Squad Management</h2>
          <Select value={activeTeam.id} onValueChange={(id) => {
            const team = teams.find(t => t.id === id);
            if (team) setActiveTeam(team);
          }}>
            <SelectTrigger className="h-14 w-full md:w-72 rounded-2xl bg-white border-none shadow-sm font-black text-sm">
              <SelectValue placeholder="Select a team to manage" />
            </SelectTrigger>
            <SelectContent className="rounded-2xl p-2">
              {teams.map((team) => (
                <SelectItem key={team.id} value={team.id} className="rounded-xl p-3 font-bold">
                  {team.name} {team.isDemo ? '(DEMO)' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right hidden md:block">
            <p className="text-[10px] font-black uppercase text-muted-foreground">Status</p>
            <p className="text-sm font-black text-primary">{teamPlanLabel}</p>
          </div>
          <Badge className="bg-primary/10 text-primary border-none font-black text-[9px] h-6 px-3 uppercase">{activeTeam.role}</Badge>
        </div>
      </div>

      <section className="relative">
        <div className="team-cover-frame hero-gradient rounded-[2.5rem] shadow-2xl overflow-hidden relative">
          {activeTeam.homeCover ? (
            <TeamCover key={activeTeam.homeCover.id} team={activeTeam} />
          ) : activeTeam.heroImageUrl ? (
            <img src={activeTeam.heroImageUrl} alt="Team Cover" className="w-full h-full object-cover opacity-30" />
          ) : (
            <div className="absolute inset-0 bg-primary/20" />
          )}
          <div className="absolute inset-0 bg-black/20" />
          {isAdmin && <a href="#team-cover-editor" className="absolute right-4 top-4 rounded-full bg-white px-4 py-2 text-sm font-bold text-black">Change cover</a>}
        </div>
        
        <div className="grid min-w-0 items-center justify-items-center gap-4 px-4 pt-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:justify-items-start sm:gap-x-5 sm:pt-6 lg:grid-cols-[auto_minmax(0,1fr)_auto]">
          <div className="relative group">
            <input type="file" ref={logoInputRef} className="hidden" accept="image/*" onChange={handleLogoChange} />
            <Avatar className="h-20 w-20 sm:h-24 sm:w-24 border-0 bg-transparent shadow-none rounded-none">
              <AvatarImage key={logoRevision} src={logoSource} className="object-contain" />
              <AvatarFallback className="hero-gradient text-white text-4xl font-black rounded-3xl">{activeTeam.name ? activeTeam.name[0] : 'T'}</AvatarFallback>
            </Avatar>
            {isAdmin && (
              <Button size="icon" variant="secondary" className="absolute bottom-2 right-2 h-10 w-10 rounded-2xl shadow-xl bg-white text-primary" onClick={() => logoInputRef.current?.click()} disabled={isUpdatingLogo}>
                {isUpdatingLogo ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
              </Button>
            )}
          </div>
          
          <div className="min-w-0 max-w-full space-y-2 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
              <h1 className="break-words max-w-full text-3xl sm:text-4xl font-black tracking-tight">{activeTeam.name}</h1>
              <Badge variant="secondary" className="bg-primary/10 text-primary border-none font-black uppercase tracking-widest text-[10px] h-6">
                {activeTeam.sport || 'General'}
              </Badge>
              {activeTeam.isPro && <Badge className="bg-amber-500 text-white border-none font-black uppercase text-[10px] h-6 shadow-lg shadow-amber-500/20">Elite Squad</Badge>}
            </div>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-[10px] font-black text-muted-foreground uppercase tracking-widest">
              <div className="flex items-center gap-2 px-3 py-1 bg-muted/20 rounded-full border border-black/5" title="Human-readable code for athlete enrollment">
                <Hash className="h-3 w-3 text-primary opacity-60" /> Squad: {activeTeam.code}
              </div>
              <div className="flex items-center gap-2 px-3 py-1 bg-muted/20 rounded-full border border-black/5" title="Immutable internal database reference">
                <Globe className="h-3 w-3 text-primary opacity-60" /> Active ID: {activeTeam.id.slice(-6).toUpperCase()}
              </div>
            </div>
          </div>

          {isAdmin && (
            <div className="flex flex-wrap justify-center gap-2 sm:col-span-2 sm:justify-start lg:col-span-1 lg:justify-end">
              {isSuperAdmin && (
                <Button variant="outline" onClick={() => { setSelectedPlanId(currentTeamTier); setIsPlanOpen(true); }} className="rounded-full h-12 px-6 border-black font-black uppercase text-[10px] tracking-widest gap-2">
                  <Zap className="h-4 w-4" /> Change team plan
                </Button>
              )}
              <Button onClick={() => setIsEditOpen(true)} className="rounded-full px-8 h-12 font-black shadow-lg shadow-primary/20">
                <Edit3 className="h-4 w-4 mr-2" /> Edit Squad
              </Button>
            </div>
          )}
        </div>
      </section>

      <Tabs key={activeTeam.id} defaultValue="profile" className="space-y-4">
        <TabsList aria-label="Team settings sections" className="flex h-auto w-full sm:w-fit flex-wrap justify-start gap-1 rounded-xl border p-1">
          <TabsTrigger className="min-h-11 flex-1 rounded-lg" value="profile">Team profile</TabsTrigger>
          <TabsTrigger className="min-h-11 flex-1 rounded-lg" value="people">People &amp; invites</TabsTrigger>
          {(isStaff || isAdmin) && <TabsTrigger className="min-h-11 flex-1 rounded-lg" value="tools">Team tools</TabsTrigger>}
        </TabsList>
        <TabsContent value="profile" className="space-y-5">
          <Card className="rounded-[2.5rem] border-none shadow-xl ring-1 ring-black/5 overflow-hidden">
            <CardHeader className="bg-primary/5 border-b border-primary/5">
              <CardTitle className="text-xl font-black uppercase tracking-tight">Team details</CardTitle>
              <CardDescription className="text-xs font-bold uppercase tracking-widest text-primary/60">Tier: {teamPlanLabel}</CardDescription>
            </CardHeader>
            <CardContent className="pt-8 space-y-8">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Official Name</Label>
                  <p className="text-xl font-extrabold px-1 uppercase tracking-tight">{activeTeam.name}</p>
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Sport</Label>
                  <p className="text-xl font-extrabold px-1 uppercase tracking-tight">{activeTeam.sport || 'General Squad'}</p>
                </div>
                <div className="space-y-2 col-span-full">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Squad Bio</Label>
                  <p className="text-base font-bold px-1 text-foreground/80 leading-relaxed italic">
                    {activeTeam.description || 'No squad biography has been established.'}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Contact Email</Label>
                  <p className="text-sm font-bold px-1 flex items-center gap-2 text-primary lowercase"><Mail className="h-4 w-4" />{activeTeam.contactEmail || 'No email registered'}</p>
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Contact Phone</Label>
                  <p className="text-sm font-bold px-1 flex items-center gap-2 text-primary"><Phone className="h-4 w-4" />{activeTeam.contactPhone || 'No phone registered'}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          {isAdmin && <Card className="rounded-[2.5rem] border-none shadow-xl ring-1 ring-black/5 overflow-hidden">
            <CardHeader className="bg-primary p-8 text-white">
              <div className="flex items-center gap-4">
                 <div className="bg-white/20 p-3 rounded-2xl"><Camera className="h-6 w-6" /></div>
                 <div>
                    <CardTitle className="text-2xl font-black uppercase tracking-tight">Squad Branding</CardTitle>
                    <CardDescription className="text-white/60 font-bold text-[10px] uppercase tracking-widest">Team cover, colors and logo</CardDescription>
                 </div>
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 space-y-6">
               <div id="team-cover-editor" className="scroll-mt-20"><CoverEditor key={activeTeam.id} /></div>
               <div className="flex flex-col md:flex-row gap-8 items-center">
                  <div className="relative group shrink-0">
                    <div 
                      onClick={() => logoInputRef.current?.click()}
                      className={cn(
                        "h-48 w-48 md:h-32 md:w-32 rounded-[2.5rem] border-4 border-dashed border-primary/20 flex flex-col items-center justify-center cursor-pointer hover:border-primary hover:bg-primary/5 transition-all relative overflow-hidden group",
                        activeTeam.teamLogoUrl ? "border-solid border-primary/40" : ""
                      )}
                    >
                      {activeTeam.teamLogoUrl ? (
                        <>
                          <img key={logoRevision} src={logoSource} className="w-full h-full object-contain p-4" alt="Squad Logo" />
                          <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white p-4 text-center">
                             <Camera className="h-8 w-8 mb-2" />
                             <p className="text-[10px] font-black uppercase tracking-wider">Replace Logo</p>
                          </div>
                        </>
                      ) : (
                        <div data-testid="team-logo-fallback" className="text-center p-6 space-y-3">
                           <div className="bg-primary/10 h-16 w-16 rounded-3xl flex items-center justify-center mx-auto text-primary">
                             {isUpdatingLogo ? <Loader2 className="h-8 w-8 animate-spin" /> : <Plus className="h-8 w-8" />}
                           </div>
                           <div>
                              <p className="font-black text-xs uppercase tracking-tight text-primary">Upload Official Logo</p>
                              <p className="text-[8px] font-bold text-muted-foreground uppercase mt-1">PNG, JPG up to 1MB</p>
                           </div>
                        </div>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex-1 space-y-4">
                     <div className="space-y-1">
                        <h4 className="text-xl font-black uppercase tracking-tight">Team logo</h4>
                        <p className="text-sm text-muted-foreground">Shown on schedules, brackets, and team messages.</p>
                     </div>
                     <Button 
                       variant="outline" 
                       className="h-12 px-6 rounded-2xl border-2 font-black uppercase text-[10px] tracking-widest w-full sm:w-auto"
                       onClick={() => logoInputRef.current?.click()}
                       disabled={isUpdatingLogo}
                     >
                       {activeTeam.teamLogoUrl ? "Change team logo" : "Add team logo"}
                     </Button>
                     {activeTeam.teamLogoUrl && (
                       <Button
                         variant="ghost"
                         className="h-10 px-6 rounded-2xl font-black uppercase text-[10px] tracking-widest text-red-600 hover:bg-red-50 hover:text-red-700 w-full sm:w-auto"
                         onClick={handleLogoDelete}
                         disabled={isUpdatingLogo}
                       >
                         Remove logo
                       </Button>
                     )}
                  </div>
               </div>
            </CardContent>
          </Card>}

        </TabsContent>
        <TabsContent value="people" className="space-y-5">
          <Button asChild variant="outline"><Link href="/roster">View roster ({members.length})</Link></Button>
      {(assignmentError || isAssignmentsLoading) && (
        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle>League Assignments</CardTitle>
          </CardHeader>
          <CardContent>
            {assignmentError ? (
              <div role="alert" className="space-y-3">
                <p className="font-semibold">League assignments could not be loaded.</p>
                <p className="text-sm text-muted-foreground">{assignmentError}</p>
                <Button variant="outline" onClick={() => void refreshAssignments.current()}>Retry assignments</Button>
              </div>
            ) : (
              <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading league assignments...
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {isStaff && assignments.length > 0 && (
        <Card className="rounded-[2.5rem] border-none shadow-xl ring-4 ring-primary/5 bg-white overflow-hidden animate-in slide-in-from-top-4 duration-500">
          <CardHeader className="bg-primary/5 border-b p-8 flex flex-row items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="bg-primary p-3 rounded-2xl text-white shadow-lg shadow-primary/20">
                <ClipboardList className="h-6 w-6" />
              </div>
              <div>
                <CardTitle className="text-2xl font-black uppercase tracking-tight">Pending invitations</CardTitle>
                <CardDescription className="font-bold text-primary text-[10px] uppercase tracking-widest">Coach Approval Required</CardDescription>
              </div>
            </div>
            <Badge className="bg-primary text-white h-6 font-black text-[10px] px-3 rounded-full">{assignments.length} NEW</Badge>
          </CardHeader>
          <CardContent className="p-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {assignments.map(entry => (
                <div key={entry.id} className="p-5 bg-muted/20 rounded-3xl border-2 border-dashed flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="bg-white p-2 rounded-xl shadow-sm border shrink-0">
                      <Users className="h-5 w-5 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-black text-sm uppercase truncate tracking-tight">{entry.answers['name'] || entry.answers['fullName'] || 'New Applicant'}</p>
                      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{entry.answers['position'] || 'Player'}</p>
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Button size="sm" variant="ghost" className="rounded-xl h-10 w-10 text-destructive hover:bg-destructive/5" onClick={() => void handleAssignmentResponse(entry, 'declined')}><XCircle className="h-5 w-5" /></Button>
                    <Button size="sm" className="rounded-xl h-10 px-4 font-black uppercase text-[10px] tracking-widest shadow-lg shadow-primary/20" onClick={() => void handleAssignmentResponse(entry, 'accepted')}><CheckCircle2 className="h-4 w-4 mr-2" /> Accept</Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

        <div className="grid max-w-6xl items-start gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <aside className="min-w-0">
          <Card className="rounded-4xl border-none shadow-xl bg-primary text-primary-foreground overflow-hidden group">
            <CardContent className="p-8 space-y-6">
              <div className="space-y-1">
                <Badge className="bg-white/20 text-white border-none font-black uppercase tracking-widest text-[8px] h-5 px-2">Team invitations</Badge>
                <h3 className="text-2xl font-black tracking-tight uppercase">Invitations &amp; Onboarding</h3>
                <p className="text-xs font-bold text-white/60 uppercase tracking-widest">Growth & Enrollment</p>
              </div>
              
              <div className="p-6 bg-white/10 rounded-2xl border border-white/10 space-y-3 text-center transition-all group-hover:bg-white/20">
                <p className="text-[10px] font-black uppercase tracking-widest text-white/50">Team Join Code</p>
                <div className="flex items-center justify-center gap-3">
                  <p className={cn(
                    "font-black break-all leading-tight flex-1",
                    (activeTeam.code || "").length > 14 ? "text-base" : (activeTeam.code || "").length > 10 ? "text-2xl" : "text-4xl"
                  )}>
                    {activeTeam.code}
                  </p>
                  <button onClick={async () => { await navigator.clipboard.writeText(activeTeam.code); toast({ title: "Code Copied" }); }} className="shrink-0">
                    <Copy className="h-5 w-5 text-white/40 hover:text-white" />
                  </button>
                </div>
                {!isLocked && isAdmin && (
                  <Button variant="ghost" className="h-8 px-4 rounded-lg bg-white/10 text-white font-black text-[8px] uppercase hover:bg-white hover:text-primary mt-2" onClick={() => { setNewCode(activeTeam.code || ""); setIsCodeEditOpen(true); }}>
                    Change join code
                  </Button>
                )}
                {isLocked && (
                  <p className="text-[7px] font-black uppercase text-white/40 mt-1">Locked for {hoursLeft}h</p>
                )}
              </div>

              <div className="space-y-3">
                {(isSuperAdmin || activeTeam.ownerUserId === firebaseUser?.uid) && <CoachInvites key={activeTeam.id} teamId={activeTeam.id} />}
                {isAdmin && recruitmentUrl && (activeTeam.code || activeTeam.teamCode || activeTeam.inviteCode) && <TeamWelcomeBuilder color={activeTeam.primaryColor} season={activeTeam.seasonName} key={activeTeam.id} teamId={activeTeam.id} roster={members.filter(member=>member.teamId===activeTeam.id)} logo={activeTeam.teamLogoUrl} name={activeTeam.name} sport={activeTeam.sport || ''} contact={[activeTeam.coachName || user?.name,activeTeam.contactEmail || activeTeam.contactPhone || user?.email].filter(Boolean).join(' · ')} invitation={recruitmentUrl} />}
                <Button variant="secondary" className="w-full h-12 rounded-xl font-black bg-white text-primary flex items-center justify-between px-6" disabled={!recruitmentUrl} onClick={handleCopyRecruitmentUrl}>
                  <span className="text-[10px] uppercase tracking-widest">Copy invite link</span>
                  <ExternalLink className="h-4 w-4" />
                </Button>
                <div className="bg-black/20 p-4 rounded-xl border border-white/5 flex items-start gap-3">
                  <Target className="h-4 w-4 text-white/40 mt-0.5" />
                  <p className="text-[9px] font-medium text-white/60 leading-relaxed italic">
                    {activeTeam.registrationProtocolId 
                      ? "Recruits will be sent to your custom enrollment pipeline." 
                      : "Recruits will be sent to the public hub to enter your squad code."}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Dialog open={isCodeEditOpen} onOpenChange={setIsCodeEditOpen}>
            <DialogContent className="rounded-[2.5rem] sm:max-w-md border-none shadow-2xl p-0 overflow-hidden text-foreground">
              <DialogTitle className="sr-only">Customize Squad Identity</DialogTitle>

              <div className="p-8 space-y-8">
                <DialogHeader>
                  <DialogTitle className="text-2xl font-black uppercase tracking-tight text-foreground">Change team join code</DialogTitle>
                  <DialogDescription className="font-bold text-primary uppercase text-[10px] tracking-widest">Customize once every 24 hours</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-[10px] font-black uppercase tracking-widest ml-1 text-muted-foreground">Proposed Squad Code</Label>
                      <span className={cn(
                        "text-[10px] font-black mr-1",
                        newCode.length < 8 || newCode.length > 20 ? "text-destructive" : "text-primary"
                      )}>{newCode.length}/20</span>
                    </div>
                    <Input 
                      placeholder="e.g. VARSITY24" 
                      className="h-14 rounded-2xl border-2 font-black text-xl uppercase tracking-tighter text-center bg-muted/20 focus:bg-white transition-all text-foreground"
                      value={newCode}
                      maxLength={20}
                      onChange={e => setNewCode(e.target.value.toUpperCase().replace(/\s+/g, ''))}
                    />
                    <Button variant="outline" onClick={()=>setNewCode(generateTeamJoinCode())}>Generate a new code</Button>
                    {newCode.length > 0 && newCode.length < 8 && (
                      <p className="text-[10px] text-destructive font-bold ml-1">Minimum 8 characters ({8 - newCode.length} more needed)</p>
                    )}
                  </div>
                  <div className="bg-amber-50 p-4 rounded-2xl flex items-start gap-3 border border-amber-100">
                    <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                    <p className="text-[10px] font-bold text-amber-700 uppercase leading-relaxed text-left">
                      Changing your code will immediately invalidate the old one. Any athletes using the previous code will need the new one to join.
                    </p>
                  </div>
                </div>
                <DialogFooter>
                  <Button className="w-full h-14 rounded-full text-sm font-black uppercase tracking-widest shadow-xl shadow-primary/20 active:scale-95 transition-all" onClick={handleCodeUpdate} disabled={isProcessing || newCode.length < 8}>
                    {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : "Save team code"}
                  </Button>
                </DialogFooter>
              </div>
            </DialogContent>
          </Dialog>
        </aside>
          {isStaff && (
            <Card className="rounded-[2.5rem] border-none shadow-xl ring-4 ring-primary/5 bg-white overflow-hidden">
              <CardHeader className="bg-primary/5 border-b flex flex-row items-center justify-between p-8">
                <div className="flex items-center gap-4">
                  <div className="bg-primary p-3 rounded-2xl text-white shadow-lg shadow-primary/20">
                    <ShieldAlert className="h-6 w-6" />
                  </div>
                  <div>
                    <CardTitle className="text-2xl font-black uppercase tracking-tight">Communication permissions</CardTitle>
                    <CardDescription className="font-bold text-primary text-[10px] uppercase tracking-widest">Staff Authority & Permissions</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-4 sm:p-6 space-y-3">
                <div className="flex items-center justify-between gap-3 p-4 bg-muted/30 rounded-2xl border">
                  <div className="flex items-center gap-4">
                    <div className="bg-white p-3 rounded-2xl shadow-sm border"><MessageSquare className="h-5 w-5 text-primary" /></div>
                    <div>
                      <p className="text-sm font-black uppercase leading-tight">Parent Feed Comments</p>
                      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-tighter">Allow parents to participate in live feed discussions</p>
                    </div>
                  </div>
                  <Switch
                    checked={activeTeam.parentCommentsEnabled}
                    onCheckedChange={(v) => updateParentAccess({ parentCommentsEnabled: v })}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 p-4 bg-muted/30 rounded-2xl border">
                  <div className="flex items-center gap-4">
                    <div className="bg-white p-3 rounded-2xl shadow-sm border"><Globe className="h-5 w-5 text-primary" /></div>
                    <div>
                      <p className="text-sm font-black uppercase leading-tight">Parent Live Feed Access</p>
                      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-tighter">Allow parents to open the squad live feed</p>
                    </div>
                  </div>
                  <Switch
                    checked={activeTeam.parentFeedEnabled !== false}
                    onCheckedChange={(v) => updateParentAccess({ parentFeedEnabled: v })}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 p-4 bg-muted/30 rounded-2xl border">
                  <div className="flex items-center gap-4">
                    <div className="bg-white p-3 rounded-2xl shadow-sm border"><Users className="h-5 w-5 text-primary" /></div>
                    <div>
                      <p className="text-sm font-black uppercase leading-tight">Parent-to-Parent Chat</p>
                      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-tighter">Allow parents to start private chats with other parents</p>
                    </div>
                  </div>
                  <Switch
                    checked={activeTeam.parentChatEnabled}
                    onCheckedChange={(v) => updateParentAccess({ parentChatEnabled: v })}
                  />
                </div>
              </CardContent>
            </Card>
          )}

         </div>
        </TabsContent>
        {(isStaff || isAdmin) && <TabsContent value="tools" className="space-y-5">
      {isAdmin && <GameStatSettings key={activeTeam.id} teamId={activeTeam.id} />}

      {isStaff && (
        <Card className="rounded-[2.5rem] border-primary/15 shadow-sm bg-card text-card-foreground overflow-hidden relative group">
          <div className="absolute top-0 right-0 p-8 opacity-10 -rotate-12 pointer-events-none group-hover:scale-110 transition-transform duration-700">
            <ShieldAlert className="h-48 w-48" />
          </div>
          <CardHeader className="p-8 lg:p-10 relative z-10 border-b border-primary/10 bg-primary/5">
            <div className="flex items-center gap-4">
              <div className="bg-primary p-3 rounded-2xl text-white shadow-lg">
                <Terminal className="h-6 w-6" />
              </div>
              <div>
                <CardTitle className="text-2xl font-black uppercase tracking-tight">Team shortcuts</CardTitle>
                <CardDescription className="text-primary font-bold text-[10px] uppercase tracking-widest">Team management</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-8 lg:p-10 relative z-10">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {canAccessCoachesCorner && (
                <Button asChild variant="outline" className="h-20 rounded-2xl bg-background border-border hover:border-primary/40 hover:bg-primary/5 text-foreground font-black uppercase text-[10px] tracking-widest justify-start gap-4 px-6 group/btn">
                  <Link href="/coaches-corner" className="flex items-center w-full">
                    <PenTool className="h-6 w-6 text-primary group-hover/btn:scale-110 transition-transform" />
                    <div className="flex flex-col items-start min-w-0 ml-3">
                      <span>Coaches Corner</span>
                      <span className="text-[10px] normal-case tracking-normal text-muted-foreground">Docs & Waivers</span>
                    </div>
                  </Link>
                </Button>
              )}
              <Button asChild variant="outline" className="h-20 rounded-2xl bg-background border-border hover:border-primary/40 hover:bg-primary/5 text-foreground font-black uppercase text-[10px] tracking-widest justify-start gap-4 px-6 group/btn">
                <Link href="/leagues" className="flex items-center w-full">
                  <Shield className="h-6 w-6 text-primary group-hover/btn:scale-110 transition-transform" />
                  <div className="flex flex-col items-start min-w-0 ml-3">
                    <span>Leagues Hub</span>
                    <span className="text-[10px] normal-case tracking-normal text-muted-foreground">Standings & Invites</span>
                  </div>
                </Link>
              </Button>
              {(isSuperAdmin || activeTeam?.ownerUserId === firebaseUser?.uid) && (
                <Button asChild variant="outline" className="h-20 rounded-2xl bg-background border-border hover:border-primary/40 hover:bg-primary/5 text-foreground font-black uppercase text-[10px] tracking-widest justify-start gap-4 px-6 group/btn">
                  <Link href="/facilities" className="flex items-center w-full">
                    <MapPin className="h-6 w-6 text-primary group-hover/btn:scale-110 transition-transform" />
                    <div className="flex flex-col items-start min-w-0 ml-3">
                      <span>Facilities</span>
                      <span className="text-[10px] normal-case tracking-normal text-muted-foreground">Venue Control</span>
                    </div>
                  </Link>
                </Button>
              )}
              <Button asChild variant="outline" className="h-20 rounded-2xl bg-background border-border hover:border-primary/40 hover:bg-primary/5 text-foreground font-black uppercase text-[10px] tracking-widest justify-start gap-4 px-6 group/btn">
                <Link href="/roster" className="flex items-center w-full">
                  <Users className="h-6 w-6 text-primary group-hover/btn:scale-110 transition-transform" />
                  <div className="flex flex-col items-start min-w-0 ml-3">
                    <span>Squad Roster</span>
                    <span className="text-[10px] normal-case tracking-normal text-muted-foreground">Members & Profiles</span>
                  </div>
                </Link>
              </Button>
              <Button asChild variant="outline" className="h-20 rounded-2xl bg-background border-border hover:border-primary/40 hover:bg-primary/5 text-foreground font-black uppercase text-[10px] tracking-widest justify-start gap-4 px-6 group/btn">
                <Link href="/equipment" className="flex items-center w-full">
                  <Package className="h-6 w-6 text-primary group-hover/btn:scale-110 transition-transform" />
                  <div className="flex flex-col items-start min-w-0 ml-3">
                    <span>Equipment</span>
                    <span className="text-[10px] normal-case tracking-normal text-muted-foreground">Inventory Vault</span>
                  </div>
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

        </TabsContent>}
      </Tabs>
      <OrganizerGuide kind="team" />

      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="rounded-[2.5rem] sm:max-w-lg overflow-hidden p-0 border-none shadow-2xl">
          <div className="bg-primary/5 p-8 border-b space-y-2">
            <DialogHeader>
              <DialogTitle className="text-3xl font-black tracking-tight">Edit Squad Profile</DialogTitle>
              <DialogDescription className="font-bold text-primary uppercase tracking-widest text-[10px]">Official team directory information.</DialogDescription>
            </DialogHeader>
          </div>
          <div className="space-y-5 p-8 max-h-[70vh] overflow-y-auto custom-scrollbar">
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Team Name</Label>
              <Input className="rounded-xl h-12 text-lg font-bold border-2" value={editForm.name} onChange={e => setEditForm(p => ({ ...p, name: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Sport</Label>
              <Input className="rounded-xl h-12 border-2 font-bold" value={editForm.sport} onChange={e => setEditForm(p => ({ ...p, sport: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Squad Bio</Label>
              <Textarea className="rounded-xl min-h-[120px] border-2 font-bold resize-none" placeholder="Brief history or goals..." value={editForm.description} onChange={e => setEditForm(p => ({ ...p, description: e.target.value }))} />
            </div>
            {availableSchools.length > 0 && (
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">School Hub</Label>
                <Select value={editForm.schoolId} onValueChange={(v) => setEditForm(p => ({ ...p, schoolId: v }))}>
                  <SelectTrigger className="h-12 rounded-xl border-2 font-bold">
                    <SelectValue placeholder="Select school hub" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="">None</SelectItem>
                    {availableSchools.map(s => (
                      <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Contact Email</Label>
                <Input className="rounded-xl h-12 border-2 font-bold" value={editForm.contactEmail} onChange={e => setEditForm(p => ({ ...p, contactEmail: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Contact Phone</Label>
                <Input className="rounded-xl h-12 border-2 font-bold" value={editForm.contactPhone} onChange={e => setEditForm(p => ({ ...p, contactPhone: e.target.value }))} />
              </div>
            </div>
          </div>
          <div className="p-8 bg-muted/10 border-t"><Button className="w-full h-14 rounded-2xl text-lg font-black shadow-xl" onClick={handleSaveDetails}>Commit Changes</Button></div>
        </DialogContent>
      </Dialog>

      <Dialog open={isPlanOpen} onOpenChange={open => { if (!savingPlan) setIsPlanOpen(open); }}>
        <DialogContent className="left-1/2 top-1/2 h-auto w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-3xl sm:max-w-md sm:rounded-3xl">
          <DialogHeader className="border-b bg-muted/30 px-6 py-5 pr-16 text-left">
            <DialogTitle className="text-xl font-bold">Change team plan</DialogTitle>
            <DialogDescription>Choose the level of access for {activeTeam.name}.</DialogDescription>
          </DialogHeader>
          <fieldset disabled={savingPlan} className="space-y-2 px-6 py-5">
            <legend className="sr-only">Team plan</legend>
            {[{ id: 'free', name: 'Starter (free)' }, { id: 'team', name: 'Pro' }].map(plan => (
              <label key={plan.id} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 focus-within:ring-2 focus-within:ring-primary ${selectedPlanId === plan.id ? 'border-primary bg-primary/5' : 'border-border'}`}>
                <input type="radio" name="team-plan" value={plan.id} checked={selectedPlanId === plan.id}
                  onChange={() => setSelectedPlanId(plan.id)} className="h-4 w-4 accent-primary" />
                <span className="font-semibold">{plan.name}</span>
                {plan.id === currentTeamTier && <span className="ml-auto text-xs text-muted-foreground">Current</span>}
              </label>
            ))}
          </fieldset>
          <DialogFooter className="gap-2 border-t px-6 py-4">
            <Button variant="outline" disabled={savingPlan} onClick={() => setIsPlanOpen(false)}>Cancel</Button>
            <Button disabled={savingPlan || selectedPlanId === currentTeamTier} onClick={handleUpdatePlan}>
              {savingPlan ? 'Saving…' : 'Save team plan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
