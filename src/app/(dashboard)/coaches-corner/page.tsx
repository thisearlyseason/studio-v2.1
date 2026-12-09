"use client";

import { CoachSafetyOverview } from '@/components/team/coach-safety-overview';
import { isRosterAthlete } from '@/lib/staff-position';
import { useClockFormat } from '@/hooks/use-clock-format';
import { formatActivityTime } from '@/lib/format-activity-time';
import { SignatureConsent } from '@/components/legal/signature-consent';
import dynamic from 'next/dynamic';
import Link from 'next/link';

import { paymentNetCents } from '@/lib/payment-refund-state';
import {prepareIncidentSubmission, settleIncidentSubmission} from '@/lib/incident-submission';
import {exportCurrentIncidents} from '@/lib/incident-client';
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTeam, TeamDocument, Member, PlayerProfile, RecruitingProfile, AthleticMetrics, PlayerStat, PlayerEvaluation, RecruitingContact, PlayerVideo, VideoComment, TeamIncident, TeamEvent } from '@/components/providers/team-provider';
import { EmailExportDialog } from '@/components/team/EmailExportDialog';
const IncidentDetailDialog = dynamic(() => import('./incident-detail-dialog').then(module => module.IncidentDetailDialog));
import { useFirestore, useCollection, useMemoFirebase, useStorage } from '@/firebase';
import {uploadScopedMedia,deleteScopedMedia,mediaReadUrl,mediaPathFromUrl} from '@/lib/media-client';

import { 
  Plus, 
  Trash2, 
  Target, 
  ChevronLeft, 
  ChevronRight, 
  Edit3, 
  Download, 
  Search, 
  Heart,
  DollarSign,
  Play, 
  Share2, 
  Clock, 
  Building, 
  CheckCircle2, 
  Settings, 
  Sparkles, 
  UserPlus, 
  Database,
  ArrowRight,
  ShieldCheck,
  FileText,
  Bookmark,
  Signature,
  Users,
  MessageSquare,
  AlertTriangle,
  PenTool, 
  FileSignature,
  Loader2,
  ShieldAlert,
  Info,
  Shield,
  Trophy,
  Video,
  ExternalLink,
  BarChart2,
  Star,
  ArrowUpRight,
  AlertCircle,
  Activity,
  History,
  ClipboardList,
  X,
  Save,
  Link as LinkIcon,
  Eye,
  Zap,
  Link2,
  Copy,
  Package,
  Upload,
  Lock,
  Unlock,
  Edit2,
  Camera,
  MapPin,
  Mail,
  LayoutGrid,
  Check,
  Calendar as CalendarIcon,
  AlertCircle as AlertHorizontal,
  Banknote,
  CreditCard
} from 'lucide-react';
import { collection, query, orderBy, doc, getDoc, updateDoc, collectionGroup, where, getDocs, setDoc } from '@/firebase/season-firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LocationAutocomplete } from '@/components/ui/LocationAutocomplete';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';


import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogTrigger,
  DialogFooter,
  DialogDescription,
  DialogClose
} from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { format, parseISO } from 'date-fns';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { RASTER_IMAGE_ACCEPT, validateRasterImage } from '@/lib/storage-upload-policy';
import { parsePracticeTimestamp, validatePracticeFilmFile, validatePracticeUrl } from '@/lib/practice-content-policy';
import { Slider } from '@/components/ui/slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

import { DatePicker } from "@/components/ui/date-picker";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { StripeConnectSetup } from '@/components/finance/StripeConnectSetup';
import { isProspectActivated } from '@/lib/prospect-activation';
import { getAuthToken, authHeader } from '@/lib/client-auth';
import { useAuth } from '@/firebase';
import { hasCoachesCornerEntitlement } from '@/lib/coaches-corner-entitlement';
import { AccessRestricted as RouteAccessRestricted } from '@/components/layout/AccessRestricted';

const RecruitingProfileManager = dynamic(() => import('./recruiting-profile-manager'));
const CoachPlanning = dynamic(() => import('@/components/CoachPlanning').then(module => module.CoachPlanning));
const FundraisingManager = dynamic(() => import('@/components/coaches-corner/FundraisingManager').then(module => module.FundraisingManager));
const PaymentItemsManager = dynamic(() => import('@/components/finance/PaymentItemsManager').then(module => module.PaymentItemsManager));

const DEFAULT_PROTOCOLS = [
  { id: 'default_medical', title: 'Medical Clearance', type: 'waiver' },
  { id: 'default_travel', title: 'Travel Consent', type: 'waiver' },
  { id: 'default_parental', title: 'Parental Waiver', type: 'waiver' },
  { id: 'default_photography', title: 'Photography Release', type: 'waiver' },
  { id: 'default_tournament', title: 'Tournament Waiver', type: 'tournament_waiver' },
  { id: 'default_universal_hub', title: 'Universal Hub Release', type: 'waiver' }
];

function AccessRestricted({ type }: { type: 'feature' | 'data' }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center space-y-6 bg-muted/5 border-2 border-dashed rounded-[3rem] opacity-60">
      <div className="bg-primary/10 p-6 rounded-3xl">
        <Lock className="h-10 w-10 text-primary" />
      </div>
      <div className="space-y-2">
        <h3 className="text-xl font-black uppercase tracking-tight">Access Restricted</h3>
        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest max-w-xs mx-auto">
          Upgrade to Squad Pro to unlock advanced institutional {type === 'feature' ? 'capabilities' : 'intelligence'}.
        </p>
      </div>
    </div>
  );
}


const TrackingMatrix = dynamic(() => import('./tracking-matrix'));

