"use client";
import { PlayerGameStats } from '@/components/game-stats/TeamGameStats';
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useTeam, Member, RecruitingProfile, AthleticMetrics, PlayerStat, PlayerEvaluation, RecruitingContact, PlayerVideo, VideoComment } from '@/components/providers/team-provider';
import { uploadScopedMedia, deleteScopedMedia, mediaReadUrl, mediaPathFromUrl } from '@/lib/media-client';
import { Plus, Trash2, Target, ChevronLeft, ChevronRight, Edit3, Download, Play, CheckCircle2, Sparkles, ShieldCheck, Bookmark, Users, Loader2, ShieldAlert, Trophy, Video, ExternalLink, BarChart2, Star, History, X, Save, Link as LinkIcon, Zap, Link2, Upload, Lock, Unlock, Camera, MapPin, Mail } from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription, DialogClose } from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { RASTER_IMAGE_ACCEPT, validateRasterImage } from '@/lib/storage-upload-policy';
import { parsePracticeTimestamp, validatePracticeFilmFile, validatePracticeUrl } from '@/lib/practice-content-policy';
import { Slider } from '@/components/ui/slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { isProspectActivated } from '@/lib/prospect-activation';
import { getAuthToken, authHeader } from '@/lib/client-auth';
import { useAuth } from '@/firebase';

