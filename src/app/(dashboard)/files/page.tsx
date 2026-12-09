"use client";
import { useClockFormat } from '@/hooks/use-clock-format';
import { SignatureConsent } from '@/components/legal/signature-consent';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FileText, Download, Upload, Trash2, Plus, ShieldCheck, Search, FileSignature, Clock, Users, FolderClosed, FolderOpen, Image as ImageIcon, Video, Link as LinkIcon, File as FileIcon, ExternalLink, Play, Eye, ChevronRight, Check, CheckCircle2, Loader2, X } from 'lucide-react';
import { format, differenceInYears } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { useTeam, TeamFile, Member, TeamDocument } from '@/components/providers/team-provider';
import { usePendingWaivers } from '@/hooks/use-pending-waivers';
import { generateBrandedPDF } from '@/lib/pdf-utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription, DialogFooter, DialogClose } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import {getAuthToken,authHeader} from '@/lib/client-auth';
import {isLibraryLinkAllowed,LIBRARY_FILE_LIMIT} from '@/lib/library-policy';
import { collection, query, orderBy, where } from '@/firebase/season-firestore';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { LibraryPreview } from './LibraryPreview';
import { AccessRestricted } from '@/components/layout/AccessRestricted';
import { NoActiveTeamState } from '@/components/layout/NoActiveTeamState';

const MEMBER_VISIBLE_FILE_CATEGORIES = [
  'Documents', 'Photos', 'Compliance', 'Other',
  'Playbook', 'Medical', 'Scouting', 'Link / URL',
];

