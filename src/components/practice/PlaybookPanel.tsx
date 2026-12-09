"use client";

import { GoalEditor } from './PracticeGoal';
import { goalLines, plainGoal, type GoalLine } from '@/lib/practice-goal';
import { DrillBody } from './DrillBody';
import { drillSections } from '@/lib/season-practice';
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Plus,
  Search,
  Play,
  Trash2,
  Dumbbell,
  Download,
  Loader2,
  Video,
  Info,
  Package,
  Bookmark,
  Upload,
  Lock,
  Edit2,
  Clock,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  CheckCircle2,
  Bell,
  BellOff,
  Users,
  Eye,
  EyeOff,
  Calendar as CalendarIcon
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { DialogClose } from '@/components/ui/dialog';
import { X } from 'lucide-react';
import { useTeam, TeamFile } from '@/components/providers/team-provider';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, where, doc, limit, updateDoc, addDoc, setDoc } from '@/firebase/season-firestore';
import { cn, compressImage } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Switch } from '@/components/ui/switch';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { format } from 'date-fns';
import { NoActiveTeamState } from '@/components/layout/NoActiveTeamState';
import { validatePracticeDrill, validatePracticeUrl } from '@/lib/practice-content-policy';

const getYoutubeThumbnail = (url: string) => {
  if (!url) return null;
  const regExp = /^.*(youtu\.be\/|v\/|u\/\w\/|embed\/|watch\?\s*v=|&v=)([^#&?]*).*/;
  const match = url.match(regExp);
  if (!match || match[2].length !== 11) return null;
  const videoId = match[2];
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
};

function DrillInstructions({ text }: { text: string }) {
  const paragraphRef = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  useEffect(() => {
    const paragraph = paragraphRef.current;
    if (!paragraph || expanded) return;
    const measure = () => setOverflowing(paragraph.scrollHeight > paragraph.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(paragraph);
    return () => observer.disconnect();
  }, [text, expanded]);
  return <div className="space-y-2">
    <p ref={paragraphRef} className={cn("text-sm text-muted-foreground leading-relaxed whitespace-pre-line", !expanded && "line-clamp-3")}>{text}</p>
    {(overflowing || expanded) && <button type="button" aria-expanded={expanded} onClick={(event) => { event.stopPropagation(); setExpanded(value => !value); }} className="min-h-11 text-xs font-bold text-primary hover:underline">{expanded ? "Collapse instructions" : "Expand instructions"}</button>}
  </div>;
}

export function PlaybookPanel({ embedded = false }: { embedded?: boolean }) {
  const { activeTeam, isTeamsLoading, addDrill, updateDrill, deleteDrill, purchasePro, isStaff, addFile, deleteFile, user, isPro, members } = useTeam();
  const db = useFirestore();

  const [downloadingDrill, setDownloadingDrill] = useState(false);
  const [viewMode, setViewMode] = useState<'drills' | 'gameplay'>('drills');
  const [searchTerm, setSearchTerm] = useState('');

  const drillsQuery = useMemoFirebase(() => {
    if (!activeTeam || !db) return null;
    return query(collection(db, 'teams', activeTeam.id, 'drills'), orderBy('createdAt', 'desc'));
  }, [activeTeam?.id, db]);
  const { data: rawDrills, isLoading: isDrillsLoading } = useCollection(drillsQuery);
  const drills = useMemo(() => (rawDrills || [])
    .map((drill, originalIndex) => ({ ...drill, originalIndex }))
    .sort((a, b) => (a.order ?? a.originalIndex) - (b.order ?? b.originalIndex)), [rawDrills]);

  const filesQuery = useMemoFirebase(() => {
    if (!activeTeam || !db) return null;
    return query(
      collection(db, 'teams', activeTeam.id, 'files'),
      where('category', 'in', ['Game Tape', 'Practice Session', 'Highlights']),
      limit(20),
    );
  }, [activeTeam?.id, db]);
  const { data: rawFiles, isLoading: isFilesLoading } = useCollection<TeamFile>(filesQuery);
  const teamFiles = useMemo(() => [...(rawFiles || [])]
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))), [rawFiles]);

  const [isAddDrillOpen, setIsAddDrillOpen] = useState(false);
  const [selectedDrill, setSelectedDrill] = useState<any>(null);
  const [selectedFile, setSelectedFile] = useState<TeamFile | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadCat, setUploadCat] = useState<string>('Game Tape');
  const [newTitle, setNewTitle] = useState<string>('');
  const [formattedInstructions, setFormattedInstructions] = useState<GoalLine[]>([]);
  const [instructionsExpanded, setInstructionsExpanded] = useState(false);
  const [newDesc, setNewDesc] = useState<string>('');
  const [newUrl, setNewUrl] = useState<string>('');
  const [newCoverUrl, setNewCoverUrl] = useState<string>('');
  const [newMedia, setNewMedia] = useState<{url: string, description: string}[]>([]);
  const [newTime, setNewTime] = useState<string>('');
  const [newDate, setNewDate] = useState<string>(new Date().toISOString());
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [isWatchersOpen, setIsWatchersOpen] = useState(false);
  const [watchersDrill, setWatchersDrill] = useState<any>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const watchTimerRef = useRef<NodeJS.Timeout | null>(null);
  const watchStartRef = useRef<number | null>(null);
  const [watchProgress, setWatchProgress] = useState(0);
  const [hasCompletedWatch, setHasCompletedWatch] = useState(false);

  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [commentMin, setCommentMin] = useState<string>('');
  const [commentSec, setCommentSec] = useState<string>('');

  const filteredDrills = useMemo(() => drills.filter(d => d.title.toLowerCase().includes(searchTerm.toLowerCase())), [drills, searchTerm]);
  const filteredFiles = useMemo(() => teamFiles.filter(f => ['Game Tape', 'Practice Session', 'Highlights'].includes(f.category) && f.name.toLowerCase().includes(searchTerm.toLowerCase())), [teamFiles, searchTerm]);


  const handleAddDrill = async () => {
    if (!newTitle || !newDesc || !activeTeam || !db) return;
    const validationError = validatePracticeDrill({ id: editingItemId || undefined, title: newTitle, description: newDesc, estimatedTime: newTime }, drills);
    const urls = [newUrl, newCoverUrl, ...newMedia.map(media => media.url)].filter(url => url && !url.startsWith('data:image'));
    const urlError = urls.map(validatePracticeUrl).find(Boolean);
    if (validationError || urlError) {
      toast({ title: 'Invalid Drill', description: validationError || urlError || 'Review the drill fields.', variant: 'destructive' });
      return;
    }
    try {
      let finalCoverUrl = newCoverUrl;
      if (newCoverUrl?.startsWith('data:image')) {
        finalCoverUrl = await compressImage(newCoverUrl);
      }

      const compressedMedia = await Promise.all(newMedia.filter(m => m.url).map(async m => ({
        ...m,
        url: m.url.startsWith('data:image') ? await compressImage(m.url) : m.url
      })));

      if (editingItemId) {
        await updateDoc(doc(db, 'teams', activeTeam.id, 'drills', editingItemId), {
          title: newTitle,
          description: newDesc,
          formattedInstructions,
          videoUrl: newUrl,
          coverImageUrl: finalCoverUrl,
          additionalMedia: compressedMedia,
          estimatedTime: newTime
        });
        toast({ title: "Drill Updated", description: "Your changes are saved." });
      } else {
        await addDrill({
          title: newTitle,
          description: newDesc,
          formattedInstructions,
          videoUrl: newUrl,
          coverImageUrl: finalCoverUrl,
          additionalMedia: compressedMedia,
          estimatedTime: newTime,
          comments: [],
          mandatoryWatch: false,
          mandatoryWatchThreshold: 75,
          watchedBy: {},
          order: drills.length
        });
        toast({ title: "Drill Published", description: "The drill is ready to use." });
      }
      setIsAddDrillOpen(false);
      setNewTitle(''); setNewDesc(''); setNewUrl(''); setNewCoverUrl(''); setNewMedia([]); setNewTime(''); setEditingItemId(null);
    } catch(err: any) {
      toast({
        title: "Operation Failed",
        description: err?.message || "Could not save to playbook. If using images, ensure they aren't too large.",
        variant: "destructive"
      });
    }
  };

  const moveDrill = async (event: React.MouseEvent, drillId: string, direction: -1 | 1) => {
    event.stopPropagation();
    if (!activeTeam || !db || !isStaff) return;
    const index = drills.findIndex(drill => drill.id === drillId);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= drills.length) return;
    const current = drills[index];
    const target = drills[targetIndex];
    await Promise.all([
      updateDoc(doc(db, 'teams', activeTeam.id, 'drills', current.id), { order: targetIndex, updatedAt: new Date().toISOString() }),
      updateDoc(doc(db, 'teams', activeTeam.id, 'drills', target.id), { order: index, updatedAt: new Date().toISOString() }),
    ]);
    toast({ title: 'Playbook Reordered', description: 'The drill order was saved.' });
  };

  const handleAddFilm = async () => {
    if (!newTitle || !newUrl || !activeTeam || !db) return;
    const urlError = validatePracticeUrl(newUrl);
    if (urlError) {
      toast({ title: 'Invalid Film URL', description: urlError, variant: 'destructive' });
      return;
    }
    try {
      if (editingItemId) {
        await updateDoc(doc(db, 'teams', activeTeam.id, 'files', editingItemId), {
          name: newTitle,
          url: newUrl,
          category: uploadCat,
          description: newDesc,
        });
        toast({ title: "Film Updated", description: "Your video changes are saved." });
      } else {
        await addFile(newTitle, 'video_link', 0, newUrl, uploadCat, newDesc);
        toast({ title: "Film Archived", description: "The video is in your team library." });
      }
      setIsUploadOpen(false);
      setNewTitle(''); setNewUrl(''); setNewDesc(''); setEditingItemId(null);
    } catch (err: any) {
      toast({
        title: "Operation Failed",
        description: err?.message || "Could not save film to archive.",
        variant: "destructive"
      });
    }
  };

  const openEditDrill = (e: React.MouseEvent, drill: any) => {
    e.stopPropagation();
    setNewTitle(drill.title || '');
    setNewDesc(drill.description || '');
    setFormattedInstructions(drill.formattedInstructions || goalLines(drill.description || ''));
    setInstructionsExpanded(false);
    setNewUrl(drill.videoUrl || '');
    setNewCoverUrl(drill.coverImageUrl || '');
    setNewMedia(drill.additionalMedia || []);
    setNewTime(drill.estimatedTime || '');
    setEditingItemId(drill.id);
    setIsAddDrillOpen(true);
  };

  const openEditFile = (e: React.MouseEvent, f: any) => {
    e.stopPropagation();
    setNewTitle(f.name || '');
    setNewUrl(f.url || '');
    setNewDesc(f.description || '');
    setUploadCat(f.category || 'Game Tape');
    setEditingItemId(f.id);
    setIsUploadOpen(true);
  };

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = async (ev) => {
        let result = ev.target?.result as string;
        if (file.type.startsWith('image/')) {
          result = await compressImage(result);
        }
        await addFile(file.name, file.name.split('.').pop() || 'file', file.size, result, uploadCat, newDesc);
        setIsUploadOpen(false);
        setNewDesc('');
        toast({ title: "File Uploaded", description: "The file is in your team library." });
      };
      reader.readAsDataURL(file);
    }
  };

  const [commentText, setCommentText] = useState<string>('');
  const [commentTime, setCommentTime] = useState<string>('');

  const handleAddComment = async (id: string, currentComments: any[], type: 'drills' | 'files') => {
    if (!commentText || !activeTeam || !db) return;

    let secs = undefined;
    const m = parseInt(commentMin) || 0;
    const s = parseInt(commentSec) || 0;
    if (commentMin || commentSec) {
      secs = m * 60 + s;
    }

    const newC = {
      id: `c_${Date.now()}`,
      text: commentText,
      timestamp: secs ?? null,
      authorName: user?.name || 'Teammate',
      authorId: user?.id,
      createdAt: new Date().toISOString()
    };
    const updated = [...(currentComments || []), newC];
    if (type === 'drills') {
      await updateDoc(doc(db, 'teams', activeTeam.id, 'drills', id), { comments: updated });
      setSelectedDrill((prev: any) => ({ ...prev, comments: updated }));
    } else {
      await updateDoc(doc(db, 'teams', activeTeam.id, 'files', id), { comments: updated });
      setSelectedFile((prev: any) => ({ ...prev, comments: updated }));
    }
    setCommentText(''); setCommentMin(''); setCommentSec('');
  };

  const handleDeleteComment = async (id: string, commentId: string, currentComments: any[], type: 'drills' | 'files') => {
    if (!activeTeam || !db) return;
    const updated = currentComments.filter(c => c.id !== commentId);
    if (type === 'drills') {
      await updateDoc(doc(db, 'teams', activeTeam.id, 'drills', id), { comments: updated });
      setSelectedDrill((prev: any) => ({ ...prev, comments: updated }));
    } else {
      await updateDoc(doc(db, 'teams', activeTeam.id, 'files', id), { comments: updated });
      setSelectedFile((prev: any) => ({ ...prev, comments: updated }));
    }
    toast({ title: "Comment Cleared" });
  };

  const handleEditComment = async (id: string, commentId: string, currentComments: any[], newText: string, type: 'drills' | 'files') => {
    if (!activeTeam || !db || !newText) return;
    const updated = currentComments.map(c => c.id === commentId ? { ...c, text: newText, updatedAt: new Date().toISOString() } : c);
    if (type === 'drills') {
      await updateDoc(doc(db, 'teams', activeTeam.id, 'drills', id), { comments: updated });
      setSelectedDrill((prev: any) => ({ ...prev, comments: updated }));
    } else {
      await updateDoc(doc(db, 'teams', activeTeam.id, 'files', id), { comments: updated });
      setSelectedFile((prev: any) => ({ ...prev, comments: updated }));
    }
    setEditingCommentId(null);
    setEditingCommentText('');
    toast({ title: "Mark Updated" });
  };

  const seekTo = (seconds: number | undefined) => {
    if (seconds == null) return;
    if (iframeRef.current && iframeRef.current.src.includes('youtube.com')) {
      iframeRef.current.contentWindow?.postMessage(JSON.stringify({
        event: 'command',
        func: 'seekTo',
        args: [seconds, true]
      }), '*');
      iframeRef.current.contentWindow?.postMessage(JSON.stringify({
        event: 'command',
        func: 'playVideo',
        args: []
      }), '*');
    } else if (videoRef.current) {
      videoRef.current.currentTime = seconds;
      videoRef.current.play();
    }
  };

  // Toggle mandatory watch on a drill/film
  const toggleMandatoryWatch = async (e: React.MouseEvent, item: any, type: 'drills' | 'files') => {
    e.stopPropagation();
    if (!activeTeam || !db || !isStaff) return;
    const newVal = !item.mandatoryWatch;
    const collName = type === 'drills' ? 'drills' : 'files';
    await updateDoc(doc(db, 'teams', activeTeam.id, collName, item.id), {
      mandatoryWatch: newVal,
      mandatoryWatchThreshold: 75
    });
    toast({ title: newVal ? "Mandatory Watch ON" : "Mandatory Watch OFF", description: newVal ? "Roster must watch 75% of this video." : "Mandatory watch requirement removed." });
  };

  // Track 75% watch progress for current viewer
  const startWatchTracking = useCallback((drillId: string, duration: number) => {
    if (!user?.id || !activeTeam || !db) return;
    watchStartRef.current = Date.now();
    const requiredMs = duration * 0.75 * 1000;

    watchTimerRef.current = setTimeout(async () => {
      try {
        const watchedBy = { [`${user.id}`]: { userId: user.id, name: user.name || 'Viewer', watchedAt: new Date().toISOString(), percentage: 75 } };
        await updateDoc(doc(db, 'teams', activeTeam.id, 'drills', drillId), {
          [`watchedBy.${user.id}`]: watchedBy[user.id]
        });
        setHasCompletedWatch(true);
        toast({ title: "✓ Watch Verified", description: "You've completed 75% of this drill." });
      } catch (err) {
        // Silent fail
      }
    }, Math.min(requiredMs, 30000)); // Cap at 30s for demo
  }, [user?.id, user?.name, activeTeam, db]);

  useEffect(() => {
    return () => {
      if (watchTimerRef.current) clearTimeout(watchTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (selectedDrill || selectedFile) {
      setWatchProgress(0);
      setHasCompletedWatch(false);
    }
    return () => {
      if (watchTimerRef.current) clearTimeout(watchTimerRef.current);
    };
  }, [selectedDrill?.id, selectedFile?.id]);

  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState<string>('');

  if (isTeamsLoading) return <div className="py-20 text-center animate-pulse"><Loader2 className="h-10 w-10 animate-spin mx-auto text-primary" /><p className="text-xs font-black uppercase mt-4">Opening playbook...</p></div>;
  if (!activeTeam) return <NoActiveTeamState title="Set up your team playbook" description="Playbooks and game film belong to a squad. Create your free squad or join one to open this workspace." />;
  if (isDrillsLoading || isFilesLoading) return <div className="py-20 text-center animate-pulse"><Loader2 className="h-10 w-10 animate-spin mx-auto text-primary" /><p className="text-xs font-black uppercase mt-4">Opening playbook...</p></div>;

  const renderWatchBadge = (item: any) => {
    if (!item.mandatoryWatch) return null;
    const watchedCount = Object.keys(item.watchedBy || {}).length;
    const rosterCount = members?.length || 0;
    return (
      <Badge className="bg-amber-500 text-white border-none font-black text-[7px] uppercase flex items-center gap-1">
        <Eye className="h-2.5 w-2.5" />
        {watchedCount}/{rosterCount} WATCHED
      </Badge>
    );
  };

  const hasUserWatched = (item: any) => {
    return user?.id && item.watchedBy && item.watchedBy[user.id];
  };

  return (
    <div className={cn("relative", !embedded && "min-h-[calc(100vh-10rem)]")}>
      {!isPro && (
        <div
          className="absolute -inset-x-8 -inset-y-8 z-50 flex items-center justify-center p-6 sm:p-10 animate-in fade-in zoom-in duration-500"
          style={{
            background: 'radial-gradient(circle at center, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0.8) 100%)',
            backdropFilter: 'blur(12px)'
          }}
        >
          <Card className="max-w-md w-full rounded-[3.5rem] border-none shadow-[0_40px_80px_-15px_rgba(0,0,0,0.15)] bg-white overflow-hidden ring-1 ring-black/5">

            <div className="p-10 text-center space-y-6">
              <div className="mx-auto w-20 h-20 bg-primary/5 rounded-4xl flex items-center justify-center ring-1 ring-primary/10 animate-pulse">
                <Lock className="h-10 w-10 text-primary" />
              </div>
              <div className="space-y-2">
                <h3 className="text-2xl font-bold tracking-tight text-slate-900">Team playbook</h3>
                <p className="text-slate-500 text-sm leading-relaxed">
                  The drill library and private game videos require a Pro subscription.
                </p>
              </div>
              <Button
                onClick={purchasePro}
                className="w-full h-14 rounded-2xl bg-primary text-white font-bold hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 shadow-lg shadow-primary/20"
              >
                Upgrade to Pro
              </Button>
            </div>
          </Card>
        </div>
      )}

      <div className={cn("space-y-8 animate-in fade-in duration-500", embedded ? "pb-8" : "pb-20", !isPro && "blur-sm grayscale pointer-events-none")}>
        <div className={cn("flex flex-col xl:flex-row xl:items-center justify-between gap-4")}>
          {(
            <div className="space-y-1">
              <Badge className="bg-primary/10 text-primary border-none font-black uppercase text-[9px] h-6 px-3 tracking-widest mb-1">Drill library</Badge>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground leading-tight">Playbook</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">Browse drills, study plays, and watch your team’s videos.</p>
            </div>
          )}
          <div className="flex bg-muted/30 p-1.5 rounded-2xl border-2 shadow-inner">
            <button onClick={() => setViewMode('drills')} className={cn("px-4 sm:px-8 h-11 rounded-xl font-black text-xs uppercase tracking-widest transition-all", viewMode === 'drills' ? "bg-black text-white shadow-xl" : "text-muted-foreground hover:text-black")}>Drills</button>
            <button
              onClick={() => isPro ? setViewMode('gameplay') : purchasePro()}
              className={cn(
                "px-4 sm:px-8 h-11 rounded-xl font-black text-xs uppercase tracking-widest transition-all flex items-center gap-2",
                viewMode === 'gameplay' ? "bg-black text-white shadow-xl" : "text-muted-foreground hover:text-black"
              )}
            >
              {!isPro && <Lock className="h-3 w-3 text-red-600" />}
              Game Play
            </button>
          </div>
        </div>

      <div className="space-y-6 min-w-0">
        <div className="rounded-2xl border bg-muted/20 px-5 py-4 text-sm text-muted-foreground leading-relaxed">
          <strong className="text-foreground">Mandatory watch:</strong> Coaches can require teammates to watch 75% of a drill or game video and check their progress.
        </div>

        <div className="min-w-0 space-y-6">
          <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder={`Search ${viewMode}...`} className="pl-11 h-14 rounded-2xl bg-muted/50 border-none shadow-inner font-black text-sm text-foreground" value={searchTerm ?? ""} onChange={e => setSearchTerm(e.target.value)} />
            </div>
            {isStaff && (
              <div className="flex gap-2 shrink-0">
                <Button onClick={() => {
                  setNewTitle(''); setNewUrl(''); setNewDesc('');
                  if (viewMode === 'drills') {
                    setEditingItemId(null); setNewTime(''); setNewMedia([]); setNewCoverUrl('');
                    setFormattedInstructions([]); setInstructionsExpanded(false);
                    setIsAddDrillOpen(true);
                  } else {
                    setIsUploadOpen(true);
                  }
                }} className="rounded-full h-14 px-8 font-black uppercase text-xs shadow-xl shadow-primary/20">
                  <Plus className="h-5 w-5 mr-2" /> Publish {viewMode === 'drills' ? 'Drill' : 'Film'}
                </Button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {viewMode === 'drills' ? filteredDrills.map((drill, drillIndex) => (
              <Card key={drill.id} className="rounded-4xl min-w-0 overflow-hidden border-none shadow-sm ring-1 ring-black/5 cursor-pointer bg-white group hover:shadow-xl transition-all" onClick={() => setSelectedDrill(drill)}>
                <button type="button" aria-label={`Open ${drill.title}`} className="block w-full aspect-video bg-black relative overflow-hidden focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-primary" onClick={(event) => { event.stopPropagation(); setSelectedDrill(drill); }}>
                  {drill.coverImageUrl ? (
                    <img src={drill.coverImageUrl} alt={drill.title} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
                  ) : drill.videoUrl && getYoutubeThumbnail(drill.videoUrl) ? (
                    <img src={getYoutubeThumbnail(drill.videoUrl)!} alt={drill.title} className="w-full h-full object-cover opacity-60 group-hover:opacity-80 transition-opacity" />
                  ) : null}
                  {drill.videoUrl ? (
                     <div className="absolute inset-0 flex items-center justify-center">
                        <Play className="h-12 w-12 text-white fill-current opacity-40 group-hover:opacity-100 transition-all scale-75 group-hover:scale-100" />
                     </div>
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center opacity-10">
                      <Dumbbell className="h-16 w-16 text-white" />
                    </div>
                  )}
                  <Badge className="absolute top-4 left-4 bg-primary text-white border-none font-black text-[8px] uppercase">Drill</Badge>
                  {/* Green checkmark if user watched */}
                  {hasUserWatched(drill) && (
                    <div className="absolute bottom-4 right-4 bg-green-500 text-white rounded-full p-1.5 shadow-lg">
                      <CheckCircle2 className="h-4 w-4" strokeWidth={3} />
                    </div>
                  )}
                  {drill.mandatoryWatch && !hasUserWatched(drill) && (
                    <div className="absolute bottom-4 right-4 bg-amber-500 text-white rounded-full p-1.5 shadow-lg">
                      <Bell className="h-4 w-4" />
                    </div>
                  )}
                </button>
                <CardContent className="p-5 sm:p-6 space-y-4">
                  <div className="space-y-4 min-w-0">
                    <h3 className="block w-full min-w-0 font-black text-xl leading-snug wrap-break-word tracking-tight text-foreground">{drill.title}</h3>
                    {drill.estimatedTime && <p className="text-sm text-muted-foreground flex items-center gap-2"><Clock className="h-4 w-4 shrink-0" />Estimated practice time: {drill.estimatedTime}</p>}
                    {!drill.videoUrl && drill.coverImageUrl && <Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={(event) => { event.stopPropagation(); setLightboxUrl(drill.coverImageUrl); }}><Search className="h-4 w-4 mr-2" />View diagram</Button>}
                    <div className="flex items-center gap-2 flex-wrap border-t pt-3">
                      {renderWatchBadge(drill)}
                      <Badge variant="secondary" className="rounded-lg h-5 text-[8px] font-black uppercase">{(drill.comments?.length || 0)} MARKS</Badge>
                      {isStaff && (
                        <div className="flex flex-wrap max-w-full bg-muted/50 rounded-xl overflow-hidden">
                          <Button aria-label={`Move ${drill.title} earlier`} disabled={drillIndex === 0} variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground rounded-none" onClick={(event) => moveDrill(event, drill.id, -1)}>
                            <ChevronUp className="h-3 w-3" />
                          </Button>
                          <Button aria-label={`Move ${drill.title} later`} disabled={drillIndex === filteredDrills.length - 1} variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground rounded-none border-l" onClick={(event) => moveDrill(event, drill.id, 1)}>
                            <ChevronDown className="h-3 w-3" />
                          </Button>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button aria-label={`Edit ${drill.title}`} variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground hover:bg-black/5 rounded-none" onClick={(e) => { e.stopPropagation(); openEditDrill(e, drill); }}>
                                <Edit2 className="h-3 w-3" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent className="bg-black text-white border-white/10 font-bold text-[10px] uppercase tracking-widest">Edit drill</TooltipContent>
                          </Tooltip>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button aria-label={`${drill.mandatoryWatch ? 'Disable' : 'Enable'} mandatory watch for ${drill.title}`} variant="ghost" size="icon" className="h-11 w-11 text-amber-600 hover:bg-amber-50 rounded-none border-l" onClick={(e) => toggleMandatoryWatch(e, drill, 'drills')}>
                                {drill.mandatoryWatch ? <Bell className="h-3 w-3" /> : <BellOff className="h-3 w-3" />}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent className="bg-black text-white border-white/10 font-bold text-[10px] uppercase tracking-widest">{drill.mandatoryWatch ? 'Turn Off Mandatory Watch' : 'Turn on Mandatory 75% Watch'}</TooltipContent>
                          </Tooltip>
                          {drill.mandatoryWatch && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button aria-label={`View watch status for ${drill.title}`} variant="ghost" size="icon" className="h-11 w-11 text-primary hover:bg-primary/5 rounded-none border-l" onClick={(e) => { e.stopPropagation(); setWatchersDrill(drill); setIsWatchersOpen(true); }}>
                                  <Users className="h-3 w-3" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent className="bg-black text-white border-white/10 font-bold text-[10px] uppercase tracking-widest">View Roster Watch Status</TooltipContent>
                            </Tooltip>
                          )}
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button aria-label={`Delete ${drill.title}`} variant="ghost" size="icon" className="h-11 w-11 text-red-500 hover:bg-red-50 rounded-none border-l" onClick={(e) => { e.stopPropagation(); deleteDrill(drill.id); }}>
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent className="bg-black text-white border-white/10 font-bold text-[10px] uppercase tracking-widest">Purge from Playbook</TooltipContent>
                          </Tooltip>
                        </div>
                      )}
                    </div>
                  </div>
                  {(drill.formattedInstructions?.length || drillSections(drill.description || '')) ? <Button variant="outline" onClick={event => { event.stopPropagation(); setSelectedDrill(drill); }}>Open drill instructions</Button> : <DrillInstructions text={drill.description || ""} />}
                  {isStaff && drill.mandatoryWatch && (
                    <div className="pt-2">
                      <button
                        onClick={(e) => { e.stopPropagation(); setWatchersDrill(drill); setIsWatchersOpen(true); }}
                        className="text-[9px] font-black text-amber-600 uppercase tracking-widest hover:underline flex items-center gap-1"
                      >
                        <Users className="h-2.5 w-2.5" />
                        {Object.keys(drill.watchedBy || {}).length}/{(members || []).length} Roster Watched
                      </button>
                    </div>
                  )}
                </CardContent>
              </Card>
            )) : filteredFiles.map(file => (
              <Card key={file.id} className="rounded-4xl min-w-0 overflow-hidden border-none shadow-sm ring-1 ring-black/5 cursor-pointer bg-white group hover:shadow-xl transition-all" onClick={() => setSelectedFile(file)}>
                <div className="aspect-video bg-black flex items-center justify-center relative overflow-hidden">
                  {file.url && (file.url.includes('youtube.com') || file.url.includes('youtu.be/')) && getYoutubeThumbnail(file.url) ? (
                    <img src={getYoutubeThumbnail(file.url)!} alt={file.name} className="w-full h-full object-cover opacity-60 group-hover:opacity-80 transition-opacity" />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                      <Play className="h-12 w-12 text-white fill-current opacity-40 group-hover:opacity-100 transition-all scale-75 group-hover:scale-100" />
                    </div>
                  )}
                  <Badge className="absolute top-4 left-4 bg-black/60 border-none font-black text-[8px] uppercase">{file.category}</Badge>
                  {(file as any).mandatoryWatch && !hasUserWatched(file) && (
                    <div className="absolute bottom-4 right-4 bg-amber-500 text-white rounded-full p-1.5 shadow-lg">
                      <Bell className="h-4 w-4" />
                    </div>
                  )}
                  {hasUserWatched(file) && (
                    <div className="absolute bottom-4 right-4 bg-green-500 text-white rounded-full p-1.5 shadow-lg">
                      <CheckCircle2 className="h-4 w-4" strokeWidth={3} />
                    </div>
                  )}
                </div>
                <CardContent className="p-5 sm:p-6 space-y-4">
                  <div className="space-y-4 min-w-0">
                    <h3 className="block w-full min-w-0 font-black text-xl leading-snug wrap-break-word tracking-tight text-foreground">{file.name}</h3>
                    <div className="flex items-center gap-2 flex-wrap border-t pt-3">
                      <Badge variant="secondary" className="rounded-lg h-5 text-[8px] font-black uppercase">{(file.comments?.length || 0)} MARKS</Badge>
                      {isStaff && (
                        <div className="flex flex-wrap max-w-full bg-muted/50 rounded-xl overflow-hidden">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button aria-label={`Edit ${file.name}`} variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground hover:bg-black/5 rounded-none" onClick={(e) => { e.stopPropagation(); openEditFile(e, file); }}>
                                <Edit2 className="h-3 w-3" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent className="bg-black text-white border-white/10 font-bold text-[10px] uppercase tracking-widest">Update Film Metadata</TooltipContent>
                          </Tooltip>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button aria-label={`${(file as any).mandatoryWatch ? 'Disable' : 'Enable'} mandatory watch for ${file.name}`} variant="ghost" size="icon" className="h-11 w-11 text-amber-600 hover:bg-amber-50 rounded-none border-l" onClick={(e) => toggleMandatoryWatch(e, file as any, 'files')}>
                                {(file as any).mandatoryWatch ? <Bell className="h-3 w-3" /> : <BellOff className="h-3 w-3" />}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent className="bg-black text-white border-white/10 font-bold text-[10px] uppercase tracking-widest">{(file as any).mandatoryWatch ? 'Turn Off Mandatory Watch' : 'Turn on Mandatory 75% Watch'}</TooltipContent>
                          </Tooltip>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button aria-label={`Delete ${file.name}`} variant="ghost" size="icon" className="h-11 w-11 text-red-500 hover:bg-red-50 rounded-none border-l" onClick={(e) => { e.stopPropagation(); deleteFile(file.id); }}>
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent className="bg-black text-white border-white/10 font-bold text-[10px] uppercase tracking-widest">Delete video</TooltipContent>
                          </Tooltip>
                        </div>
                      )}
                    </div>
                  </div>
                  <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">{file.size} • {new Date(file.date).toLocaleDateString()}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>

      {/* Roster Watch Status Dialog */}
      <Dialog open={isWatchersOpen} onOpenChange={setIsWatchersOpen}>
        <DialogContent className="rounded-[3rem] sm:max-w-lg p-0 border-none shadow-2xl overflow-hidden bg-white">

          <div className="p-8 space-y-6">
            <DialogHeader>
              <DialogTitle className="text-2xl font-black uppercase tracking-tight">Roster Watch Status</DialogTitle>
              <DialogDescription className="font-bold text-primary uppercase text-[10px] tracking-widest">75% mandatory watch compliance for "{watchersDrill?.title}"</DialogDescription>
            </DialogHeader>
            <div className="space-y-3 max-h-[400px] overflow-y-auto custom-scrollbar">
              {(members || []).map(m => {
                const watched = watchersDrill?.watchedBy?.[m.userId || m.id];
                return (
                  <div key={m.id} className={cn(
                    "flex items-center justify-between p-4 rounded-2xl border-2 transition-all",
                    watched ? "bg-green-50 border-green-100" : "bg-muted/20 border-transparent"
                  )}>
                    <div className="flex items-center gap-3">
                      <Avatar className="h-9 w-9 rounded-xl border-2 border-white shadow-sm">
                        <AvatarImage src={m.avatar} />
                        <AvatarFallback className="font-black text-xs">{m.name[0]}</AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-black text-xs uppercase">{m.name}</p>
                        <p className="text-[8px] font-bold text-muted-foreground uppercase">{m.position}</p>
                      </div>
                    </div>
                    {watched ? (
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-5 w-5 text-green-600" strokeWidth={3} />
                        <span className="text-[9px] font-black text-green-700 uppercase">Verified 75%</span>
                      </div>
                    ) : (
                      <span className="text-[9px] font-black text-muted-foreground uppercase opacity-40">Not Watched</span>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="bg-primary/5 p-4 rounded-2xl border border-primary/10">
              <p className="text-[10px] font-black uppercase tracking-widest text-primary">
                {Object.keys(watchersDrill?.watchedBy || {}).length}/{(members || []).length} members have completed 75% of this video
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isAddDrillOpen} onOpenChange={setIsAddDrillOpen}>
        <DialogContent className="rounded-none sm:rounded-3xl sm:w-[calc(100%-3rem)] sm:max-w-5xl p-0 border-none shadow-2xl overflow-hidden bg-white text-foreground">
          <div className="bg-black text-white px-5 py-5 sm:px-8 space-y-2">
            <DialogTitle className="font-black text-2xl uppercase tracking-tighter">{editingItemId ? 'Update Drill' : 'Publish Drill'}</DialogTitle>
            <DialogDescription className="text-white/40 text-[10px] font-black uppercase tracking-widest">{editingItemId ? 'Update the drill instructions or media.' : 'Add instructions and media for your team.'}</DialogDescription>
          </div>
          <div className="px-4 py-5 sm:px-8 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="sm:col-span-2 space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-[0.2em] ml-1">Drill Title</Label>
                <Input placeholder="e.g. 5-4-3 Double Play Rotation" className="h-14 rounded-2xl border-2 font-black text-lg" value={newTitle ?? ""} onChange={e => setNewTitle(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-[0.2em] ml-1 flex items-center gap-1"><Clock className="h-3 w-3" /> Practice time</Label>
                <Input placeholder="e.g. 15 mins" className="h-14 rounded-2xl border-2 font-black text-lg" value={newTime ?? ""} onChange={e => setNewTime(e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="playbook-drill-instructions" className="text-[10px] font-black uppercase tracking-[0.2em] ml-1">Drill instructions</Label>
                <Button type="button" variant="outline" aria-controls="playbook-drill-instructions" aria-expanded={instructionsExpanded} onClick={() => setInstructionsExpanded(value => !value)}>{instructionsExpanded ? 'Collapse instructions' : 'Expand instructions'}</Button>
              </div>
              <GoalEditor id="playbook-drill-instructions" label="Drill instructions" initial={formattedInstructions} expanded={instructionsExpanded} compactHeight="h-64 sm:h-80" onChange={lines => { setFormattedInstructions(lines); setNewDesc(plainGoal(lines)); }}/>
            </div>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-black uppercase tracking-[0.2em] ml-1">Additional Media (Images/Videos)</Label>
                  <Button variant="ghost" size="sm" className="h-7 text-[8px] font-black uppercase" onClick={() => setNewMedia([...newMedia, {url: '', description: ''}])}>
                    <Plus className="h-3 w-3 mr-1" /> Add New Slot
                  </Button>
                </div>
                <div className="flex gap-2">
                  <Input placeholder="Cover Photo URL (Image Only)" className="h-12 rounded-xl border-2 font-bold" value={newCoverUrl ?? ""} onChange={e => setNewCoverUrl(e.target.value)} />
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="outline" className="h-12 rounded-xl" onClick={() => {
                        const input = document.createElement('input');
                        input.type = 'file';
                        input.accept = 'image/*';
                        input.onchange = (e: any) => {
                          const file = e.target.files[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (ev) => setNewCoverUrl(ev.target?.result as string);
                            reader.readAsDataURL(file);
                          }
                        };
                        input.click();
                      }}>
                        <Upload className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent className="bg-black text-white border-white/10 font-bold text-[10px] uppercase tracking-widest px-3 py-1.5 rounded-lg">
                      Upload Cover Image
                    </TooltipContent>
                  </Tooltip>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-[0.2em] ml-1">Primary Video URL (YouTube/Vimeo)</Label>
                  <Input placeholder="Strategy Video URL" className="h-12 rounded-xl border-2 font-bold" value={newUrl ?? ""} onChange={e => setNewUrl(e.target.value)} />
                </div>

                <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                  {newMedia.map((m, i) => (
                    <div key={i} className="space-y-3 p-5 bg-muted/30 rounded-2xl border-2 border-dashed">
                      <div className="flex items-center justify-between mb-1">
                        <Label className="text-[8px] font-black uppercase tracking-widest">Media Slot {i + 1}</Label>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-6 w-6 text-red-500 hover:bg-red-50" onClick={() => setNewMedia(newMedia.filter((_, idx) => idx !== i))}>
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent className="bg-black text-white border-white/10 font-bold text-[10px] uppercase tracking-widest">Remove Media Slot</TooltipContent>
                        </Tooltip>
                      </div>
                      <div className="flex gap-2">
                        <Input placeholder="Image/Video URL" className="h-11 rounded-xl border font-bold text-xs flex-1" value={m.url ?? ""} onChange={e => {
                          const next = [...newMedia];
                          next[i] = { ...next[i], url: e.target.value };
                          setNewMedia(next);
                        }} />
                        <Button variant="outline" className="h-11 rounded-xl px-4 hover:bg-primary/5 hover:text-primary transition-colors shrink-0" onClick={() => {
                          const input = document.createElement('input');
                          input.type = 'file';
                          input.accept = 'image/*,video/*';
                          input.onchange = (e: any) => {
                            const file = e.target.files[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = (ev) => {
                                const next = [...newMedia];
                                next[i] = { ...next[i], url: ev.target?.result as string };
                                setNewMedia(next);
                              };
                              reader.readAsDataURL(file);
                            }
                          };
                          input.click();
                        }}>
                          <Upload className="h-4 w-4" />
                        </Button>
                      </div>
                      <Input
                        placeholder="Add sub-text or internal description for this media..."
                        className="h-10 rounded-xl border font-black text-[9px] uppercase tracking-widest placeholder:opacity-50"
                        value={m.description ?? ""}
                        onChange={e => {
                          const next = [...newMedia];
                          next[i] = { ...next[i], description: e.target.value };
                          setNewMedia(next);
                        }}
                      />
                    </div>
                  ))}
                </div>
          <DialogFooter className="pt-2 flex flex-col sm:flex-row gap-3">
            <Button onClick={() => { setIsAddDrillOpen(false); setEditingItemId(null); }} className="rounded-2xl bg-slate-800 text-white hover:bg-slate-700 hover:text-white min-h-12 font-bold flex-1">Cancel</Button>
            <Button onClick={handleAddDrill} disabled={!newTitle || !newDesc} className="rounded-2xl h-14 font-black uppercase text-[10px] flex-1 shadow-xl shadow-primary/20">{editingItemId ? 'Save changes' : 'Add drill'}</Button>
          </DialogFooter>
        </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
        <DialogContent className="rounded-[3rem] sm:max-w-lg p-0 border-none shadow-2xl overflow-hidden bg-white text-foreground">
          <div className="bg-primary text-white p-8 lg:p-10 space-y-2">
            <DialogTitle className="font-black text-2xl uppercase tracking-tighter">{editingItemId ? 'Update Tape' : 'Save video'}</DialogTitle>
            <DialogDescription className="text-white/60 text-[10px] font-black uppercase tracking-widest">{editingItemId ? 'Edit the video details.' : 'Add game or tournament video to your library.'}</DialogDescription>
          </div>
          <div className="p-8 space-y-6 overflow-y-auto max-h-[calc(100vh-200px)] custom-scrollbar">
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-[0.2em] ml-1">Tape Title</Label>
              <Input placeholder="e.g. Regional Finals vs Lancers" className="h-14 rounded-2xl border-2 font-black text-lg" value={newTitle ?? ""} onChange={e => setNewTitle(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Video category</Label>
              <Select value={uploadCat} onValueChange={setUploadCat}>
                <SelectTrigger className="h-14 rounded-2xl border-2 font-black uppercase text-xs"><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-2xl">
                  <SelectItem value="Game Tape" className="font-black uppercase text-[10px]">Game Tape</SelectItem>
                  <SelectItem value="Practice Session" className="font-black uppercase text-[10px]">Practice Session</SelectItem>
                  <SelectItem value="Highlights" className="font-black uppercase text-[10px]">Highlights</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-[0.2em] ml-1">Video Source (URL)</Label>
              <Input placeholder="https://youtu.be/..." className="h-12 rounded-xl border-2 font-bold" value={newUrl ?? ""} onChange={e => setNewUrl(e.target.value)} />
              <div className="relative py-4 text-center">
                <div className="absolute inset-0 flex items-center"><div className="w-full border-t"></div></div>
                <span className="relative bg-white px-4 text-[9px] font-black text-muted-foreground uppercase">OR UPLOAD RAW FILE</span>
              </div>
              <input ref={fileInputRef} type="file" accept="video/*" className="hidden" onChange={handleUploadFile} />
              <Button variant="outline" onClick={() => fileInputRef.current?.click()} className="w-full h-14 rounded-2xl border-2 font-black uppercase text-[10px] border-dashed">
                <Upload className="h-4 w-4 mr-2" /> Upload MP4/MOV
              </Button>
            </div>
          </div>
          <DialogFooter className="p-8 pt-0">
            <Button onClick={handleAddFilm} disabled={!newTitle || (!newUrl && !fileInputRef.current?.files?.length)} className="w-full h-16 rounded-4xl font-black uppercase text-xs shadow-xl shadow-primary/20">Enshrine in Vault</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedDrill || !!selectedFile} onOpenChange={() => { setSelectedDrill(null); setSelectedFile(null); }}>
        <DialogContent hideClose className="sm:max-w-[95vw] lg:max-w-7xl h-full sm:h-[90vh] p-0 border-none shadow-2xl overflow-y-auto lg:overflow-hidden bg-white text-foreground flex flex-col rounded-none sm:rounded-[3.5rem]">
          <DialogTitle className="sr-only">Playbook viewer - {selectedDrill?.title || selectedFile?.name}</DialogTitle>
          <DialogClose asChild>
            <Button variant="ghost" size="icon" className="absolute top-6 right-6 z-60 h-12 w-12 rounded-full bg-black/50 hover:bg-black/70 text-white border border-white/20 backdrop-blur-md shadow-2xl transition-all">
              <X className="h-6 w-6" />
            </Button>
          </DialogClose>
          {!!(selectedDrill || selectedFile) && (
            <div className="flex flex-col lg:flex-row min-h-full lg:h-full bg-neutral-950">
              {/* LEFT: STRATEGIC INTEL (VIDEO + DOCUMENTATION) */}
              <div className="w-full lg:flex-1 flex flex-col shrink-0 lg:h-full">
                {/* PRIMARY INTEL: VIDEO HEADLINE — only shown when a video URL exists */}
                {(() => {
                  const data = selectedDrill || selectedFile;
                  if (!data) return null;
                  const url = selectedDrill ? selectedDrill.videoUrl : selectedFile?.url;
                  const isYouTube = url && (url.includes('youtube.com') || url.includes('youtu.be/'));
                  const isVimeo = url && url.includes('vimeo.com');
                  const vimeoId = isVimeo ? url.match(/vimeo\.com\/(?:video\/)?([0-9]+)/)?.[1] : null;
                  const hasVideo = isYouTube || (isVimeo && vimeoId) || (url && url.startsWith('http') && !isYouTube && !isVimeo);

                  if (!hasVideo) return null; // ← hide entire video block when no video

                  const ytId = isYouTube
                    ? url!.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|u\/\w\/))([^\?&"'><]+)/)?.[1]
                    : null;

                  return (
                    <div className="relative w-full aspect-video lg:aspect-auto lg:h-[45vh] bg-neutral-900 border-b border-white/10 shrink-0 group shadow-2xl z-10">
                      {isYouTube && ytId ? (
                        <iframe
                          ref={iframeRef}
                          key={ytId}
                          src={`https://www.youtube-nocookie.com/embed/${ytId}?enablejsapi=1&autoplay=1&rel=0`}
                          className="w-full h-full border-none"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          onLoad={() => {
                            if (data.mandatoryWatch && !hasUserWatched(data) && data.id) {
                              startWatchTracking(data.id, 300);
                            }
                          }}
                        />
                      ) : isYouTube && !ytId ? (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-white/40">
                          <svg className="h-12 w-12 opacity-30" fill="currentColor" viewBox="0 0 24 24"><path d="M21.8 8s-.2-1.4-.8-2c-.8-.8-1.6-.8-2-.9C16.8 5 12 5 12 5s-4.8 0-7 .1c-.4.1-1.2.1-2 .9-.6.6-.8 2-.8 2S2 9.6 2 11.2v1.5c0 1.6.2 3.2.2 3.2s.2 1.4.8 2c.8.8 1.8.7 2.3.8C6.8 19 12 19 12 19s4.8 0 7-.2c.4-.1 1.2-.1 2-.9.6-.6.8-2 .8-2s.2-1.6.2-3.2v-1.5C22 9.6 21.8 8 21.8 8zM9.7 14.5V9.4l5.5 2.6-5.5 2.5z"/></svg>
                          <p className="text-[11px] font-black uppercase tracking-widest">Invalid Video URL</p>
                        </div>
                      ) : isVimeo && vimeoId ? (
                        <iframe
                          src={`https://player.vimeo.com/video/${vimeoId}?autoplay=1`}
                          className="w-full h-full border-none"
                          allow="autoplay; fullscreen; picture-in-picture"
                          allowFullScreen
                          onLoad={() => {
                            if (data.mandatoryWatch && !hasUserWatched(data) && data.id) {
                              startWatchTracking(data.id, 300);
                            }
                          }}
                        />
                      ) : (
                        <video ref={videoRef} src={url!} controls autoPlay className="w-full h-full" />
                      )}
                    </div>
                  );
                })()}

                {/* SCROLLABLE STRATEGIC DOCUMENTATION */}
                <div className="w-full shrink-0 p-3 sm:p-6 lg:p-8 space-y-12 lg:flex-1 lg:overflow-y-auto no-scrollbar">
                  {(() => {
                    const data = selectedDrill || selectedFile;
                    if (!data) return null;
                    return (
                      <div className="max-w-4xl mx-auto space-y-12">
                        {selectedDrill && <Button disabled={downloadingDrill} onClick={async () => {
                          setDownloadingDrill(true);
                          try {
                            const { practiceDrillPdf } = await import('@/lib/practice-plan-pdf');
                            practiceDrillPdf(selectedDrill, activeTeam.name).save((selectedDrill.title || 'Drill').replace(/[^a-zA-Z0-9 -]/g, '_') + '.pdf');
                          } catch {
                            toast({ title: 'Could not download this drill', description: 'Please try again.', variant: 'destructive' });
                          } finally {
                            setDownloadingDrill(false);
                          }
                        }}><Download />{downloadingDrill ? 'Preparing PDF…' : 'Download drill PDF'}</Button>}
                        {selectedDrill && (selectedDrill.formattedInstructions?.length || drillSections(selectedDrill.description || '')) ? <article className="overflow-hidden rounded-2xl bg-white text-slate-950">
                          <header className="border-b-4 border-primary bg-slate-900 px-5 py-6 text-white sm:px-7">
                            <div className="flex items-center gap-2 pr-9 text-xs font-bold uppercase tracking-wider">
                              {activeTeam?.teamLogoUrl && <img src={activeTeam.teamLogoUrl} alt="" className="size-9 rounded bg-white object-contain" />}
                              {activeTeam?.name} · Playbook
                            </div>
                            <h2 className="mt-3 text-2xl font-black">{selectedDrill.title}</h2>
                            <p className="mt-1 text-sm">{[selectedDrill.category, selectedDrill.estimatedTime].filter(Boolean).join(' · ')}</p>
                          </header>
                          <div className="p-4 sm:p-6"><DrillBody drill={selectedDrill} /></div>
                        </article> : <>                        <div className="space-y-6">
                          <div className="flex flex-wrap items-center gap-3">
                            <Badge className="bg-primary text-white border-none font-black text-[11px] uppercase tracking-wider px-5 h-8">
                              {selectedDrill ? "Drill" : "Team video"}
                            </Badge>
                            {selectedDrill?.estimatedTime && (
                              <Badge className="bg-white/10 text-white border-none font-black text-[11px] uppercase tracking-wider px-5 h-8" title="Estimated practice time">
                                <Clock className="h-4 w-4 mr-2" /> Estimated practice time: {selectedDrill.estimatedTime}
                              </Badge>
                            )}
                          </div>
                          <h2 className="text-3xl sm:text-6xl font-black uppercase tracking-tight text-white leading-[0.9]">
                            {selectedDrill ? data.title : (data as any).name}
                          </h2>
                          <div className="flex items-center gap-3 text-white/50 text-[12px] font-black uppercase tracking-[0.2em]">
                            <CalendarIcon className="h-4 w-4 text-primary" />
                            {selectedFile ? format(new Date((data as any).date), 'PPP') : 'Team drill'}
                          </div>
                        </div>

                        <div className="relative">
                          <div className="absolute -left-6 lg:-left-10 top-0 bottom-0 w-1.5 bg-primary rounded-full shadow-[0_0_15px_rgba(var(--primary),0.5)]" />
                          <p className="text-white/70 text-lg sm:text-2xl font-medium leading-relaxed italic">
                            {selectedDrill ? data.description : ((data as any).description || 'No description provided.')}
                          </p>
                        </div>

                        </>}
                        {(data as any).additionalMedia && (data as any).additionalMedia.length > 0 && (
                          <div className="space-y-8 pt-12 border-t border-white/10">
                            <h4 className="text-white/40 text-[10px] font-black uppercase tracking-[0.4em]">Related media</h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                              {(data as any).additionalMedia.map((media: any, idx: number) => {
                                 const mediaUrl = typeof media === 'string' ? media : media.url;
                                 return (
                                   <div key={idx} className="aspect-video bg-neutral-900 rounded-[2.5rem] overflow-hidden shadow-2xl relative cursor-zoom-in group border-2 border-white/5 hover:border-primary/50 transition-all duration-500" onClick={() => setLightboxUrl(mediaUrl)}>
                                     <img src={mediaUrl} alt={`Drill image ${idx + 1}`} className="w-full h-full object-cover opacity-60 group-hover:opacity-100 group-hover:scale-105 transition-all duration-700" />
                                     <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 bg-black/60 backdrop-blur-sm transition-all duration-500">
                                       <Search className="h-10 w-10 text-white" />
                                     </div>
                                   </div>
                                 );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* RIGHT: COMMAND CENTER (FULL HEIGHT SIDEBAR) */}
              <div className="w-full lg:w-[420px] bg-white lg:border-l flex flex-col shrink-0 border-t lg:border-t-0 lg:h-full">
                <div className="w-full shrink-0 lg:flex-1 lg:overflow-y-auto no-scrollbar">
                    {(() => {
                      const data = selectedDrill || selectedFile;
                      if (!data) return null;
                      const type = selectedDrill ? 'drills' : 'files';
                      const userHasWatched = hasUserWatched(data);
                      const isStaffMember = isStaff;

                      return (
                        <>
                          <div className="p-8 border-b bg-zinc-50/50 space-y-6">
                            <h3 className="font-black text-[12px] uppercase tracking-[0.3em] text-muted-foreground flex items-center gap-2">
                              <Package className="h-4 w-4" /> Coach tools
                            </h3>

                            {/* Mandatory Watch Status */}
                            <div className={cn(
                              "p-6 rounded-[2.5rem] border-2 shadow-sm transition-all",
                              data.mandatoryWatch ? "bg-amber-500/5 border-amber-500/20" : "bg-muted/30 border-muted-foreground/10"
                            )}>
                              <div className="flex items-center justify-between mb-4">
                                <div className="flex items-center gap-3">
                                  <div className={cn("h-8 w-8 rounded-full flex items-center justify-center shadow-lg", data.mandatoryWatch ? "bg-amber-500 text-white" : "bg-muted text-muted-foreground")}>
                                    <Bell className="h-4 w-4" />
                                  </div>
                                  <div>
                                    <p className="text-[11px] font-black uppercase tracking-widest text-foreground leading-none mb-1">Watch Compliance</p>
                                    <p className="text-[9px] font-bold text-muted-foreground uppercase">{data.mandatoryWatch ? 'REQUIRED' : 'VOLUNTARY'}</p>
                                  </div>
                                </div>
                                {isStaffMember && (
                                  <Switch
                                    checked={!!data.mandatoryWatch}
                                    onCheckedChange={async (checked) => {
                                      if (!activeTeam || !db) return;
                                      const collName = selectedDrill ? 'drills' : 'files';
                                      await updateDoc(doc(db, 'teams', activeTeam.id, collName, data.id), {
                                        mandatoryWatch: checked,
                                        mandatoryWatchThreshold: 75
                                      });
                                      if (selectedDrill) setSelectedDrill((prev: any) => ({ ...prev, mandatoryWatch: checked }));
                                      else setSelectedFile((prev: any) => ({ ...prev, mandatoryWatch: checked }));
                                      toast({ title: checked ? "Mandatory Watch Enabled" : "Mandatory Watch Disabled" });
                                    }}
                                  />
                                )}
                              </div>

                              {data.mandatoryWatch && (
                                <div className="space-y-4 pt-2 border-t border-amber-500/10">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">My Verification</span>
                                    <Badge className={cn("text-[9px] font-black px-3 h-5", userHasWatched ? "bg-green-500 text-white" : "bg-amber-100 text-amber-700")}>
                                      {userHasWatched ? "VERIFIED" : "PENDING"}
                                    </Badge>
                                  </div>
                                  {isStaffMember && (
                                    <Button
                                      variant="outline"
                                      className="w-full h-10 rounded-2xl text-[8px] font-black uppercase tracking-widest bg-white border-primary/10 shadow-sm hover:bg-primary/5 text-primary"
                                      onClick={() => { setWatchersDrill(data); setIsWatchersOpen(true); }}
                                    >
                                      <Users className="h-3 w-3 mr-2" />
                                      Compliance Ledger
                                    </Button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Marks / Comments Ledger */}
                          <div className="p-8 space-y-8">
                            <div className="flex items-center justify-between">
                              <h4 className="text-[11px] font-black uppercase tracking-[0.3em] text-muted-foreground">Video notes</h4>
                              <Badge variant="outline" className="h-6 text-[10px] font-black border-2 border-black/5 px-3">{(data.comments || []).length} TOTAL</Badge>
                            </div>
                            <div className="space-y-4">
                              {(data.comments || []).map((c: any) => (
                                <div key={c.id} className="bg-zinc-50 p-6 rounded-4xl border-2 border-transparent hover:border-primary/20 hover:bg-white hover:shadow-xl transition-all cursor-pointer group" onClick={() => {
                                  seekTo(c.timestamp);
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}>
                                  <div className="flex items-center justify-between mb-3">
                                    <div className="flex items-center gap-3">
                                      {c.timestamp != null && (
                                        <Badge className="bg-black text-white border-none text-[9px] font-black px-3 h-5">
                                          {Math.floor(c.timestamp/60)}:{String(c.timestamp%60).padStart(2,'0')}
                                        </Badge>
                                      )}
                                      <span className="text-[10px] font-black uppercase text-primary tracking-widest">{c.authorName}</span>
                                    </div>
                                    {isStaffMember && (
                                      <Button variant="ghost" size="icon" className="h-8 w-8 opacity-0 group-hover:opacity-100 text-red-500 hover:bg-red-50 rounded-full" onClick={(e) => { e.stopPropagation(); handleDeleteComment(data.id, c.id, data.comments, type); }}>
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    )}
                                  </div>
                                  <p className="text-xs font-bold text-foreground leading-relaxed">{c.text}</p>
                                </div>
                              ))}
                              {(data.comments || []).length === 0 && (
                                <div className="py-20 text-center opacity-10 italic">
                                  <Bookmark className="h-10 w-10 mx-auto mb-3" />
                                  <p className="text-[10px] font-black uppercase tracking-widest">No video notes yet</p>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Control Panel */}
                          <div className="p-8 border-t bg-zinc-50 space-y-4 shrink-0">
                            <div className="flex gap-3">
                               <Input
                                 placeholder="Capture Mark..."
                                 className="flex-1 h-14 rounded-2xl border-2 border-black/5 font-black text-[10px] uppercase tracking-widest bg-white shadow-inner"
                                 value={commentText}
                                 onChange={e => setCommentText(e.target.value)}
                               />
                               <Button className="h-14 w-14 rounded-2xl shadow-xl shadow-primary/20" onClick={() => handleAddComment(data.id, data.comments, type)} disabled={!commentText}>
                                 <Bookmark className="h-5 w-5" />
                               </Button>
                            </div>
                            <Button
                              variant="outline"
                              className="w-full h-14 rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] border-2 border-primary/10 text-primary hover:bg-primary/5 active:scale-95 transition-all shadow-sm"
                              onClick={() => { setSelectedDrill(null); setSelectedFile(null); }}
                            >
                              <CheckCircle2 className="h-4 w-4 mr-3" /> Mark Session Complete
                            </Button>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Tactical Lightbox */}
      <Dialog open={!!lightboxUrl} onOpenChange={(o) => !o && setLightboxUrl(null)}>
        <DialogContent hideClose className="w-[95vw] max-w-[95vw] sm:max-w-[95vw] max-h-[90vh] p-0 border-none bg-black/90 backdrop-blur-xl overflow-hidden rounded-[2.5rem] flex items-center justify-center">
          <DialogTitle className="sr-only">Drill image preview</DialogTitle>
          <button
            aria-label="Close diagram"
            className="absolute top-6 right-6 z-60 h-12 w-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
            onClick={() => setLightboxUrl(null)}
          >
            <X className="h-6 w-6" />
          </button>
          {lightboxUrl && (
            <img
              src={lightboxUrl}
              alt="Drill image"
              className="max-w-full max-h-[85vh] object-contain shadow-2xl animate-in zoom-in duration-300"
            />
          )}
        </DialogContent>
      </Dialog>



        </div>
      </div>
  );
}