export default function RecruitingProfileManager({ member }: { member: Member }) {
  const { 
    getRecruitingProfile, updateRecruitingProfile, getAthleticMetrics, 
    updateAthleticMetrics, getPlayerStats, addPlayerStat, deletePlayerStat,
    getEvaluations, addEvaluation, getRecruitingContact, updateRecruitingContact,
    getPlayerVideos, addPlayerVideo, updatePlayerVideo, deletePlayerVideo, toggleRecruitingProfile,
    updatePlayerStat, getStaffEvaluation, storage, db, updateMember,
    activeTeam: currentSquad, user, isStaff
  } = useTeam();
  const auth = useAuth();
  const [skillInput, setSkillInput] = useState('');
  const [achievementInput, setAchievementInput] = useState('');

  const [profile, setProfile] = useState<Partial<RecruitingProfile>>({});
  const [metrics, setMetrics] = useState<Partial<AthleticMetrics>>({});
  const [stats, setStats] = useState<PlayerStat[]>([]);
  const [evals, setEvaluations] = useState<PlayerEvaluation[]>([]);
  const [staffNote, setStaffNote] = useState('');
  const [contact, setContact] = useState<Partial<RecruitingContact>>({});
  const [videos, setVideos] = useState<PlayerVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [isAddFilmOpen, setIsAddFilmOpen] = useState(false);
  const [filmTitle, setFilmTitle] = useState('');
  const [filmUrl, setFilmUrl] = useState('');
  const [selectedFilmFile, setSelectedFilmFile] = useState<File | null>(null);
  const [filmType, setFilmType] = useState('Highlight');
  const [selectedVideo, setSelectedVideo] = useState<PlayerVideo | null>(null);
  const [newComment, setNewComment] = useState('');
  const [commentTimestamp, setCommentTimestamp] = useState('');
  const [editingVideoId, setEditingVideoId] = useState<string | null>(null);
  const [editingTitleValue, setEditingTitleValue] = useState('');
  const [currentSegmentIndex, setCurrentSegmentIndex] = useState(0);
  const [manualSeekTime, setManualSeekTime] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const watchProgressSavedRef = useRef<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isRepairingIdentity, setIsRepairingIdentity] = useState(false);
  const [deletedStatIds, setDeletedStatIds] = useState<string[]>([]);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [activeTeam] = useState(user?.clubName || 'Elite Academy'); // Fallback for prominent display
  const [photos, setPhotos] = useState<string[]>([]);
  const scoutPortalEnabled = isProspectActivated(profile);
  const loadData = useCallback(async (isSilent = false) => {
    if (!member.playerId) {
      setLoading(false);
      return;
    }
    if (!isSilent) setLoading(true);
    try {
      const [p, m, s, e, c, v, sn] = await Promise.all([
        getRecruitingProfile(member.playerId),
        getAthleticMetrics(member.playerId),
        getPlayerStats(member.playerId),
        getEvaluations(member.playerId),
        getRecruitingContact(member.playerId),
        getPlayerVideos(member.playerId),
        getStaffEvaluation(member.id)
      ]);
      if (p) {
        setProfile(p);
        // Combine profile gallery URLs + photo-type video URLs into a flat string array
        const pPhotos: string[] = p.photos || [];
        const subPhotos: string[] = (v || []).filter(vid => vid.type === 'photo').map(vid => vid.url);
        setPhotos([...pPhotos, ...subPhotos]);
      }
      if (m) setMetrics(m);
      setStats(s || []);
      if (c) setContact(c);
      if (e) setEvaluations(e);
      if (v) setVideos(v || []);
      setStaffNote(sn || '');
    } catch (error) {
      console.error("Error loading athlete pack:", error);
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, [member.id, member.playerId, getRecruitingProfile, getAthleticMetrics, getPlayerStats, getEvaluations, getRecruitingContact, getPlayerVideos, getStaffEvaluation]);


  useEffect(() => { loadData(); }, [loadData]);

  const repairIdentityLink = async () => {
    if (!currentSquad?.id || !auth) return;
    setIsRepairingIdentity(true);
    try {
      const token = await getAuthToken(auth);
      const response = await fetch('/api/teams/repair-player-links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader(token) },
        body: JSON.stringify({ teamId: currentSquad.id, memberId: member.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to create the player profile.');
      const playerId = result.repairs?.[0]?.playerId;
      if (!playerId) throw new Error('The athlete did not need repair, or is no longer active.');
      await updateMember(member.id, { playerId });
      toast({ title: 'Player profile linked', description: `${member.name} is ready for Talent Center.` });
      window.location.reload();
    } catch (error: any) {
      toast({ title: 'Profile link repair failed', description: error.message || 'Please try again.', variant: 'destructive' });
    } finally {
      setIsRepairingIdentity(false);
    }
  };

  // EFFECTIVE SEEKING LOGIC: Ensures the video always jumps to the correct highlight/timestamp
  useEffect(() => {
    if (selectedVideo && videoRef.current) {
      const v = videoRef.current;
      let targetTime = 0;

      if (manualSeekTime !== null) {
        targetTime = manualSeekTime;
      } else if (selectedVideo.segments && selectedVideo.segments.length > 0) {
        targetTime = selectedVideo.segments[currentSegmentIndex].start;
      } else if (selectedVideo.startAt) {
        targetTime = selectedVideo.startAt;
      }

      // Only seek if the difference is meaningful (prevents jitter)
      if (Math.abs(v.currentTime - targetTime) > 0.5) {
        v.currentTime = targetTime;
        v.play().catch(() => {}); // Auto-play on seek if possible
      }
    }
  }, [selectedVideo, manualSeekTime, currentSegmentIndex]);

  const handleUpdateProfile = async () => {
    if (!member.playerId) {
      toast({ 
        title: "Synchronization Identity Failure", 
        description: "Athlete identity (playerId) not found. Verify this athlete is correctly assigned in the roster.", 
        variant: "destructive" 
      });
      console.warn("Recruiting sync failed: No playerId for member", member);
      return;
    }
    
    setIsSyncing(true);
    console.log("Initiating pack synchronization for player:", member.playerId);

    const safetyTimeoutId = setTimeout(() => {
      setIsSyncing(prev => {
        if (prev) {
          console.warn("Recruiting sync safety timeout triggered.");
          toast({
            title: "Synchronization Latency",
            description: "The cloud update is taking longer than expected. Please verify your connection or try again shortly.",
            variant: "destructive"
          });
          return false;
        }
        return false;
      });
    }, 15000); // 15s hard reset

    try {
      const isEnabled = isProspectActivated(profile);
      
      const updatePromises = [
        updateRecruitingProfile(member.playerId, { 
          ...profile, 
          graduationYear: profile.graduationYear ? Number(profile.graduationYear) : undefined,
          academicGPA: profile.academicGPA ? Number(profile.academicGPA) : undefined,
          photos: photos // already string[]
        }),
        updateAthleticMetrics(member.playerId, {
          ...metrics,
          graduationYear: profile.graduationYear ? Number(profile.graduationYear) : undefined,
          academicGPA: profile.academicGPA ? Number(profile.academicGPA) : undefined
        }),
        updateRecruitingContact(member.playerId, contact),
        toggleRecruitingProfile(member.playerId, isEnabled),
        ...stats.map(s => {
          if (s.id.startsWith('temp_')) {
            const { id, ...data } = s;
            return addPlayerStat(member.playerId as string, data);
          }
          return updatePlayerStat(member.playerId as string, s.id, s);
        }),
        ...deletedStatIds.map(id => deletePlayerStat(member.playerId as string, id))
      ];
      
      await Promise.all(updatePromises);
      
      clearTimeout(safetyTimeoutId);
      setDeletedStatIds([]);
      console.log("Recruiting pack synchronization successfully persisted.");
      
      toast({
        title: "Recruiting Pack Synchronized",
        description: `Institutional repository for ${member.name} has been updated in the cloud registry.`,
      });
      
      setIsEditing(false);
      await loadData(true);
    } catch (error: any) {
      clearTimeout(safetyTimeoutId);
      console.error("Recruiting synchronization failed:", error);
      toast({
        title: "Pack Sync Failed",
        description: error.message || "An unexpected latency error occurred. Attempting to restore connection...",
        variant: "destructive",
      });
    } finally {
      clearTimeout(safetyTimeoutId);
      setIsSyncing(false);
    }
  };

  const handleDeleteVideo = async (videoId: string) => {
    if (!member.playerId || !confirm("Are you sure you want to delete this clip?")) return;
    try {
      const video = videos.find(item => item.id === videoId);
      if (video?.storagePath) await deleteScopedMedia(video.storagePath,await getAuthToken(auth));
      await deletePlayerVideo(member.playerId, videoId);
      setVideos(prev => prev.filter(v => v.id !== videoId));
      toast({ title: "Clip Deleted", description: "The tactical asset has been removed from the library." });
    } catch (err: any) {
      toast({ title: "Delete Failed", description: err.message, variant: "destructive" });
    }
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !member.playerId) return;
    const validationError = validateRasterImage(file);
    if (validationError) {
      toast({ title: "Invalid Image", description: validationError, variant: "destructive" });
      e.target.value = '';
      return;
    }
    
    try {
      toast({ title: "Uploading Photo", description: "Adding archival asset to pack..." });
      const fileName = `manual_${crypto.randomUUID()}`;
      const uploaded=await uploadScopedMedia(`players/${member.playerId}/thumbnails/${fileName}`,file,await getAuthToken(auth));
      const url=uploaded.url;
      
      const newPhotos = [...photos, url];
      setPhotos(newPhotos);
      await updateRecruitingProfile(member.playerId, { photos: newPhotos });
    } catch (err: any) {
      toast({ title: "Upload Failed", description: err.message, variant: "destructive" });
    }
  };

  const handleDeletePhoto = async (photoUrl: string) => {
    if (!member.playerId || !confirm("Delete this photo from the gallery?")) return;
    try {
      const objectPath=mediaPathFromUrl(photoUrl,storage.app.options.storageBucket);
      if(objectPath)await deleteScopedMedia(objectPath,await getAuthToken(auth));
      const newPhotos = photos.filter(p => p !== photoUrl);
      await updateRecruitingProfile(member.playerId, { photos: newPhotos });
      setPhotos(newPhotos);
      
      toast({ title: "Photo Removed", description: "Gallery asset updated successfully." });
    } catch (err: any) {
      toast({ title: "Removal Failed", description: err.message, variant: "destructive" });
    }
  };

  const handleAddFilm = async () => {
    if (!member.playerId || !filmUrl || !filmTitle.trim()) return;
    
    setIsSyncing(true);
    let finalUrl = filmUrl;
    let thumbnailUrl = null;
    let uploadedStoragePath: string | null = null;

    try {
      // 1. If it's a local file, upload it first
      if (selectedFilmFile) {
        const fileError = validatePracticeFilmFile(selectedFilmFile);
        if (fileError) throw new Error(fileError);
        toast({ title: "Syncing Video Resource", description: "Archiving high-fidelity tactical asset to cloud storage..." });
        const fileName = `${Date.now()}_${selectedFilmFile.name.replace(/[^A-Za-z0-9_.-]/g,'_').slice(0,100)}`;
        const storagePath = `players/${member.playerId}/videos/${fileName}`;
        uploadedStoragePath = storagePath;
        finalUrl = (await uploadScopedMedia(storagePath,selectedFilmFile,await getAuthToken(auth))).url;
        await addPlayerVideo(member.playerId, {
          title: filmTitle.trim(), url: finalUrl, storagePath, type: filmType, comments: [],
        });
      } else {
        const urlError = validatePracticeUrl(filmUrl);
        if (urlError) throw new Error(urlError);
        // 2. Auto-detect YouTube thumbnail for links
        const ytMatch = filmUrl.match(/^.*(?:(?:youtu\.be\/|v\/|vi\/|u\/\w\/|embed\/|shorts\/)|(?:(?:watch)?\?v(?:i)?=|\&v(?:i)?=))([^#\&\?]{11}).*/);
        if (ytMatch && ytMatch[1]) {
          thumbnailUrl = `https://i.ytimg.com/vi/${ytMatch[1]}/hqdefault.jpg`;
        }
        await addPlayerVideo(member.playerId, {
          title: filmTitle.trim(), url: finalUrl, thumbnailUrl: thumbnailUrl ?? undefined, type: filmType, comments: [],
        });
      }

      setFilmTitle(''); setFilmUrl(''); setFilmType('Highlight'); setSelectedFilmFile(null);
      setIsAddFilmOpen(false);
      await loadData();
      toast({ title: "Film Archived", description: `${filmTitle || 'Clip'} added to highlight reel.` });
    } catch (err: any) {
      if (uploadedStoragePath) await deleteScopedMedia(uploadedStoragePath,await getAuthToken(auth)).catch(() => {});
      toast({ title: "Archival Failed", description: err.message, variant: "destructive" });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleEditVideoTitle = (v: PlayerVideo) => {
    setEditingVideoId(v.id);
    setEditingTitleValue(v.title);
  };

  const saveVideoTitle = async (v: PlayerVideo) => {
    if (!member.playerId) return;
    await updatePlayerVideo(member.playerId, v.id, { title: editingTitleValue });
    setEditingVideoId(null);
    await loadData();
    toast({ title: 'Title Updated' });
  };



  if (loading) return <div className="p-12 text-center animate-pulse"><Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" /><p className="text-[10px] font-black uppercase mt-4">Opening folder…</p></div>;

  if (!member.playerId) {
    return (
      <div className="h-full min-h-[400px] flex flex-col items-center justify-center text-center space-y-6 bg-muted/10 border-2 border-dashed rounded-[3rem] p-10">
        <ShieldAlert className="h-16 w-16 text-destructive opacity-40" />
        <div>
          <h3 className="text-xl font-black uppercase">Identity Link Missing</h3>
          <p className="text-xs font-bold uppercase tracking-widest mt-1 text-muted-foreground max-w-xs mx-auto">
            This roster record predates its player profile. Create the secure link to use Talent Center.
          </p>
        </div>
        <Button onClick={repairIdentityLink} disabled={isRepairingIdentity} className="rounded-xl font-black uppercase text-[10px] tracking-widest">
          {isRepairingIdentity ? <><Loader2 className="h-4 w-4 animate-spin" /> Linking...</> : <><Link2 className="h-4 w-4" /> Create Player Profile</>}
        </Button>
      </div>
    );
  }

  const activeSport = profile.typeOfSport || 'Baseball';
  const customStats = metrics.customStats || [];

  const onChangeMetric = (key: string, v: string) => setMetrics({ ...metrics, [key]: parseFloat(v) || 0 });
  const onChangeTextMetric = (key: string, v: string) => setMetrics({ ...metrics, [key]: v });
  
  const addCustomStat = () => setMetrics({...metrics, customStats: [...customStats, { label: '', value: '' }]});
  const updateCustomStat = (index: number, field: 'label' | 'value', val: string) => {
    const newStats = [...customStats];
    newStats[index][field] = val;
    setMetrics({...metrics, customStats: newStats});
  };
  const removeCustomStat = (index: number) => {
    const newStats = [...customStats];
    newStats.splice(index, 1);
    setMetrics({...metrics, customStats: newStats});
  };

  const updateStat = (id: string, field: string, val: any) => {
    setStats(stats.map(s => s.id === id ? { ...s, [field]: val } : s));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validationError = validateRasterImage(file);
    if (validationError) {
      toast({ title: "Invalid Image", description: validationError, variant: "destructive" });
      e.target.value = '';
      return;
    }

    toast({ title: "Uploading Avatar", description: "Syncing to secure storage..." });

    try {
      if(!member.playerId)throw Error('Player identity is unavailable.');
      const uploaded=await uploadScopedMedia(`players/${member.playerId}/avatar/avatar_${crypto.randomUUID()}`,file,await getAuthToken(auth));
      await updateRecruitingProfile(member.playerId,{photoURL:uploaded.url});
      setProfile({ ...profile, photoURL: uploaded.url });
      toast({ title: "Avatar Updated ✓", description: "Profile photo synced to cloud storage." });
    } catch (err: any) {
      toast({ title: "Upload Failed", description: err.message || "Could not process the image.", variant: "destructive" });
    } finally {
      e.target.value='';
    }
  };


  const handleGalleryUpload = handleUploadPhoto;

   const handleTacticalDownload = async (video: PlayerVideo) => {
     if (!video.url || video.url.includes('youtube.com') || video.url.includes('youtu.be')) {
        toast({ title: "Compatibility Error", description: "Direct trimming for external platforms is restricted. View segment in-player instead.", variant: "destructive" });
        return;
     }

     const start = video.startAt || 0;
     const end = video.endAt || 0;
     if (end <= start) {
        toast({ title: "Data Error", description: "Invalid tactical boundaries detected." });
        return;
     }

     toast({ title: "Initializing Trimmer", description: "Preparing athletic segment for physical export..." });

     try {
       const v = document.createElement('video');
       v.crossOrigin = "anonymous";
       v.src = mediaReadUrl(video.url.split('#')[0],storage.app.options.storageBucket)!;
       v.muted = true;
       v.currentTime = start;
       
       await new Promise((resolve) => { v.oncanplay = resolve; });
       
       const stream = (v as any).captureStream();
       let mimeType = 'video/webm;codecs=vp9';
       if (!MediaRecorder.isTypeSupported(mimeType)) {
         mimeType = 'video/webm';
         if (!MediaRecorder.isTypeSupported(mimeType)) {
           mimeType = ''; // Let browser decide
         }
       }
       
       const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : {});
       const chunks: Blob[] = [];

       recorder.ondataavailable = (e) => chunks.push(e.data);
       recorder.onstop = () => {
         const blob = new Blob(chunks, { type: 'video/webm' });
         const url = URL.createObjectURL(blob);
         const a = document.createElement('a');
         a.href = url;
         a.download = `Tactical_${video.title.replace(/\s+/g, '_')}.webm`;
         document.body.appendChild(a);
         a.click();
         document.body.removeChild(a);
         toast({ title: "Export Complete", description: "Clipped segment successfully archived to local storage." });
       };

       v.play();
       recorder.start();

       const interval = setInterval(() => {
         if (v.currentTime >= end) {
           clearInterval(interval);
           recorder.stop();
           v.pause();
         }
       }, 500);

     } catch (err) {
       console.error("Transcoding failed:", err);
       toast({ title: "Export Failed", description: "Browser security (CORS) or resource constraints blocked the tactical record. Downloading full source instead.", variant: "destructive" });
       // Fallback to full download
       const a = document.createElement('a');
       a.href = mediaReadUrl(video.url,storage.app.options.storageBucket)!;
       a.download = video.title + '.mp4';
       a.click();
     }
   };

  const removePhoto = async (index: number) => {
    if (!member.playerId) return;
    const newPhotos = [...photos];
    newPhotos.splice(index, 1);
    setPhotos(newPhotos);
    await updateRecruitingProfile(member.playerId, { photos: newPhotos });
    toast({ title: "Photo Removed" });
  };

  const handleAddStatRow = async () => {
    if (!member.playerId) return;
    const newStat: PlayerStat = { 
      id: `temp_${Date.now()}`,
      season: new Date().getFullYear().toString(), 
      gamesPlayed: 0, 
      points: 0, 
      assists: 0, 
      efficiency: 0,
      playerId: member.playerId
    };
    setStats([...stats, newStat]);
  };

  const handleDeleteStat = async (id: string) => {
    if (!member.playerId) return;
    
    if (!id.startsWith('temp_')) {
      setDeletedStatIds(prev => [...prev, id]);
    }
    
    setStats(stats.filter(s => s.id !== id));
  };


  const getSportFields = () => {
    switch (activeSport) {
      case 'Baseball': return [
        { key: 'sixtyYardDash', label: '60yd Dash (s)', type: 'number' },
        { key: 'exitVelo', label: 'Exit Velo (mph)', type: 'number' },
        { key: 'throwingVelo', label: 'Throw Velo (mph)', type: 'number' },
        { key: 'popTime', label: 'Pop Time (s)', type: 'number' },
        { key: 'pitchVelo', label: 'Pitch Velo (mph)', type: 'number' },
        { key: 'spinRate', label: 'Spin Rate (rpm)', type: 'number' },
        { key: 'batSpeed', label: 'Bat Speed (mph)', type: 'number' },
        { key: 'launchAngle', label: 'Launch Angle (°)', type: 'number' },
        { key: 'sprintHome', label: 'Home to 1st (s)', type: 'number' },
        { key: 'verticalJump', label: 'Vertical Jump (in)', type: 'number' },
        { key: 'infielderRangeScore', label: 'Fielding Range (1-10)', type: 'number' },
        { key: 'caughtStealingPct', label: 'CS% (Catchers)', type: 'number' },
      ];
      case 'Softball': return [
        { key: 'sixtyYardDash', label: '60yd Dash (s)', type: 'number' },
        { key: 'exitVelo', label: 'Exit Velo (mph)', type: 'number' },
        { key: 'throwingVelo', label: 'Throw Velo (mph)', type: 'number' },
        { key: 'popTime', label: 'Pop Time (s)', type: 'number' },
        { key: 'pitchSpeed', label: 'Pitch Speed (mph)', type: 'number' },
        { key: 'spinRate', label: 'Spin Rate (rpm)', type: 'number' },
        { key: 'batSpeed', label: 'Bat Speed (mph)', type: 'number' },
        { key: 'launchAngle', label: 'Launch Angle (°)', type: 'number' },
        { key: 'sprintHome', label: 'Home to 1st (s)', type: 'number' },
        { key: 'verticalJump', label: 'Vertical Jump (in)', type: 'number' },
      ];
      case 'Basketball': return [
        { key: 'verticalJump', label: 'Vertical Jump (in)', type: 'number' },
        { key: 'standingReach', label: 'Standing Reach (in)', type: 'number' },
        { key: 'wingspan', label: 'Wingspan (in)', type: 'number' },
        { key: 'laneAgility', label: 'Lane Agility (s)', type: 'number' },
        { key: 'threeQuarterSprint', label: '3/4 Court Sprint (s)', type: 'number' },
        { key: 'benchPress', label: 'Bench Press (reps)', type: 'number' },
        { key: 'fortyYardDash', label: '40yd Dash (s)', type: 'number' },
        { key: 'freeThrowPct', label: 'Free Throw % (practice)', type: 'number' },
        { key: 'threePtRange', label: '3PT Range (ft)', type: 'number' },
        { key: 'handSize', label: 'Hand Size (in)', type: 'number' },
      ];
      case 'Slowpitch': return [
        { key: 'exitVelo', label: 'Exit Velo (mph)', type: 'number' },
        { key: 'batSpeed', label: 'Bat Speed (mph)', type: 'number' },
        { key: 'sixtyYardDash', label: '60yd Dash (s)', type: 'number' },
        { key: 'throwingVelo', label: 'Throw Velo (mph)', type: 'number' },
        { key: 'launchAngle', label: 'Launch Angle (°)', type: 'number' },
        { key: 'sprintHome', label: 'Home to 1st (s)', type: 'number' },
        { key: 'fieldingRange', label: 'Fielding Range', type: 'number' },
        { key: 'armStrength', label: 'Arm Strength', type: 'number' },
        { key: 'verticalJump', label: 'Vertical Jump (in)', type: 'number' },
        { key: 'reactionTime', label: 'Reaction (ms)', type: 'number' },
      ];
      case 'Football': return [
        { key: 'fortyYardDash', label: '40yd Dash (s)', type: 'number' },
        { key: 'verticalJump', label: 'Vertical Jump (in)', type: 'number' },
        { key: 'benchPress', label: 'Bench Press (reps 225)', type: 'number' },
        { key: 'broadJump', label: 'Broad Jump (in)', type: 'number' },
        { key: 'threeConeDrill', label: '3-Cone Drill (s)', type: 'number' },
        { key: 'twentyYardShuttle', label: '20yd Shuttle (s)', type: 'number' },
        { key: 'squat', label: 'Squat (lbs)', type: 'number' },
        { key: 'powerClean', label: 'Power Clean (lbs)', type: 'number' },
        { key: 'throwingVelo', label: 'Throw Velo (mph)', type: 'number' },
        { key: 'wingspan', label: 'Wingspan (in)', type: 'number' },
        { key: 'tenYardSplit', label: '10yd Split (s)', type: 'number' },
        { key: 'handSize', label: 'Hand Size (in)', type: 'number' },
      ];
      case 'Soccer': return [
        { key: 'shuttleRun', label: 'Shuttle Run (s)', type: 'number' },
        { key: 'beepTest', label: 'Beep Test Level', type: 'number' },
        { key: 'verticalJump', label: 'Vertical Jump (in)', type: 'number' },
        { key: 'fortyYardDash', label: '40yd Dash (s)', type: 'number' },
        { key: 'sprintSpeed', label: 'Sprint Speed (mph)', type: 'number' },
        { key: 'vo2Max', label: 'VO2 Max (mL/kg/min)', type: 'number' },
        { key: 'shotPower', label: 'Shot Power (mph)', type: 'number' },
        { key: 'dribbleSpeed', label: 'Dribble Speed (mph)', type: 'number' },
        { key: 'reactionTime', label: 'Reaction (ms)', type: 'number' },
        { key: 'aerobicCapacity', label: 'Aerobic Capacity (1-10)', type: 'number' },
      ];
      case 'Lacrosse': return [
        { key: 'fortyYardDash', label: '40yd Dash (s)', type: 'number' },
        { key: 'verticalJump', label: 'Vertical Jump (in)', type: 'number' },
        { key: 'shotVelo', label: 'Shot Velo (mph)', type: 'number' },
        { key: 'passVelo', label: 'Pass Velo (mph)', type: 'number' },
        { key: 'agility', label: 'Agility Rating (1-10)', type: 'number' },
        { key: 'faceoffWinRate', label: 'Faceoff Win % (practice)', type: 'number' },
        { key: 'groundBallRate', label: 'Ground Ball Rate (1-10)', type: 'number' },
        { key: 'beepTest', label: 'Beep Test Level', type: 'number' },
        { key: 'sprintSpeed', label: 'Sprint Speed (mph)', type: 'number' },
        { key: 'reactionTime', label: 'Reaction (ms)', type: 'number' },
      ];
      case 'Hockey': return [
        { key: 'skatingSpeed', label: 'Skating Speed (mph)', type: 'number' },
        { key: 'shotSpeed', label: 'Slap Shot (mph)', type: 'number' },
        { key: 'wristShotSpeed', label: 'Wrist Shot (mph)', type: 'number' },
        { key: 'skatingStride', label: 'Stride Efficiency (1-10)', type: 'number' },
        { key: 'agility', label: 'Agility (1-10)', type: 'number' },
        { key: 'reactionTime', label: 'Reaction (ms)', type: 'number' },
        { key: 'beepTest', label: 'Beep Test Level', type: 'number' },
        { key: 'verticalJump', label: 'Vertical Jump (in)', type: 'number' },
        { key: 'benchPress', label: 'Bench Press (reps)', type: 'number' },
        { key: 'endurance', label: 'Endurance (1-10)', type: 'number' },
      ];
      case 'Volleyball': return [
        { key: 'verticalJump', label: 'Vertical Jump (in)', type: 'number' },
        { key: 'standingReach', label: 'Standing Reach (in)', type: 'number' },
        { key: 'attackApproachJump', label: 'Attack Jump (in)', type: 'number' },
        { key: 'blockJump', label: 'Block Jump (in)', type: 'number' },
        { key: 'serveVelo', label: 'Serve Velo (mph)', type: 'number' },
        { key: 'reactionTime', label: 'Reaction (ms)', type: 'number' },
        { key: 'agility', label: 'Agility (1-10)', type: 'number' },
        { key: 'wingspan', label: 'Wingspan (in)', type: 'number' },
        { key: 'fortyYardDash', label: '40yd Dash (s)', type: 'number' },
        { key: 'endurance', label: 'Endurance (1-10)', type: 'number' },
      ];
      case 'Tennis': return [
        { key: 'serveVelo', label: 'Serve Velo (mph)', type: 'number' },
        { key: 'forehandVelo', label: 'Forehand (mph)', type: 'number' },
        { key: 'backhandVelo', label: 'Backhand (mph)', type: 'number' },
        { key: 'footworkDrill', label: 'Footwork Drill (s)', type: 'number' },
        { key: 'reactionTime', label: 'Reaction (ms)', type: 'number' },
        { key: 'sprintSpeed', label: 'Sprint Speed (mph)', type: 'number' },
        { key: 'agility', label: 'Agility Rating (1-10)', type: 'number' },
        { key: 'firstServePerc', label: '1st Serve %', type: 'number' },
        { key: 'rallyConsist', label: 'Rally Consistency (1-10)', type: 'number' },
        { key: 'verticalJump', label: 'Vertical Jump (in)', type: 'number' },
      ];
      case 'Pickleball': return [
        { key: 'serveVelo', label: 'Serve Velo (mph)', type: 'number' },
        { key: 'forehandVelo', label: 'Forehand (mph)', type: 'number' },
        { key: 'footworkDrill', label: 'Footwork Drill (s)', type: 'number' },
        { key: 'reactionTime', label: 'Reaction (ms)', type: 'number' },
        { key: 'dinkAccuracy', label: 'Dink Accuracy (%)', type: 'number' },
        { key: 'driveSpeed', label: 'Drive Speed (mph)', type: 'number' },
        { key: 'agility', label: 'Agility Rating (1-10)', type: 'number' },
        { key: 'sprintSpeed', label: 'Sprint Speed (mph)', type: 'number' },
        { key: 'verticalJump', label: 'Vertical Jump (in)', type: 'number' },
        { key: 'handSpeed', label: 'Hand Speed (1-10)', type: 'number' },
      ];
      case 'Golf': return [
        { key: 'clubSpeed', label: 'Club Speed (mph)', type: 'number' },
        { key: 'ballSpeed', label: 'Ball Speed (mph)', type: 'number' },
        { key: 'smashFactor', label: 'Smash Factor', type: 'number' },
        { key: 'spinRate', label: 'Spin Rate (rpm)', type: 'number' },
        { key: 'carryDistance', label: 'Carry Dist (yds)', type: 'number' },
        { key: 'launchAngle', label: 'Launch Angle (°)', type: 'number' },
        { key: 'attackAngle', label: 'Attack Angle (°)', type: 'number' },
        { key: 'clubPath', label: 'Club Path (°)', type: 'number' },
        { key: 'faceAngle', label: 'Face Angle (°)', type: 'number' },
        { key: 'dynamicLoft', label: 'Dynamic Loft (°)', type: 'number' },
      ];
      case 'Cornhole': return [
        { key: 'bagAccuracy', label: 'Bag Accuracy (%)', type: 'number' },
        { key: 'holePercentage', label: 'Hole % (in bag)', type: 'number' },
        { key: 'releaseSpeed', label: 'Release Speed (mph)', type: 'number' },
        { key: 'consistency', label: 'Consistency (1-10)', type: 'number' },
        { key: 'reactionTime', label: 'Reaction (ms)', type: 'number' },
        { key: 'armEndurance', label: 'Arm Endurance (1-10)', type: 'number' },
        { key: 'mentalComposure', label: 'Mental Composure (1-10)', type: 'number' },
        { key: 'cancellationRate', label: 'Cancellation Rate (%)', type: 'number' },
      ];
      case 'Custom':
      default: return [
        { key: 'agility', label: 'Agility (1-10)', type: 'number' },
        { key: 'strength', label: 'Strength (1-10)', type: 'number' },
        { key: 'sprint', label: 'Sprint (s)', type: 'number' },
        { key: 'verticalJump', label: 'Vertical Jump (in)', type: 'number' },
        { key: 'reactionTime', label: 'Reaction (ms)', type: 'number' },
        { key: 'endurance', label: 'Endurance (1-10)', type: 'number' },
        { key: 'flexibility', label: 'Flexibility (1-10)', type: 'number' },
        { key: 'explosiveness', label: 'Explosiveness (1-10)', type: 'number' },
        { key: 'coordination', label: 'Coordination (1-10)', type: 'number' },
        { key: 'balance', label: 'Balance (1-10)', type: 'number' },
      ];
    }
  };

  // Sport-specific seasonal stat columns for the Stats tab
  const getSeasonalStatColumns = (): Array<{ key: string; label: string; tooltip?: string }> => {
    switch (activeSport) {
      case 'Baseball': return [
        { key: 'avg', label: 'AVG', tooltip: 'Batting Average' },
        { key: 'obp', label: 'OBP', tooltip: 'On-Base %' },
        { key: 'slg', label: 'SLG', tooltip: 'Slugging %' },
        { key: 'ops', label: 'OPS', tooltip: 'OBP + SLG' },
        { key: 'hr', label: 'HR', tooltip: 'Home Runs' },
        { key: 'rbi', label: 'RBI', tooltip: 'Runs Batted In' },
        { key: 'sb', label: 'SB', tooltip: 'Stolen Bases' },
        { key: 'era', label: 'ERA', tooltip: 'Earned Run Avg (Pitchers)' },
        { key: 'k', label: 'K', tooltip: 'Strikeouts (Pitchers)' },
        { key: 'whip', label: 'WHIP', tooltip: 'Walks+Hits per IP' },
      ];
      case 'Softball': return [
        { key: 'avg', label: 'AVG', tooltip: 'Batting Average' },
        { key: 'obp', label: 'OBP', tooltip: 'On-Base %' },
        { key: 'slg', label: 'SLG', tooltip: 'Slugging %' },
        { key: 'hr', label: 'HR', tooltip: 'Home Runs' },
        { key: 'rbi', label: 'RBI', tooltip: 'Runs Batted In' },
        { key: 'sb', label: 'SB', tooltip: 'Stolen Bases' },
        { key: 'era', label: 'ERA', tooltip: 'Earned Run Avg (Pitchers)' },
        { key: 'k', label: 'K', tooltip: 'Strikeouts (Pitchers)' },
      ];
      case 'Slowpitch': return [
        { key: 'avg', label: 'AVG', tooltip: 'Batting Average' },
        { key: 'hr', label: 'HR', tooltip: 'Home Runs' },
        { key: 'rbi', label: 'RBI', tooltip: 'Runs Batted In' },
        { key: 'slugPct', label: 'SLG%', tooltip: 'Slugging %' },
        { key: 'obp', label: 'OBP', tooltip: 'On-Base %' },
      ];
      case 'Basketball': return [
        { key: 'ppg', label: 'PPG', tooltip: 'Points Per Game' },
        { key: 'rpg', label: 'RPG', tooltip: 'Rebounds Per Game' },
        { key: 'apg', label: 'APG', tooltip: 'Assists Per Game' },
        { key: 'spg', label: 'SPG', tooltip: 'Steals Per Game' },
        { key: 'bpg', label: 'BPG', tooltip: 'Blocks Per Game' },
        { key: 'fgPct', label: 'FG%', tooltip: 'Field Goal %' },
        { key: 'threePct', label: '3P%', tooltip: '3-Point %' },
        { key: 'ftPct', label: 'FT%', tooltip: 'Free Throw %' },
        { key: 'topg', label: 'TOV', tooltip: 'Turnovers Per Game' },
      ];
      case 'Football': return [
        { key: 'passYds', label: 'PASS YDS', tooltip: 'Passing Yards' },
        { key: 'passTds', label: 'PASS TD', tooltip: 'Passing Touchdowns' },
        { key: 'rushYds', label: 'RUSH YDS', tooltip: 'Rushing Yards' },
        { key: 'rushTds', label: 'RUSH TD', tooltip: 'Rushing Touchdowns' },
        { key: 'recYds', label: 'REC YDS', tooltip: 'Receiving Yards' },
        { key: 'recTds', label: 'REC TD', tooltip: 'Receiving Touchdowns' },
        { key: 'tackles', label: 'TCKL', tooltip: 'Total Tackles' },
        { key: 'sacks', label: 'SACKS', tooltip: 'Quarterback Sacks' },
        { key: 'ints', label: 'INT', tooltip: 'Interceptions' },
        { key: 'yac', label: 'YAC', tooltip: 'Yards After Catch' },
      ];
      case 'Soccer': return [
        { key: 'goals', label: 'G', tooltip: 'Goals' },
        { key: 'assists', label: 'A', tooltip: 'Assists' },
        { key: 'shots', label: 'SH', tooltip: 'Total Shots' },
        { key: 'shotsOnTarget', label: 'SOT', tooltip: 'Shots on Target' },
        { key: 'keyPasses', label: 'KP', tooltip: 'Key Passes' },
        { key: 'dribbles', label: 'DRB', tooltip: 'Successful Dribbles' },
        { key: 'tackles', label: 'TKL', tooltip: 'Tackles' },
        { key: 'interceptions', label: 'INT', tooltip: 'Interceptions' },
        { key: 'cleanSheets', label: 'CS', tooltip: 'Clean Sheets (GK/Def)' },
        { key: 'savePct', label: 'SV%', tooltip: 'Save % (Goalkeeper)' },
      ];
      case 'Lacrosse': return [
        { key: 'goals', label: 'G', tooltip: 'Goals' },
        { key: 'assists', label: 'A', tooltip: 'Assists' },
        { key: 'groundBalls', label: 'GB', tooltip: 'Ground Balls' },
        { key: 'faceoffWins', label: 'FO%', tooltip: 'Faceoff Win %' },
        { key: 'saves', label: 'SV', tooltip: 'Saves (Goalie)' },
        { key: 'shots', label: 'SH', tooltip: 'Shots' },
        { key: 'shotsOnCage', label: 'SOC', tooltip: 'Shots on Cage' },
        { key: 'caused', label: 'CT', tooltip: 'Caused Turnovers' },
      ];
      case 'Hockey': return [
        { key: 'goals', label: 'G', tooltip: 'Goals' },
        { key: 'assists', label: 'A', tooltip: 'Assists' },
        { key: 'plusMinus', label: '+/-', tooltip: 'Plus/Minus' },
        { key: 'shots', label: 'SH', tooltip: 'Shots on Goal' },
        { key: 'hits', label: 'HIT', tooltip: 'Hits' },
        { key: 'blocks', label: 'BLK', tooltip: 'Blocked Shots' },
        { key: 'savePct', label: 'SV%', tooltip: 'Save % (Goalie)' },
        { key: 'gaa', label: 'GAA', tooltip: 'Goals Against Avg (Goalie)' },
        { key: 'pim', label: 'PIM', tooltip: 'Penalty Minutes' },
      ];
      case 'Volleyball': return [
        { key: 'kills', label: 'K', tooltip: 'Kills' },
        { key: 'killPct', label: 'K%', tooltip: 'Kill %' },
        { key: 'aces', label: 'ACE', tooltip: 'Aces' },
        { key: 'digs', label: 'DIG', tooltip: 'Digs' },
        { key: 'blocks', label: 'BLK', tooltip: 'Blocks' },
        { key: 'assists', label: 'AST', tooltip: 'Assists (Setter)' },
        { key: 'errors', label: 'ERR', tooltip: 'Errors' },
        { key: 'servicePct', label: 'SRV%', tooltip: 'Service %' },
      ];
      case 'Tennis': return [
        { key: 'wins', label: 'W', tooltip: 'Wins' },
        { key: 'losses', label: 'L', tooltip: 'Losses' },
        { key: 'firstServe', label: '1S%', tooltip: '1st Serve In %' },
        { key: 'acesPerMatch', label: 'ACE', tooltip: 'Aces Per Match' },
        { key: 'doubleFaults', label: 'DF', tooltip: 'Double Faults' },
        { key: 'breakPct', label: 'BP%', tooltip: 'Break Point Conversion %' },
        { key: 'winsOnFirstServe', label: 'W1S%', tooltip: 'Win % on 1st Serve' },
      ];
      case 'Pickleball': return [
        { key: 'wins', label: 'W', tooltip: 'Wins' },
        { key: 'losses', label: 'L', tooltip: 'Losses' },
        { key: 'winPct', label: 'WIN%', tooltip: 'Win Percentage' },
        { key: 'dinkWinRate', label: 'DRK%', tooltip: 'Dink Rally Win Rate' },
        { key: 'thirdShotDrop', label: '3SD%', tooltip: '3rd Shot Drop %' },
        { key: 'aces', label: 'ACE', tooltip: 'Aces' },
      ];
      case 'Golf': return [
        { key: 'scoringAvg', label: 'AVG', tooltip: 'Scoring Average' },
        { key: 'fairwayPct', label: 'FWY%', tooltip: 'Fairways Hit %' },
        { key: 'girPct', label: 'GIR%', tooltip: 'Greens in Regulation %' },
        { key: 'puttsPerRound', label: 'PUTT', tooltip: 'Putts Per Round' },
        { key: 'scrambling', label: 'SCR%', tooltip: 'Scrambling %' },
        { key: 'drivingDist', label: 'DIST', tooltip: 'Avg Driving Distance' },
        { key: 'strokesGained', label: 'SG', tooltip: 'Strokes Gained (total)' },
      ];
      case 'Slowpitch': return [
        { key: 'avg', label: 'AVG', tooltip: 'Batting Average' },
        { key: 'hr', label: 'HR', tooltip: 'Home Runs' },
        { key: 'rbi', label: 'RBI', tooltip: 'Runs Batted In' },
        { key: 'slg', label: 'SLG', tooltip: 'Slugging %' },
        { key: 'obp', label: 'OBP', tooltip: 'On-Base %' },
        { key: 'sb', label: 'SB', tooltip: 'Stolen Bases' },
      ];
      case 'Cornhole': return [
        { key: 'wins', label: 'W', tooltip: 'Wins' },
        { key: 'losses', label: 'L', tooltip: 'Losses' },
        { key: 'bagAccuracy', label: 'ACC%', tooltip: 'Bag Accuracy %' },
        { key: 'holePct', label: 'HOLE%', tooltip: 'Hole % (bags in hole)' },
        { key: 'pointsPerRound', label: 'PPR', tooltip: 'Points Per Round' },
        { key: 'cancellationRate', label: 'CNCL%', tooltip: 'Cancellation Rate %' },
      ];
      case 'Custom': return [
        { key: 'stat1', label: 'STAT 1', tooltip: 'Custom Stat 1' },
        { key: 'stat2', label: 'STAT 2', tooltip: 'Custom Stat 2' },
        { key: 'stat3', label: 'STAT 3', tooltip: 'Custom Stat 3' },
        { key: 'stat4', label: 'STAT 4', tooltip: 'Custom Stat 4' },
        { key: 'stat5', label: 'STAT 5', tooltip: 'Custom Stat 5' },
        { key: 'stat6', label: 'STAT 6', tooltip: 'Custom Stat 6' },
      ];
      default: return [
        { key: 'gamesPlayed', label: 'GP', tooltip: 'Games Played' },
        { key: 'points', label: 'PTS', tooltip: 'Points' },
        { key: 'assists', label: 'AST', tooltip: 'Assists' },
        { key: 'efficiency', label: 'EFF', tooltip: 'Efficiency Rating' },
      ];
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-5 duration-700">
      <header className="grid grid-cols-1 xl:grid-cols-12 items-center gap-10 bg-white p-10 lg:p-14 rounded-[3.5rem] lg:rounded-[4.5rem] border-2 border-black/3 shadow-2xl shadow-black/5 relative overflow-hidden group">
        <div className="absolute top-0 right-0 p-12 opacity-5 pointer-events-none group-hover:rotate-12 transition-transform duration-1000">
          <Star className="h-64 w-64 text-zinc-900" />
        </div>
        
        <div className="xl:col-span-8 flex flex-col md:flex-row items-center gap-10 lg:gap-14 relative z-10">
          <div className="relative shrink-0">
            <Avatar className="h-44 w-44 lg:h-52 lg:w-52 rounded-[3.5rem] lg:rounded-[4rem] ring-12 ring-primary/5 shadow-2xl overflow-hidden border-4 border-white transition-transform duration-500 group-hover:scale-[1.02]">
              <AvatarImage src={mediaReadUrl(profile.photoURL || member.avatar,storage.app.options.storageBucket)} className="object-cover" />
              <AvatarFallback className="font-black text-5xl bg-zinc-50 text-zinc-300">{member.name[0]}</AvatarFallback>
            </Avatar>
            <div className="absolute -bottom-2 -right-2 lg:-bottom-4 lg:-right-4 bg-black text-white h-14 w-14 lg:h-16 lg:w-16 rounded-2xl lg:rounded-3xl flex items-center justify-center shadow-2xl border-[6px] border-white font-black text-lg lg:text-xl transform rotate-3">
              #{profile.jerseyNumber || member.jersey || '00'}
            </div>
          </div>

          <div className="space-y-5 text-center md:text-left flex-1 min-w-0">
            <div className="space-y-3">
              <div className="flex flex-col md:flex-row md:items-center gap-4">
                <Badge className="bg-primary text-white border-none font-black text-[10px] tracking-widest px-5 h-8 w-fit mx-auto md:mx-0 shadow-lg shadow-primary/20">ATHLETE CORE</Badge>
                <div className="flex items-center justify-center md:justify-start gap-3">
                   <Button 
                     variant="outline" 
                     size="sm" 
                     className={`h-8 rounded-xl text-[9px] font-black uppercase border-2 transition-all ${profile.downloadsDisabled ? 'border-red-200 text-red-600 bg-red-50' : 'border-green-200 text-green-600 bg-green-50'}`}
                     onClick={async () => {
                        if (!member.playerId) return;
                        const newState = !profile.downloadsDisabled;
                        await updateRecruitingProfile(member.playerId, { downloadsDisabled: newState });
                        setProfile({ ...profile, downloadsDisabled: newState });
                        toast({ 
                          title: newState ? "Downloads Restricted" : "Downloads Enabled", 
                          description: newState ? "Institutional scouts can no longer archive this media." : "Media is now fully accessible for scout acquisition."
                        });
                     }}
                   >
                     {profile.downloadsDisabled ? <Lock className="h-3 w-3 mr-1" /> : <Unlock className="h-3 w-3 mr-1" />}
                     {profile.downloadsDisabled ? 'Downloads Restricted' : 'Scout Downloads On'}
                   </Button>
                   <span className="h-1.5 w-1.5 rounded-full bg-primary/40 animate-pulse" />
                   <p className="text-[11px] font-black uppercase text-zinc-400 tracking-[0.35em]">
                     {activeSport} <span className="mx-2 text-zinc-200">/</span> {profile.status === 'committed' ? 'COMMITTED' : 'ACTIVE PROSPECT'}
                   </p>
                </div>
              </div>
              <h3 className="text-2xl md:text-3xl font-black uppercase tracking-tighter text-zinc-900 leading-[1.1] wrap-break-word">
                {member.name}
              </h3>
              
              <div className="flex flex-col gap-1.5 mt-2">
                {member.email && (
                  <div className="flex items-center gap-2 group/contact">
                    <div className="bg-primary/5 p-1 rounded-md text-primary/60 group-hover/contact:text-primary transition-colors">
                      <Mail className="h-3 w-3" />
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-zinc-500 group-hover/contact:text-zinc-900 transition-colors">
                      {member.email}
                    </span>
                  </div>
                )}
                {member.parentEmail && (
                  <div className="flex items-center gap-2 group/contact">
                    <div className="bg-amber-500/5 p-1 rounded-md text-amber-500/60 group-hover/contact:text-amber-500 transition-colors">
                      <Users className="h-3 w-3" />
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400 group-hover/contact:text-zinc-900 transition-colors">
                      <span className="text-amber-500/60 mr-1">GUARDIAN:</span> {member.parentEmail}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-8 gap-y-4 pt-2">
              <div className="flex items-center gap-3 group/item">
                <div className="h-9 w-9 rounded-2xl bg-zinc-50 flex items-center justify-center text-primary border border-black/3 shadow-sm transition-colors group-hover/item:bg-primary/10">
                  <Target className="h-4.5 w-4.5" />
                </div>
                <p className="text-[13px] font-black text-zinc-700 uppercase tracking-widest">{profile.primaryPosition || member.position || 'Athlete'}</p>
              </div>
              <div className="flex items-center gap-3 group/item">
                <div className="h-9 w-9 rounded-2xl bg-zinc-50 flex items-center justify-center text-primary border border-black/3 shadow-sm transition-colors group-hover/item:bg-primary/10">
                  <ShieldCheck className="h-4.5 w-4.5" />
                </div>
                <p className="text-[13px] font-black text-primary uppercase tracking-widest">{activeTeam}</p>
              </div>
              <div className="flex items-center gap-3 text-zinc-400 group/item">
                <div className="h-9 w-9 rounded-2xl bg-zinc-50 flex items-center justify-center transition-colors group-hover/item:bg-zinc-100">
                  <MapPin className="h-4.5 w-4.5" />
                </div>
                <p className="text-[13px] font-bold uppercase tracking-widest">{profile.hometown || 'Location TBD'}</p>
              </div>
            </div>

            {member.status === 'removed' && (
              <div className="bg-red-50 p-6 rounded-4xl border-2 border-dashed border-red-200 mt-6 space-y-2 animate-in slide-in-from-top duration-500">
                <div className="flex items-center gap-2 mb-1">
                  <History className="h-4 w-4 text-red-600" />
                  <p className="text-[10px] font-black uppercase tracking-widest text-red-700 leading-none">Decommissioned Personnel</p>
                  <p className="text-[8px] font-bold text-red-400 uppercase tracking-widest ml-auto">
                    {member.removedAt ? format(new Date(member.removedAt), 'MMM d, yyyy') : 'No Date Logged'}
                  </p>
                </div>
                <p className="text-[11px] font-medium text-red-800 leading-relaxed italic">
                  "{member.removalReason || 'No removal audit trail established for this athlete record.'}"
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="xl:col-span-4 flex flex-col sm:flex-row xl:flex-col items-stretch gap-4 w-full relative z-10 xl:pl-8">
          <div className="space-y-2">
            <Button
              variant="outline"
              disabled={!scoutPortalEnabled || !member.playerId}
              aria-describedby={!scoutPortalEnabled ? `scout-portal-lock-${member.id}` : undefined}
              className="group/btn relative w-full overflow-hidden rounded-4xl h-16 xl:h-20 border-2 border-zinc-100 font-black uppercase text-[12px] tracking-widest hover:bg-zinc-50 hover:text-black transition-all active:scale-[0.98] shadow-sm px-10 bg-white disabled:cursor-not-allowed disabled:opacity-55"
              onClick={() => scoutPortalEnabled && member.playerId && window.open(`/recruit/player/${member.playerId}`, '_blank')}
            >
              <div className="flex items-center justify-center relative z-10">
                {scoutPortalEnabled ? <ExternalLink className="h-5 w-5 mr-3 text-zinc-400 group-hover/btn:text-primary transition-colors" /> : <Lock className="h-5 w-5 mr-3 text-zinc-400" />}
                {scoutPortalEnabled ? 'Scout Portal' : 'Scout Portal Locked'}
              </div>
            </Button>
            {!scoutPortalEnabled && (
              <p id={`scout-portal-lock-${member.id}`} className="px-3 text-center text-[9px] font-bold uppercase tracking-wider text-amber-700">
                Activate this prospect in Pack Architect and save before opening the Scout Portal.
              </p>
            )}
          </div>
          <Button 
            className="group/btn relative overflow-hidden rounded-4xl h-16 xl:h-20 font-black uppercase text-[12px] tracking-widest shadow-2xl shadow-primary/20 active:scale-[0.98] transition-all bg-primary hover:bg-primary/95 text-white border-b-4 border-black/10 px-10"
            onClick={() => setIsEditing(true)}
          >
            <div className="flex items-center justify-center relative z-10">
              <Sparkles className="h-5 w-5 mr-3 text-white/80 group-hover/btn:scale-110 transition-transform" /> 
              Pack Architect
            </div>
            <div className="absolute inset-0 bg-linear-to-tr from-white/0 via-white/5 to-white/0 -translate-x-full group-hover/btn:translate-x-full transition-transform duration-1000" />
          </Button>
        </div>
      </header>


      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <section className="md:col-span-2 space-y-8">
          <Card className="rounded-4xl border-none shadow-sm ring-1 ring-black/5 bg-white">
            <CardHeader className="bg-muted/30 p-6 border-b"><CardTitle className="text-xs font-black uppercase tracking-widest">Athletic Pulse</CardTitle></CardHeader>
            <CardContent className="p-6 grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="bg-muted/20 p-4 rounded-2xl text-center space-y-1">
                <p className="text-[8px] font-black uppercase opacity-40">GPA</p>
                <p className="text-xl font-black text-primary">{profile.academicGPA || '--'}</p>
              </div>
              {getSportFields().map(f => (
                <div key={f.key} className="bg-muted/20 p-4 rounded-2xl text-center space-y-1">
                  <p className="text-[8px] font-black uppercase opacity-40">{f.label}</p>
                  <p className="text-xl font-black text-primary">{metrics[f.key] || '--'}</p>
                </div>
              ))}
              {customStats.map((cs: any, i: number) => (
                <div key={`cs-${i}`} className="bg-muted/20 p-4 rounded-2xl text-center space-y-1">
                  <p className="text-[8px] font-black uppercase opacity-40">{cs.label || 'Custom'}</p>
                  <p className="text-xl font-black text-primary">{cs.value || '--'}</p>
                </div>
              ))}
            </CardContent>

            {/* ── Staff Evaluation Panel (coach/admin only) ────────────────── */}
            <StaffEvalPanel
              evals={evals}
              playerId={member.playerId}
              addEvaluation={addEvaluation}
              onSaved={() => loadData(true)}
            />
          </Card>

          <Card className="rounded-4xl border-none shadow-sm ring-1 ring-black/5 bg-white">
            <CardHeader className="bg-muted/30 p-6 border-b flex flex-row items-center justify-between">
              <CardTitle className="text-xs font-black uppercase tracking-widest">Highlight Reel</CardTitle>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" className="h-7 text-[8px] font-black uppercase" onClick={() => setIsAddFilmOpen(true)}><Plus className="h-3 w-3 mr-1" /> Add Film</Button>
              </div>
            </CardHeader>
            <CardContent className="p-6">
              {videos.length > 0 ? (
                <div className="space-y-3">
                  {videos.map(v => (
                    <div
                      key={v.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`Open film ${v.title}`}
                      className="flex items-center gap-3 p-3 rounded-xl hover:bg-muted/30 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      onClick={() => setSelectedVideo(v)}
                      onKeyDown={event => {
                        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                          event.preventDefault();
                          setSelectedVideo(v);
                        }
                      }}
                    >
                     <div className="aspect-video relative w-24 h-16 bg-black rounded-xl overflow-hidden shrink-0">
                       {v.thumbnailUrl ? (
                         <img src={v.thumbnailUrl} className="absolute inset-0 w-full h-full object-cover opacity-60" alt="" />
                       ) : v.url.includes('youtube.com') || v.url.includes('youtu.be') ? (
                         <img 
                           src={`https://i.ytimg.com/vi/${v.url.match(/^.*(?:(?:youtu\.be\/|v\/|vi\/|u\/\w\/|embed\/|shorts\/)|(?:(?:watch)?\?v(?:i)?=|\&v(?:i)?=))([^#\&\?]{11}).*/)?.[1] || ''}/hqdefault.jpg`} 
                           className="absolute inset-0 w-full h-full object-cover opacity-60" 
                           alt="" 
                         />
                       ) : null}
                       <div className="absolute inset-0 flex items-center justify-center bg-black/40 group-hover:bg-black/20 transition-all"><Play className="h-6 w-6 text-white fill-current shadow-2xl" /></div>
                       <Badge className="absolute top-1 left-1 bg-primary text-white border-none font-black text-[6px] h-4 px-1.5">
                          {v.isTacticalClip ? 'TACTICAL CLIP' : (v.type || 'Highlight').toUpperCase()}
                       </Badge>
                       {v.isTacticalClip && (
                         <div className="absolute top-1 right-1 bg-purple-600 text-white p-0.5 rounded-md shadow-lg">
                           <Zap className="h-2 w-2" />
                         </div>
                       )}
                     </div>
                      <div className="flex-1 min-w-0">
                        {editingVideoId === v.id ? (
                          <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                            <Input 
                              value={editingTitleValue} 
                              onChange={e => setEditingTitleValue(e.target.value)}
                              onKeyDown={e => e.key === 'Enter' && saveVideoTitle(v)}
                              className="h-8 text-xs font-black uppercase rounded-lg border-2"
                              autoFocus
                            />
                            <Button size="icon" className="h-8 w-8 rounded-lg" onClick={() => saveVideoTitle(v)}><CheckCircle2 className="h-4 w-4" /></Button>
                            <Button size="icon" variant="ghost" className="h-8 w-8 rounded-lg" onClick={() => setEditingVideoId(null)}><X className="h-4 w-4" /></Button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                             <p className="font-black text-xs uppercase truncate">{v.title}</p>
                             <Button variant="ghost" size="icon" className="h-5 w-5 opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => { e.stopPropagation(); handleEditVideoTitle(v); }}>
                               <Edit3 className="h-3 w-3" />
                             </Button>
                          </div>
                        )}
                        <p className="text-[9px] text-muted-foreground font-bold uppercase mt-0.5">{(v.comments?.length || 0)} coach mark{(v.comments?.length || 0) !== 1 ? 's' : ''}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button 
                          aria-label={`Delete ${v.title}`}
                          size="icon" 
                          variant="ghost" 
                          className="h-8 w-8 text-zinc-300 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={(e) => { e.stopPropagation(); handleDeleteVideo(v.id); }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-zinc-300 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-zinc-100 rounded-lg shrink-0" onClick={(e) => {
                            e.stopPropagation();
                            if (v.url.includes('youtube.com') || v.url.includes('youtu.be')) {
                               toast({ title: "YouTube Download Restricted", description: "Direct YouTube downloads are restricted by platform policies.", variant: "default" });
                               return;
                            }
                            const a = document.createElement('a'); a.href = v.url; a.download = `${v.title}.mp4`;
                            document.body.appendChild(a); a.click(); document.body.removeChild(a);
                         }}>
                            <Download className="h-4 w-4" />
                         </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-12 text-center opacity-20"><Video className="h-10 w-10 mx-auto mb-2" /><p className="text-[10px] font-black uppercase">No film archived.</p></div>
              )}
            </CardContent>
          </Card>

          {/* RECONSTRUCTED: Strategic Imagery Gallery */}
          <Card className="rounded-[2.5rem] border-none shadow-md bg-white overflow-hidden">
            <CardHeader className="bg-muted/10 border-b p-8 flex flex-row items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="bg-primary/10 p-2.5 rounded-xl text-primary"><Camera className="h-5 w-5" /></div>
                <CardTitle className="text-sm font-black uppercase tracking-widest">Strategic Imagery</CardTitle>
              </div>
              <Button size="sm" variant="ghost" className="h-8 rounded-xl font-black text-[9px] uppercase tracking-widest bg-muted/50" onClick={() => setIsEditing(true)}>
                <Edit3 className="h-3 w-3 mr-2" /> Manage
              </Button>
            </CardHeader>
            <CardContent className="p-8">
              {/* STREAMLINED: Square Tactical Grid with Integrated Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-8">
                {photos.length === 0 ? (
                  <div className="col-span-full py-24 flex flex-col items-center justify-center border-2 border-dashed rounded-[3rem] bg-muted/5 space-y-4 opacity-40">
                     <div className="bg-white p-6 rounded-4xl shadow-sm"><Camera className="h-10 w-10 text-primary" /></div>
                     <p className="text-xs font-black uppercase tracking-[0.3em]">No Strategic Imagery Captured</p>
                  </div>
                ) : (
                  photos.map((photoUrl, i) => (
                    <div key={i} className="group relative aspect-square rounded-[3rem] overflow-hidden bg-muted ring-1 ring-black/5 hover:shadow-2xl hover:shadow-primary/20 transition-all duration-500 cursor-pointer" onClick={() => window.open(photoUrl, '_blank')}>
                      <img src={mediaReadUrl(photoUrl,storage.app.options.storageBucket)} alt={`Tactical Capture ${i}`} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
                      
                      {/* RED X DELETE BUTTON - TOP RIGHT */}
                      <button 
                        onClick={(e) => { 
                          e.stopPropagation();
                          void handleDeletePhoto(photoUrl);
                        }}
                        className="absolute top-4 right-4 h-10 w-10 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg border-2 border-white opacity-0 group-hover:opacity-100 transition-opacity z-20 hover:scale-110 active:scale-95 translate-x-1 -translate-y-1"
                      >
                         <X className="h-5 w-5 stroke-[4px]" />
                      </button>

                      <div className="absolute inset-0 bg-linear-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-end p-8">
                        <p className="text-[10px] font-black uppercase tracking-widest text-white/60">Tactical Capture {i + 1}</p>
                        <p className="text-[12px] font-black uppercase tracking-widest text-white mt-1">Tap to Expand HD</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </section>

        <aside className="space-y-6">
          <Card className="rounded-[2.5rem] border-none shadow-md bg-black text-white p-8 space-y-6 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-6 opacity-10 -rotate-12 pointer-events-none"><Target className="h-24 w-24" /></div>
            <div className="relative z-10 space-y-4">
              <Badge className="bg-primary text-white border-none font-black text-[8px] h-5 px-3">PIPELINE STATUS</Badge>
              <div className="flex items-center gap-3">
                <div className={`h-3 w-3 rounded-full shrink-0 ${
                  profile.status === 'active' ? 'bg-green-400 shadow-lg shadow-green-400/50' :
                  profile.status === 'committed' ? 'bg-primary shadow-lg shadow-primary/50' :
                  'bg-white/20'
                }`} />
                <h4 className="text-xl font-black uppercase tracking-tight">
                  {profile.status === 'active' ? 'Active Prospect' :
                   profile.status === 'committed' ? 'Committed' :
                   profile.status === 'hidden' ? 'Inactive / Private' : 'Not Set'}
                </h4>
              </div>
              <p className="text-[11px] font-bold text-white/40 leading-relaxed uppercase tracking-wider">
                {profile.status === 'hidden' ? 'Scout portal is private.' : 'Scout portal is active.'}
              </p>
            </div>
          </Card>

          <Card className="rounded-[2.5rem] border-none shadow-md bg-white p-8 space-y-6">
            <div className="flex items-center justify-between">
              <h4 className="text-[10px] font-black uppercase tracking-widest text-primary">Seasonal Analytics</h4>
              <BarChart2 className="h-4 w-4 text-muted-foreground opacity-30" />
            </div>
            <div className="space-y-4">
              {stats.length > 0 ? (
                <div className="space-y-2">
                  {stats.slice(0, 3).map(s => (
                    <div key={s.id} className="flex items-center justify-between py-2 border-b border-zinc-100 last:border-0">
                      <p className="text-[10px] font-black uppercase">{s.season}</p>
                      <p className="text-[10px] font-black uppercase text-primary">{s.points} PTS • {s.assists} AST</p>
                    </div>
                  ))}
                  {stats.length > 3 && <p className="text-[8px] font-black uppercase text-muted-foreground text-center">+{stats.length - 3} more records</p>}
                </div>
              ) : (
                <div className="text-center py-6 border-2 border-dashed rounded-3xl opacity-20">
                  <p className="text-[8px] font-black uppercase">No records found</p>
                </div>
              )}
            </div>
          </Card>

          <Card className="rounded-4xl border-none shadow-sm ring-1 ring-black/5 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-[10px] font-black uppercase tracking-widest text-primary">Strategic Bio</h4>
              <Star className="h-4 w-4 text-primary opacity-20" />
            </div>
            <p className="text-xs font-medium text-muted-foreground leading-relaxed italic line-clamp-4">"{profile.bio || 'No strategic narrative established for this athlete.'}"</p>
          </Card>

          {staffNote && (
            <Card className="rounded-4xl border-none shadow-sm ring-1 ring-black/5 bg-primary/5 p-6 space-y-4 animate-in fade-in duration-700">
              <div className="flex items-center justify-between">
                <h4 className="text-[10px] font-black uppercase tracking-widest text-primary">Coach feedback</h4>
                <ShieldAlert className="h-4 w-4 text-primary opacity-40" />
              </div>
              <p className="text-xs font-bold text-zinc-900 leading-relaxed italic">"{staffNote}"</p>
            </Card>
          )}
        </aside>
      </div>


      <Dialog open={isEditing} onOpenChange={setIsEditing}>
        <DialogContent className="rounded-[3rem] sm:max-w-4xl p-0 overflow-hidden border-none shadow-2xl">
          <DialogTitle className="sr-only">Recruiting Pack Architect</DialogTitle>

          <div className="p-8 lg:p-12 space-y-10 overflow-y-auto max-h-[90vh] custom-scrollbar">
            <DialogHeader>
              <DialogTitle className="text-3xl font-black uppercase tracking-tight">Pack Architect</DialogTitle>
              <DialogDescription className="font-bold text-primary uppercase text-[10px] tracking-widest mt-1">Institutional Recruiting Portfolio Synchronization</DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-12 text-foreground">
              <div className="lg:col-span-1 space-y-8">
                <section className="space-y-6">
                  <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary ml-1">Identity & Branding</h3>
                  <div className="space-y-5">
                    <div className="relative group mx-auto w-32 h-32">
                      <Avatar className="h-32 w-32 rounded-[2.5rem] ring-4 ring-primary/5 shadow-xl border-4 border-white overflow-hidden">
                        <AvatarImage src={mediaReadUrl(profile.photoURL || member.avatar,storage.app.options.storageBucket)} className="object-cover" />
                        <AvatarFallback className="font-black text-2xl text-muted-foreground uppercase">{member.name[0]}</AvatarFallback>
                      </Avatar>
                    </div>
                    <div className="space-y-2">
                       <Label className="text-[10px] font-black uppercase ml-1">Avatar Photo <span className="opacity-40 normal-case">(Image only, max 5MB)</span></Label>
                       <div className="flex gap-2">
                         <input type="file" ref={imageInputRef} className="hidden" accept={RASTER_IMAGE_ACCEPT} onChange={handleImageUpload} />
                         <Button type="button" variant="outline" className="h-10 border-2 rounded-xl text-[8px] font-black uppercase transition-all hover:bg-primary hover:text-white flex-1" onClick={() => imageInputRef.current?.click()}>
                           <Camera className="h-4 w-4 mr-2 text-primary" /> Upload Photo
                         </Button>
                       </div>
                       {profile.photoURL && (
                         <p className="text-[9px] text-emerald-600 font-bold uppercase tracking-widest ml-1">✓ Photo synced to storage</p>
                       )}
                    </div>
                    <div className="grid grid-cols-1 gap-4">
                      <div className="space-y-2">
                        <Label className="text-[10px] font-black uppercase ml-1">Type of Sport</Label>
                        <Select value={activeSport} onValueChange={(v: any) => setProfile({...profile, typeOfSport: v})}>
                          <SelectTrigger className="h-12 border-2 rounded-xl font-bold uppercase text-[10px]"><SelectValue /></SelectTrigger>
                          <SelectContent className="rounded-xl">
                            {['Baseball', 'Softball', 'Slowpitch', 'Basketball', 'Soccer', 'Football', 'Lacrosse', 'Hockey', 'Volleyball', 'Pickleball', 'Golf', 'Tennis', 'Cornhole', 'Custom'].map(s => (
                              <SelectItem key={s} value={s} className="font-bold uppercase text-[10px]">{s}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label className="text-[10px] font-black uppercase ml-1">Pipeline Status</Label>
                        <Select value={profile.status ?? ''} onValueChange={(v: any) => setProfile({...profile, status: v})}>
                          <SelectTrigger className="h-12 border-2 rounded-xl font-bold uppercase text-[10px]"><SelectValue /></SelectTrigger>
                          <SelectContent className="rounded-xl">
                            <SelectItem value="active" className="font-bold uppercase text-[10px]">Active Prospect</SelectItem>
                            <SelectItem value="hidden" className="font-bold uppercase text-[10px]">Inactive/Private</SelectItem>
                            <SelectItem value="committed" className="font-bold uppercase text-[10px]">Committed</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                </section>

              </div>

              <div className="lg:col-span-2 space-y-8">
                <Tabs defaultValue="overview" className="w-full">
                  {/* ── Scrollable Tab Bar ───────────────────────── */}
                  <div className="overflow-x-auto pb-1 -mx-1 px-1">
                    <TabsList className="bg-muted/60 p-1 rounded-2xl h-12 inline-flex gap-1 min-w-max w-full">
                      {[
                        { value: 'overview', icon: '👤', label: 'Profile' },
                        { value: 'athletic', icon: '⚡', label: 'Metrics' },
                        { value: 'seasonal', icon: '📊', label: 'Stats' },
                        { value: 'gallery', icon: '📷', label: 'Gallery' },
                        { value: 'skills', icon: '🏅', label: 'Skills' },
                      ].map(tab => (
                        <TabsTrigger
                          key={tab.value}
                          value={tab.value}
                          className="flex-1 rounded-xl h-10 font-black uppercase text-[10px] tracking-wider gap-1.5 data-[state=active]:bg-white data-[state=active]:shadow-md data-[state=active]:text-primary transition-all whitespace-nowrap px-3"
                        >
                          <span className="text-sm">{tab.icon}</span>
                          <span className="hidden sm:inline">{tab.label}</span>
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </div>

                  {/* ── ATHLETE OVERVIEW ─────────────────────────── */}
                  <TabsContent value="overview" className="mt-6 space-y-5">

                    {/* Group 1: Positioning */}
                    <div className="rounded-2xl bg-muted/30 border border-muted/40 p-5 space-y-4">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-base">🎯</span>
                        <p className="text-[10px] font-black uppercase tracking-[0.25em] text-foreground">Positioning</p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Primary Position</Label>
                          <Input placeholder="e.g. RHP / SS" value={profile.primaryPosition ?? ''} onChange={e => setProfile({...profile, primaryPosition: e.target.value})} className="h-11 rounded-xl border font-bold bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Secondary Position</Label>
                          <Input placeholder="e.g. OF" value={profile.secondaryPosition ?? ''} onChange={e => setProfile({...profile, secondaryPosition: e.target.value})} className="h-11 rounded-xl border font-bold bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Dominant Hand</Label>
                          <Select value={profile.dominantHand ?? ''} onValueChange={v => setProfile({...profile, dominantHand: v})}>
                            <SelectTrigger className="h-11 rounded-xl border font-bold bg-white text-[11px] uppercase focus:ring-2 focus:ring-primary/20"><SelectValue placeholder="Select…" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Right" className="font-bold">Right</SelectItem>
                              <SelectItem value="Left" className="font-bold">Left</SelectItem>
                              <SelectItem value="Ambi" className="font-bold">Ambidextrous</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Institutional Team</Label>
                          <Input placeholder="e.g. Elite Baseball" value={profile.teamName ?? ''} onChange={e => setProfile({...profile, teamName: e.target.value})} className="h-11 rounded-xl border font-bold bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                        </div>
                      </div>
                    </div>

                    {/* Group 2: Physical Build */}
                    <div className="rounded-2xl bg-muted/30 border border-muted/40 p-5 space-y-4">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-base">💪</span>
                        <p className="text-[10px] font-black uppercase tracking-[0.25em] text-foreground">Physical Build</p>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Height</Label>
                          <Input placeholder="e.g. 6'2&quot;" value={profile.height ?? ''} onChange={e => setProfile({...profile, height: e.target.value})} className="h-11 rounded-xl border font-bold bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Weight (lbs)</Label>
                          <Input placeholder="e.g. 210" value={profile.weight ?? ''} onChange={e => setProfile({...profile, weight: e.target.value})} className="h-11 rounded-xl border font-bold bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                        </div>
                      </div>
                    </div>

                    {/* Group 3: Academic & Recruiting */}
                    <div className="rounded-2xl bg-muted/30 border border-muted/40 p-5 space-y-4">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-base">🎓</span>
                        <p className="text-[10px] font-black uppercase tracking-[0.25em] text-foreground">Academic &amp; Recruiting</p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Graduation Year</Label>
                          <Input type="number" placeholder="2024" value={profile.graduationYear ?? ''} onChange={e => setProfile({...profile, graduationYear: parseInt(e.target.value)})} className="h-11 rounded-xl border font-bold bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">GPA</Label>
                          <Input type="number" step="0.01" placeholder="3.8" value={profile.academicGPA ?? ''} onChange={e => setProfile({...profile, academicGPA: parseFloat(e.target.value)})} className="h-11 rounded-xl border font-bold bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">School</Label>
                          <Input placeholder="e.g. Highland High" value={profile.school ?? ''} onChange={e => setProfile({...profile, school: e.target.value})} className="h-11 rounded-xl border font-bold bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Intended Major</Label>
                          <Input placeholder="e.g. Business" value={profile.intendedMajor ?? ''} onChange={e => setProfile({...profile, intendedMajor: e.target.value})} className="h-11 rounded-xl border font-bold bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Hometown</Label>
                          <Input placeholder="City, State" value={profile.hometown ?? ''} onChange={e => setProfile({...profile, hometown: e.target.value})} className="h-11 rounded-xl border font-bold bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Jersey Number</Label>
                          <Input placeholder="e.g. 24" value={profile.jerseyNumber ?? ''} onChange={e => setProfile({...profile, jerseyNumber: e.target.value})} className="h-11 rounded-xl border font-bold bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                        </div>
                      </div>
                    </div>

                    {/* Group 4: Contact */}
                    <div className="rounded-2xl bg-muted/30 border border-muted/40 p-5 space-y-4">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-base">📬</span>
                        <p className="text-[10px] font-black uppercase tracking-[0.25em] text-foreground">Recruiting Contact</p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Player Email</Label>
                          <Input type="email" placeholder="athlete@example.com" value={contact.playerEmail ?? ''} onChange={e => setContact({...contact, playerEmail: e.target.value})} className="h-11 rounded-xl border font-bold bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Parent / Guardian Email</Label>
                          <Input type="email" placeholder="parent@example.com" value={contact.parentEmail ?? ''} onChange={e => setContact({...contact, parentEmail: e.target.value})} className="h-11 rounded-xl border font-bold bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                        </div>
                        <div className="space-y-1.5 sm:col-span-2">
                          <Label className="text-[9px] font-black uppercase tracking-widest text-muted-foreground ml-1">Coach Email <span className="text-primary">(Shown on Scout Portal — scouts will reach out here)</span></Label>
                          <Input type="email" placeholder="coach@example.com" value={contact.coachEmail ?? ''} onChange={e => setContact({...contact, coachEmail: e.target.value})} className="h-11 rounded-xl border font-bold bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" />
                        </div>
                      </div>
                    </div>

                    {/* Group 5: Narrative */}
                    <div className="rounded-2xl bg-muted/30 border border-muted/40 p-5 space-y-3">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-base">📝</span>
                        <p className="text-[10px] font-black uppercase tracking-[0.25em] text-foreground">Athlete Narrative</p>
                      </div>
                      <Textarea value={profile.bio ?? ''} onChange={e => setProfile({...profile, bio: e.target.value})} className="min-h-[130px] rounded-xl border font-medium p-4 resize-none bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" placeholder="Athlete recruitment summary, playing style, strengths…" />
                    </div>

                    {/* Group 6: Institutional Pulse */}
                    <div className="rounded-2xl bg-primary/5 border border-primary/15 p-5 space-y-3">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-base">🔭</span>
                        <p className="text-[10px] font-black uppercase tracking-[0.25em] text-primary">Institutional Pulse</p>
                        <span className="ml-auto text-[8px] font-black uppercase text-primary/50 tracking-wider bg-primary/10 px-2 py-0.5 rounded-full">Public</span>
                      </div>
                      <Textarea value={profile.institutionalPulse ?? ''} onChange={e => setProfile({...profile, institutionalPulse: e.target.value})} className="min-h-[110px] rounded-xl border border-primary/20 font-medium p-4 resize-none bg-white/60 focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all" placeholder="Coach feedback, status update, or strategic notes visible on the scout portal…" />
                      <p className="text-[9px] font-bold text-primary/50 uppercase tracking-wider">Updates the strategic pulse on the public scout portal</p>
                    </div>

                  </TabsContent>

                  {/* ─────── SKILLS & ACHIEVEMENTS TAB ─────── */}
                  <TabsContent value="skills" className="mt-8 space-y-8">
                    <div className="flex items-center gap-3">
                      <div className="bg-primary/10 p-2.5 rounded-2xl text-primary"><Star className="h-5 w-5" /></div>
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Operational Skills &amp; Achievements</p>
                        <p className="text-[9px] text-muted-foreground font-bold uppercase tracking-widest mt-0.5">Shown on the Scout Portal and included in the Scouting PDF</p>
                      </div>
                    </div>

                    {/* Current tags */}
                    <div className="flex flex-wrap gap-2 min-h-[48px] p-4 bg-muted/10 rounded-2xl border border-dashed border-muted/60">
                      {(member.skills || []).map((skill, idx) => (
                        <span key={idx} className="inline-flex items-center gap-1.5 bg-white border border-muted text-foreground px-4 py-1.5 rounded-xl font-black text-[10px] uppercase shadow-sm group">
                          {skill}
                          <button type="button" onClick={() => updateMember(member.id, { skills: (member.skills || []).filter((_, i) => i !== idx) })} className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-red-500 ml-1">&times;</button>
                        </span>
                      ))}
                      {(member.achievements || []).map((award, idx) => (
                        <span key={idx} className="inline-flex items-center gap-2 bg-amber-50 text-amber-700 border border-amber-200 px-4 py-1.5 rounded-xl font-black text-[10px] uppercase shadow-sm group">
                          <Trophy className="h-3 w-3" /> {award}
                          <button type="button" onClick={() => updateMember(member.id, { achievements: (member.achievements || []).filter((_, i) => i !== idx) })} className="opacity-0 group-hover:opacity-100 transition-opacity text-amber-400 hover:text-red-500 ml-1">&times;</button>
                        </span>
                      ))}
                      {!(member.skills?.length) && !(member.achievements?.length) && (
                        <p className="text-[10px] text-muted-foreground italic font-bold opacity-40 self-center">No skills or achievements added yet.</p>
                      )}
                    </div>

                    {/* Add inputs */}
                    <div className="space-y-3">
                      <div className="flex gap-2">
                        <Input
                          placeholder="Add a skill (e.g. Speed, Leadership, Vision)..."
                          value={skillInput}
                          onChange={e => setSkillInput(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter' && skillInput.trim()) { updateMember(member.id, { skills: [...(member.skills || []), skillInput.trim()] }); setSkillInput(''); } }}
                          className="h-12 rounded-2xl border-2 font-bold text-sm flex-1"
                        />
                        <Button type="button" size="sm" variant="outline" className="h-12 px-5 rounded-2xl border-2 font-black uppercase text-[9px]" onClick={() => { if (skillInput.trim()) { updateMember(member.id, { skills: [...(member.skills || []), skillInput.trim()] }); setSkillInput(''); } }}>
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="flex gap-2">
                        <Input
                          placeholder="Add achievement (e.g. MVP 2024, All-State)..."
                          value={achievementInput}
                          onChange={e => setAchievementInput(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter' && achievementInput.trim()) { updateMember(member.id, { achievements: [...(member.achievements || []), achievementInput.trim()] }); setAchievementInput(''); } }}
                          className="h-12 rounded-2xl border-2 font-bold text-sm flex-1"
                        />
                        <Button type="button" size="sm" variant="outline" className="h-12 px-5 rounded-2xl border-2 font-black uppercase text-[9px] border-amber-200 text-amber-600 hover:bg-amber-50" onClick={() => { if (achievementInput.trim()) { updateMember(member.id, { achievements: [...(member.achievements || []), achievementInput.trim()] }); setAchievementInput(''); } }}>
                          <Trophy className="h-4 w-4" />
                        </Button>
                      </div>
                      <p className="text-[9px] font-bold text-muted-foreground opacity-40 uppercase tracking-widest">Press Enter or + to add &bull; Hover badge to remove &bull; Saves immediately to roster &amp; scout portal</p>
                    </div>
                  </TabsContent>

                  <TabsContent value="athletic" className="mt-8 space-y-8">
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] font-black uppercase tracking-widest text-primary opacity-60">Strategic Performance Metrics</p>
                      <Button type="button" size="sm" variant="outline" className="h-8 text-[8px] font-black uppercase rounded-xl border-2" onClick={addCustomStat}><Plus className="h-3 w-3 mr-1" /> Custom Metric</Button>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      {getSportFields().map(f => (
                        <div key={f.key} className="space-y-2 bg-muted/20 p-5 rounded-3xl border border-black/5">
                          <Label className="text-[10px] font-black uppercase ml-1">{f.label}</Label>
                          <Input type={f.type} value={metrics[f.key] ?? ''} onChange={e => onChangeMetric(f.key, e.target.value)} className="h-12 border-2 rounded-xl font-black bg-white" />
                        </div>
                      ))}
                    </div>
                    
                    {customStats.length > 0 && (
                      <div className="grid grid-cols-2 gap-4">
                        {customStats.map((cs: any, i: number) => (
                          <div key={`cs-${i}`} className="flex items-end gap-2 bg-primary/5 p-5 rounded-3xl border border-primary/10">
                            <div className="flex-1 space-y-2">
                               <Label className="text-[10px] font-black uppercase ml-1 opacity-50">Label</Label>
                               <Input value={cs.label} onChange={e => updateCustomStat(i, 'label', e.target.value)} className="h-10 border-2 rounded-xl font-bold bg-white" />
                            </div>
                            <div className="flex-1 space-y-2">
                               <Label className="text-[10px] font-black uppercase ml-1 opacity-50">Value</Label>
                               <Input value={cs.value} onChange={e => updateCustomStat(i, 'value', e.target.value)} className="h-10 border-2 rounded-xl font-bold bg-white" />
                            </div>
                            <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0 text-red-500 rounded-xl hover:bg-red-50" onClick={() => removeCustomStat(i)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="seasonal" className="mt-8 space-y-6">
                    {currentSquad && <PlayerGameStats key={currentSquad.id + member.id} teamId={currentSquad.id} player={member.id} />}
                    <div className="flex items-center justify-between">
                      <div className="space-y-1">
                        <p className="text-[10px] font-black uppercase tracking-widest text-primary opacity-70">Verified Seasonal Records</p>
                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider">
                          {activeSport} · {getSeasonalStatColumns().length} tracked metrics
                        </p>
                      </div>
                      <Button type="button" size="sm" variant="outline" className="h-8 text-[8px] font-black uppercase rounded-xl border-2" onClick={handleAddStatRow}>
                        <Plus className="h-3 w-3 mr-1" /> Add Season
                      </Button>
                    </div>

                    {/* Column Legend */}
                    <div className="flex flex-wrap gap-1.5">
                      {getSeasonalStatColumns().map(col => (
                        <span key={col.key} title={col.tooltip} className="bg-primary/5 text-primary px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wider cursor-default border border-primary/10">
                          {col.label}{col.tooltip ? <span className="opacity-40 normal-case font-normal ml-1">= {col.tooltip}</span> : ''}
                        </span>
                      ))}
                    </div>

                    <div className="space-y-4">
                      {activeSport === 'Custom' && (
                        <p className="text-[9px] font-bold text-primary/60 uppercase tracking-widest bg-primary/5 px-4 py-2 rounded-xl border border-primary/10">
                          Custom sport — use the label fields above to rename each stat column to match your sport.
                        </p>
                      )}
                      {stats.map((s, i) => {
                        const cols = getSeasonalStatColumns();
                        return (
                          <div key={s.id} className="bg-muted/20 p-5 rounded-3xl border border-black/5 space-y-3">
                            <div className="flex items-center justify-between gap-3">
                              <div className="space-y-1 min-w-[80px]">
                                <Label className="text-[8px] font-black uppercase ml-1 opacity-50">Season</Label>
                                <Input value={s.season} onChange={e => updateStat(s.id, 'season', e.target.value)} className="h-10 border-2 rounded-xl font-bold text-center bg-white w-[90px]" />
                              </div>
                              <div className="space-y-1 min-w-[60px]">
                                <Label className="text-[8px] font-black uppercase ml-1 opacity-50">GP</Label>
                                <Input type="number" value={s.gamesPlayed ?? ''} onChange={e => updateStat(s.id, 'gamesPlayed', parseInt(e.target.value))} className="h-10 border-2 rounded-xl font-bold text-center bg-white w-[70px]" />
                              </div>
                              <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-red-400 rounded-lg hover:bg-red-50 ml-auto shrink-0" onClick={() => handleDeleteStat(s.id)}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                            <div className="overflow-x-auto pb-1">
                              <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(cols.length, 5)}, minmax(70px, 1fr))` }}>
                                {cols.map(col => (
                                  <div key={col.key} className="space-y-1">
                                    <Label className="text-[8px] font-black uppercase ml-1 opacity-50" title={col.tooltip}>{col.label}</Label>
                                    <Input
                                      type="number"
                                      step="0.1"
                                      placeholder="—"
                                      value={(s as any)[col.key] ?? ''}
                                      onChange={e => {
                                        const raw = parseFloat(e.target.value);
                                        updateStat(s.id, col.key, isNaN(raw) ? "" : Math.round(raw * 10) / 10);
                                      }}
                                      className="h-10 border-2 rounded-xl font-bold text-center bg-white w-full"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {stats.length === 0 && (
                        <div className="text-center py-12 border-2 border-dashed rounded-4xl opacity-30">
                          <History className="h-8 w-8 mx-auto mb-2 opacity-20" />
                          <p className="text-[10px] font-black uppercase">No seasonal records yet.</p>
                          <p className="text-[9px] font-bold text-muted-foreground mt-1">Click "Add Season" to start tracking {activeSport} stats.</p>
                        </div>
                      )}
                    </div>
                  </TabsContent>
                    
                  <TabsContent value="gallery" className="mt-8 space-y-8">
                    <div className="flex items-center justify-between">
                      <div className="space-y-1">
                        <p className="text-[10px] font-black uppercase tracking-widest text-primary opacity-60">Scouting Photo Gallery</p>
                        <p className="text-[8px] font-bold text-muted-foreground uppercase">Upload up to 5 strategic photos for recruiters (Max 5MB each).</p>
                      </div>
                      <input type="file" id="gallery-upload" className="hidden" accept={RASTER_IMAGE_ACCEPT} onChange={handleGalleryUpload} disabled={photos.length >= 5} />
                      <Button type="button" size="sm" variant="outline" className="h-10 px-6 font-black uppercase text-[10px] rounded-xl border-2" onClick={() => document.getElementById('gallery-upload')?.click()} disabled={photos.length >= 5}>
                        <Camera className="h-4 w-4 mr-2" /> Add Photo
                      </Button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-6">
                      {photos.map((photoUrl, i) => (
                        <div key={i} className="relative group aspect-square rounded-[2.5rem] overflow-hidden border-4 border-white shadow-xl ring-1 ring-black/5">
                          <img src={mediaReadUrl(photoUrl,storage.app.options.storageBucket)} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" alt={`Gallery ${i}`} />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                            <Button type="button" variant="destructive" size="icon" aria-label={`Delete gallery photo ${i+1}`} className="h-12 w-12 rounded-2xl shadow-2xl" onClick={() => handleDeletePhoto(photoUrl)}>
                              <Trash2 className="h-6 w-6" />
                            </Button>
                          </div>
                        </div>
                      ))}
                      {photos.length === 0 && (
                        <div className="col-span-full py-20 text-center border-4 border-dashed rounded-[3rem] opacity-20">
                          <Camera className="h-12 w-12 mx-auto mb-4" />
                          <p className="text-sm font-black uppercase tracking-widest">No additional scouting photos archived.</p>
                        </div>
                      )}
                    </div>
                  </TabsContent>
                </Tabs>
              </div>
            </div>


            <DialogFooter className="pt-6">
              <Button 
                className="w-full h-16 rounded-4xl text-lg font-black shadow-xl shadow-primary/20 active:scale-[0.98] transition-all"
                onClick={handleUpdateProfile}
                disabled={isSyncing}
              >
                {isSyncing ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin mr-3" />
                    Synchronizing Tactical Folder...
                  </>
                ) : (
                  "Commit Pack Synchronization"
                )}
              </Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── ADD FILM DIALOG ── */}
      <Dialog open={isAddFilmOpen} onOpenChange={setIsAddFilmOpen}>
        <DialogContent className="rounded-[3rem] sm:max-w-lg p-0 border-none shadow-2xl overflow-hidden bg-white">
          <div className="bg-black text-white p-8 space-y-2 relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-10 pointer-events-none -rotate-12"><Video className="h-24 w-24" /></div>
            <DialogTitle className="font-black text-xl uppercase tracking-tight relative z-10">Archive Film</DialogTitle>
            <DialogDescription className="text-white/40 text-[10px] font-black uppercase tracking-widest relative z-10">Add a highlight clip to this athlete&apos;s reel.</DialogDescription>
          </div>
          <div className="p-8 space-y-6">
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Clip Title</Label>
              <Input placeholder="e.g. Spring Showcase – Pitching" className="h-12 rounded-2xl border-2 font-bold" value={filmTitle} onChange={e => setFilmTitle(e.target.value)} />
            </div>
            
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Archive Method</Label>
              <div className="grid grid-cols-2 gap-3">
                 <Button type="button" variant="outline" className="h-12 rounded-2xl font-black text-[10px] uppercase border-2 hover:bg-black hover:text-white transition-all flex"><LinkIcon className="h-4 w-4 mr-2" /> URL Link</Button>
                 <Button type="button" variant="outline" className="h-12 rounded-2xl font-black text-[10px] uppercase border-2 border-primary text-primary hover:bg-primary hover:text-white transition-all flex" onClick={() => {
                    const el = document.getElementById('film-upload');
                    if(el) el.click();
                 }}><Upload className="h-4 w-4 mr-2" /> Upload File</Button>
              </div>
              <input type="file" id="film-upload" accept="video/mp4,video/quicktime,video/webm,video/x-m4v" className="hidden" onChange={(e) => {
                  const file = e.target.files?.[0];
                  if(file) {
                    const validationError = validatePracticeFilmFile(file);
                    if (validationError) {
                      toast({ title: 'Invalid Video', description: validationError, variant: 'destructive' });
                      e.target.value = '';
                      return;
                    }
                    setSelectedFilmFile(file);
                    setFilmUrl(URL.createObjectURL(file));
                    toast({ title: 'Video Optimized', description: 'Resource prioritized for cloud storage. Ready for archive.' });
                  }
               }} />
            </div>

            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Video Resource (URL or Upload)</Label>
              <Input placeholder="https://youtu.be/... or Local Upload" className="h-12 rounded-2xl border-2 font-bold bg-muted/10" value={filmUrl} onChange={e => setFilmUrl(e.target.value)} disabled={filmUrl.startsWith('blob:')} />
              {filmUrl.startsWith('blob:') && <p className="text-[8px] font-black uppercase text-green-600 mt-2 px-2 flex items-center"><CheckCircle2 className="h-3 w-3 mr-1" /> H.265 / WebM Optimized • Ready</p>}
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Category</Label>
              <Select value={filmType} onValueChange={setFilmType}>
                <SelectTrigger className="h-12 rounded-2xl border-2 font-bold"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Highlight">Highlight</SelectItem>
                  <SelectItem value="fullGame">Full Game</SelectItem>
                  <SelectItem value="skills">Skills / Drills</SelectItem>
                  <SelectItem value="practice">Practice</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="p-8 pt-0 gap-3 sm:gap-0">
            <Button variant="ghost" onClick={() => { setIsAddFilmOpen(false); setFilmUrl(''); }} className="rounded-2xl font-black uppercase text-[10px] h-12 px-6">Cancel</Button>
            <Button onClick={handleAddFilm} disabled={!filmUrl || !filmTitle.trim()} className="rounded-2xl font-black uppercase text-[10px] px-8 h-12 shadow-xl shadow-primary/20 hover:scale-[1.02] transition-transform">Archive Film</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── VIDEO VIEWER + COMMENT DIALOG ── */}
      <Dialog open={!!selectedVideo} onOpenChange={() => { setSelectedVideo(null); setManualSeekTime(null); }}>
        <DialogContent className="rounded-none sm:rounded-[3rem] w-full sm:max-w-4xl h-full sm:h-auto sm:max-h-[95vh] p-0 border-none shadow-2xl overflow-hidden bg-white flex flex-col">
          <DialogTitle className="sr-only">Video Viewer</DialogTitle>
          <DialogClose asChild>
            <Button variant="ghost" size="icon" className="absolute top-4 right-4 z-60 h-10 w-10 rounded-full bg-black/50 hover:bg-black/70 text-white border border-white/20 backdrop-blur-md shadow-2xl transition-all">
              <X className="h-5 w-5" />
            </Button>
          </DialogClose>
          {selectedVideo && (
            <div className="flex flex-col h-full overflow-hidden">
              {/* STICKY HEADER FOR MOBILE */}
              <div className="bg-black aspect-video shrink-0 relative flex items-center justify-center shadow-2xl z-20 sm:rounded-t-[3rem] overflow-hidden">
                {selectedVideo.url ? (() => {
                    const srcUrl = selectedVideo.url;
                    const isYouTube = srcUrl.includes('youtube.com') || srcUrl.includes('youtu.be');
                    const ytMatch = isYouTube ? srcUrl.match(/(?:v=|\/|embed\/|youtu.be\/)([^&?#/]{11})/) : null;
                    
                    if (isYouTube && ytMatch) {
                      const videoId = ytMatch[1];
                      const origin = typeof window !== 'undefined' ? window.location.origin : '';
                      let start = 0;
                      let end = 0;

                      if (manualSeekTime !== null) {
                         start = Math.floor(manualSeekTime);
                      } else if (selectedVideo.segments && selectedVideo.segments.length > 0) {
                         const seg = selectedVideo.segments[currentSegmentIndex];
                         start = Math.floor(seg.start);
                         end = Math.floor(seg.end);
                      } else if ((selectedVideo as any).startAt) {
                         start = Math.floor((selectedVideo as any).startAt);
                         if ((selectedVideo as any).endAt) {
                            end = Math.floor((selectedVideo as any).endAt);
                         }
                      }

                      const finalSrc = `https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&rel=0&enablejsapi=1&origin=${origin}&start=${start}${end > 0 ? `&end=${end}` : ''}`;
                      
                      return (
                        <div className="absolute inset-0">
                          <iframe
                            key={`${selectedVideo.id}_${currentSegmentIndex}_${manualSeekTime}_${start}_${end}`}
                            src={finalSrc}
                            className="absolute inset-0 w-full h-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                            allowFullScreen
                          />
                          {selectedVideo.segments && selectedVideo.segments.length > 1 && (
                            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-4 bg-black/60 backdrop-blur-md px-6 py-3 rounded-full border border-white/20 z-50">
                               <Button 
                                 variant="ghost" 
                                 size="icon" 
                                 className="h-8 w-8 text-white hover:bg-white/20" 
                                 disabled={currentSegmentIndex === 0}
                                 onClick={(e) => { e.stopPropagation(); setCurrentSegmentIndex(prev => prev - 1); }}
                               >
                                 <ChevronLeft className="h-5 w-5" />
                               </Button>
                               <span className="text-white text-[10px] font-black uppercase tracking-widest min-w-[100px] text-center">
                                 Segment {currentSegmentIndex + 1} of {selectedVideo.segments.length}
                               </span>
                               <Button 
                                 variant="ghost" 
                                 size="icon" 
                                 className="h-8 w-8 text-white hover:bg-white/20" 
                                 disabled={currentSegmentIndex === selectedVideo.segments.length - 1}
                                 onClick={(e) => { e.stopPropagation(); setCurrentSegmentIndex(prev => prev + 1); }}
                               >
                                 <ChevronRight className="h-5 w-5" />
                               </Button>
                            </div>
                          )}
                        </div>
                      );
                    }
                    
                    // STABILIZED: Use Media Fragment URI (#t=start,end) to strictly limit playback range in-browser
                    const fragment = selectedVideo.startAt !== undefined && selectedVideo.endAt !== undefined 
                      ? `#t=${selectedVideo.startAt},${selectedVideo.endAt}` 
                      : (selectedVideo.segments?.length ? `#t=${selectedVideo.segments[currentSegmentIndex].start},${selectedVideo.segments[currentSegmentIndex].end}` : '');

                    return (
                       <video 
                         ref={videoRef}
                         src={mediaReadUrl(selectedVideo.url.split('#')[0],storage.app.options.storageBucket) + fragment}
                         className="absolute inset-0 w-full h-full object-contain" 
                         controls 
                         autoPlay 
                         onLoadedMetadata={(event) => {
                           if (selectedVideo && Number.isFinite(event.currentTarget.duration)) {
                             setSelectedVideo({ ...selectedVideo, durationSeconds: event.currentTarget.duration });
                           }
                         }}
                         onTimeUpdate={(e) => {
                            const v = e.currentTarget;
                            if (member.playerId && selectedVideo?.id && auth.currentUser && v.duration > 0 && v.currentTime / v.duration >= 0.75 && watchProgressSavedRef.current !== selectedVideo.id) {
                              watchProgressSavedRef.current = selectedVideo.id;
                              void setDoc(doc(db, 'players', member.playerId, 'videos', selectedVideo.id, 'watchProgress', auth.currentUser.uid), {
                                userId: auth.currentUser.uid,
                                percentage: 75,
                                watchedAt: new Date().toISOString(),
                              }).catch(() => { watchProgressSavedRef.current = null; });
                            }
                            if (selectedVideo.segments && selectedVideo.segments.length > 0) {
                                const seg = selectedVideo.segments[currentSegmentIndex];
                                if (v.currentTime >= seg.end) {
                                    if (currentSegmentIndex < selectedVideo.segments.length - 1) {
                                        const next = currentSegmentIndex + 1;
                                        setCurrentSegmentIndex(next);
                                        v.currentTime = selectedVideo.segments[next].start;
                                        v.play();
                                    } else {
                                        v.pause();
                                    }
                                }
                            } else if (selectedVideo.endAt && v.currentTime >= selectedVideo.endAt) {
                                v.pause();
                                v.currentTime = selectedVideo.endAt;
                            } else if (selectedVideo.startAt && v.currentTime < selectedVideo.startAt - 1) {
                                // Prevent manual rewind past the clip start
                                v.currentTime = selectedVideo.startAt;
                            }
                         }}
                       />
                     );
                })() : (
                  <div className="flex flex-col items-center gap-3 opacity-30">
                    <Video className="h-16 w-16 text-white" />
                    <p className="text-white text-xs font-black uppercase">No URL provided</p>
                  </div>
                )}
                <div className="absolute top-4 left-4">
                  <Badge className="bg-primary text-white border-none font-black text-[8px] uppercase">{selectedVideo.type}</Badge>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto custom-scrollbar bg-zinc-50/50">
                <div className="grid grid-cols-1 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x">
                  <div className="md:col-span-3 p-6 sm:p-8 space-y-6">
                  <h3 className="font-black text-lg uppercase">{selectedVideo.title}</h3>
                  <div className="space-y-3">
                    {(selectedVideo.comments || []).length === 0 && (
                      <p className="text-xs font-black uppercase opacity-30 py-6 text-center">No coach marks yet.</p>
                    )}
                    {(selectedVideo.comments || []).map((c: VideoComment, i: number) => (
                       <div 
                         key={i} 
                         className="flex gap-3 p-4 bg-muted/20 rounded-2xl cursor-pointer hover:bg-primary/5 transition-colors group relative border border-transparent hover:border-primary/20"
                         onClick={() => {
                           if (c.timestamp != null) {
                             setManualSeekTime(c.timestamp);
                             if (videoRef.current) {
                               videoRef.current.currentTime = c.timestamp;
                               videoRef.current.play();
                             }
                           }
                         }}
                       >
                         <div className="h-8 w-8 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 group-hover:bg-primary group-hover:text-white transition-colors">
                           <Play className="h-4 w-4" />
                         </div>
                         <div className="flex-1 min-w-0">
                           {c.timestamp != null && (
                             <span className="text-[8px] font-black uppercase bg-primary text-white px-2 py-0.5 rounded-full mr-2">
                               {Math.floor(c.timestamp / 60)}:{String(c.timestamp % 60).padStart(2, '0')}
                             </span>
                           )}
                           <p className="text-xs font-bold mt-1">{c.text}</p>
                           <p className="text-[9px] text-muted-foreground font-black uppercase mt-1">{c.authorName}</p>
                         </div>
                         <div className="absolute right-4 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <p className="text-[8px] font-black uppercase text-primary tracking-widest">Jump to Mark</p>
                         </div>
                       </div>
                    ))}
                  </div>
                </div>
                {isStaff && <div className="md:col-span-2 p-8 space-y-4 bg-muted/10">
                  <p className="text-[10px] font-black uppercase tracking-widest text-primary">Add Coach Mark</p>
                  <div className="space-y-3">
                    <Input
                      placeholder="Timestamp (e.g. 1:24)"
                      className="h-10 rounded-xl border-2 font-bold text-xs"
                      value={commentTimestamp}
                      onChange={e => setCommentTimestamp(e.target.value)}
                    />
                    <Textarea
                      placeholder="e.g. Great hip rotation on this swing..."
                      className="rounded-xl border-2 font-medium text-xs min-h-[100px] resize-none"
                      value={newComment}
                      onChange={e => setNewComment(e.target.value)}
                    />
                    <Button
                      className="w-full rounded-xl font-black uppercase text-[10px] shadow-lg shadow-primary/20"
                      onClick={async () => {
                        if (!newComment || !selectedVideo?.id || !member.playerId) return;
                        let secs: number;
                        try {
                          secs = parsePracticeTimestamp(commentTimestamp, selectedVideo.durationSeconds || videoRef.current?.duration);
                        } catch (error: any) {
                          toast({ title: 'Invalid Timestamp', description: error?.message || 'Enter a valid timestamp.', variant: 'destructive' });
                          return;
                        }
                        const newC: VideoComment = {
                          id: `c_${Date.now()}`,
                          text: newComment,
                          timestamp: secs,
                          authorName: user?.name || 'Coach',
                          createdAt: new Date().toISOString()
                        };
                        const updated = { ...selectedVideo, comments: [...(selectedVideo.comments || []), newC] };
                        await updatePlayerVideo(member.playerId, selectedVideo.id, updated);
                        setSelectedVideo(updated);
                        setVideos((prev: PlayerVideo[]) => prev.map((v: PlayerVideo) => v.id === selectedVideo.id ? updated : v));
                        setNewComment('');
                        setCommentTimestamp('');
                        toast({ title: "Mark Saved" });
                      }}
                      disabled={!newComment}
                    >
                      <Bookmark className="h-3 w-3 mr-2" /> Save Mark
                    </Button>
                  </div>
                </div>}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}




function StaffEvalPanel({
  evals,
  playerId,
  addEvaluation,
  onSaved,
}: {
  evals: any[];
  playerId: string | null | undefined;
  addEvaluation: (playerId: string, data: any) => Promise<any>;
  onSaved: () => void;
}) {
  const [draft, setDraft] = React.useState({ athleticism: 5, skillLevel: 5, gameIQ: 5, leadership: 5 });
  const [saving, setSaving] = React.useState(false);

  const avg = React.useMemo(() => {
    if (evals.length === 0) return null;
    const t = evals.reduce((a: any, c: any) => ({
      athleticism: a.athleticism + (c.athleticism || 0),
      skillLevel: a.skillLevel + (c.skillLevel || 0),
      gameIQ: a.gameIQ + (c.gameIQ || 0),
      leadership: a.leadership + (c.leadership || 0),
    }), { athleticism: 0, skillLevel: 0, gameIQ: 0, leadership: 0 });
    const n = evals.length;
    return {
      athleticism: t.athleticism / n,
      skillLevel: t.skillLevel / n,
      gameIQ: t.gameIQ / n,
      leadership: t.leadership / n,
      overall: (t.athleticism + t.skillLevel + t.gameIQ + t.leadership) / (n * 4),
    };
  }, [evals]);

  const handleSave = async () => {
    if (!playerId) return;
    setSaving(true);
    try {
      await addEvaluation(playerId, { ...draft, createdAt: new Date().toISOString() });
      onSaved();
      toast({ title: 'Evaluation Saved', description: 'Ratings published to athlete profile.' });
    } catch (e: any) {
      toast({ title: 'Save Failed', description: e.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const metrics = [
    { key: 'athleticism', label: 'Athleticism' },
    { key: 'skillLevel', label: 'Skill Level' },
    { key: 'gameIQ', label: 'Game IQ' },
    { key: 'leadership', label: 'Leadership' },
  ];

  return (
    <div className="border-t px-6 pb-6 pt-5 space-y-5">
      {/* Current average (read-only) */}
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
          Staff Rating ({evals.length} submission{evals.length !== 1 ? 's' : ''})
        </p>
        {avg && (
          <span className="text-lg font-black text-primary">{avg.overall.toFixed(1)} / 10</span>
        )}
      </div>

      {avg && (
        <div className="space-y-2">
          {metrics.map(m => (
            <div key={m.key} className="space-y-1">
              <div className="flex justify-between text-[9px] font-black uppercase text-muted-foreground">
                <span>{m.label}</span>
                <span>{(avg as any)[m.key].toFixed(1)}</span>
              </div>
              <Progress value={(avg as any)[m.key] * 10} className="h-1.5" />
            </div>
          ))}
        </div>
      )}

      {/* Staff slider input */}
      <div className="bg-muted/20 rounded-2xl p-5 space-y-4 border border-dashed border-muted">
        <p className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-2">
          <ShieldCheck className="h-3.5 w-3.5" /> Post Staff Evaluation
        </p>
        {metrics.map(m => (
          <div key={m.key} className="space-y-2">
            <div className="flex justify-between items-center">
              <Label className="text-[10px] font-black uppercase">{m.label}</Label>
              <span className="text-sm font-black text-primary">{(draft as any)[m.key]} / 10</span>
            </div>
            <Slider
              min={1} max={10} step={1}
              value={[(draft as any)[m.key]]}
              onValueChange={val => setDraft(prev => ({ ...prev, [m.key]: val[0] }))}
              className="accent-primary"
            />
          </div>
        ))}
        <Button
          onClick={handleSave}
          disabled={saving || !playerId}
          className="w-full h-11 rounded-xl font-black uppercase text-[10px] bg-primary text-white shadow-lg shadow-primary/20 hover:scale-[1.01] transition-transform"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ShieldCheck className="h-4 w-4 mr-2" />}
          {saving ? 'Saving...' : 'Submit Staff Evaluation'}
        </Button>
      </div>
    </div>
  );
}