function VolunteerOpportunityManager() {
  const clockMode = useClockFormat();
  const { db, activeTeam, members, addVolunteerOpportunity, updateVolunteerOpportunity, deleteVolunteerOpportunity, confirmVolunteerAttendance, createAlert } = useTeam();
  const [isAdding, setIsAdding] = useState(false);
  const [editingOpp, setEditingOpp] = useState<any>(null);
  const [managingOpp, setManagingOpp] = useState<any>(null);
  
  const vRef = useMemoFirebase(() => db && activeTeam?.id ? query(collection(db, 'teams', activeTeam.id, 'volunteers'), orderBy('date', 'desc')) : null, [db, activeTeam?.id]);
  const { data: opportunities, isLoading } = useCollection(vRef);

  const [form, setForm] = useState({
    title: '',
    date: format(new Date(), 'yyyy-MM-dd'),
    endDate: format(new Date(), 'yyyy-MM-dd'),
    startTime: '09:00',
    location: '',
    spots: 2,
    description: ''
  });

  const handleSave = async () => {
    if (editingOpp) {
      await updateVolunteerOpportunity(editingOpp.id, form);
      setEditingOpp(null);
    } else {
      await addVolunteerOpportunity(form);
      setIsAdding(false);
    }
    toast({ title: "Intelligence Updated", description: "Volunteer mission deployed successfully." });
    setForm({ title: '', date: format(new Date(), 'yyyy-MM-dd'), endDate: format(new Date(), 'yyyy-MM-dd'), startTime: '09:00', location: '', spots: 2, description: '' });
  };

  if (isLoading) return <div className="flex justify-center p-20"><Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" /></div>;

  return (
    <div className="space-y-10">
      <div className="flex items-center justify-between px-2">
        <div className="flex items-center gap-4">
          <div className="bg-primary/10 p-4 rounded-3xl text-primary shadow-xl shadow-primary/5">
            <LayoutGrid className="h-8 w-8" />
          </div>
          <div>
            <h2 className="text-3xl font-black uppercase tracking-tight">Volunteer opportunities</h2>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-[0.2em] mt-1">Create volunteer opportunities for the team</p>
          </div>
        </div>
        <Button onClick={() => setIsAdding(true)} className="h-14 px-8 rounded-2xl font-black uppercase text-xs tracking-widest shadow-xl shadow-primary/20 transition-all active:scale-95 group">
          <Plus className="h-4 w-4 mr-2 group-hover:rotate-90 transition-transform" /> Recruit Volunteers
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {opportunities?.map(opp => {
          const signupsMap = opp.signups || {};
          const signups = Object.values(signupsMap);
          const filled = signups.length;
          const isFull = filled >= opp.spots;

          return (
            <Card key={opp.id} className="rounded-[2.5rem] border-none shadow-xl bg-white p-8 space-y-6 group hover:shadow-2xl transition-all relative overflow-hidden">
              {isFull && (
                <div className="absolute top-4 right-4 z-10">
                  <Badge className="bg-green-100 text-green-700 border-none font-black text-[8px] uppercase px-3 h-6 rounded-full shadow-sm">Fully Staffed</Badge>
                </div>
              )}
              
              <div className="space-y-1 relative z-10">
                <p className="text-[10px] font-bold text-primary uppercase tracking-[0.3em] opacity-40">Assignment</p>
                <div className="flex items-start justify-between">
                  <h3 className="text-2xl font-black uppercase tracking-tighter leading-none truncate pr-4">{opp.title}</h3>
                  <Badge variant="outline" className="h-6 font-black text-[9px] uppercase tracking-widest bg-primary/5 border-primary/20">{opp.points} PTS</Badge>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 bg-muted/20 rounded-2xl space-y-1">
                  <p className="text-[7px] font-black uppercase text-muted-foreground">Dates</p>
                  <p className="text-[10px] font-black uppercase truncate">
                    {opp.date}{opp.endDate && opp.endDate !== opp.date ? ` - ${opp.endDate}` : ''}
                  </p>
                </div>
                <div className="p-4 bg-muted/20 rounded-2xl space-y-1">
                  <p className="text-[7px] font-black uppercase text-muted-foreground">Start time</p>
                  <p className="text-[10px] font-black uppercase truncate">{formatActivityTime(opp.startTime, clockMode)}</p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex justify-between items-center px-1">
                  <span className="text-[9px] font-black uppercase tracking-widest opacity-40">Available spots</span>
                  <span className="text-[9px] font-black uppercase tracking-widest">{filled} / {opp.spots} Secured</span>
                </div>
                <div className="h-2.5 w-full bg-muted/30 rounded-full overflow-hidden">
                  <div className={cn("h-full rounded-full transition-all duration-500", isFull ? "bg-green-500" : "bg-primary")} style={{ width: `${Math.min(100, (filled / opp.spots) * 100)}%` }} />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 min-h-[40px] pt-2">
                {signups.map((s: any, i) => (
                  <div key={i} className={cn(
                    "flex items-center gap-2 pr-3 pl-1.5 py-1 rounded-xl border transition-all",
                    s.status === 'verified' ? "bg-green-50 border-green-200" : "bg-muted/50 border-muted-foreground/10"
                  )}>
                    <CheckCircle2 className={cn("h-3 w-3", s.status === 'verified' ? "text-green-600" : "text-muted-foreground/30")} />
                    <span className={cn("text-[9px] font-black uppercase", s.status === 'verified' ? "text-green-700" : "text-muted-foreground")}>{s.userName}</span>
                  </div>
                ))}
                {signups.length === 0 && <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground/30 italic py-2">No volunteers yet</p>}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-4 border-t-2 border-dashed border-muted/20">
                <Button onClick={() => setManagingOpp(opp)} className="h-12 min-w-0 rounded-xl text-[9px] sm:text-[10px] font-black uppercase tracking-widest bg-black text-white hover:bg-black/90 px-2 sm:px-3 whitespace-normal leading-tight">Manage Personnel</Button>
                <div className="grid grid-cols-2 gap-1">
                  <Button variant="outline" size="icon" onClick={() => { setEditingOpp(opp); setForm(opp); }} className="h-12 rounded-xl border-2"><Edit3 className="h-4 w-4" /></Button>
                  <Button variant="outline" size="icon" onClick={() => deleteVolunteerOpportunity(opp.id)} className="h-12 rounded-xl border-2 text-red-600 hover:bg-red-50 hover:border-red-100"><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
            </Card>
          );
        })}

        {(!opportunities || opportunities.length === 0) && (
          <div className="col-span-full py-40 text-center space-y-6 bg-muted/5 border-2 border-dashed rounded-[3.5rem] opacity-30">
            <LayoutGrid className="h-20 w-20 mx-auto" />
            <div>
              <p className="text-xl font-black uppercase tracking-tight">No open opportunities</p>
              <p className="text-xs font-bold uppercase tracking-widest mt-1">Create an opportunity for team volunteers.</p>
            </div>
          </div>
        )}
      </div>

      {/* Deployment & Refinement Modal */}
      <Dialog open={isAdding || !!editingOpp} onOpenChange={(o) => { if(!o) { setIsAdding(false); setEditingOpp(null); } }}>
        <DialogContent className="rounded-[3rem] sm:max-w-xl p-0 overflow-hidden border-none shadow-2xl bg-white text-foreground">

          <div className="p-10 space-y-8 overflow-y-auto max-h-[90vh] custom-scrollbar">
            <DialogHeader>
              <div className="flex items-center gap-4 mb-2">
                <div className="bg-primary/10 p-4 rounded-2xl text-primary shadow-lg shadow-primary/5"><LayoutGrid className="h-7 w-7" /></div>
                <div>
                  <DialogTitle className="text-3xl font-black uppercase tracking-tight">{editingOpp ? 'Refine Mission' : 'Deploy Mission'}</DialogTitle>
                  <DialogDescription className="font-bold text-primary uppercase text-[10px] tracking-widest">Describe what volunteers will do</DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Assignment Title</Label>
                  <Input placeholder="e.g. Scorekeeping" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} className="h-14 rounded-2xl border-2 font-black text-base focus:ring-primary shadow-sm" />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Start Date</Label>
                  <DatePicker 
                    date={form.date} 
                    setDate={d => setForm({ ...form, date: d })} 
                    placeholder="Select Start Date"
                    className="h-14 rounded-2xl border-2 px-6 italic font-black uppercase tracking-widest bg-white"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">End Date</Label>
                  <DatePicker 
                    date={form.endDate} 
                    setDate={d => setForm({ ...form, endDate: d })} 
                    placeholder="Select End Date"
                    className="h-14 rounded-2xl border-2 px-6 italic font-black uppercase tracking-widest bg-white"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Capacity (Spots)</Label>
                  <Input type="number" value={form.spots} onChange={e => setForm({ ...form, spots: parseInt(e.target.value) })} className="h-14 rounded-2xl border-2 font-black text-base shadow-sm" />
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Operational Description</Label>
                <Textarea placeholder="Detail the duties and expectations..." value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} className="min-h-[120px] rounded-3xl border-2 font-medium p-6 resize-none shadow-sm" />
              </div>
            </div>

            <DialogFooter>
              <Button className="w-full h-16 rounded-4xl text-lg font-black shadow-xl shadow-primary/20 active:scale-[0.98] transition-all" onClick={handleSave}>
                <Save className="h-5 w-5 mr-3" /> Commit Mission Deployment
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* Personnel Management Modal */}
      <Dialog open={!!managingOpp} onOpenChange={(o) => { if(!o) setManagingOpp(null); }}>
        <DialogContent className="rounded-[4rem] sm:max-w-2xl p-0 overflow-hidden border-none shadow-3xl bg-[#fafafa]">
          <DialogTitle className="sr-only">Mobilization Management — {managingOpp?.title}</DialogTitle>
          <div className="p-12 space-y-10">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-[10px] font-black text-primary uppercase tracking-[0.3em]">Volunteer management</p>
                <h2 className="text-3xl font-black uppercase tracking-tighter leading-none">{managingOpp?.title}</h2>
              </div>
              <Badge className="bg-primary/10 text-primary border-none font-black text-[10px] px-4 h-8 rounded-xl">Volunteer Service</Badge>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between px-2">
                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Personnel Registry</h4>
                <Select onValueChange={async (uid) => {
                  const m = members.find(mem => mem.userId === uid);
                  if (m && managingOpp) {
                    const newSignups = {
                      ...(managingOpp.signups || {}),
                      [uid]: { userId: uid, userName: m.name, status: 'pending', createdAt: new Date().toISOString() }
                    };
                    await updateVolunteerOpportunity(managingOpp.id, { signups: newSignups });
                    await createAlert(
                      "New Mission Assigned",
                      `You have been assigned to the volunteer mission: ${managingOpp.title}. Check the Volunteer Board for details.`,
                      uid as any
                    );
                    setManagingOpp({ ...managingOpp, signups: newSignups });
                    toast({ title: "Personnel Deployed", description: `${m.name} has been assigned to this mission.` });
                  }
                }}>
                  <SelectTrigger className="w-[200px] h-10 rounded-xl border-2 font-black text-[10px] uppercase tracking-widest bg-white">
                    <SelectValue placeholder="Assign Member" />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl border-2">
                    {members.filter(m => !managingOpp?.signups?.[m.userId]).map(m => (
                      <SelectItem key={m.id} value={m.userId} className="font-black text-[10px] uppercase">{m.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-3">
                {Object.entries(managingOpp?.signups || {}).map(([signupKey, rawSignup]) => {
                  const s = rawSignup as any;
                  return (
                  <div key={signupKey} className="bg-white rounded-3xl p-5 border-2 border-black/5 flex items-center justify-between shadow-sm group hover:border-primary/20 transition-all">
                    <div className="flex items-center gap-4">
                      <div className={cn("h-10 w-10 rounded-2xl flex items-center justify-center shadow-inner", s.isConfirmed ? "bg-green-500 text-white" : "bg-muted text-muted-foreground/40")}>
                        {s.isConfirmed ? <Check className="h-5 w-5" strokeWidth={3} /> : <Users className="h-5 w-5" />}
                      </div>
                      <div>
                        <p className="font-black text-xs uppercase tracking-tight">{s.userName}</p>
                        <p className={cn("text-[8px] font-black uppercase tracking-widest mt-0.5", s.isConfirmed ? "text-green-600" : "text-amber-500")}>
                          {s.isConfirmed ? 'Attendance Confirmed' : 'Awaiting Attendance'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {!s.isConfirmed ? (
                        <Button onClick={async () => {
                          try {
                            await confirmVolunteerAttendance(managingOpp.id, s.userId, true);
                            const updated = { ...managingOpp.signups, [signupKey]: { ...s, isConfirmed: true } };
                            setManagingOpp({ ...managingOpp, signups: updated });
                            toast({ title: "Attendance Confirmed", description: `${s.userName}'s volunteer service is recorded.` });
                          } catch (error: any) {
                            toast({ title: "Verification Failed", description: error.message, variant: "destructive" });
                          }
                        }} className="h-10 px-4 rounded-xl font-black text-[10px] uppercase tracking-widest bg-green-600 hover:bg-green-700 shadow-lg shadow-green-600/20">
                          Confirm Attendance
                        </Button>
                      ) : (
                         <div className="h-10 flex items-center px-4 rounded-xl border-2 border-green-100 text-green-600 font-black text-[10px] uppercase tracking-widest bg-green-50/50">Completed</div>
                      )}
                      <Button variant="ghost" size="icon" onClick={async () => {
                        const { [signupKey]: _, ...rest } = managingOpp.signups;
                        await updateVolunteerOpportunity(managingOpp.id, { signups: rest });
                        setManagingOpp({ ...managingOpp, signups: rest });
                        toast({ title: "Personnel Relieved", description: "Member removed from mission registry." });
                      }} className="h-10 w-10 rounded-xl text-red-600 hover:bg-red-50"><X className="h-4 w-4" /></Button>
                    </div>
                  </div>
                  );
                })}
                {Object.values(managingOpp?.signups || {}).length === 0 && (
                  <div className="py-12 bg-white rounded-[2.5rem] border-2 border-dashed border-black/5 text-center flex flex-col items-center justify-center space-y-4">
                    <div className="bg-muted p-4 rounded-2xl opacity-20"><Users className="h-8 w-8" /></div>
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground/50">Registry Empty. Assign personnel above.</p>
                  </div>
                )}
              </div>
            </div>
            
            <Button onClick={() => setManagingOpp(null)} variant="outline" className="w-full h-14 rounded-2xl font-black uppercase text-xs tracking-widest border-2">Close coach view</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}


function SafetyHub() {
  const { activeTeam, isStaff, addIncident, db, firebaseUser } = useTeam();
  const [incidentEventId, setIncidentEventId] = useState('');
  const [incidentRequestId, setIncidentRequestId] = useState(() => crypto.randomUUID());
  const [attachment, setAttachment] = useState<File | undefined>();
  const [saveError, setSaveError] = useState('');
  const [incidentFilter, setIncidentFilter] = useState('');
  const incidentEventsQuery = useMemoFirebase(() => activeTeam?.id && db && isStaff ? collection(db,'teams',activeTeam.id,'events') : null,[activeTeam?.id,db,isStaff]);
  const {data: incidentEvents} = useCollection<TeamEvent>(incidentEventsQuery);
  const [isLogOpen, setIsLogOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [viewingIncident, setViewingIncident] = useState<TeamIncident | null>(null);
  
  const [form, setForm] = useState({
    title: '',
    date: format(new Date(), 'yyyy-MM-dd'),
    time: format(new Date(), 'HH:mm'),
    location: '',
    description: '',
    emergencyServicesCalled: false,
    severity: 'minor',
    witnesses: '',
    witnessesList: [
      { name: '', phone: '', email: '' },
      { name: '', phone: '', email: '' },
      { name: '', phone: '', email: '' },
    ],
    involvedPeople: '',
    involvedPersonnel: [
      { name: '', phone: '', email: '' },
      { name: '', phone: '', email: '' },
      { name: '', phone: '', email: '' },
    ],
    treatmentProvided: '',
    followUpRequired: false,
    actionsTaken: '',
    reportedTo: '',
    equipmentInvolved: '',
    weatherConditions: 'Clear/Indoor'
  });


  const incidentsQuery = useMemoFirebase(() => (activeTeam && db && isStaff) ? query(collection(db, 'teams', activeTeam.id, 'incidents'), orderBy('date', 'desc')) : null, [activeTeam?.id, db, isStaff]);
  const { data: incidents, isLoading } = useCollection<TeamIncident>(incidentsQuery);
  const filteredIncidents = (incidents || []).filter(incident => `${incident.title} ${incident.date} ${incident.location}`.toLowerCase().includes(incidentFilter.toLowerCase()));

  const handleLogIncident = async () => {
    if (isProcessing) return;
    setSaveError('');
    await settleIncidentSubmission(() => addIncident(prepareIncidentSubmission(form,{requestId:incidentRequestId,eventId:incidentEventId,eventKind:'team'}),attachment), {
      busy:setIsProcessing,error:setSaveError,success:() => {
    setIsLogOpen(false);
    setForm({
      title: '',
      date: format(new Date(), 'yyyy-MM-dd'),
      time: format(new Date(), 'HH:mm'),
      location: '',
      description: '',
      emergencyServicesCalled: false,
      severity: 'minor',
      witnesses: '',
      witnessesList: [
        { name: '', phone: '', email: '' },
        { name: '', phone: '', email: '' },
        { name: '', phone: '', email: '' },
      ],
      involvedPeople: '',
      involvedPersonnel: [
        { name: '', phone: '', email: '' },
        { name: '', phone: '', email: '' },
        { name: '', phone: '', email: '' },
      ],
      treatmentProvided: '',
      followUpRequired: false,
      actionsTaken: '',
      reportedTo: '',
      equipmentInvolved: '',
      weatherConditions: 'Clear/Indoor'
    });
    toast({ title: "Incident Logged", description: "Strategic safety report archived." });

        setIncidentRequestId(crypto.randomUUID());setAttachment(undefined);
      },
    });
  };


  const exportLedger = async (format: 'pdf' | 'csv' = 'pdf') => {
    if (!activeTeam || !firebaseUser || !filteredIncidents.length) return;
    try { await exportCurrentIncidents(activeTeam.id, await firebaseUser.getIdToken(), format, filteredIncidents.map(incident=>incident.id)); }
    catch (error) { setSaveError(error instanceof Error ? error.message : 'Export failed.'); }
  };

  if (isLoading) return <div className="py-20 text-center animate-pulse"><Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" /></div>;

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="rounded-[2.5rem] border-none shadow-md bg-black text-white p-8 relative overflow-hidden group">
          <History className="absolute -right-4 -bottom-4 h-24 w-24 opacity-10 -rotate-12 group-hover:scale-110 transition-transform duration-700" />
          <div className="relative z-10 space-y-2">
            <p className="text-[10px] font-black uppercase opacity-60">Total Reports</p>
            <p className="text-5xl font-black">{incidents?.length || 0}</p>
          </div>
        </Card>
        <Card className="rounded-[2.5rem] border-none shadow-md bg-primary text-white p-8 relative overflow-hidden group">
          <ShieldAlert className="absolute -right-4 -bottom-4 h-24 w-24 opacity-10 -rotate-12 group-hover:scale-110 transition-transform duration-700" />
          <div className="relative z-10 space-y-2">
            <p className="text-[10px] font-black uppercase opacity-60">Emergency Calls</p>
            <p className="text-5xl font-black">{incidents?.filter(i => i.emergencyServicesCalled).length || 0}</p>
          </div>
        </Card>
        <Card className="rounded-[2.5rem] border-none shadow-md bg-white p-8 space-y-4 ring-1 ring-black/5">
          <div className="flex items-center gap-3"><Activity className="h-5 w-5 text-primary" /><p className="text-[10px] font-black uppercase text-foreground">Risk Pulse</p></div>
          <p className="text-sm font-bold uppercase text-muted-foreground">Monitoring active squads for operational safety compliance.</p>
        </Card>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-2">
        <div className="flex items-center gap-3">
          <ClipboardList className="h-5 w-5 text-primary" />
          <h3 className="text-xl font-black uppercase tracking-tight text-foreground">Incident Ledger</h3>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <Button variant="outline" className="flex-1 sm:flex-none rounded-xl h-11 border-2 font-black uppercase text-[10px] text-foreground" onClick={() => void exportLedger()} disabled={!filteredIncidents.length}>
            <Download className="h-4 w-4 mr-2" /> Export Ledger
          </Button>
          <Button variant="outline" onClick={() => void exportLedger('csv')} disabled={!filteredIncidents.length}>Export CSV</Button>
          <Button className="flex-1 sm:flex-none rounded-xl h-11 px-6 font-black uppercase text-[10px] shadow-lg shadow-primary/20" onClick={() => { setIsLogOpen(true); setForm({
            title: '', date: format(new Date(), 'yyyy-MM-dd'), time: format(new Date(), 'HH:mm'), location: '', description: '', emergencyServicesCalled: false, severity: 'minor', witnesses: '', witnessesList: [{ name: '', phone: '', email: '' }, { name: '', phone: '', email: '' }, { name: '', phone: '', email: '' }], involvedPeople: '', involvedPersonnel: [{ name: '', phone: '', email: '' }, { name: '', phone: '', email: '' }, { name: '', phone: '', email: '' }], treatmentProvided: '', followUpRequired: false, actionsTaken: '', reportedTo: '', equipmentInvolved: '', weatherConditions: 'Clear/Indoor'
          }); }}>
            <Plus className="h-4 w-4 mr-2" /> Log Incident
          </Button>
        </div>
      </div>

      <Input aria-label="Filter incidents" placeholder="Filter incidents by title, date or location" value={incidentFilter} onChange={event=>setIncidentFilter(event.target.value)} />
      {saveError && <p role="alert" className="text-destructive">{saveError}</p>}
      <Card className="rounded-[3rem] border-none shadow-xl overflow-hidden bg-white ring-1 ring-black/5">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-muted/30 text-[9px] font-black uppercase tracking-widest text-muted-foreground border-b">
              <tr>
                <th className="px-8 py-5">Incident</th>
                <th className="px-4 py-5">Location</th>
                <th className="px-4 py-5 text-center">Emergency</th>
                <th className="px-8 py-5 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredIncidents.map((inc) => (
                <tr 
                  key={inc.id} 
                  className="hover:bg-primary/5 transition-colors group cursor-pointer"
                  onClick={() => setViewingIncident(inc)}
                >
                  <td className="px-8 py-6">
                    <p className="font-black text-sm uppercase tracking-tight text-foreground">{inc.title}</p>
                    <p className="text-[9px] font-bold text-muted-foreground uppercase mt-0.5 line-clamp-1 italic">"{inc.description}"</p>
                  </td>
                  <td className="px-4 py-6 font-bold text-xs uppercase text-muted-foreground">{inc.location || 'TBD'}</td>
                  <td className="px-4 py-6 text-center">
                    <Badge className={cn(
                      "border-none font-black text-[8px] uppercase px-2 h-5",
                      inc.emergencyServicesCalled ? "bg-red-100 text-red-700" : "bg-muted text-muted-foreground"
                    )}>
                      {inc.emergencyServicesCalled ? 'CRITICAL' : 'ROUTINE'}
                    </Badge>
                  </td>
                        <td className="px-8 py-6 text-right font-black text-xs uppercase text-foreground">
                          {(() => { try { return format(parseISO(inc.date), 'MMMM d, yyyy'); } catch { return inc.date; } })()}
                        </td>
                </tr>
              ))}
              {(!incidents || incidents.length === 0) && (
                <tr>
                  <td colSpan={4} className="py-20 text-center opacity-30 italic text-xs uppercase font-black text-foreground">No safety incidents archived.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={isLogOpen} onOpenChange={setIsLogOpen}>
        <DialogContent className="rounded-[3.5rem] sm:max-w-2xl p-0 border-none shadow-2xl overflow-hidden bg-white text-foreground">
          <DialogTitle className="sr-only">How to report an incident</DialogTitle>
          {saveError && <p role="alert" className="text-destructive">{saveError}</p>}

          <div className="p-8 lg:p-12 space-y-10 overflow-y-auto max-h-[90vh] custom-scrollbar">
            <DialogHeader>
              <div className="flex items-center gap-4 mb-2">
                <div className="bg-red-100 p-3 rounded-2xl text-red-600 shadow-sm"><ShieldAlert className="h-6 w-6" /></div>
                <div>
                  <DialogTitle className="text-3xl font-black uppercase tracking-tight">Log Incident</DialogTitle>
                  <DialogDescription className="font-bold text-primary uppercase text-[10px] tracking-widest">Official Institutional Reporting Pipeline</DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="incident-event">Incident event</Label><select id="incident-event" aria-label="Incident event" className="w-full min-w-0 rounded-xl border p-3" value={incidentEventId} onChange={event=>setIncidentEventId(event.target.value)}><option value="">Select team event</option>{(incidentEvents || []).map(event=><option key={event.id} value={event.id}>{event.title}</option>)}</select>
                <Label htmlFor="incident-attachment">Supporting file (optional, PDF or raster image, 10 MiB)</Label><Input id="incident-attachment" aria-label="Supporting incident file" type="file" accept="application/pdf,image/png,image/jpeg,image/gif,image/webp" onChange={event=>setAttachment(event.target.files?.[0])} />
                <Label className="text-[10px] font-black uppercase ml-1">Incident Headline</Label>
                <Input placeholder="e.g. Field Collision, Heat Exhaustion..." value={form.title ?? ''} onChange={e => setForm({...form, title: e.target.value})} className="h-14 rounded-2xl border-2 font-bold" />
              </div>
              
              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase ml-1">Date</Label>
                  <DatePicker 
                    date={form.date ?? ''} 
                    setDate={d => setForm({ ...form, date: d })} 
                    placeholder="Select Date"
                    className="h-12 rounded-xl border-2 px-4 font-bold bg-white"
                  />
                </div>
                <div className="space-y-2"><Label className="text-[10px] font-black uppercase ml-1">Time</Label><Input type="time" value={form.time ?? ''} onChange={e => setForm({...form, time: e.target.value})} className="h-12 border-2 rounded-xl font-bold" /></div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-2"><Label className="text-[10px] font-black uppercase ml-1">Location</Label><LocationAutocomplete
                value={form.location ?? ''}
                onChange={(val) => setForm({...form, location: val})}
                placeholder="Search venue or enter address…"
                inputClassName="h-12 border-2 rounded-xl font-bold"
              /></div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase ml-1">Severity</Label>
                  <Select value={form.severity} onValueChange={(v: any) => setForm({...form, severity: v})}>
                    <SelectTrigger className="h-12 border-2 rounded-xl font-bold"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="minor" className="font-bold">Minor (Bruises, Scrapes)</SelectItem>
                      <SelectItem value="moderate" className="font-bold">Moderate (Assessment Required)</SelectItem>
                      <SelectItem value="severe" className="font-bold">Severe (Possible ER)</SelectItem>
                      <SelectItem value="critical" className="font-bold">Critical (Immediate Response)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1 flex items-center justify-between p-6 bg-red-50 rounded-2xl border-2 border-dashed border-red-200">
                  <p className="text-[10px] font-black uppercase text-red-700">Emergency Call</p>
                  <Switch checked={form.emergencyServicesCalled} onCheckedChange={v => setForm({...form, emergencyServicesCalled: v})} />
                </div>
                <div className="flex-1 flex items-center justify-between p-6 bg-amber-50 rounded-2xl border-2 border-dashed border-amber-200">
                  <p className="text-[10px] font-black uppercase text-amber-700">Follow-Up Needed</p>
                  <Switch checked={form.followUpRequired} onCheckedChange={v => setForm({...form, followUpRequired: v})} />
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase ml-1">Factual Narrative</Label>
                <Textarea placeholder="What occurred? Be descriptive and objective..." value={form.description ?? ''} onChange={e => setForm({...form, description: e.target.value})} className="min-h-[100px] rounded-2xl border-2 font-medium" />
              </div>

              <div className="space-y-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-2"><div className="bg-primary/10 p-1.5 rounded-lg text-primary"><Users className="h-4 w-4" /></div><Label className="text-[10px] font-black uppercase tracking-widest text-foreground">Personnel Involved</Label></div>
                  <div className="grid grid-cols-1 gap-2">
                    {form.involvedPersonnel.map((p, i) => (
                      <div key={i} className="grid grid-cols-3 gap-2">
                        <Input placeholder="Name..." value={p.name} onChange={e => {
                          const newList = [...form.involvedPersonnel];
                          newList[i].name = e.target.value;
                          setForm({...form, involvedPersonnel: newList});
                        }} className="h-10 border-2 rounded-xl text-[10px] font-bold" />
                        <Input placeholder="Phone..." value={p.phone} onChange={e => {
                          const newList = [...form.involvedPersonnel];
                          newList[i].phone = e.target.value;
                          setForm({...form, involvedPersonnel: newList});
                        }} className="h-10 border-2 rounded-xl text-[10px] font-bold" />
                        <Input placeholder="Email..." value={p.email} onChange={e => {
                          const newList = [...form.involvedPersonnel];
                          newList[i].email = e.target.value;
                          setForm({...form, involvedPersonnel: newList});
                        }} className="h-10 border-2 rounded-xl text-[10px] font-bold" />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center gap-2"><div className="bg-primary/10 p-1.5 rounded-lg text-primary"><Eye className="h-4 w-4" /></div><Label className="text-[10px] font-black uppercase tracking-widest text-foreground">Witnesses</Label></div>
                  <div className="grid grid-cols-1 gap-2">
                    {form.witnessesList.map((p, i) => (
                      <div key={i} className="grid grid-cols-3 gap-2">
                        <Input placeholder="Name..." value={p.name} onChange={e => {
                          const newList = [...form.witnessesList];
                          newList[i].name = e.target.value;
                          setForm({...form, witnessesList: newList});
                        }} className="h-10 border-2 rounded-xl text-[10px] font-bold" />
                        <Input placeholder="Phone..." value={p.phone} onChange={e => {
                          const newList = [...form.witnessesList];
                          newList[i].phone = e.target.value;
                          setForm({...form, witnessesList: newList});
                        }} className="h-10 border-2 rounded-xl text-[10px] font-bold" />
                        <Input placeholder="Email..." value={p.email} onChange={e => {
                          const newList = [...form.witnessesList];
                          newList[i].email = e.target.value;
                          setForm({...form, witnessesList: newList});
                        }} className="h-10 border-2 rounded-xl text-[10px] font-bold" />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase ml-1">Reported To</Label>
                  <Input placeholder="Director X, Coach Y..." value={form.reportedTo ?? ''} onChange={e => setForm({...form, reportedTo: e.target.value})} className="h-12 border-2 rounded-xl font-bold text-[10px]" />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase ml-1">Equipment</Label>
                  <Input placeholder="Cleats, Goal, Ball..." value={form.equipmentInvolved ?? ''} onChange={e => setForm({...form, equipmentInvolved: e.target.value})} className="h-12 border-2 rounded-xl font-bold text-[10px]" />
                </div>
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase ml-1">Environment</Label>
                  <Input placeholder="Rain, Turf, Grass..." value={form.weatherConditions ?? ''} onChange={e => setForm({...form, weatherConditions: e.target.value})} className="h-12 border-2 rounded-xl font-bold text-[10px]" />
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase ml-1">Immediate Treatment Narrative</Label>
                <Textarea placeholder="First aid applied, ice, trainers consulted..." value={form.treatmentProvided ?? ''} onChange={e => setForm({...form, treatmentProvided: e.target.value})} className="min-h-[80px] rounded-2xl border-2 font-medium" />
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase ml-1">Institutional Actions Taken</Label>
                <Textarea placeholder="Coach notifications, return-to-play status..." value={form.actionsTaken ?? ''} onChange={e => setForm({...form, actionsTaken: e.target.value})} className="min-h-[80px] rounded-2xl border-2 font-medium" />
              </div>

            </div>

            <DialogFooter>
              <Button className="w-full h-16 rounded-4xl text-lg font-black bg-black text-white hover:bg-red-600 transition-all shadow-xl border-none" onClick={handleLogIncident} disabled={isProcessing || !form.title}>
                {isProcessing ? <Loader2 className="h-6 w-6 animate-spin mr-2" /> : "Commit Report to Ledger"}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {viewingIncident && <IncidentDetailDialog incident={viewingIncident} isOpen={!!viewingIncident} onOpenChange={(o) => !o && setViewingIncident(null)} />}
    </div>
  );
}


function SignatureAuditDialog({ proto }: { proto: any }) {
  const { db, activeTeam, members } = useTeam();
  // Query the flat protocol_signatures collection (no composite index needed)
  const q = useMemoFirebase(() => (db && activeTeam?.id && proto?.id) ? 
    query(
      collection(db, 'teams', activeTeam.id, 'protocol_signatures'),
      where('docId', '==', proto.id)
    ) : null, [db, activeTeam?.id, proto?.id]);
  const { data: signatures } = useCollection<any>(q);
  
  const signedMemberIds = signatures ? signatures.map((s: any) => s.memberId) : [];
  const assignedMembers = members.filter(m => 
    m.status !== 'removed' && (
      !proto?.assignedTo || 
      proto?.assignedTo?.includes('all') || 
      proto?.assignedTo?.includes(m.id)
    )
  );
  
  const signedUsers = assignedMembers.filter(m => signedMemberIds.includes(m.id));
  const unsignedUsers = assignedMembers.filter(m => !signedMemberIds.includes(m.id));

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="w-full mt-4 h-9 text-[10px] uppercase font-black tracking-widest hover:bg-black hover:text-white transition-all">Audit Signatures</Button>
      </DialogTrigger>
      <DialogContent className="rounded-3xl border-none shadow-2xl p-0 overflow-hidden bg-white max-w-lg">

        <div className="p-8 space-y-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-black uppercase tracking-tight">{proto.title} Audit</DialogTitle>
            <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-primary">Compliance Status ({signedUsers.length} / {assignedMembers.length})</DialogDescription>
          </DialogHeader>
          <Tabs defaultValue="signed" className="w-full">
            <TabsList className="w-full">
              <TabsTrigger value="signed" className="flex-1 text-xs font-black uppercase">Signed ({signedUsers.length})</TabsTrigger>
              <TabsTrigger value="unsigned" className="flex-1 text-xs font-black uppercase">Pending ({unsignedUsers.length})</TabsTrigger>
            </TabsList>
            <TabsContent value="signed" className="space-y-2 mt-4 max-h-60 overflow-y-auto">
              {signedUsers.map(u => <div key={u.id} className="p-3 bg-green-50 text-green-700 text-xs font-bold rounded-lg border border-green-100 flex justify-between"><span className="uppercase">{u.name}</span> <CheckCircle2 className="h-4 w-4" /></div>)}
              {signedUsers.length === 0 && <div className="text-center p-4 text-xs font-bold text-muted-foreground uppercase opacity-50">No Signatures</div>}
            </TabsContent>
            <TabsContent value="unsigned" className="space-y-2 mt-4 max-h-60 overflow-y-auto text-foreground">
              {unsignedUsers.map(u => <div key={u.id} className="p-3 bg-red-50 text-red-700 text-xs font-bold rounded-lg border border-red-100 flex justify-between"><span className="uppercase">{u.name}</span> <AlertCircle className="h-4 w-4" /></div>)}
              {unsignedUsers.length === 0 && <div className="text-center p-4 text-xs font-bold text-muted-foreground uppercase opacity-50">100% Compliant</div>}
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Staff Evaluation Panel ────────────────────────────────────────────────────
// Rendered inside coaches corner (talent center) only. Scouts see read-only averages.
function CoachesCornerContent() {
  const searchParams = useSearchParams();
  const { activeTeam, isStaff, isPro, isStarter, isSuperAdmin, createTeamDocument, updateTeamDocument, deleteTeamDocument, db, members, createAlert, isSchoolMode, user, teams, getLeagueMembers, updateMember, signGlobalWaiverAsCoach } = useTeam();
  const auth = useAuth();
  const canAccessCoachesCorner = hasCoachesCornerEntitlement(activeTeam, isSuperAdmin);

  const handleUpdateMemberField = async (memberId: string, field: string, value: any) => {
    await updateMember(memberId, { [field]: value });
  };
  
  const isPartOfLeague = useMemo(() => {
    return activeTeam?.leagueIds && Object.keys(activeTeam.leagueIds).length > 0;
  }, [activeTeam]);

  // School-wide staff logic: prioritize schoolId filtering if available, fallback to ownerUserId
  const currentSchoolId = activeTeam?.schoolId || (activeTeam?.type === 'school' ? activeTeam?.id : null);
  
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') === 'safety' ? 'safety' : 'recruiting');
  const institutionalMembersQuery = useMemoFirebase(() => {
    if (activeTab !== 'coaches' || !db || !isSchoolMode || !canAccessCoachesCorner) return null;
    
    if (currentSchoolId) {
      return query(collectionGroup(db, 'members'), where('schoolId', '==', currentSchoolId));
    }
    
    // Fallback for older school accounts or club hubs using ownerUserId
    if (user?.id) {
      return query(collectionGroup(db, 'members'), where('ownerUserId', '==', user.id));
    }
    
    return null;
  }, [activeTab, db, user?.id, isSchoolMode, canAccessCoachesCorner, currentSchoolId, activeTeam?.id]);

  const { data: institutionalMembers } = useCollection<Member>(institutionalMembersQuery);
  
  const allCoaches = useMemo(() => {
    if (!isSchoolMode) return [];
    
    // If we have institutional members (school owner), prioritize the global pool.
    // Fallback to local squad members if institutional data isn't available.
    const pool = (institutionalMembers && institutionalMembers.length > 0) ? institutionalMembers : members;
    const coachPositions = ['Coach', 'Assistant Coach', 'Manager', 'Squad Leader', 'Head Coach', 'Athletic Director', 'Staff'];
    
    return pool.filter(m => coachPositions.includes(m.position));
  }, [isSchoolMode, institutionalMembers, members]);

  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [isRepairingPlayerLinks, setIsRepairingPlayerLinks] = useState(false);
  const [editingWaiver, setEditingWaiver] = useState<TeamDocument | null>(null);

  const docsQuery = useMemoFirebase(() => (activeTeam && db && canAccessCoachesCorner) ? query(collection(db, 'teams', activeTeam.id, 'documents'), orderBy('createdAt', 'desc')) : null, [activeTeam?.id, db, canAccessCoachesCorner]);
  const { data: allDocuments } = useCollection<TeamDocument>(docsQuery);

  // ── Global waivers (hub-deployed) requiring COACH signature ──────────────────
  // These are docs pushed by the hub admin with isClubMaster: true.
  // The coach must sign them separately from members — coaches are not athletes.
  const globalWaivers = useMemo(
    () => allDocuments?.filter(d => d.isClubMaster === true && d.isActive !== false && d.waiverAudience === 'team') ?? [],
    [allDocuments]
  );

  // Query existing coach signatures for this team
  const coachSigsRef = useMemoFirebase(
    () => (db && activeTeam?.id && user?.id && canAccessCoachesCorner)
      ? query(collection(db, 'teams', activeTeam.id, 'coachWaiverSignatures'))
      : null,
    [db, activeTeam?.id, user?.id, canAccessCoachesCorner]
  );
  const { data: coachSigDocs } = useCollection<{ waiverDocId: string; version?: number; signedBy: string; signedAt: string }>(coachSigsRef);

  // Which global waivers has THIS coach already signed?
  const signedGlobalWaiverIds = useMemo(
    () => new Set((coachSigDocs ?? []).filter(s => s.signedBy === user?.id).map(s => `${s.waiverDocId}@${s.version || 1}`)),
    [coachSigDocs, user?.id]
  );

  const unsignedGlobalWaivers = useMemo(
    () => globalWaivers.filter(w => !signedGlobalWaiverIds.has(`${w.id}@${w.version || 1}`)),
    [globalWaivers, signedGlobalWaiverIds]
  );

  // Modal state for signing a specific waiver
  const [consent, setConsent] = useState(false);
  const [signingWaiver, setSigningWaiver] = useState<TeamDocument | null>(null);
  const [isSigning, setIsSigning] = useState(false);

  const handleSignGlobalWaiver = async (waiver: TeamDocument) => {
    setIsSigning(true);
    const signed = await signGlobalWaiverAsCoach(waiver);
    setIsSigning(false);
    if (signed) setSigningWaiver(null);
  };

  const teamProtocols = useMemo(() => allDocuments?.filter(d => DEFAULT_PROTOCOLS.some(p => p.id === d.id)) || [], [allDocuments]);
  const defaultDocIds = useMemo(() => DEFAULT_PROTOCOLS.map(p => p.id), []);
  // Custom protocols: non-default, non-hub waivers created by THIS coach
  const customProtocols = useMemo(() => allDocuments?.filter(d => !defaultDocIds.includes(d.id) && d.type === 'waiver' && !d.isClubMaster) || [], [allDocuments, defaultDocIds]);

  const selectedMember = useMemo(() => members.find(m => m.id === selectedMemberId && isRosterAthlete(m)), [members, selectedMemberId]);
  const missingPlayerLinks = useMemo(
    () => members.filter(member => member.status !== 'removed' && isRosterAthlete(member) && !member.playerId),
    [members]
  );

  const repairMissingPlayerLinks = async () => {
    if (!activeTeam?.id || !auth || missingPlayerLinks.length === 0) return;
    setIsRepairingPlayerLinks(true);
    try {
      const token = await getAuthToken(auth);
      const response = await fetch('/api/teams/repair-player-links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader(token) },
        body: JSON.stringify({ teamId: activeTeam.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to repair player profiles.');
      toast({ title: 'Athlete identities repaired', description: `${result.repaired} roster profile${result.repaired === 1 ? '' : 's'} linked.` });
      window.location.reload();
    } catch (error: any) {
      toast({ title: 'Bulk profile repair failed', description: error.message || 'Please try again.', variant: 'destructive' });
    } finally {
      setIsRepairingPlayerLinks(false);
    }
  };

  useEffect(() => {
    const athleteId = searchParams.get('athlete');
    if (!athleteId || !members.some(member => member.id === athleteId && isRosterAthlete(member))) return;
    setActiveTab('recruiting');
    setSelectedMemberId(athleteId);
  }, [members, searchParams]);

  const vRef = useMemoFirebase(() => activeTab === 'tracking' && db && activeTeam?.id && canAccessCoachesCorner ? query(collection(db, 'teams', activeTeam.id, 'volunteers'), orderBy('date', 'desc')) : null, [activeTab, db, activeTeam?.id, canAccessCoachesCorner]);
  const { data: volunteerOpps } = useCollection(vRef);

  const eRef = useMemoFirebase(() => activeTab === 'tracking' && db && activeTeam?.id && canAccessCoachesCorner ? query(collection(db, 'teams', activeTeam.id, 'events'), orderBy('date', 'desc')) : null, [activeTab, db, activeTeam?.id, canAccessCoachesCorner]);
  const { data: events } = useCollection<TeamEvent>(eRef);

  const handleSaveProtocolUpdate = async () => {
    if (!editingWaiver || !activeTeam) return;
    
    // Check if it's a new custom waiver (no id prefix of 'default_')
    const isNew = !editingWaiver.id;
    
    if (isNew) {
      await createTeamDocument({
        title: editingWaiver.title ?? 'Custom Protocol',
        content: editingWaiver.content ?? '',
        type: 'waiver',
        isActive: true,
        assignedTo: editingWaiver.assignedTo ?? ['all']
      });
      toast({ title: "Custom Protocol Deployed", description: "Your custom waiver is now active for the squad." });
    } else {
      await updateTeamDocument(editingWaiver.id, { 
        title: editingWaiver.title ?? '',
        content: editingWaiver.content ?? '',
        type: editingWaiver.type ?? 'waiver',
        expectedVersion: editingWaiver.version,
        expectedTextHash: editingWaiver.textHash,
      });
      toast({ title: "Protocol Synchronized", description: "Legal terms updated globally for the squad." });
    }
    
    setEditingWaiver(null);
  };


  return (
    <div className="space-y-10 pb-20 animate-in fade-in duration-500">

      {/* ── Global Waiver Notification Banner ────────────────────────────── */}
      {unsignedGlobalWaivers.length > 0 && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-amber-400 rounded-xl p-2 shrink-0">
              <AlertCircle className="h-4 w-4 text-white" />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-amber-900">
                {unsignedGlobalWaivers.length} Global Waiver{unsignedGlobalWaivers.length > 1 ? 's' : ''} Require{unsignedGlobalWaivers.length === 1 ? 's' : ''} Your Signature
              </p>
              <p className="text-[10px] font-bold text-amber-700 mt-0.5">
                Your hub admin has deployed waiver(s) that staff must sign. Review and sign below.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            onClick={() => setActiveTab('compliance')}
            className="h-8 px-4 rounded-xl font-black text-[9px] uppercase tracking-widest bg-amber-500 hover:bg-amber-600 text-white border-none shadow-sm shrink-0"
          >
            Review & Sign →
          </Button>
        </div>
      )}

      {/* ── Global Waiver Signing Modal ───────────────────────────────────── */}
      <Dialog open={!!signingWaiver} onOpenChange={(o) => !o && setSigningWaiver(null)}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-xl rounded-4xl p-0 overflow-hidden border-none shadow-2xl bg-white">
          <div className="px-5 sm:px-7 pt-6 sm:pt-7 pb-4 border-b pr-14">
            <DialogHeader className="space-y-2 text-left">
              <DialogTitle className="font-black uppercase tracking-tight text-xl leading-tight wrap-break-word">{signingWaiver?.title}</DialogTitle>
              <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground leading-relaxed">
                Team Waiver · Hub Deployed · Requires One Staff Acknowledgement
              </DialogDescription>
            </DialogHeader>
          </div>
          <div data-waiver-signing-body className="px-5 sm:px-7 py-5 max-h-[55vh] overflow-y-auto overscroll-contain">
            <div className="rounded-2xl bg-muted/30 p-4 sm:p-5 text-sm leading-6 text-foreground/80 border whitespace-pre-wrap wrap-break-word">
              {signingWaiver?.content || 'No waiver content provided.'}
            </div>
            <SignatureConsent checked={consent} onChange={setConsent} />
          </div>
          <DialogFooter className="gap-2 flex-col-reverse sm:flex-row px-5 sm:px-7 py-4 sm:py-5 border-t bg-muted/10">
            <Button variant="outline" onClick={() => setSigningWaiver(null)} className="h-11 rounded-xl font-black text-[10px] uppercase sm:min-w-28">
              Cancel
            </Button>
            <Button
              onClick={() => consent && signingWaiver && handleSignGlobalWaiver(signingWaiver)}
              disabled={!consent || isSigning}
              className="h-11 rounded-xl font-black text-[10px] uppercase bg-primary text-white shadow-lg shadow-primary/20 border-none sm:min-w-44"
            >
              {isSigning ? <><Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> Signing...</> : <><CheckCircle2 className="h-3.5 w-3.5 mr-1.5" /> I Agree & Sign</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1">
          <Badge className="bg-primary/10 text-primary border-none font-black uppercase text-[9px] h-6 px-3 tracking-widest">Coach Tools</Badge>
            <div className="flex items-center gap-4 flex-wrap">
            <h1 className="text-4xl font-black uppercase tracking-tight text-foreground">Coaches Corner</h1>
            {isStaff && activeTeam && (
              <>
                <EmailExportDialog 
                  members={members} 
                  teamName={activeTeam.name} 
                  getLeagueMembers={getLeagueMembers}
                  leagueIds={activeTeam.leagueIds}
                />
                <Button 
                  variant="outline" 
                  className="rounded-xl h-10 border-2 border-primary/20 font-black uppercase text-[10px] tracking-widest gap-2 bg-white text-primary hover:bg-primary hover:text-white"
                  asChild
                >
                  <Link href="/coaches-corner/attendance">
                    <ClipboardList className="h-4 w-4 text-primary" />
                    Attendance Tracking
                  </Link>
                </Button>
              </>
            )}
            <Badge className={cn(
              "rounded-xl font-black uppercase text-[10px] px-3 h-7 border-none",
              isPro ? "bg-black text-white shadow-xl shadow-black/10" : "bg-primary text-white shadow-lg shadow-primary/20"
            )}>
              {isPro ? 'Elite Pro' : isStarter ? 'Starter Tier' : 'Base Tier'}
            </Badge>
          </div>
        </div>
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full xl:max-w-5xl">
          <TabsList className="mb-0 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 h-auto bg-white p-2 rounded-2xl shadow-sm border border-black/5 gap-2 w-full">
            <TabsTrigger value="recruiting" className="w-full rounded-lg font-black text-[10px] uppercase px-3 h-10 data-[state=active]:bg-primary data-[state=active]:text-white">Talent Center</TabsTrigger>
            {isSchoolMode && (
              <TabsTrigger value="coaches" className="w-full rounded-lg font-black text-[10px] uppercase px-3 h-10 data-[state=active]:bg-primary data-[state=active]:text-white">Coaches</TabsTrigger>
            )}
            <TabsTrigger value="planning" className="w-full rounded-lg font-black text-[10px] uppercase px-3 h-10 data-[state=active]:bg-primary data-[state=active]:text-white">Planning</TabsTrigger>
            <TabsTrigger value="tracking" className="w-full rounded-lg font-black text-[10px] uppercase px-3 h-10 data-[state=active]:bg-primary data-[state=active]:text-white">Tracking</TabsTrigger>
            <TabsTrigger value="volunteers" className="w-full rounded-lg font-black text-[10px] uppercase px-3 h-10 data-[state=active]:bg-primary data-[state=active]:text-white">Volunteers</TabsTrigger>
            <TabsTrigger value="compliance" className="w-full rounded-lg font-black text-[10px] uppercase px-3 h-10 data-[state=active]:bg-primary data-[state=active]:text-white relative">
              Legal Docs
              {unsignedGlobalWaivers.length > 0 && (
                <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-red-500 border-2 border-background" />
              )}
            </TabsTrigger>
            <TabsTrigger value="archives" className="w-full rounded-lg font-black text-[10px] uppercase px-3 h-10 data-[state=active]:bg-primary data-[state=active]:text-white">Waiver Library</TabsTrigger>
            <TabsTrigger value="fundraising" className="w-full rounded-lg font-black text-[10px] uppercase px-3 h-10 data-[state=active]:bg-primary data-[state=active]:text-white">Fundraising</TabsTrigger>
            {isPro && <TabsTrigger value="finances" className="w-full rounded-lg font-black text-[10px] uppercase px-3 h-10 data-[state=active]:bg-primary data-[state=active]:text-white">Finances</TabsTrigger>}
            <TabsTrigger value="safety" className="w-full rounded-lg font-black text-[10px] uppercase px-3 h-10 data-[state=active]:bg-primary data-[state=active]:text-white">Safety Hub</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <Tabs value={activeTab} className="mt-0">
        <TabsContent value="recruiting" className="space-y-8 mt-0 animate-in fade-in duration-500">
          {missingPlayerLinks.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-amber-900">{missingPlayerLinks.length} athlete profile{missingPlayerLinks.length === 1 ? '' : 's'} need linking</p>
                <p className="text-[10px] font-bold text-amber-700 mt-1">Legacy roster records can be repaired safely without replacing athlete data.</p>
              </div>
              <Button onClick={repairMissingPlayerLinks} disabled={isRepairingPlayerLinks} className="shrink-0 rounded-xl font-black uppercase text-[10px] tracking-widest bg-amber-600 hover:bg-amber-700 text-white">
                {isRepairingPlayerLinks ? <><Loader2 className="h-4 w-4 animate-spin" /> Repairing...</> : <><Link2 className="h-4 w-4" /> Repair athlete links</>}
              </Button>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-8">
            <aside className="space-y-6 md:col-span-1">
              <div className="flex items-center gap-2 px-2"><Users className="h-4 w-4 text-primary" /><h3 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Select Athlete</h3></div>
              <ScrollArea
                className="h-[600px] border-2 rounded-[2.5rem] bg-muted/10 p-2 shadow-inner"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const memberId = e.dataTransfer.getData('memberId');
                  if (memberId) handleUpdateMemberField(memberId, 'status', 'active');
                }}
              >
                <div className="space-y-1.5">
                  {members.filter(m => m.status !== 'removed' && isRosterAthlete(m)).map(m => (
                    <button key={m.id} onClick={() => setSelectedMemberId(m.id)} className={cn("w-full flex items-center gap-3 p-3 rounded-2xl transition-all font-black text-xs uppercase", selectedMemberId === m.id ? "bg-primary text-white shadow-lg" : "hover:bg-white text-foreground")}>
                      <Avatar className="h-8 w-8 rounded-xl border shrink-0">
                        <AvatarImage src={m.avatar} />
                        <AvatarFallback className="font-black">{m.name[0]}</AvatarFallback>
                      </Avatar>
                      <span className="truncate">{m.name}</span>
                    </button>
                  ))}

                  {members.some(m => m.status === 'removed' && isRosterAthlete(m)) && (
                    <div className="pt-6 space-y-2 border-t mt-6">
                      <div className="flex items-center gap-2 px-2 py-2">
                        <History className="h-3 w-3 text-red-500/50" />
                        <p className="text-[10px] font-black uppercase tracking-widest text-red-500/50">Removed Personnel</p>
                      </div>
                      {members.filter(m => m.status === 'removed' && isRosterAthlete(m)).map(m => (
                        <div
                          key={m.id}
                          draggable
                          onDragStart={(e) => e.dataTransfer.setData('memberId', m.id)}
                          className="group/removed"
                        >
                          <button onClick={() => setSelectedMemberId(m.id)} className={cn("w-full flex items-center gap-3 p-3 rounded-2xl transition-all font-black text-xs uppercase opacity-50 grayscale hover:grayscale-0 hover:opacity-100", selectedMemberId === m.id ? "bg-red-600 text-white shadow-lg grayscale-0 opacity-100" : "bg-white border-dashed border-red-100 text-foreground")}>
                            <Avatar className="h-8 w-8 rounded-xl border shrink-0 opacity-40">
                              <AvatarImage src={m.avatar} />
                              <AvatarFallback className="font-black text-red-600/50">{m.name[0]}</AvatarFallback>
                            </Avatar>
                            <span className="truncate flex-1 text-left">{m.name}</span>
                            <span
                              role="button"
                              tabIndex={0}
                              title="Re-commission athlete"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleUpdateMemberField(m.id, 'status', 'active');
                              }}
                              onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); handleUpdateMemberField(m.id, 'status', 'active'); } }}
                              className="opacity-0 group-hover/removed:opacity-100 transition-opacity ml-auto bg-green-500 text-white rounded-lg px-2 py-0.5 text-[8px] font-black uppercase tracking-widest hover:bg-green-600 shrink-0 cursor-pointer"
                            >
                              Reinstate
                            </span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </ScrollArea>
            </aside>
            <div className="md:col-span-2 lg:col-span-3">
              {selectedMember ? (
                <RecruitingProfileManager member={selectedMember} />
              ) : (
                <div className="h-full min-h-[400px] flex flex-col items-center justify-center text-center space-y-6 bg-muted/10 border-2 border-dashed rounded-[3rem] opacity-40 text-foreground">
                  <Star className="h-16 w-16" />
                  <div><h3 className="text-xl font-black uppercase">Talent Pipeline</h3><p className="text-xs font-bold uppercase tracking-widest mt-1">Select an athlete to manage their institutional recruiting pack.</p></div>
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        {isSchoolMode && (
          <TabsContent value="coaches" className="space-y-8 mt-0 animate-in fade-in duration-500">
            <div className="space-y-4">
              <div className="flex items-center justify-between px-2">
                <div className="flex items-center gap-3">
                  <Badge className="bg-primary/10 text-primary border-none font-black uppercase text-[9px] h-6 px-3 tracking-widest">Directory</Badge>
                  <h2 className="text-3xl font-black uppercase tracking-tight">Institutional Staff</h2>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {allCoaches.map(coach => (
                  <Card key={coach.id} className="rounded-[2.5rem] border-none shadow-xl bg-white p-8 space-y-4 group hover:shadow-2xl transition-all border-b-4 border-primary/20">
                    <div className="flex items-center gap-4">
                      <Avatar className="h-16 w-16 rounded-3xl border-2 border-white ring-4 ring-primary/5 shadow-lg group-hover:scale-105 transition-transform">
                        <AvatarImage src={coach.avatar} />
                        <AvatarFallback className="font-black text-xl">{coach.name[0]}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xl font-black uppercase tracking-tight truncate leading-none">{coach.name}</h4>
                        <div className="flex items-center gap-2 mt-2">
                          <Badge className="bg-primary text-white border-none text-[8px] font-black uppercase h-5 px-2">{coach.position}</Badge>
                          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest truncate max-w-[120px]">
                            {teams.find(t => t.id === coach.teamId)?.name || 'Central Staff'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="pt-2 border-t flex flex-col gap-2">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Star className="h-3 w-3 text-primary opacity-40 shrink-0" />
                        <p className="text-[10px] font-bold uppercase tracking-widest leading-none">Institutional Authority</p>
                      </div>
                   </div>
                  </Card>
                ))}
                {allCoaches.length === 0 && (
                  <div className="col-span-full py-32 text-center opacity-20 space-y-4 border-2 border-dashed rounded-[3rem]">
                    <Users className="h-16 w-16 mx-auto" />
                    <p className="text-sm font-black uppercase tracking-widest">No staff members identified.</p>
                    <p className="text-[9px] font-bold uppercase tracking-[0.2em]">Institutional coaches will appear here automatically.</p>
                  </div>
                )}
              </div>
            </div>
          </TabsContent>
        )}

        <TabsContent value="planning">{activeTeam && user && <CoachPlanning team={activeTeam.name} teamId={activeTeam.id} userId={user.id}/>}</TabsContent>
        <TabsContent value="tracking" className="mt-0 space-y-8 animate-in fade-in duration-500">
           {!isPro ? <AccessRestricted type="feature" /> : (
             <>
               <div className="space-y-2">
                 <Badge className="bg-primary/5 text-primary border-none font-black uppercase text-[8px] h-5 px-2 tracking-widest">Readiness Hub</Badge>
                 <h2 className="text-3xl font-black uppercase tracking-tight">Member details</h2>
                 <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Team forms and volunteer opportunities</p>
               </div>

               {/* ── Rapid Join Portal ── */}
               <Card className="rounded-[2.5rem] border-none shadow-xl transition-all bg-black text-white p-8 overflow-hidden relative group">
                 <div className="absolute top-0 right-0 p-8 opacity-10 -rotate-12 pointer-events-none group-hover:scale-110 transition-transform duration-700">
                   <Link2 className="h-32 w-32" />
                 </div>
                 <div className="flex flex-col md:flex-row items-center justify-between gap-8 relative z-10">
                   <div className="space-y-2">
                     <div className="flex items-center gap-3">
                       <div className="bg-primary/20 p-2.5 rounded-xl text-primary">
                         <Zap className="h-5 w-5" />
                       </div>
                       <div>
                         <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40">Rapid Join Portal</p>
                         <h3 className="text-xl font-black uppercase tracking-tighter leading-none">Onboarding Gateway</h3>
                       </div>
                     </div>
                     <p className="text-[10px] font-bold text-white/40 uppercase tracking-widest leading-relaxed max-w-sm">
                       Share this link so new members join and sign compliance documents in one step.
                     </p>
                   </div>
                   <div className="flex items-center gap-3 shrink-0 w-full md:w-auto">
                     <div className="bg-white/10 rounded-2xl h-14 flex items-center px-5 border border-white/10 flex-1 md:flex-none md:w-60 overflow-hidden shadow-inner">
                       <span className="text-lg font-black tracking-[0.3em] ml-[0.15em]">{activeTeam?.teamCode || activeTeam?.code || '—'}</span>
                     </div>
                     <div className="bg-white/5 rounded-2xl h-14 flex items-center px-4 border border-white/10 flex-1 overflow-hidden">
                       <span className="text-[10px] font-bold text-primary/60 font-mono truncate">
                         {typeof window !== 'undefined' ? `${window.location.origin}/register/squad/${activeTeam?.id}?code=${encodeURIComponent(activeTeam?.teamCode || activeTeam?.code || '')}` : `/register/squad/${activeTeam?.id}`}
                       </span>
                     </div>
                     <Button
                       className="h-14 w-14 rounded-2xl bg-primary hover:bg-primary/90 shadow-xl shadow-primary/20 shrink-0 transition-transform active:scale-95"
                       onClick={() => {
                         const link = `${window.location.origin}/register/squad/${activeTeam?.id}?code=${encodeURIComponent(activeTeam?.teamCode || activeTeam?.code || '')}`;
                         navigator.clipboard.writeText(link);
                         toast({ title: "Link Copied", description: "Direct join link is ready to share." });
                       }}
                     >
                       <Copy className="h-5 w-5" />
                     </Button>
                   </div>
                 </div>
               </Card>

               <TrackingMatrix 
                  members={members} 
                  protocols={[...DEFAULT_PROTOCOLS, ...customProtocols]} 
                  volunteerOpps={volunteerOpps || []}
                  events={events || []}
               />
             </>
           )}
        </TabsContent>

        <TabsContent value="volunteers" className="mt-0 space-y-8 animate-in fade-in duration-500">
           {!isPro ? <AccessRestricted type="feature" /> : (
             <VolunteerOpportunityManager />
           )}
        </TabsContent>

        <TabsContent value="compliance" className="space-y-10 mt-0">
          {!isPro ? <AccessRestricted type="feature" /> : (
            <section className="space-y-6 pt-4">

              {/* ── Global Waivers (Hub-Deployed) — Coach Must Sign ────────── */}
              {globalWaivers.length > 0 && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 px-2">
                    <ShieldCheck className="h-5 w-5 text-amber-500" />
                    <div>
                      <h2 className="text-xs font-black uppercase tracking-[0.2em] text-foreground">Hub Global Waivers</h2>
                      <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">Deployed by your hub admin · Requires your signature</p>
                    </div>
                    {unsignedGlobalWaivers.length > 0 && (
                      <Badge className="ml-auto bg-red-500 text-white border-none font-black text-[8px] uppercase tracking-widest h-5 px-2">
                        {unsignedGlobalWaivers.length} Pending
                      </Badge>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {globalWaivers.map(waiver => {
                      const waiverVersionKey = `${waiver.id}@${waiver.version || 1}`;
                      const isSigned = signedGlobalWaiverIds.has(waiverVersionKey);
                      const sigRecord = (coachSigDocs ?? []).find(s => s.waiverDocId === waiver.id && (s.version || 1) === (waiver.version || 1) && s.signedBy === user?.id);
                      return (
                        <Card key={waiver.id} className={cn(
                          "rounded-3xl border-none shadow-sm p-6 flex flex-col justify-between transition-all",
                          isSigned ? "bg-emerald-50 ring-1 ring-emerald-200" : "bg-amber-50 ring-2 ring-amber-300 animate-pulse-subtle"
                        )}>
                          <div className="flex items-center justify-between mb-4">
                            <div className={cn("p-2.5 rounded-xl", isSigned ? "bg-emerald-100" : "bg-amber-100")}>
                              {isSigned
                                ? <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                                : <AlertCircle className="h-5 w-5 text-amber-600" />
                              }
                            </div>
                            <Badge className={cn(
                              "font-black text-[8px] h-5 px-2 uppercase tracking-widest border-none",
                              isSigned ? "bg-emerald-500 text-white" : "bg-amber-500 text-white"
                            )}>
                              {isSigned ? 'Signed' : 'Pending'}
                            </Badge>
                          </div>
                          <div className="space-y-1 mb-4 flex-1">
                            <p className="font-black text-sm uppercase text-foreground">{waiver.title}</p>
                            <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">Hub Global Waiver</p>
                            {isSigned && sigRecord && (
                              <p className="text-[9px] text-emerald-600 font-bold mt-1">
                                ✓ Signed {new Date(sigRecord.signedAt).toLocaleDateString()}
                              </p>
                            )}
                          </div>
                          {!isSigned ? (
                            <Button
                              size="sm"
                              onClick={() => { setConsent(false); setSigningWaiver(waiver); }}
                              className="h-8 rounded-xl font-black text-[9px] uppercase tracking-widest bg-amber-500 hover:bg-amber-600 text-white border-none w-full"
                            >
                              <Edit3 className="h-3 w-3 mr-1.5" /> Review & Sign
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => { setConsent(false); setSigningWaiver(waiver); }}
                              className="h-8 rounded-xl font-black text-[9px] uppercase tracking-widest text-emerald-600 hover:bg-emerald-50 w-full"
                            >
                              View Waiver
                            </Button>
                          )}
                        </Card>
                      );
                    })}
                  </div>
                  <hr className="border-border" />
                </div>
              )}

              {/* ── Institutional Protocols (Standard Waivers for Members) ── */}
              <div className="flex items-center justify-between px-2">
                <div className="flex items-center gap-3">
                  <Shield className="h-5 w-5 text-primary" />
                  <h2 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Institutional Protocols</h2>
                </div>
                <Button size="sm" onClick={() => setEditingWaiver({ title: '', content: '', type: 'waiver', isActive: true, assignedTo: ['all'] } as any)} className="h-9 px-4 rounded-xl font-black uppercase text-[10px] tracking-widest shadow-lg shadow-primary/20">
                  <Plus className="h-3 w-3 mr-1.5" /> Deploy Custom Protocol
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {DEFAULT_PROTOCOLS.map(proto => {
                  const activeDoc = teamProtocols.find(d => d.id === proto.id);
                  const isActive = activeDoc ? (activeDoc.isActive ?? true) : false;
                  return (
                    <Card key={proto.id} className={cn("rounded-3xl border-none shadow-sm p-6 flex flex-col justify-between group transition-all", isActive ? "bg-white ring-1 ring-black/5" : "bg-muted/20 opacity-60")}>
                      <div className="flex items-center justify-between mb-4">
                        <div className="bg-primary/5 p-3 rounded-2xl shadow-sm border"><CheckCircle2 className={cn("h-5 w-5", isActive ? "text-primary" : "text-muted-foreground/30")} /></div>
                        <div className="flex items-center gap-2">
                          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg hover:bg-primary/10 text-primary" onClick={() => setEditingWaiver(activeDoc || { ...proto, content: '', isActive: true, assignedTo: ['all'] } as TeamDocument)}>
                            <Edit3 className="h-4 w-4" />
                          </Button>
                          <Switch checked={isActive} onCheckedChange={async (v) => {
                            const existing = teamProtocols.find(d => d.id === proto.id);
                            const defaultContent = "I hereby assume all risks, hazards, and liabilities associated with participation in this program. I waive, release, and discharge the organization, its directors, coaches, and facility providers from any and all claims for personal injury, property damage, or wrongful death occurring during or arising from program participation. I understand the inherent physical risks of athletic competition and certify that the participant is medically cleared to engage. I grant permission for emergency medical treatment if necessary, and acknowledge responsibility for any associated costs.";
                            
                            if (existing) {
                              await updateTeamDocument(existing.id, { isActive: v, expectedVersion: existing.version, expectedTextHash: existing.textHash });
                            } else {
                              await createTeamDocument({ ...proto, isActive: v, assignedTo: ['all'], content: defaultContent });
                            }
                            
                            if (v) {
                              await createAlert(
                                `Action Required: Sign ${proto.title}`, 
                                `A new institutional protocol has been activated. Please review and sign the ${proto.title} in the Library & Docs section.`, 
                                'everyone'
                              );
                            }
                            toast({ title: `Protocol ${v ? 'Activated' : 'Deactivated'}` });
                          }} />
                        </div>
                      </div>
                      <div className="space-y-1 mb-4"><p className="font-black text-sm uppercase text-foreground">{proto.title}</p><p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">System Mandate</p></div>
                      <SignatureAuditDialog proto={proto} />
                    </Card>
                  );
                })}
                
                {customProtocols.map(proto => {
                  const isActive = proto.isActive ?? true;
                  return (
                    <Card key={proto.id} className={cn("rounded-3xl border-none shadow-sm p-6 flex flex-col justify-between group transition-all", isActive ? "bg-white ring-1 ring-black/5 border-l-4 border-l-primary" : "bg-muted/20 opacity-60")}>
                      <div className="flex items-center justify-between mb-4">
                        <div className="bg-primary/5 p-3 rounded-2xl shadow-sm border"><CheckCircle2 className={cn("h-5 w-5", isActive ? "text-primary" : "text-muted-foreground/30")} /></div>
                        <div className="flex items-center gap-2">
                          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg text-destructive hover:bg-destructive/10" onClick={async () => {
                            if(confirm('Delete this protocol?')) {
                              await deleteTeamDocument(proto.id, proto.version, proto.textHash);
                              toast({ title: 'Protocol Deleted' });
                            }
                          }}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg hover:bg-primary/10 text-primary" onClick={() => setEditingWaiver(proto)}>
                            <Edit3 className="h-4 w-4" />
                          </Button>
                          <Switch checked={isActive} onCheckedChange={async (v) => {
                            await updateTeamDocument(proto.id, { isActive: v, expectedVersion: proto.version, expectedTextHash: proto.textHash });
                            if (v) {
                              await createAlert(
                                `Action Required: Sign ${proto.title}`, 
                                `A new institutional protocol has been activated. Please review and sign the ${proto.title} in the Library & Docs section.`, 
                                'everyone'
                              );
                            }
                            toast({ title: `Protocol ${v ? 'Activated' : 'Deactivated'}` });
                          }} />
                        </div>
                      </div>
                      <div className="space-y-1 mb-4"><p className="font-black text-sm uppercase text-foreground truncate">{proto.title}</p><p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">Custom Mandate</p></div>
                      <SignatureAuditDialog proto={proto} />
                    </Card>
                  );
                })}
              </div>
            </section>
          )}

        </TabsContent>

        <TabsContent value="archives" className="mt-0 space-y-8 animate-in fade-in duration-500">
           {!isPro ? <AccessRestricted type="feature" /> : (
             <>
               <div className="space-y-2">
                 <Badge className="bg-primary/5 text-primary border-none font-black uppercase text-[8px] h-5 px-2 tracking-widest">Global Library</Badge>
                 <h2 className="text-3xl font-black uppercase tracking-tight">Vault Archives</h2>
                 <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Auditable Log of Digital Signatures & Executed Agrements</p>
               </div>
               <WaiverArchive />
             </>
           )}
        </TabsContent>

        <TabsContent value="fundraising" className="mt-0 space-y-8 animate-in fade-in duration-500">
           <div className="space-y-2">
             <Badge className="bg-primary/5 text-primary border-none font-black uppercase text-[8px] h-5 px-2 tracking-widest">Financial Hub</Badge>
             <h2 className="text-3xl font-black uppercase tracking-tight">Fundraising</h2>
             <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Manage Squad Campaigns, Tracking & Institutional Donations</p>
           </div>
           <FundraisingManager />
        </TabsContent>

        {isPro && (
          <TabsContent value="finances" className="mt-0 space-y-8 animate-in fade-in duration-500">
            <SquadFinancialHub />
          </TabsContent>
        )}

        <TabsContent value="safety" className="mt-0">
          {activeTeam && <CoachSafetyOverview key={activeTeam.id} />}
          <SafetyHub />
        </TabsContent>
      </Tabs>

      <Dialog open={!!editingWaiver} onOpenChange={(o) => !o && setEditingWaiver(null)}>
        <DialogContent className="rounded-[3rem] sm:max-w-4xl p-0 overflow-hidden border-none shadow-2xl bg-white text-foreground">
          <DialogTitle className="sr-only">Form editor</DialogTitle>

          <div className="p-8 lg:p-12 space-y-8 overflow-y-auto max-h-[90vh] custom-scrollbar">
            <DialogHeader>
              <div className="flex items-center gap-4 mb-2">
                <div className="bg-primary/10 p-3 rounded-2xl text-primary"><FileText className="h-6 w-6" /></div>
                <div>
                  <DialogTitle className="text-3xl font-black uppercase tracking-tight">Form editor</DialogTitle>
                  <DialogDescription className="font-bold text-primary uppercase text-[10px] tracking-widest">Update Institutional Mandate & Legal Terms</DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
              <div className="space-y-6">
                <div>
                  <h3 className="text-xs font-black uppercase text-primary mb-4 tracking-widest">1. Document Definition</h3>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Mandate Title</Label>
                      <Input value={editingWaiver?.title ?? ''} onChange={e => setEditingWaiver(p => p ? { ...p, title: e.target.value } : null)} className="h-12 rounded-xl border-2 font-black text-sm focus:border-primary/20 bg-white" />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Legal Execution Text</Label>
                      <Textarea value={editingWaiver?.content ?? ''} onChange={e => setEditingWaiver(p => p ? { ...p, content: e.target.value } : null)} className="min-h-[240px] rounded-xl border-2 font-medium p-4 bg-muted/5 focus:bg-white transition-all resize-none text-xs leading-relaxed" placeholder="Define the official terms and conditions..." />
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-6">
                <div>
                  <h3 className="text-xs font-black uppercase text-primary mb-4 tracking-widest">2. Distribution Workflow</h3>
                  <div className="space-y-6">
                    <div className="space-y-2">
                      <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Target Audience</Label>
                      <Select value={editingWaiver?.assignedTo?.[0] || 'all'} onValueChange={v => setEditingWaiver(p => p ? { ...p, assignedTo: [v] } : null)}>
                        <SelectTrigger className="h-12 rounded-xl border-2 font-black text-xs uppercase"><SelectValue /></SelectTrigger>
                        <SelectContent className="rounded-xl">
                          <SelectItem value="all" className="font-bold text-xs">Entire Organization</SelectItem>
                          <SelectItem value="teams" className="font-bold text-xs">Team Based Waiver (Tournaments)</SelectItem>
                          <SelectItem value="players" className="font-bold text-xs">Players Only</SelectItem>
                          <SelectItem value="coaches" className="font-bold text-xs">Coaches / Staff</SelectItem>
                          <SelectItem value="parents" className="font-bold text-xs">Parents / Guardians</SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1 px-1">Defines who is required to execute signature.</p>
                    </div>

                    <div className="space-y-2 pt-4">
                      <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Execution Action</Label>
                      <div className="bg-primary/5 p-6 rounded-2xl border-2 border-dashed border-primary/20 flex items-start gap-4 h-full">
                        <ShieldCheck className="h-6 w-6 text-primary shrink-0" />
                        <div className="space-y-1">
                          <p className="text-[10px] font-black uppercase text-primary pt-0.5">Signature Mandate Rules</p>
                          <p className="text-[10px] font-medium leading-relaxed italic text-muted-foreground">Changes to this protocol will affect all future signatures. Teammates who have already signed may need to re-verify if the terms change significantly.</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button className="w-full h-16 rounded-4xl text-lg font-black shadow-xl shadow-primary/20 active:scale-[0.98] transition-all" onClick={handleSaveProtocolUpdate}>
                <Save className="h-6 w-6 mr-3" /> Commit Protocol Sync
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function CoachesCornerPage() {
  const { activeTeam, isStaff, isSuperAdmin, isTeamAccessLoading, teams, setActiveTeam } = useTeam();
  const requestedTeam = useSearchParams().get('safetyTeam');
  useEffect(() => {
    if (requestedTeam && requestedTeam !== activeTeam?.id && teams.some(team => team.id === requestedTeam)) setActiveTeam({ id: requestedTeam });
  }, [requestedTeam, activeTeam?.id, teams, setActiveTeam]);

  const canAccessCoachesCorner = hasCoachesCornerEntitlement(activeTeam, isSuperAdmin);

  if (isTeamAccessLoading && (!isStaff || !activeTeam)) {
    return <div role="status" className="p-6">Loading squad access…</div>;
  }
  if (!isStaff) {
    return (
      <RouteAccessRestricted
        type="role"
        title="Coaches Corner Access Restricted"
        description="Coaching tools are reserved for authorized squad staff."
      />
    );
  }
  if (!canAccessCoachesCorner) return <><CoachSafetyOverview key={activeTeam?.id} /><AccessRestricted type="feature" /></>;

  return <CoachesCornerContent />;
}

function SquadFinancialHub() {
  const { db, activeTeam, members, isPro, isSuperAdmin, user } = useTeam();
  const auth = useAuth();
  const [searchQ, setSearchQ] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [stripeChargesEnabled, setStripeChargesEnabled] = useState(false);

  // ── Offline payment recording dialog state ───────────────────────────────────
  const [isOfflineDialogOpen, setIsOfflineDialogOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [offlineForm, setOfflineForm] = useState({
    payer_name: '',
    payer_email: '',
    paymentItemName: '',
    amountDollars: '',
    notes: '',
  });

  // ── Firestore queries (existing — unchanged) ─────────────────────────────────

  // Enrollment registrations
  const regRef = useMemoFirebase(() => db && activeTeam?.id
    ? query(collection(db, 'teams', activeTeam.id, 'registrations'), orderBy('createdAt', 'desc'))
    : null, [db, activeTeam?.id]);
  const { data: registrations } = useCollection<any>(regRef);

  // Donations
  const donRef = useMemoFirebase(() => db && activeTeam?.id
    ? query(collection(db, 'teams', activeTeam.id, 'donations'), orderBy('createdAt', 'desc'))
    : null, [db, activeTeam?.id]);
  const { data: donations } = useCollection<any>(donRef);

  // ── NEW: unified payments collection (online + offline) ──────────────────────
  const paymentsRef = useMemoFirebase(() => db && activeTeam?.id
    ? query(collection(db, 'teams', activeTeam.id, 'payments'), orderBy('createdAt', 'desc'))
    : null, [db, activeTeam?.id]);
  const { data: payments } = useCollection<any>(paymentsRef);

  // ── Merge all transaction sources ────────────────────────────────────────────
  const allTx = useMemo(() => {
    // Existing: enrollment registrations
    const regs = (registrations || []).map((r: any) => ({
      id: r.id,
      type: 'enrollment' as const,
      payment_method: 'offline' as const,
      label: r.memberName || r.playerId || 'Member',
      amount: r.feePaid || r.amount || 0,
      date: r.createdAt || r.date || '',
      email: r.email || '',
      stripe_receipt_url: undefined as string | undefined,
    }));

    // Existing: donations
    const dons = (donations || []).map((d: any) => ({
      id: d.id,
      type: 'donation' as const,
      payment_method: 'offline' as const,
      label: d.donorName || 'Donor',
      amount: d.amount || 0,
      date: d.createdAt || d.date || '',
      email: d.donorEmail || '',
      stripe_receipt_url: undefined as string | undefined,
    }));

    // New: unified payments (online + offline)
    const pays = (payments || []).map((p: any) => ({
      id: p.id,
      type: 'payment' as const,
      payment_method: (p.payment_method || 'offline') as 'online' | 'offline',
      label: p.payer_name || p.payer_email || 'Payer',
      amount: paymentNetCents(p) / 100, // net cents, preserving fractional dollars
      date: p.createdAt || '',
      email: p.payer_email || '',
      stripe_receipt_url: p.stripe_receipt_url as string | undefined,
      paymentItemName: p.paymentItemName || '',
      status: p.status || 'paid',
    }));

    return [...regs, ...dons, ...pays].sort((a, b) => (b.date > a.date ? 1 : -1));
  }, [registrations, donations, payments]);

  const filtered = useMemo(() => allTx.filter(tx => {
    const q = searchQ.toLowerCase();
    const matchQ = !q || tx.label.toLowerCase().includes(q) || tx.email.toLowerCase().includes(q);
    const matchFrom = !dateFrom || tx.date >= dateFrom;
    const matchTo = !dateTo || tx.date <= dateTo + 'T23:59:59';
    return matchQ && matchFrom && matchTo;
  }), [allTx, searchQ, dateFrom, dateTo]);

  // KPI aggregates
  const totalRevenue = filtered.reduce((s, t) => s + (t.amount || 0), 0);
  const totalEnrollment = filtered.filter(t => t.type === 'enrollment').reduce((s, t) => s + t.amount, 0);
  const totalDonations = filtered.filter(t => t.type === 'donation').reduce((s, t) => s + t.amount, 0);
  const totalOnline = filtered.filter(t => t.type === 'payment' && (t as any).payment_method === 'online').reduce((s, t) => s + t.amount, 0);

  // ── Record offline payment ───────────────────────────────────────────────────
  const handleRecordOfflinePayment = async () => {
    if (!offlineForm.payer_name.trim() || !offlineForm.paymentItemName.trim()) {
      toast({ title: 'Name and description are required', variant: 'destructive' });
      return;
    }
    const amount = Number(offlineForm.amountDollars);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast({ title: 'Invalid amount', variant: 'destructive' });
      return;
    }
    setIsRecording(true);
    try {
      const token = await getAuthToken(auth);
      const response = await fetch('/api/payments/offline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader(token) },
        body: JSON.stringify({
          teamId: activeTeam!.id,
          paymentItemName: offlineForm.paymentItemName.trim(),
          payerName: offlineForm.payer_name.trim(),
          payerEmail: offlineForm.payer_email.trim(),
          amount: Math.round(amount * 100),
          currency: 'usd',
          notes: offlineForm.notes.trim() || '',
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Unable to record payment.');
      toast({ title: '✓ Payment Recorded', description: `Offline payment from ${offlineForm.payer_name} saved.` });
      setOfflineForm({ payer_name: '', payer_email: '', paymentItemName: '', amountDollars: '', notes: '' });
      setIsOfflineDialogOpen(false);
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    } finally {
      setIsRecording(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* ── Section header ── */}
      <div className="space-y-1">
        <Badge className="bg-primary/5 text-primary border-none font-black uppercase text-[8px] h-5 px-2 tracking-widest">Squad Financials</Badge>
        <h2 className="text-3xl font-black uppercase tracking-tight">Fiscal Pulse</h2>
        <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Squad-level enrollment fees, donations & online payments</p>
      </div>

      {/* ── Stripe Connect Setup (Pro only — free/starter never reach here) ── */}
      {(user?.isDemo || activeTeam?.isDemo) && !isSuperAdmin ? (
        <Card className="rounded-4xl border-none shadow-md bg-muted/30 p-6">
          <div className="flex items-start gap-3">
            <CreditCard className="h-5 w-5 text-muted-foreground shrink-0" />
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-foreground">Online Payments Disabled in Demo</p>
              <p className="text-[10px] font-bold text-muted-foreground mt-1 leading-relaxed">
                Stripe setup is available only in a live paid workspace. Demo data will not connect to or modify a payment account.
              </p>
            </div>
          </div>
        </Card>
      ) : user?.id && activeTeam?.id && (
        <StripeConnectSetup
          userId={user.id}
          teamId={activeTeam.id}
          onConnected={() => setStripeChargesEnabled(true)}
        />
      )}

      {/* ── KPI Cards ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="rounded-[2.5rem] border-none shadow-md bg-black text-white p-6 relative overflow-hidden">
          <DollarSign className="absolute -right-4 -bottom-4 h-20 w-20 opacity-10" />
          <p className="text-[10px] font-black uppercase opacity-60">Total Revenue</p>
          <p className="text-3xl font-black mt-1">${totalRevenue.toLocaleString()}</p>
        </Card>
        <Card className="rounded-[2.5rem] border-none shadow-md bg-primary text-white p-6 relative overflow-hidden">
          <Users className="absolute -right-4 -bottom-4 h-20 w-20 opacity-10" />
          <p className="text-[10px] font-black uppercase opacity-60">Enrollment Fees</p>
          <p className="text-3xl font-black mt-1">${totalEnrollment.toLocaleString()}</p>
        </Card>
        <Card className="rounded-[2.5rem] border-none shadow-md bg-white p-6 ring-1 ring-black/5 relative overflow-hidden">
          <Heart className="absolute -right-4 -bottom-4 h-20 w-20 opacity-5 text-primary" />
          <p className="text-[10px] font-black uppercase text-muted-foreground">Donations</p>
          <p className="text-3xl font-black mt-1 text-primary">${totalDonations.toLocaleString()}</p>
        </Card>
        <Card className="rounded-[2.5rem] border-none shadow-md bg-emerald-50 ring-1 ring-emerald-100 p-6 relative overflow-hidden">
          <CreditCard className="absolute -right-4 -bottom-4 h-20 w-20 opacity-10 text-emerald-500" />
          <p className="text-[10px] font-black uppercase text-emerald-600">Online Payments</p>
          <p className="text-3xl font-black mt-1 text-emerald-700">${totalOnline.toLocaleString()}</p>
        </Card>
      </div>

      {/* ── Payment Items Manager (Stripe connected users only) ── */}
      {user?.id && activeTeam?.id && (
        <div className="space-y-4">
          <PaymentItemsManager
            userId={user.id}
            teamId={activeTeam.id}
            stripeChargesEnabled={stripeChargesEnabled}
          />
        </div>
      )}

      {/* ── Divider ── */}
      <div className="border-t border-dashed" />

      {/* ── Filters + Add Offline Payment ── */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search by name or email..." value={searchQ} onChange={e => setSearchQ(e.target.value)} className="h-12 pl-9 rounded-2xl border-2 font-bold" />
        </div>
        <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="h-12 rounded-2xl border-2 font-bold w-auto" />
        <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="h-12 rounded-2xl border-2 font-bold w-auto" />
        <Button
          onClick={() => setIsOfflineDialogOpen(true)}
          variant="outline"
          className="h-12 px-5 rounded-2xl font-black text-[9px] uppercase tracking-widest border-2 hover:bg-amber-50 hover:border-amber-200 hover:text-amber-700 shrink-0 transition-all"
        >
          <Plus className="h-4 w-4 mr-2" /> Offline Payment
        </Button>
      </div>

      {/* ── Unified Transaction Ledger ── */}
      <Card className="rounded-[3rem] border-none shadow-xl overflow-hidden bg-white ring-1 ring-black/5">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-muted/30 text-[9px] font-black uppercase tracking-widest text-muted-foreground border-b">
              <tr>
                <th className="px-6 py-5">Name</th>
                <th className="px-4 py-5">Description</th>
                <th className="px-4 py-5">Method</th>
                <th className="px-4 py-5">Email</th>
                <th className="px-6 py-5 text-right">Amount</th>
                <th className="px-6 py-5 text-right">Date</th>
                <th className="px-4 py-5"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.slice(0, 100).map(tx => {
                const isOnline = (tx as any).payment_method === 'online';
                const isPayment = tx.type === 'payment';
                return (
                  <tr key={tx.id} className="hover:bg-primary/5 transition-colors">
                    <td className="px-6 py-4 font-black text-sm uppercase tracking-tight">{tx.label}</td>
                    <td className="px-4 py-4 text-[10px] font-bold text-muted-foreground max-w-[140px] truncate">
                      {(tx as any).paymentItemName || (tx.type === 'enrollment' ? 'Enrollment' : tx.type === 'donation' ? 'Donation' : '—')}
                      {isPayment && <span className="block">{String((tx as any).status).replaceAll('_', ' ')}</span>}
                    </td>
                    <td className="px-4 py-4">
                      {isPayment ? (
                        <Badge className={cn(
                          'border-none font-black text-[7px] uppercase px-2 h-4',
                          isOnline ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700'
                        )}>
                          {isOnline ? 'Online' : 'Offline'}
                        </Badge>
                      ) : (
                        <Badge className="bg-muted text-muted-foreground border-none font-black text-[7px] uppercase px-2 h-4">
                          {tx.type === 'enrollment' ? 'Enrollment' : 'Donation'}
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-4 text-xs text-muted-foreground font-bold">{tx.email || '—'}</td>
                    <td className="px-6 py-4 text-right font-black text-sm text-primary">${(tx.amount || 0).toLocaleString()}</td>
                    <td className="px-6 py-4 text-right text-xs font-bold text-muted-foreground">
                      {tx.date ? (() => { try { return format(new Date(tx.date), 'MMM d, yyyy'); } catch { return tx.date; } })() : '—'}
                    </td>
                    <td className="px-4 py-4 text-right">
                      {isOnline && (tx as any).stripe_receipt_url && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => window.open((tx as any).stripe_receipt_url, '_blank')}
                          className="h-7 rounded-xl text-[8px] font-black uppercase tracking-widest hover:bg-blue-50 hover:text-blue-700"
                        >
                          <ExternalLink className="h-3 w-3 mr-1" /> Receipt
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr><td colSpan={7} className="py-20 text-center opacity-30 italic text-xs uppercase font-black">No financial records found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ── Add Offline Payment Dialog ── */}
      <Dialog open={isOfflineDialogOpen} onOpenChange={o => { if (!isRecording) setIsOfflineDialogOpen(o); }}>
        <DialogContent className="rounded-[3rem] sm:max-w-lg p-0 border-none shadow-2xl overflow-hidden bg-white text-foreground">

          <div className="p-8 space-y-5">
            <DialogHeader>
              <div className="flex items-center gap-3">
                <div className="bg-amber-100 p-3 rounded-2xl text-amber-600">
                  <Banknote className="h-5 w-5" />
                </div>
                <div>
                  <DialogTitle className="text-xl font-black uppercase tracking-tight">Record Offline Payment</DialogTitle>
                  <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-amber-600">
                    Cash, check, or other offline method
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Payer Name *</Label>
                  <Input
                    placeholder="Full name"
                    value={offlineForm.payer_name}
                    onChange={e => setOfflineForm(f => ({ ...f, payer_name: e.target.value }))}
                    className="h-11 rounded-2xl border-2 font-bold"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Email (optional)</Label>
                  <Input
                    type="email"
                    placeholder="payer@email.com"
                    value={offlineForm.payer_email}
                    onChange={e => setOfflineForm(f => ({ ...f, payer_email: e.target.value }))}
                    className="h-11 rounded-2xl border-2 font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Description *</Label>
                  <Input
                    placeholder="League fee, equipment..."
                    value={offlineForm.paymentItemName}
                    onChange={e => setOfflineForm(f => ({ ...f, paymentItemName: e.target.value }))}
                    className="h-11 rounded-2xl border-2 font-bold"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Amount (USD)</Label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 font-black text-muted-foreground">$</span>
                    <Input
                      type="number" min="0" step="0.01" placeholder="0.00"
                      value={offlineForm.amountDollars}
                      onChange={e => setOfflineForm(f => ({ ...f, amountDollars: e.target.value }))}
                      className="h-11 rounded-2xl border-2 font-bold pl-8"
                    />
                  </div>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Notes (optional)</Label>
                <Textarea
                  placeholder="Reference number, cash envelope, check #..."
                  value={offlineForm.notes}
                  onChange={e => setOfflineForm(f => ({ ...f, notes: e.target.value }))}
                  className="rounded-2xl border-2 font-bold resize-none"
                  rows={2}
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                className="w-full h-14 rounded-4xl font-black text-base shadow-lg active:scale-[0.98] transition-all"
                onClick={handleRecordOfflinePayment}
                disabled={isRecording}
              >
                {isRecording ? (
                  <><Loader2 className="h-5 w-5 animate-spin mr-2" /> Saving...</>
                ) : (
                  <><Save className="h-5 w-5 mr-2" /> Record Payment</>
                )}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function WaiverArchive() {
  const clockMode = useClockFormat();
  const { db, activeTeam } = useTeam();
  const archRef = useMemoFirebase(() => db && activeTeam?.id ? query(collection(db, 'teams', activeTeam.id, 'archived_waivers'), orderBy('signedAt', 'desc')) : null, [db, activeTeam?.id]);
  const { data: archivedWaivers, isLoading } = useCollection(archRef);
  const [selectedWaiver, setSelectedWaiver] = useState<string | null>(null);

  // Group signatures by waiver title/documentId
  const grouped = useMemo(() => {
    if (!archivedWaivers) return [];
    const map = new Map<string, { title: string; type: string; documentId: string; entries: any[] }>();
    archivedWaivers.forEach(w => {
      const key = w.documentId || w.waiverTitle || w.title;
      if (!map.has(key)) {
        map.set(key, { title: w.waiverTitle || w.title || 'Team document', type: w.type, documentId: w.documentId || key, entries: [] });
      }
      map.get(key)!.entries.push(w);
    });
    return Array.from(map.values());
  }, [archivedWaivers]);

  const selectedGroup = selectedWaiver ? grouped.find(g => g.documentId === selectedWaiver) : null;

  if (isLoading) return <div className="flex justify-center p-20"><Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" /></div>;

  return (
    <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-700">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {grouped.map(group => (
          <button
            key={group.documentId}
            onClick={() => setSelectedWaiver(group.documentId)}
            className="text-left"
          >
            <Card className="rounded-[2.5rem] border-none shadow-xl bg-white p-8 space-y-5 group hover:shadow-2xl hover:-translate-y-1 transition-all border-b-4 border-primary/20 cursor-pointer h-full">
              <div className="flex justify-between items-start">
                <div className="bg-primary/10 p-4 rounded-2xl text-primary group-hover:bg-primary group-hover:text-white transition-all">
                  <FileText className="h-6 w-6" />
                </div>
                <Badge variant="outline" className="text-[7px] font-black uppercase text-primary border-primary/20 shrink-0">{group.type || 'Document'}</Badge>
              </div>
              <div className="space-y-1">
                <h4 className="text-xl font-black uppercase tracking-tight leading-tight">{group.title}</h4>
                <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-[0.2em]">Legally Verified Vault Entry</p>
              </div>
              <div className="bg-muted/30 p-4 rounded-2xl border flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
                  <span className="text-[9px] font-black uppercase text-green-700">Legally Binding</span>
                </div>
                <Badge className="bg-primary/10 text-primary border-none font-black text-[9px]">
                  {group.entries.length} {group.entries.length === 1 ? 'Signatory' : 'Signatories'}
                </Badge>
              </div>
              <p className="text-[9px] font-bold text-primary/50 uppercase tracking-widest group-hover:text-primary transition-colors">
                Click to view signatories &rarr;
              </p>
            </Card>
          </button>
        ))}
      </div>

      {(!grouped.length) && (
        <div className="text-center py-32 opacity-20 space-y-4">
           <Database className="h-16 w-16 mx-auto" />
           <p className="text-sm font-black uppercase tracking-widest leading-none">The Vault is empty.</p>
           <p className="text-[9px] font-bold uppercase tracking-[0.2em]">Executed agreements will appear here automatically.</p>
        </div>
      )}

      {/* ── Signatories Modal ── */}
      <Dialog open={!!selectedWaiver} onOpenChange={o => !o && setSelectedWaiver(null)}>
        <DialogContent className="rounded-[3rem] sm:max-w-2xl p-0 border-none shadow-2xl overflow-hidden bg-white text-foreground">
          <DialogTitle className="sr-only">Waiver Signatories</DialogTitle>

          <div className="p-8 space-y-6 overflow-y-auto max-h-[85vh] custom-scrollbar">
            {selectedGroup && (
              <>
                <DialogHeader>
                  <div className="flex items-center gap-4">
                    <div className="bg-primary/10 p-3 rounded-2xl text-primary">
                      <FileText className="h-6 w-6" />
                    </div>
                    <div>
                      <DialogTitle className="text-2xl font-black uppercase tracking-tight">{selectedGroup.title}</DialogTitle>
                      <DialogDescription className="font-bold text-primary uppercase text-[10px] tracking-widest">
                        {selectedGroup.entries.length} Execution{selectedGroup.entries.length !== 1 ? 's' : ''} on Record
                      </DialogDescription>
                    </div>
                  </div>
                </DialogHeader>

                <div className="space-y-2">
                  {selectedGroup.entries.map((entry, i) => (
                    <div key={entry.id || i} className="flex items-center justify-between p-4 bg-muted/20 rounded-2xl border hover:bg-muted/30 transition-all">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-xl bg-green-100 flex items-center justify-center shrink-0">
                          <Check className="h-4 w-4 text-green-600" strokeWidth={3} />
                        </div>
                        <div>
                          <p className="font-black text-sm uppercase tracking-tight leading-none">{entry.signerName || entry.signedByName || entry.signer || entry.memberName}</p>
                          {entry.signerRole === 'coach' && <p className="text-xs">Coach</p>}
                          {entry.signedByParent && (
                            <p className="text-[8px] font-bold text-primary/50 uppercase mt-0.5">Guardian for {entry.memberName || 'athlete'}</p>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-[9px] font-bold text-muted-foreground uppercase">{entry.signedAt ? format(new Date(entry.signedAt), 'MMM d, yyyy') : '—'}</p>
                        <p className="text-[8px] font-bold text-muted-foreground/50 uppercase">{entry.signedAt ? format(new Date(entry.signedAt), (clockMode === '24' ? 'HH:mm' : 'h:mm a')) : ''}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <Button
                  variant="outline"
                  className="w-full h-12 rounded-2xl text-[10px] font-black uppercase tracking-widest"
                  onClick={async () => {
                    const { generateBrandedPDF } = await import('@/lib/pdf-utils');
                    generateBrandedPDF({
                      title: `${selectedGroup.title.toUpperCase()} — AUDIT REPORT`,
                      subtitle: `VAULT COMPLIANCE RECORD — ${selectedGroup.entries.length} SIGNATOR${selectedGroup.entries.length !== 1 ? 'IES' : 'Y'}`,
                      filename: `vault_audit_${selectedGroup.documentId}`
                    }, (doc, startY) => {
                      let y = startY;
                      const pageW = doc.internal.pageSize.getWidth();
                      doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(0,0,0);
                      doc.text('SIGNATORY REGISTER', 20, y); y += 8;
                      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(120,120,120);
                      doc.text(`Document: ${selectedGroup.title}`, 20, y); y += 6;
                      doc.text(`Total Executions: ${selectedGroup.entries.length}`, 20, y); y += 10;
                      doc.setDrawColor(220,220,220); doc.line(20, y, pageW - 20, y); y += 8;
                      selectedGroup.entries.forEach((e, idx) => {
                        if (y > 265) { doc.addPage(); y = 20; }
                        doc.setTextColor(0,0,0); doc.setFont('helvetica','bold'); doc.setFontSize(9);
                        doc.text(`${idx + 1}. ${e.signerName || e.signedByName || e.signer || e.memberName}`, 20, y);
                        doc.setFont('helvetica','normal'); doc.setTextColor(120,120,120);
                        doc.text(e.signedAt ? format(new Date(e.signedAt), (clockMode === '24' ? 'PPP HH:mm' : 'PPP p')) : 'Unknown date', pageW - 20, y, { align: 'right' });
                        if (e.signedByParent) {
                          y += 5; doc.setFontSize(8); doc.text('(Signed by Guardian)', 28, y);
                        }
                        y += 9;
                      });
                      return y;
                    });
                    toast({ title: "PDF Audit Exported", description: `${selectedGroup.title} signatory report downloaded.` });
                  }}
                >
                  <Download className="h-4 w-4 mr-2" /> Download PDF Audit
                </Button>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
