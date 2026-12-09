
"use client";

import { ConflictReview } from './ConflictReview';
import { ActivityConflictError, type ActivityPublishOptions, type ActivityConflict } from '@/lib/activity-publish';
import { useAuth } from '@/firebase';

import { ActivityRepeat } from './ActivityRepeat';
import { buildRecurringEventDates, type TeamEventRecurrence } from '@/lib/team-event-recurrence';
import {ArrivalField} from '@/components/events/ArrivalTime';
import { DrillOrder } from '@/components/practice/DrillOrder';
import React, { useState, useEffect, useCallback } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar as CalendarIcon, Activity, CheckCircle2, Trash2, X, Dumbbell } from 'lucide-react';

import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useTeam, TeamEvent, EventType, Member, PracticeTemplate } from '@/components/providers/team-provider';
import { cn } from '@/lib/utils';
import { eventMutationFailureMessage } from '@/lib/event-mutation-feedback';
import { calendarEventDate } from '@/lib/calendar-event-date';
import { toast } from '@/hooks/use-toast';
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format } from 'date-fns';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy } from '@/firebase/season-firestore';

import { EventDetailDialog } from './EventDetailDialog';
import { LocationAutocomplete } from '@/components/ui/LocationAutocomplete';

type ActivityDraft = { id: string; version: string; event: TeamEvent; recurrence: TeamEventRecurrence | null };