function DocumentSigningDialog({ doc: d, onSign, members, onComplete }: { doc: TeamDocument, onSign: (document: Pick<TeamDocument, 'id' | 'version' | 'textHash'>, sig: string, mid: string) => Promise<boolean>, members: Member[], onComplete: () => void }) {
  const [consent, setConsent] = useState(false);
  const [signature, setSignature] = useState('');
  const [targetMemberId, setTargetMemberId] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => { if (members.length === 1 && !targetMemberId) setTargetMemberId(members[0].id); }, [members, targetMemberId]);
  const handleSign = async () => {
    if (!consent || !signature.trim() || !agreed || !targetMemberId) return;
    setIsProcessing(true);
    const success = await onSign(d, signature, targetMemberId);
    if (success) { setIsOpen(false); onComplete(); }
    setIsProcessing(false);
  };
  return (
    <Dialog open={isOpen} onOpenChange={open => { setConsent(false); setIsOpen(open); }}>
      <DialogTrigger asChild>
        <Button className="w-full h-12 rounded-2xl font-black uppercase text-xs tracking-widest shadow-lg shadow-primary/20 active:scale-95 transition-all">Execute Document <ChevronRight className="ml-2 h-4 w-4" /></Button>
      </DialogTrigger>
      <DialogContent className="rounded-[2.5rem] sm:max-w-2xl p-0 overflow-hidden border-none shadow-2xl">
        <DialogTitle className="sr-only">Execute Verified Signature</DialogTitle>

        <div className="p-8 space-y-6 overflow-y-auto max-h-[90vh]">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black uppercase tracking-tight">{d.title}</DialogTitle>
            <DialogDescription className="font-bold text-primary uppercase text-[10px] tracking-widest">Verified Execution Protocol</DialogDescription>
          </DialogHeader>
          <div className="p-1 bg-muted rounded-2xl border-2">
            <ScrollArea className="h-48 p-4 bg-white rounded-xl shadow-inner">
              <p className="text-sm font-medium leading-relaxed whitespace-pre-wrap text-foreground/80">{d.content}</p>
            </ScrollArea>
          </div>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Signing For</Label>
              <Select value={targetMemberId} onValueChange={setTargetMemberId}>
                <SelectTrigger className="h-12 rounded-xl border-2 font-bold"><SelectValue placeholder="Select member..." /></SelectTrigger>
                <SelectContent className="rounded-xl">{members.map(m => <SelectItem key={m.id} value={m.id} className="font-bold">{m.name} ({m.position})</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex items-center space-x-3 p-4 bg-primary/5 rounded-2xl border border-primary/10 cursor-pointer" onClick={() => setAgreed(!agreed)}>
              <div className={cn("h-6 w-6 rounded-lg border-2 flex items-center justify-center transition-all", agreed ? "bg-primary border-primary text-white" : "border-muted-foreground/30 bg-white")}>{agreed && <Check className="h-4 w-4 stroke-[4px]" />}</div>
              <Label className="text-[10px] font-black uppercase tracking-tight cursor-pointer leading-tight">I verify that I have read and understand all terms.</Label>
            </div>
            <div className="space-y-2">
              <SignatureConsent checked={consent} onChange={setConsent} />
              <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Digital Signature (Legal Name)</Label>
              <Input placeholder="Type your name to sign..." value={signature} onChange={e => setSignature(e.target.value)} className="h-12 rounded-2xl border-2 text-lg font-mono italic text-primary text-center" />
            </div>
          </div>
          <DialogFooter>
            <Button className="w-full h-14 rounded-2xl text-base font-black" onClick={handleSign} disabled={!consent || !agreed || !signature.trim() || !targetMemberId || isProcessing}>
              {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : "Confirm & Verify Signature"}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}


function FileTypeBadge({ category }: { category: string }) {
  const lower = category?.toLowerCase() || '';
  if (lower.includes('photo') || lower.includes('image')) return <Badge className="bg-blue-100 text-blue-700 border-none text-[8px] font-black uppercase h-5 px-2"><ImageIcon className="h-2.5 w-2.5 mr-1" />Photo</Badge>;
  if (lower.includes('video')) return <Badge className="bg-purple-100 text-purple-700 border-none text-[8px] font-black uppercase h-5 px-2"><Video className="h-2.5 w-2.5 mr-1" />Video</Badge>;
  if (lower.includes('link') || lower.includes('url')) return <Badge className="bg-green-100 text-green-700 border-none text-[8px] font-black uppercase h-5 px-2"><LinkIcon className="h-2.5 w-2.5 mr-1" />Link</Badge>;
  if (lower.includes('waiver') || lower.includes('compliance') || lower.includes('cert')) return <Badge className="bg-red-100 text-red-700 border-none text-[8px] font-black uppercase h-5 px-2"><ShieldCheck className="h-2.5 w-2.5 mr-1" />Waiver</Badge>;
  return <Badge className="bg-gray-100 text-gray-700 border-none text-[8px] font-black uppercase h-5 px-2"><FileText className="h-2.5 w-2.5 mr-1" />Doc</Badge>;
}

function FileThumbnail({ file }: { file: any }) {
  const cat = file.category?.toLowerCase() || '';
  const isImage = cat.includes('photo') || cat.includes('image') || /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(file.url || '');
  const isVideo = cat.includes('video') || /\.(mp4|mov|webm|avi)$/i.test(file.url || '');
  const isLink = cat.includes('link') || cat.includes('url');
  if (isImage && file.url && file.url !== '#') {
    return <div className="w-full h-36 rounded-2xl overflow-hidden bg-muted"><img src={file.url} alt={file.name} className="w-full h-full object-cover" /></div>;
  }
  if (isVideo && file.url && file.url !== '#') {
    return (
      <div className="w-full h-36 rounded-2xl overflow-hidden bg-black relative">
        <video src={file.url} className="w-full h-full object-cover opacity-80" />
        <div className="absolute inset-0 flex items-center justify-center"><div className="bg-white/20 backdrop-blur-sm rounded-full p-3"><Play className="h-6 w-6 text-white fill-white" /></div></div>
      </div>
    );
  }
  if (isLink) {
    return <div className="w-full h-36 rounded-2xl bg-linear-to-br from-green-50 to-emerald-100 flex flex-col items-center justify-center gap-2"><LinkIcon className="h-10 w-10 text-emerald-500" /><p className="text-[10px] font-black uppercase text-emerald-600 tracking-widest">External Link</p></div>;
  }
  return <div className="w-full h-36 rounded-2xl bg-linear-to-br from-muted/30 to-muted/60 flex flex-col items-center justify-center gap-2"><FileText className="h-10 w-10 text-muted-foreground/50" /><p className="text-[10px] font-black uppercase text-muted-foreground tracking-widest">{file.category || 'Document'}</p></div>;
}


export default function FilesPage() {
  const clockMode = useClockFormat();
  const { activeTeam, isTeamsLoading, addFile, deleteFile, user, isPro, purchasePro, isStaff, members, signTeamDocument } = useTeam();
  const db = useFirestore();
  const auth=useAuth();
  const [mounted, setMounted] = useState(false);
  const [rename,setRename] = useState<{teamId:string;uid:string;file:TeamFile} | null>(null);
  const [newDescription,setNewDescription] = useState('');
  const [newName,setNewName] = useState('');
  const [renaming,setRenaming] = useState(false);
  const [renameError,setRenameError] = useState('');
  const [fileToDelete, setFileToDelete] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('all');
  const [uploadCategory, setUploadCategory] = useState<string>('Documents');
  const [uploadDescription, setUploadDescription] = useState('');
  const [isAddLinkOpen, setIsAddLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkDesc, setLinkDesc] = useState('');
  const [isSavingLink, setIsSavingLink] = useState(false);
  const [isUploading,setIsUploading]=useState(false);
  const [isUploadOpen,setIsUploadOpen]=useState(false);
  const [documentName,setDocumentName] = useState('');
  const [preview,setPreview] = useState<{teamId:string;uid:string;file:TeamFile} | null>(null);
  const [viewingWaiver, setViewingWaiver] = useState<TeamDocument | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { pendingDocs, signingMembers, visibleSignedFiles, realTimeSignedDocIds, visibleWaiverDocuments } = usePendingWaivers();

  const filesQuery = useMemoFirebase(() => {
    if (!activeTeam || !db) return null;
    if (isStaff) return query(collection(db, 'teams', activeTeam.id, 'files'), orderBy('date', 'desc'));
    return query(collection(db, 'teams', activeTeam.id, 'files'), where('category', 'in', MEMBER_VISIBLE_FILE_CATEGORIES));
  }, [activeTeam?.id, db, isStaff]);
  const { data: rawFiles } = useCollection<TeamFile>(filesQuery);

  const resourceFiles = useMemo(() => {
    const all = rawFiles || [];
    return all
      .filter(f => !['Game Tape', 'Practice Session', 'Highlights'].includes(f.category))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }, [rawFiles]);

  const tabFiles = useMemo(() => {
    const search = searchTerm.toLowerCase();
    return resourceFiles.filter(f => {
      const cat = (f.category || '').toLowerCase();
      const matchesSearch = f.name.toLowerCase().includes(search) || f.displayName?.toLowerCase().includes(search) || cat.includes(search);
      if (!matchesSearch) return false;
      if (activeTab === 'waivers') return cat.includes('waiver') || cat.includes('cert') || cat.includes('compliance');
      if (activeTab === 'photos') return cat.includes('photo') || cat.includes('image');
      if (activeTab === 'videos') return cat.includes('video');
      if (activeTab === 'links') return cat.includes('link') || cat.includes('url');
      if (activeTab === 'docs') return !cat.includes('waiver') && !cat.includes('cert') && !cat.includes('photo') && !cat.includes('image') && !cat.includes('video') && !cat.includes('link') && !cat.includes('url') && cat !== 'signed certificate';
      return cat !== 'signed certificate';
    });
  }, [resourceFiles, searchTerm, activeTab]);

  const waiverFolders = useMemo(() => {
    const map: Record<string, Record<string, TeamFile[]>> = {};
    visibleSignedFiles.forEach(f => {
      const teamName = f.teamName || 'Unknown Squad';
      const docType = (f as any).waiverType || f.name.split(':')[0].replace('Signed','').trim() || 'General';
      if (!map[teamName]) map[teamName] = {};
      if (!map[teamName][docType]) map[teamName][docType] = [];
      map[teamName][docType].push(f);
    });
    return map;
  }, [visibleSignedFiles]);

  useEffect(() => { setMounted(true); }, []);
  if (!mounted || isTeamsLoading) {
    return <div className="py-20 text-center animate-pulse"><Loader2 className="h-10 w-10 animate-spin mx-auto text-primary" /><p className="text-xs font-black uppercase mt-4">Opening Library...</p></div>;
  }
  if (!activeTeam) return <NoActiveTeamState title="Start Your Squad Library" description="Files, waivers, photos, and links are stored inside a squad. Create a free squad or join one to begin your library." />;

  const handleAddLink = async () => {
    if (!linkUrl.trim() || !linkTitle.trim()) return;
    const url = linkUrl.startsWith('http') ? linkUrl : `https://${linkUrl}`;
    if (!isLibraryLinkAllowed(url)) {
      toast({
        title: 'Link unavailable in app',
        description: 'Use a reviewed team resource or a local app destination.',
        variant: 'destructive',
      });
      return;
    }
    setIsSavingLink(true);
    try {
      await addFile(linkTitle, 'link', 0, url, 'Link / URL', linkDesc);
      setIsAddLinkOpen(false); setLinkUrl(''); setLinkTitle(''); setLinkDesc('');
      toast({ title: 'Link Added', description: 'Resource link archived.' });
    } catch (e) { toast({ title: 'Error', variant: 'destructive' }); }
    setIsSavingLink(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      const file = e.target.files[0];
      if(file.size>LIBRARY_FILE_LIMIT){toast({title:'Upload failed',description:'Maximum file size is 10 MiB.',variant:'destructive'});return;}
      setIsUploading(true);
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try{await addFile(file.name, file.name.split('.').pop()?.toLowerCase() || 'file', file.size, ev.target?.result as string, uploadCategory, uploadDescription, documentName.trim());
          toast({ title: 'File Archived' });setUploadDescription('');setDocumentName('');setIsUploadOpen(false);
        }catch(error){toast({title:'Upload failed',description:error instanceof Error?error.message:'Unable to upload.',variant:'destructive'});}
        finally{setIsUploading(false);if(fileInputRef.current)fileInputRef.current.value='';}
      };
      reader.onerror=()=>{setIsUploading(false);toast({title:'Unable to read file',variant:'destructive'});};
      reader.readAsDataURL(file);
    }
  };

  const downloadLibrary=async(file:TeamFile)=>{
    try{
      if(!auth)throw new Error('Authentication unavailable.');
      const token=await getAuthToken(auth);if(!token)throw new Error('Please sign in again.');
      const response=await fetch('/api/teams/library?'+new URLSearchParams({teamId:activeTeam.id,fileId:file.id}),{headers:authHeader(token),cache:'no-store'});
      if(!response.ok)throw new Error((await response.json()).error||'Download unavailable.');
      const blob=await response.blob(),url=URL.createObjectURL(blob),anchor=document.createElement('a');
      anchor.href=url;anchor.download=/filename="([^"]+)"/.exec(response.headers.get('Content-Disposition')||'')?.[1]||'download';
      document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(error){toast({title:'Download failed',description:error instanceof Error?error.message:'File unavailable.',variant:'destructive'});}
  };

  const handleDownloadCertificate = (file: any) => {
    generateBrandedPDF({ title: 'Verified Signature Receipt', subtitle: 'STUDIO SECURE HUB', filename: `CERT_${file.name.replace(/\s+/g,'_')}` }, (doc, startY) => {
      const w = doc.internal.pageSize.getWidth();
      doc.setFontSize(12); doc.setFont('helvetica','bold'); doc.text('CERTIFICATE OF DIGITAL EXECUTION', 20, startY);
      doc.setFontSize(9); doc.setFont('helvetica','normal');
      doc.text(`Document: ${file.resolvedDocTitle || file.name}`, 20, startY+15);
      doc.text(`Member: ${file.resolvedMemberName || 'Authorized Signatory'}`, 20, startY+22);
      doc.text(`Timestamp: ${file.date ? format(new Date(file.date),(clockMode === '24' ? 'PPP HH:mm' : 'PPPp')) : 'TBD'}`, 20, startY+29);
      return startY + 60;
    });
    toast({ title: 'Certificate Exported' });
  };


  return (
    <div className="space-y-8 pb-32 animate-in fade-in duration-700">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1">
          <Badge className="bg-primary/10 text-primary border-none font-black uppercase text-[9px] h-6 px-3 tracking-widest">Squad Repository</Badge>
          <h1 className="text-4xl font-black uppercase tracking-tight">Library & Docs</h1>
          <p className="text-sm font-bold text-muted-foreground uppercase tracking-widest opacity-60">Official administrative repository & verified vault</p>
        </div>
        {isStaff && (
          <div className="flex flex-wrap gap-2">
            <input type="file" ref={fileInputRef} className="hidden" accept="application/pdf,image/jpeg,image/png,image/gif,image/webp" disabled={isUploading} onChange={handleFileChange} />
            <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" className="rounded-full h-10 px-6 font-black uppercase text-xs border-2">
                  <Upload className="h-4 w-4 mr-2" />Upload File
                </Button>
              </DialogTrigger>
              <DialogContent className="rounded-[2.5rem] border-none shadow-2xl p-0 sm:max-w-md overflow-hidden">

                <div className="p-8 space-y-6">
                  <DialogHeader>
                    <DialogTitle className="text-2xl font-black uppercase">Archive Resource</DialogTitle>
                    <DialogDescription className="font-bold text-primary uppercase text-[10px] tracking-widest">Upload to squad repository</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest">Category</Label>
                    <Select value={uploadCategory} onValueChange={setUploadCategory}>
                      <SelectTrigger className="h-12 rounded-xl border-2 font-bold"><SelectValue /></SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="Documents" className="font-bold">Documents</SelectItem>
                        <SelectItem value="Photos" className="font-bold">Photos</SelectItem>
                        <SelectItem value="Compliance" className="font-bold">Compliance & Waivers</SelectItem>
                        <SelectItem value="Other" className="font-bold">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="library-document-name">Document name</Label>
                    <Input id="library-document-name" maxLength={120} placeholder="Defaults to the filename" value={documentName} onChange={e => setDocumentName(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest">Description (Optional)</Label>
                    <Textarea placeholder="Purpose of this file..." value={uploadDescription} onChange={e => setUploadDescription(e.target.value)} className="rounded-xl min-h-[80px] border-2 font-medium resize-none" />
                  </div>
                  <button type="button" disabled={isUploading} className="w-full p-10 border-2 border-dashed rounded-4xl bg-muted/20 text-center space-y-3 cursor-pointer hover:border-primary/40 transition-all" onClick={() => fileInputRef.current?.click()}>
                    <div className="bg-white w-14 h-14 rounded-2xl flex items-center justify-center mx-auto shadow-sm"><FileText className="h-7 w-7 text-primary" /></div>
                    <p className="text-sm font-black uppercase tracking-widest">{isUploading?'Uploading...':'Select File'}</p>
                    <p className="text-[10px] text-muted-foreground font-bold">PDF or raster image · Maximum 10 MiB</p>
                  </button>
                </div>
              </DialogContent>
            </Dialog>
            <Dialog open={isAddLinkOpen} onOpenChange={setIsAddLinkOpen}>
              <DialogTrigger asChild>
                <Button className="rounded-full h-10 px-6 font-black uppercase text-xs shadow-lg shadow-primary/20">
                  <LinkIcon className="h-4 w-4 mr-2" />Add Link
                </Button>
              </DialogTrigger>
              <DialogContent className="rounded-[2.5rem] border-none shadow-2xl p-0 sm:max-w-md overflow-hidden">

                <div className="p-8 space-y-6">
                  <DialogHeader>
                    <DialogTitle className="text-2xl font-black uppercase">Add URL Link</DialogTitle>
                    <DialogDescription className="font-bold text-emerald-600 uppercase text-[10px] tracking-widest">Archive an external resource link</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest">Title</Label>
                    <Input placeholder="e.g. Team Training Video" value={linkTitle} onChange={e => setLinkTitle(e.target.value)} className="h-12 rounded-xl border-2 font-bold" />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest">URL</Label>
                    <Input placeholder="https://..." value={linkUrl} onChange={e => setLinkUrl(e.target.value)} className="h-12 rounded-xl border-2 font-bold" />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest">Description (Optional)</Label>
                    <Input placeholder="Brief note about this link..." value={linkDesc} onChange={e => setLinkDesc(e.target.value)} className="h-12 rounded-xl border-2 font-bold" />
                  </div>
                  <DialogFooter>
                    <Button variant="ghost" onClick={() => setIsAddLinkOpen(false)} className="font-black uppercase text-xs">Cancel</Button>
                    <Button onClick={handleAddLink} disabled={!linkUrl.trim() || !linkTitle.trim() || isSavingLink} className="font-black uppercase text-xs rounded-xl h-12 bg-emerald-600 hover:bg-emerald-700">
                      {isSavingLink ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save Link'}
                    </Button>
                  </DialogFooter>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        )}
      </div>


      {/* Pending Signatures */}
      {pendingDocs.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-3 px-1">
            <div className="bg-red-100 p-2 rounded-xl text-red-600 animate-pulse"><FileSignature className="h-5 w-5" /></div>
            <div>
              <h2 className="text-lg font-black uppercase tracking-tight">Action Required</h2>
              <p className="text-[10px] font-bold text-red-600 uppercase tracking-widest">Pending Institutional Signatures</p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingDocs.map(d => (
              <Card key={d.id} className="rounded-4xl border-none shadow-lg ring-2 ring-red-100 bg-white overflow-hidden flex flex-col">
                <CardHeader className="p-6 pb-3">
                  <div className="flex justify-between items-start">
                    <Badge className="bg-red-600 text-white border-none font-black text-[8px] uppercase px-2 h-5">URGENT</Badge>
                    <span className="text-[9px] font-black text-muted-foreground uppercase opacity-40">{d.type?.replace('_',' ')}</span>
                  </div>
                  <h3 className="text-xl font-black uppercase tracking-tight pt-1">{d.title}</h3>
                </CardHeader>
                <CardContent className="p-6 pt-0 flex-1">
                  <p className="text-xs font-medium text-muted-foreground line-clamp-2 leading-relaxed mb-4 italic opacity-80">"{d.content}"</p>
                  <DocumentSigningDialog
                    doc={d}
                    onSign={signTeamDocument}
                    members={signingMembers.filter(m => {
                      const isAdult = m.birthdate && differenceInYears(new Date(), new Date(m.birthdate)) >= 18;
                      if (d.id === 'default_parental' && isAdult) return false;
                      const isAssigned = d.assignedTo?.includes('all') || d.assignedTo?.includes(m.id);
                      const signed = realTimeSignedDocIds[m.id]?.includes(`${d.id}@${d.version || 1}`);
                      return isAssigned && !signed;
                    })}
                    onComplete={() => {}}
                  />
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Signed Waivers Vault */}
      {Object.keys(waiverFolders).length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-3 px-1">
            <div className="bg-black p-2 rounded-xl text-white shadow-lg"><ShieldCheck className="h-5 w-5" /></div>
            <div>
              <h2 className="text-lg font-black uppercase tracking-tight">Archived Signatures</h2>
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Permanent institutional records vault</p>
            </div>
          </div>
          <div className="bg-muted/20 p-5 rounded-[2.5rem] border-2 border-dashed space-y-4">
            <Accordion type="multiple" defaultValue={[Object.keys(waiverFolders)[0]]} className="space-y-3">
              {Object.entries(waiverFolders).map(([teamName, types]) => (
                <AccordionItem key={teamName} value={teamName} className="border-none">
                  <AccordionTrigger className="bg-white p-5 rounded-3xl shadow-sm hover:no-underline ring-1 ring-black/5 data-[state=open]:rounded-b-none transition-all">
                    <div className="flex items-center gap-3">
                      <div className="bg-primary/5 p-2.5 rounded-xl text-primary"><Users className="h-5 w-5" /></div>
                      <div className="text-left">
                        <p className="text-base font-black uppercase tracking-tight leading-none">{teamName}</p>
                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1">{Object.values(types).flat().length} Executed</p>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="bg-white p-5 pt-3 rounded-b-3xl shadow-md ring-1 ring-black/5 border-t">
                    <Accordion type="single" collapsible className="space-y-2">
                      {Object.entries(types).map(([docType, files]) => (
                        <AccordionItem key={docType} value={docType} className="border-none">
                          <AccordionTrigger className="py-2.5 px-3 rounded-xl hover:bg-muted/50 transition-colors">
                            <div className="flex items-center gap-2">
                              <FolderClosed className="h-4 w-4 text-primary opacity-40" />
                              <span className="text-xs font-black uppercase tracking-widest">{docType}</span>
                              <Badge className="h-4 px-1.5 text-[7px] bg-primary/10 text-primary border-none">{files.length}</Badge>
                            </div>
                          </AccordionTrigger>
                          <AccordionContent className="pt-2 pl-6 pr-2">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                              {files.map((file: any) => (
                                <Card key={file.id} className="rounded-2xl border bg-muted/10 p-4 space-y-3 hover:ring-1 hover:ring-primary transition-all">
                                  <div className="flex justify-between items-start">
                                    <div className="bg-white p-2 rounded-lg text-primary shadow-sm"><FileSignature className="h-4 w-4" /></div>
                                    <Badge className="bg-green-100 text-green-700 border-none font-black text-[7px] uppercase h-4">VERIFIED</Badge>
                                  </div>
                                  <div>
                                    <p className="text-[10px] font-black uppercase text-primary tracking-tight truncate">{file.resolvedDocTitle || docType}</p>
                                    <p className="text-xs font-black uppercase truncate mt-0.5">{file.resolvedMemberName}</p>
                                    <p className="text-[8px] font-bold text-muted-foreground uppercase mt-1 flex items-center gap-1"><Clock className="h-2 w-2" />{format(new Date(file.date), (clockMode === '24' ? 'MMM d, yyyy HH:mm' : 'MMM d, yyyy h:mm a'))}</p>
                                  </div>
                                  <Button className="w-full h-8 rounded-xl font-black text-[9px] uppercase bg-black text-white hover:bg-primary" onClick={() => handleDownloadCertificate(file)}>
                                    <Download className="h-3 w-3 mr-1" />Download Cert
                                  </Button>
                                </Card>
                              ))}
                            </div>
                          </AccordionContent>
                        </AccordionItem>
                      ))}
                    </Accordion>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </section>
      )}


      {/* Main Tabbed Resource Library */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-primary/10 p-2.5 rounded-xl text-primary"><FolderClosed className="h-5 w-5" /></div>
            <h2 className="text-xl font-black uppercase tracking-tight">Resource Archive</h2>
          </div>
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search resources..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="pl-10 h-11 rounded-2xl bg-muted/40 border-none shadow-inner font-bold text-sm" />
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="bg-muted/40 rounded-2xl p-1 h-11 border flex-wrap gap-1 w-full sm:w-auto">
            <TabsTrigger value="all" className="rounded-xl font-black text-[10px] uppercase px-4 data-[state=active]:bg-black data-[state=active]:text-white h-8">All</TabsTrigger>
            <TabsTrigger value="docs" className="rounded-xl font-black text-[10px] uppercase px-4 data-[state=active]:bg-primary data-[state=active]:text-white h-8">Docs</TabsTrigger>
            <TabsTrigger value="waivers" className="rounded-xl font-black text-[10px] uppercase px-4 data-[state=active]:bg-primary data-[state=active]:text-white h-8">Waivers</TabsTrigger>
            <TabsTrigger value="photos" className="rounded-xl font-black text-[10px] uppercase px-4 data-[state=active]:bg-blue-600 data-[state=active]:text-white h-8">Photos</TabsTrigger>
            <TabsTrigger value="videos" className="rounded-xl font-black text-[10px] uppercase px-4 data-[state=active]:bg-purple-600 data-[state=active]:text-white h-8">Videos</TabsTrigger>
            <TabsTrigger value="links" className="rounded-xl font-black text-[10px] uppercase px-4 data-[state=active]:bg-emerald-600 data-[state=active]:text-white h-8">Links</TabsTrigger>
          </TabsList>

          {['all','docs','waivers','photos','videos','links'].map(tab => (
            <TabsContent key={tab} value={tab} className="mt-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {(tab === 'all' || tab === 'waivers') && visibleWaiverDocuments.map(waiver => {
                  const assignedMemberIds = signingMembers
                    .filter(member => waiver.assignedTo?.includes('all') || waiver.assignedTo?.includes(member.id))
                    .map(member => member.id);
                  const isSigned = assignedMemberIds.length > 0 && assignedMemberIds.every(memberId => realTimeSignedDocIds[memberId]?.includes(`${waiver.id}@${waiver.version || 1}`));
                  return (
                    <Card key={`waiver-${waiver.id}`} className="group border-none shadow-sm hover:shadow-xl transition-all duration-300 rounded-[1.75rem] overflow-hidden ring-1 ring-black/5 flex flex-col bg-white">
                      <div className={cn("h-28 flex items-center justify-center", isSigned ? "bg-emerald-50" : "bg-red-50")}>
                        {isSigned ? <CheckCircle2 className="h-10 w-10 text-emerald-600" /> : <ShieldCheck className="h-10 w-10 text-primary" />}
                      </div>
                      <CardHeader className="p-4 pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-black text-sm uppercase tracking-tight leading-tight flex-1 min-w-0">{waiver.title}</h3>
                          <Badge className={cn("border-none font-black text-[7px] uppercase h-5", isSigned ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700")}>{isSigned ? 'Signed' : 'Waiver'}</Badge>
                        </div>
                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">{waiver.isClubMaster ? 'Hub deployed' : 'Squad document'}</p>
                      </CardHeader>
                      <CardContent className="px-4 py-0 flex-1">
                        <p className="text-[10px] font-medium text-muted-foreground line-clamp-3 leading-relaxed">{waiver.content}</p>
                      </CardContent>
                      <CardFooter className="p-4 pt-3">
                        <Button className="w-full h-9 rounded-xl font-black text-[9px] uppercase tracking-widest" onClick={() => setViewingWaiver(waiver)}>
                          <Eye className="h-3 w-3 mr-1" />View Waiver
                        </Button>
                      </CardFooter>
                    </Card>
                  );
                })}
                {tabFiles.map(file => {
                  const isLink = (file.category || '').toLowerCase().includes('link') || (file.category || '').toLowerCase().includes('url');
                  const isLibraryDownload = !isLink && Boolean(file.storagePath || file.url?.startsWith('data:'));
                  const canOpen = isLibraryDownload || isLibraryLinkAllowed(file.url || '');
                  const title = file.displayName || file.name;
                  const openFile = () => {
                    if (isLibraryDownload && user) setPreview({teamId:activeTeam.id,uid:user.id,file});
                    else if (canOpen) window.open(file.url,'_blank','noopener,noreferrer');
                  };
                  return (
                    <Card key={file.id} className="group border-none shadow-sm hover:shadow-xl transition-all duration-300 rounded-[1.75rem] overflow-hidden ring-1 ring-black/5 flex flex-col bg-white">
                      <div className="p-3 pb-0">
                        <button type="button" disabled={!canOpen} aria-label={'Open '+title} onClick={openFile} className="block w-full"><FileThumbnail file={file} /></button>
                      </div>
                      <CardHeader className="p-4 pb-1 pt-3">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="min-w-0 flex-1 break-words text-lg font-bold leading-tight"><button type="button" disabled={!canOpen} className="text-left hover:underline" onClick={openFile}>{title}</button></h3>
                          <FileTypeBadge category={file.category} />
                        </div>
                        <p className="text-[9px] font-bold text-muted-foreground uppercase opacity-60 mt-0.5">{file.size ? (file.size.includes('KB') || file.size.includes('MB') ? `${file.size} · ` : `${Math.round(Number(file.size)/1024)}KB · `) : ''}{format(new Date(file.date), 'MMM d, yyyy')}</p>
                      </CardHeader>
                      {file.description && (
                        <CardContent className="px-4 py-0">
                          <p className="text-[10px] font-medium text-muted-foreground line-clamp-2 leading-relaxed italic">"{file.description}"</p>
                        </CardContent>
                      )}
                      {isStaff && user && isLibraryDownload && <button type="button" className="mx-4 mt-2 self-start text-sm font-semibold text-primary underline" aria-label={`Edit details for ${title}`} onClick={() => {
                        setNewName(title); setNewDescription(file.description || ''); setRenameError(''); setRename({teamId:activeTeam.id,uid:user.id,file});
                      }}>Edit details</button>}
                      <CardFooter className="p-4 pt-3 mt-auto flex gap-2">
                        {canOpen ? (
                          <Button
                            className="flex-1 h-9 rounded-xl font-black text-[9px] uppercase tracking-widest shadow-sm transition-all active:scale-95"
                            onClick={openFile}
                          >
                            {isLink ? <><ExternalLink className="h-3 w-3 mr-1" />Open Link</> : <><Eye className="h-3 w-3 mr-1" />Open</>}
                          </Button>
                        ) : (
                          <div className="flex-1 h-9 rounded-xl bg-muted px-3 flex items-center justify-center text-[9px] font-black uppercase tracking-widest text-muted-foreground">
                            Link unavailable in app
                          </div>
                        )}
                        {isLibraryDownload && <Button variant="outline" size="icon" aria-label={`Download ${title}`} onClick={() => downloadLibrary(file)}><Download className="size-4"/></Button>}
                        {isStaff && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button aria-label={`Delete ${file.name}`} variant="ghost" size="icon" className="h-9 w-9 rounded-xl text-destructive hover:bg-destructive/5 transition-colors shrink-0" onClick={() => setFileToDelete(file.id)}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Remove from Repository</TooltipContent>
                          </Tooltip>
                        )}
                      </CardFooter>
                    </Card>
                  );
                })}
                {tabFiles.length === 0 && (!(tab === 'all' || tab === 'waivers') || visibleWaiverDocuments.length === 0) && (
                  <div className="col-span-full py-24 text-center bg-muted/10 rounded-[2.5rem] border-2 border-dashed space-y-3 opacity-40">
                    <FolderClosed className="h-12 w-12 mx-auto mb-2" />
                    <p className="text-sm font-black uppercase tracking-[0.2em]">No {tab === 'all' ? 'resources' : tab} found</p>
                    {isStaff && <p className="text-xs font-bold text-muted-foreground">Upload a file or add a link above</p>}
                  </div>
                )}
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </section>

      {rename && isStaff && rename.teamId === activeTeam.id && rename.uid === user?.id && <Dialog open onOpenChange={open => { if (!open && !renaming) setRename(null); }}>
        <DialogContent hideClose className="left-1/2 top-1/2 h-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-3xl border-none bg-white p-0 text-slate-900 shadow-2xl sm:max-w-md">
          <DialogClose aria-label="Close document details" disabled={renaming} className="activity-dialog-close absolute right-4 top-4 z-10"><X aria-hidden="true" size={20} strokeWidth={3}/></DialogClose>
          <DialogHeader className="border-b px-5 py-6 pr-20 text-left sm:pl-7"><DialogTitle className="text-2xl font-black uppercase leading-tight tracking-tight">Edit document details</DialogTitle>
            <DialogDescription className="text-sm text-slate-600">Edit the name and description shown in the team Library.</DialogDescription>
          </DialogHeader>
          <form className="flex flex-col" onSubmit={async event => {
            event.preventDefault();
            if (!newName.trim() || renaming) return;
            setRenaming(true); setRenameError('');
            try {
              const token=await getAuthToken(auth);
              if (!token || auth.currentUser?.uid !== rename.uid) throw Error('Please sign in again.');
              const changes: {displayName?: string; description?: string} = {};
              if (newName.trim() !== (rename.file.displayName || rename.file.name)) changes.displayName = newName.trim();
              if (newDescription !== (rename.file.description || '')) changes.description = newDescription.trim();
              if (!Object.keys(changes).length) { setRename(null); return; }
              const response=await fetch('/api/teams/library?'+new URLSearchParams({teamId:rename.teamId,fileId:rename.file.id}),{
                method:'PATCH',headers:{...authHeader(token),'Content-Type':'application/json'},body:JSON.stringify(changes),
              });
              if (!response.ok) throw Error((await response.json()).error || 'Could not save document details.');
              setRename(null); toast({title:'Document details saved'});
            } catch (error) { setRenameError(error instanceof Error ? error.message : 'Could not save document details.'); }
            finally { setRenaming(false); }
          }}>
            <div className="space-y-5 px-5 py-5 sm:px-7">
            <div className="space-y-2"><Label className="text-xs font-bold" htmlFor="rename-document">Document name</Label><Input className="h-12 rounded-xl border-2 bg-white text-base" autoFocus id="rename-document" maxLength={120} value={newName} disabled={renaming} onChange={event => setNewName(event.target.value)}/></div>
            <div className="space-y-2"><Label className="text-xs font-bold" htmlFor="edit-document-description">Description (optional)</Label><Textarea className="min-h-24 rounded-xl border-2 bg-white text-base" id="edit-document-description" maxLength={1000} value={newDescription} disabled={renaming} onChange={event => setNewDescription(event.target.value)}/></div>
            {renameError && <p role="alert" className="text-sm text-destructive">{renameError}</p>}
            </div>
            <div className="flex justify-end gap-2 border-t bg-slate-50 px-5 py-4 sm:px-7"><Button className="h-11 rounded-xl border-slate-300 bg-white px-4 font-bold text-slate-900" type="button" variant="outline" disabled={renaming} onClick={() => setRename(null)}>Cancel</Button>
              <Button className="h-11 rounded-xl bg-[#bf0c1b] px-5 font-bold text-white hover:bg-[#980b19]" type="submit" disabled={renaming || !newName.trim()}>{renaming ? 'Saving…' : 'Save changes'}</Button></div>
          </form>
        </DialogContent>
      </Dialog>}
      {preview && preview.teamId === activeTeam.id && preview.uid === user?.id && <LibraryPreview key={preview.file.id} file={preview.file} teamId={activeTeam.id} onClose={() => setPreview(null)} onDownload={() => downloadLibrary(preview.file)} />}
      <Dialog open={!!viewingWaiver} onOpenChange={(open) => !open && setViewingWaiver(null)}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-xl rounded-4xl p-0 overflow-hidden border-none shadow-2xl bg-white">
          <div className="px-5 sm:px-7 pt-6 pb-4 border-b pr-14">
            <DialogHeader className="text-left space-y-2">
              <DialogTitle className="text-xl font-black uppercase tracking-tight leading-tight wrap-break-word">{viewingWaiver?.title}</DialogTitle>
              <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-primary">Official waiver document</DialogDescription>
            </DialogHeader>
          </div>
          <div className="px-5 sm:px-7 py-5 max-h-[65vh] overflow-y-auto">
            <div className="rounded-2xl border bg-muted/20 p-4 sm:p-5 whitespace-pre-wrap wrap-break-word text-sm leading-6 text-foreground/80">{viewingWaiver?.content || 'No waiver content provided.'}</div>
          </div>
          <DialogFooter className="px-5 sm:px-7 py-4 border-t bg-muted/10">
            <DialogClose asChild><Button variant="outline" className="h-11 rounded-xl font-black uppercase text-[10px]">Close</Button></DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!fileToDelete} onOpenChange={o => !o && setFileToDelete(null)}>
        <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl overflow-hidden p-0">
          <AlertDialogHeader className="p-8 pb-4">
            <AlertDialogTitle className="text-2xl font-black uppercase tracking-tight">Remove Resource?</AlertDialogTitle>
            <AlertDialogDescription className="font-bold text-base pt-2 text-foreground/80">This will permanently remove this resource from the repository for all members.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="p-8 bg-muted/10 border-t flex flex-col sm:flex-row gap-2">
            <AlertDialogCancel className="rounded-xl font-bold border-2 h-12">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={async () => { if(fileToDelete) { try{await deleteFile(fileToDelete);setFileToDelete(null);}catch(error){toast({title:'Delete failed',description:error instanceof Error?error.message:'Unable to delete.',variant:'destructive'});} } }} className="rounded-xl font-black bg-red-600 hover:bg-red-700 h-12">Remove Permanently</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