export function ScheduleActivity({ event, onDismiss }: { event?: TeamEvent; onDismiss: () => void }) {
  const { activeTeam, updateRSVP, isSuperAdmin, isStaff, addEvent, createEventSeries, updateEvent, updateEventSeries, deleteEvent, deleteEventSeries, members, createAlert } = useTeam();
  const [isCreateOpen, setIsCreateOpen] = useState(!event);
  const [editingEvent, setEditingEvent] = useState<TeamEvent | null>(null);
  const [editingSeries, setEditingSeries] = useState(false);
  
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newEndDate, setNewEndDate] = useState('');
  const [newTime, setNewTime] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [arrivalMinutes,setArrivalMinutes]=useState(0);
  const [jerseyInstructions, setJerseyInstructions] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [eventType, setEventType] = useState<EventType>('game');
  const [opponent, setOpponent] = useState('');
  const [assignments, setAssignments] = useState<{ id: string; title: string, kind?: 'equipment', assigneeId: string | null, assigneeName?: string | null }[]>([]);
  const [selectedDrillIds, setSelectedDrillIds] = useState<string[]>([]);
  const [selectedPracticeTemplateId, setSelectedPracticeTemplateId] = useState<string>('');
  const [repeat, setRepeat] = useState<TeamEventRecurrence | null>(null);

  const auth = useAuth();
  const [endTime, setEndTime] = useState('');
  const [drafts, setDrafts] = useState<ActivityDraft[]>([]);
  const [draft, setDraft] = useState<ActivityPublishOptions['draft']>();
  const [busy, setBusy] = useState(false);
  const [priorChoices, setPriorChoices] = useState<ActivityPublishOptions>({});
  const [conflicts, setConflicts] = useState<ActivityConflict[]>([]);
  const [draftError, setDraftError] = useState('');
  const draftRequest = useCallback(async (body: Record<string, unknown>) => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) throw new Error('Sign in again to access drafts.');
    const response = await fetch('/api/teams/events/action', { method: 'POST', headers: {
      Authorization: 'Bearer ' + token, 'Content-Type': 'application/json',
    }, body: JSON.stringify({ ...body, teamId: activeTeam?.id }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not access drafts.');
    return result;
  }, [activeTeam?.id, auth]);
  useEffect(() => {
    if (event || !isStaff || !activeTeam?.id) return;
    let current = true;
    draftRequest({ action: 'list-drafts' }).then(result => {
      if (current) setDrafts(result.drafts);
    }).catch(error => { if (current) setDraftError(error.message); });
    return () => { current = false; };
  }, [activeTeam?.id, isStaff, draftRequest, event]);
  const db = useFirestore();
  const drillsQuery = useMemoFirebase(() => (activeTeam?.id && db) ? query(collection(db, 'teams', activeTeam.id, 'drills'), orderBy('title', 'asc')) : null, [activeTeam?.id, db]);
  const { data: teamDrills } = useCollection(drillsQuery);

  const templatesQuery = useMemoFirebase(() => (activeTeam?.id && db) ? query(collection(db, 'teams', activeTeam.id, 'practice_templates'), orderBy('title', 'asc')) : null, [activeTeam?.id, db]);
  const { data: practiceTemplates } = useCollection<PracticeTemplate>(templatesQuery);

  const addAssignmentField = (kind?: 'equipment') => {
    setAssignments([...assignments, { id: `as_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`, title: '', assigneeId: null, ...(kind ? { kind } : {}) }]);
  };

  const updateAssignmentField = (id: string, updates: any) => {
    setAssignments(assignments.map(a => a.id === id ? { ...a, ...updates } : a));
  };

  const removeAssignmentField = (id: string) => {
    setAssignments(assignments.filter(a => a.id !== id));
  };

  const handleCreateEvent = async (mode: 'draft' | 'publish' = 'publish', choices?: ActivityPublishOptions) => {
    if (busy) return;
    if (assignments.some(task => task.kind === 'equipment' && !task.title.trim())) {
      toast({ title: 'Enter the equipment to bring.', variant: 'destructive' });
      return;
    }
    if (!newTitle.trim() || (mode === 'publish' && !newDate)) {
      toast({
        title: 'Activity Incomplete',
        description: mode === 'draft' ? 'Enter a title for your draft.' : 'Enter an activity title and start date.',
        variant: 'destructive',
      });
      return;
    }
    setBusy(true);
    try {
      const payload: any = { 
        title: newTitle.trim(), eventType,
        // Schedule dates are calendar dates. Converting them through a local
        // Date then ISO serialisation shifts late-day activities across UTC.
        date: newDate,
        endDate: newEndDate || newDate,
        startTime: newTime, endTime: newTime && endTime ? endTime : null, location: newLocation, description: newDescription,
        arrivalMinutes:eventType==='game' || eventType==='practice'?arrivalMinutes:0,
        jerseyInstructions: jerseyInstructions.trim(),
        opponent: eventType === 'game' ? opponent : '',
        assignments: assignments.map(a => ({
          ...a,
          status: a.assigneeId ? 'claimed' : 'open'
        })),
        drillIds: eventType === 'practice' ? selectedDrillIds : [],
        practiceTemplateId: eventType === 'practice' && selectedPracticeTemplateId ? selectedPracticeTemplateId : ''
      }; 
      if (mode === 'draft') {
        const id = draft?.id || crypto.randomUUID();
        const result = await draftRequest({ action: 'save-draft', eventId: id, version: draft?.version, event: payload, recurrence: repeat });
        setDrafts(list => [{ id, version: result.version, event: payload, recurrence: repeat }, ...list.filter(item => item.id !== id)]);
        onDismiss();
        resetForm();
        toast({ title: 'Private draft saved', description: 'Only you can see this activity.' });
        return;
      }
      const publishOptions = (choices || draft) ? { ...choices, ...(draft ? { draft } : {}) } : undefined;
      if (!editingEvent && repeat) buildRecurringEventDates(newDate, repeat.frequency, repeat.count, repeat);
      const seriesPayload = editingSeries ? Object.fromEntries(Object.entries(payload).filter(([key]) => key !== 'date' && key !== 'endDate')) : payload;
      const success = editingEvent
        ? editingSeries ? await updateEventSeries(editingEvent.id, seriesPayload) : await updateEvent(editingEvent.id, payload)
        : repeat
          ? await createEventSeries(payload, repeat, publishOptions)
          : await addEvent(payload, publishOptions);
      
      if (success) {
        setConflicts([]);
        if (draft) setDrafts(list => list.filter(item => item.id !== draft.id));
        onDismiss();
        resetForm();
        // Notify new assignees
        const currentAssignments = editingEvent?.assignments || [];
        for (const task of assignments) {
          if (task.assigneeId) {
            const wasAlreadyAssigned = currentAssignments.some(a => a.id === task.id && a.assigneeId === task.assigneeId);
            if (!wasAlreadyAssigned) {
              await createAlert(
                "New Task Assigned",
                `You have been assigned to: ${task.title} for ${newTitle || payload.title}`,
                task.assigneeId as any
              ).catch(() => toast({ title: 'Activity saved', description: 'An assignment notification could not be delivered.' }));
            }
          }
        }
        
      }
    } catch (e) {
      if (e instanceof ActivityConflictError) {
        setPriorChoices(choices || {});
        setConflicts(e.conflicts);
        return;
      }
      setConflicts([]);
      toast({
        title: mode === 'draft' ? 'Draft could not be saved' : "Activity Not Scheduled",
        description: eventMutationFailureMessage(e),
        variant: "destructive",
      });
    } finally { setBusy(false); }
  };

  const resetForm = () => {
    setDraft(undefined); setEndTime(''); setConflicts([]);
    setNewTitle(''); setNewDate(''); setNewEndDate(''); setNewTime(''); setNewLocation(''); setNewDescription(''); setArrivalMinutes(0); setJerseyInstructions(''); setEventType('game'); setOpponent(''); setEditingEvent(null); setEditingSeries(false); setAssignments([]); setSelectedDrillIds([]); setSelectedPracticeTemplateId(''); setRepeat(null);
  };

  const handleEdit = (event: TeamEvent) => { 
    setDraft(undefined);
    setEditingSeries(false);
    setEditingEvent(event); 
    setNewTitle(event.title); 
    setEventType(event.eventType || 'game'); 
    const startDate = calendarEventDate(event.date);
    const endDate = calendarEventDate(event.endDate);
    setNewDate(startDate ? format(startDate, 'yyyy-MM-dd') : '');
    setNewEndDate(endDate ? format(endDate, 'yyyy-MM-dd') : '');
    setNewTime(event.startTime || '');
    setEndTime(event.endTime || '');
    setNewLocation(event.location); 
    setNewDescription(event.description);
    setArrivalMinutes(event.arrivalMinutes || 0); setJerseyInstructions(event.jerseyInstructions || ''); 
    setAssignments((event.assignments || []).map(({ role, assignedToId, assignedToName, ...task }) => ({
      ...task, title: task.title || role || '', assigneeId: task.assigneeId ?? assignedToId ?? null,
      assigneeName: task.assigneeName ?? assignedToName ?? null,
    })));
    setOpponent(event.opponent || '');
    setSelectedDrillIds(event.drillIds || []);
    setSelectedPracticeTemplateId(event.practiceTemplateId || '');
    setIsCreateOpen(true); 
  };

  const handleDuplicate = (event: TeamEvent) => {
    handleEdit(event);
    setEditingEvent(null);
    setNewDate('');
    setNewEndDate('');
    setAssignments((event.assignments || []).map(task => ({ id: crypto.randomUUID(), title: task.title || task.role || '', ...(task.kind ? { kind: task.kind } : {}), assigneeId: null })));
    setRepeat(null);
  };

  const handleEditSeries = (event: TeamEvent) => {
    setEditingSeries(true);
    setEditingEvent(event);
    setNewTitle(event.title);
    setEventType(event.eventType || 'game');
    const startDate = calendarEventDate(event.date);
    const endDate = calendarEventDate(event.endDate);
    setNewDate(startDate ? format(startDate, 'yyyy-MM-dd') : '');
    setNewEndDate(endDate ? format(endDate, 'yyyy-MM-dd') : '');
    setNewTime(event.startTime || '');
    setEndTime(event.endTime || '');
    setNewLocation(event.location);
    setNewDescription(event.description);
    setArrivalMinutes(event.arrivalMinutes || 0); setJerseyInstructions(event.jerseyInstructions || '');
    setAssignments((event.assignments || []).map(({ role, assignedToId, assignedToName, ...task }) => ({
      ...task, title: task.title || role || '', assigneeId: task.assigneeId ?? assignedToId ?? null,
      assigneeName: task.assigneeName ?? assignedToName ?? null,
    })));
    setOpponent(event.opponent || '');
    setSelectedDrillIds(event.drillIds || []);
    setSelectedPracticeTemplateId(event.practiceTemplateId || '');
    setIsCreateOpen(true);
  };


  if (!isStaff && !isSuperAdmin) return null;
  if (event && !isCreateOpen) {
    return <EventDetailDialog event={event} open onOpenChange={open => { if (!open) onDismiss(); }}
      isAdmin updateRSVP={updateRSVP} members={members} onEdit={handleEdit}
      onDuplicate={handleDuplicate} onEditSeries={handleEditSeries} onDelete={deleteEvent} onDeleteSeries={deleteEventSeries} />;
  }
  return <>
      <Dialog open={isCreateOpen && conflicts.length === 0} onOpenChange={(o) => { if (busy) return; if (!o) onDismiss(); }}>
        <DialogContent data-testid="launch-activity-form" hideClose className="w-[calc(100vw-1rem)] max-w-6xl sm:max-w-6xl h-[calc(100dvh-1rem)] sm:h-auto max-h-[calc(100dvh-1rem)] p-0 rounded-3xl sm:rounded-[2.5rem] border-none shadow-2xl bg-white overflow-hidden flex flex-col">
          <DialogTitle className="sr-only">Schedule New Team Activity</DialogTitle>
          <DialogDescription className="sr-only">
            Create or update a team activity, including its date, time, location, and logistics assignments.
          </DialogDescription>
          <DialogClose aria-label="Close activity form" className="activity-dialog-close absolute top-4 right-4 z-50">
              <X aria-hidden="true" size={20} strokeWidth={3} />
            </DialogClose>
          <div data-testid="launch-activity-scroll-region" className="min-h-0 flex-1 overflow-y-auto custom-scrollbar">
      {!event && !draft && isStaff && (drafts.length > 0 || draftError) && <section className="space-y-2 rounded-xl border bg-background p-4">
        <h2 className="font-semibold">My drafts <span className="text-sm font-normal text-muted-foreground">· Only visible to you</span></h2>
        {draftError && <p role="status">{draftError}</p>}
        {drafts.map(item => <button key={item.id} className="flex w-full items-center gap-3 rounded-lg border p-3 text-left" onClick={() => {
          handleEdit(item.event);
          setEditingEvent(null);
          setDraft({ id: item.id, version: item.version });
          setRepeat(item.recurrence);
        }}><Badge variant="secondary">Draft</Badge><span>{item.event.title}</span></button>)}
      </section>}
          <div className="flex flex-col xl:flex-row">
            <div className="w-full min-w-0 xl:w-5/12 bg-muted/30 p-4 sm:p-6 xl:p-10 space-y-4 sm:space-y-6 xl:border-r">
              <DialogHeader><DialogTitle className="text-2xl sm:text-3xl font-black uppercase tracking-tight pr-10">{editingEvent ? editingSeries ? "Edit series" : "Edit activity" : draft ? "Edit draft" : "New activity"}</DialogTitle>{!editingEvent && <p className="text-sm text-muted-foreground">Save a private draft, or publish to the team calendar.</p>}</DialogHeader>
              <div className="space-y-4 sm:space-y-6">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Activity Type</Label>
                  <Select value={eventType} onValueChange={(v: EventType) => setEventType(v)}>
                    <SelectTrigger className="h-12 rounded-xl border-2 bg-white"><SelectValue /></SelectTrigger>
                    <SelectContent className="rounded-xl"><SelectItem value="game" className="font-bold">Match Day</SelectItem><SelectItem value="practice" className="font-bold">Training</SelectItem><SelectItem value="meeting" className="font-bold">Meeting</SelectItem><SelectItem value="other" className="font-bold">Event</SelectItem></SelectContent>
                  </Select>
                </div> 
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Title *</Label>
                  <Input value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="e.g. Squad Match vs Tigers" className="h-12 rounded-xl font-bold border-2" />
                </div>
                {eventType === 'game' && (
                  <div className="space-y-1.5 animate-in slide-in-from-top-2 duration-300">
                    <Label className="text-[10px] font-black uppercase tracking-widest ml-1 text-primary">Opponent / Competitor</Label>
                    <Input value={opponent} onChange={e => setOpponent(e.target.value)} placeholder="e.g. Tigers Squad" className="h-12 rounded-xl font-black border-2 border-primary/20 bg-primary/5 focus:bg-white transition-all capitalize" />
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Start Date *</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant={"outline"}
                          className={cn(
                           "h-12 w-full justify-start text-left font-black rounded-xl border-2 px-4 italic uppercase tracking-tight bg-white hover:bg-muted/50 hover:text-foreground transition-all text-[10px]",
                            !newDate && "text-muted-foreground"
                          )}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4 text-primary shrink-0" />
                          {newDate ? format(new Date(newDate.replace(/-/g, '/')), "MMMM d, yyyy") : <span>Pick Date</span>}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent collisionPadding={16} className="w-auto max-w-[calc(100vw-2rem)] p-0 border-none shadow-2xl rounded-4xl overflow-auto bg-white" align="start">
                        <Calendar
                          mode="single"
                          selected={newDate ? new Date(newDate.replace(/-/g, '/')) : undefined}
                          onSelect={(date) => setNewDate(date ? format(date, "yyyy-MM-dd") : '')}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-widest ml-1">End Date (Opt)</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant={"outline"}
                          className={cn(
                           "h-12 w-full justify-start text-left font-black rounded-xl border-2 px-4 italic uppercase tracking-tight bg-white hover:bg-muted/50 hover:text-foreground transition-all text-[10px]",
                            !newEndDate && "text-muted-foreground"
                          )}
                        >
                          <CalendarIcon className="mr-2 h-4 w-4 text-primary shrink-0" />
                          {newEndDate ? format(new Date(newEndDate.replace(/-/g, '/')), "MMMM d, yyyy") : <span>Pick Date</span>}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent collisionPadding={16} className="w-auto max-w-[calc(100vw-2rem)] p-0 border-none shadow-2xl rounded-4xl overflow-auto bg-white" align="start">
                        <Calendar
                          mode="single"
                          selected={newEndDate ? new Date(newEndDate.replace(/-/g, '/')) : undefined}
                          onSelect={(date) => setNewEndDate(date ? format(date, "yyyy-MM-dd") : '')}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="activity-start-time" className="text-[10px] font-black uppercase tracking-widest ml-1">Start time (optional)</Label>
                  <div className="flex items-center gap-2">
                    <Input id="activity-start-time" type="time" value={newTime} onChange={e => { setNewTime(e.target.value); if (!e.target.value) setEndTime(''); }} className="h-12 min-w-0 max-w-full appearance-none rounded-xl border-2 font-black px-4 [&::-webkit-date-and-time-value]:min-w-0 [&::-webkit-date-and-time-value]:text-left" />
                    <Button type="button" variant={newTime ? 'outline' : 'secondary'} aria-pressed={!newTime} onClick={() => { setNewTime(''); setEndTime(''); }}>TBD</Button>
                  </div>
                </div>
                {(eventType==='game' || eventType==='practice') && <ArrivalField minutes={arrivalMinutes} onChange={setArrivalMinutes} startTime={newTime} kind={eventType}/>}
                <div className="space-y-1.5">
                  <Label htmlFor="activity-end-time">End time (optional)</Label>
                  <Input type="time" id="activity-end-time" disabled={!newTime} value={endTime} onChange={e => setEndTime(e.target.value)} className="h-12 rounded-xl" />
                </div>
                {!editingEvent && <ActivityRepeat start={newDate} repeat={repeat} onChange={setRepeat} />}
              </div>
            </div>
            <div className="min-w-0 flex-1 p-4 sm:p-6 xl:p-10 space-y-5 sm:space-y-6 bg-white">
              <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase ml-1">Location</Label><LocationAutocomplete
                value={newLocation}
                onChange={setNewLocation}
                placeholder="Search venue or enter address…"
                inputClassName="h-12 rounded-xl border-2 font-bold"
              /></div>
              <div className="space-y-1.5"><Label className="text-[10px] font-black uppercase ml-1">Event Brief</Label><Textarea value={newDescription} onChange={e => setNewDescription(e.target.value)} className="rounded-xl min-h-[100px] border-2 font-medium" /></div>
              <div className="space-y-1.5">
                <Label htmlFor="activity-jersey">Jersey or uniform</Label>
                <Input id="activity-jersey" maxLength={200} value={jerseyInstructions} onChange={e => setJerseyInstructions(e.target.value)} placeholder="e.g. White away jersey, black shorts" />
              </div>
              
              {eventType === 'practice' && (
                <div className="pt-6 border-t space-y-6 animate-in slide-in-from-bottom-2 duration-500">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-widest ml-1 text-primary">Load template</Label>
                    <Select value={selectedPracticeTemplateId || undefined} onValueChange={(val) => {
                      const template = practiceTemplates?.find(t => t.id === val);
                      if (template) {
                        setSelectedPracticeTemplateId(template.id);
                        setSelectedDrillIds(template.drillIds || []);
                        if (!newTitle) setNewTitle(template.title);
                        if (!newDescription) setNewDescription(template.description);
                        toast({ title: "Protocol Loaded", description: "Strategic drills have been injected." });
                      }
                    }}>
                      <SelectTrigger className="h-12 rounded-xl border-2 bg-white">
                        <SelectValue placeholder="Select a pre-defined protocol..." />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {practiceTemplates && practiceTemplates.length > 0 ? practiceTemplates.map(t => (
                          <SelectItem key={t.id} value={t.id} className="font-bold uppercase text-[10px]">{t.title}</SelectItem>
                        )) : (
                          <div className="py-4 text-center text-[10px] font-black uppercase opacity-40">No templates found</div>
                        )}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-1">
                      <Label className="text-[10px] font-black uppercase tracking-widest ml-1 text-primary">Practice plan (drills)</Label>
                      <p className="text-[9px] font-bold text-muted-foreground uppercase ml-1">Select institutional drills to include in this practice</p>
                    </div>
                    <DrillOrder ids={selectedDrillIds} drills={teamDrills} onChange={setSelectedDrillIds} />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[250px] overflow-y-auto p-2 border-2 border-dashed rounded-2xl bg-muted/20 custom-scrollbar">
                      {teamDrills && teamDrills.length > 0 ? teamDrills.map((drill: any) => {
                        const isSelected = selectedDrillIds.includes(drill.id);
                        return (
                          <div 
                            key={drill.id} 
                            onClick={() => setSelectedDrillIds(prev => isSelected ? prev.filter(id => id !== drill.id) : [...prev, drill.id])}
                            className={cn(
                              "flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all",
                              isSelected ? "bg-primary border-primary text-white shadow-lg" : "bg-white border-transparent hover:border-primary/30"
                            )}
                          >
                            <Dumbbell className={cn("h-4 w-4 shrink-0", isSelected ? "text-white" : "text-primary")} />
                            <div className="flex-1 min-w-0">
                              <p className="text-[10px] font-black uppercase truncate">{drill.title}</p>
                              <p className={cn("text-[8px] font-bold uppercase opacity-60", isSelected ? "text-white" : "text-muted-foreground")}>{drill.category || 'Skill'}</p>
                            </div>
                            {isSelected && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                          </div>
                        );
                      }) : (
                        <div className="col-span-full py-10 text-center opacity-30 italic text-[9px] font-black uppercase tracking-widest">
                          Your Playbook is empty. <br/> Import drills first.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-6 border-t space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Assigned tasks</Label>
                    <p className="text-[9px] font-bold text-muted-foreground uppercase ml-1">Deploy tasks to squad members or volunteers</p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => addAssignmentField('equipment')}>Add equipment</Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => addAssignmentField()} className="rounded-xl h-9 px-4 font-black uppercase text-[9px] border-2">+ Add Task</Button>
                  </div>
                </div>

                <div className="space-y-3">
                  {assignments.map((as, idx) => (
                    <div key={as.id} className="p-4 bg-muted/20 rounded-2xl border-2 border-dashed space-y-3 animate-in slide-in-from-right-2 duration-300">
                      <div className="flex items-center gap-3">
                        <Input 
                          aria-label={as.kind === 'equipment' ? 'Equipment to bring' : 'Task title'}
                          placeholder={as.kind === 'equipment' ? 'e.g. Ball bag and six cones' : 'Task Title (e.g. Bring Hydration)'} 
                          value={as.title} 
                          onChange={e => updateAssignmentField(as.id, { title: e.target.value })}
                          className="h-10 rounded-xl font-bold bg-white text-[11px]"
                        />
                        <Button aria-label={`Remove logistics task ${idx + 1}`} variant="ghost" size="icon" onClick={() => removeAssignmentField(as.id)} className="h-10 w-10 shrink-0 text-red-500 hover:text-red-600 hover:bg-red-50">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-1/2">
                          <Select 
                            value={as.assigneeId || 'open'} 
                            onValueChange={(v) => {
                              if (v === 'open') {
                                updateAssignmentField(as.id, { assigneeId: null, assigneeName: null });
                              } else {
                                const m = members.find(m => m.userId === v || m.id === v);
                                updateAssignmentField(as.id, { assigneeId: v, assigneeName: m?.name || 'Selected Member' });
                              }
                            }}
                          >
                            <SelectTrigger className="h-9 rounded-lg bg-white text-[10px] font-bold">
                              <SelectValue placeholder="Assign To" />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              <SelectItem value="open" className="text-[10px] font-bold uppercase">Open for Pickup</SelectItem>
                              {members.map(m => (
                                <SelectItem key={m.id} value={m.userId || m.id} className="text-[10px] font-bold">{m.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <p className="text-[9px] font-black uppercase opacity-40 italic">
                          {as.assigneeId ? 'Pre-Assigned' : 'Volunteer Requested'}
                        </p>
                      </div>
                    </div>
                  ))}
                  {assignments.length === 0 && (
                    <div className="text-center py-6 border-2 border-dashed rounded-2xl opacity-30 italic text-[9px] font-black uppercase tracking-widest">
                      No logistics tasks defined.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
          </div>
          <div data-testid="launch-activity-actions" className="p-3 sm:p-6 bg-background border-t shrink-0 flex items-center justify-end flex-wrap gap-2 sm:gap-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <Button variant="outline" className="flex-1 sm:flex-none rounded-xl h-12 font-black uppercase text-[10px] border-2" disabled={busy} onClick={onDismiss}>Cancel</Button>
            {!editingEvent && <Button variant="outline" title="Only you can see a saved draft" disabled={busy} onClick={() => handleCreateEvent('draft')} className="h-12 rounded-xl">Save draft</Button>}
            <Button disabled={busy} className="flex-1 sm:flex-none h-12 px-4 sm:px-10 rounded-xl font-black uppercase text-[10px] shadow-lg shadow-primary/20" onClick={() => handleCreateEvent()}>{busy ? "Saving…" : editingEvent ? "Save changes" : "Publish"}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {conflicts.length > 0 && <ConflictReview key={JSON.stringify(conflicts)} conflicts={conflicts} busy={busy} onClose={() => setConflicts([])} onPublish={choices => handleCreateEvent('publish', {
        skipDates: [...new Set([...(priorChoices.skipDates || []), ...(choices.skipDates || [])])],
        replace: [...(priorChoices.replace || []), ...(choices.replace || [])],
      })} />}
  </>;
}
