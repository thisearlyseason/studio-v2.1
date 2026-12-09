"use client";
import { useState } from 'react';
import { useTeam, PlayerProfile } from '@/components/providers/team-provider';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Plus, ShieldCheck, Loader2, Key, Activity, X, Check, Info, Trophy, UserCheck } from 'lucide-react';
import { DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

const COMMON_SPORTS = ['Soccer', 'Basketball', 'Baseball', 'Softball', 'Football', 'Hockey', 'Lacrosse', 'Tennis', 'Golf', 'Swimming', 'Track & Field', 'Volleyball', 'Wrestling', 'Cross Country', 'Gymnastics'];

export function EditChildModal({ child, onClose }: { child: PlayerProfile; onClose: () => void }) {
  const { updateChild, sendChildInvite, user } = useTeam();
  const [form, setForm] = useState({
    firstName: child.firstName || '',
    lastName: child.lastName || '',
    dateOfBirth: child.dateOfBirth || '',
    ageGroup: child.ageGroup || '',
    primaryPosition: child.primaryPosition || '',
    height: child.height || '',
    weight: child.weight || '',
    school: child.school || '',
    gradYear: child.gradYear || '',
    notes: child.notes || '',
    sportPositions: child.sportPositions || {},
    pendingInviteEmail: child.pendingInviteEmail || '',
  });
  const [sports, setSports] = useState<string[]>(child.sports || []);
  const [isSaving, setIsSaving] = useState(false);
  const [sportInput, setSportInput] = useState('');

  const toggleSport = (s: string) => {
    setSports(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);
  };

  const addCustomSport = () => {
    const s = sportInput.trim();
    if (s && !sports.includes(s)) { setSports(prev => [...prev, s]); }
    setSportInput('');
  };

  const handleSave = async () => {
    if (!form.firstName.trim() || !form.lastName.trim()) {
      toast({ title: "Name Required", variant: "destructive" });
      return;
    }
    setIsSaving(true);
    try {
      await updateChild(child.id, { ...form, sports });
      toast({ title: "Profile Updated", description: `${form.firstName}'s profile has been saved.` });
      onClose();
    } catch {
      toast({ title: "Save Failed", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <DialogContent className="rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden sm:max-w-2xl bg-white text-foreground flex flex-col max-h-[90vh]">
      <DialogTitle className="sr-only">Edit Athlete Profile</DialogTitle>

      <div className="overflow-y-auto flex-1">
        <div className="p-8 lg:p-10 space-y-8">
          <DialogHeader>
            <DialogTitle className="text-3xl font-black uppercase tracking-tight">Edit Profile</DialogTitle>
            <DialogDescription className="text-[10px] font-black uppercase tracking-widest text-primary">Athlete Data Management</DialogDescription>
          </DialogHeader>

          {/* Name + DOB */}
          <div className="space-y-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground border-b pb-2">Identity</p>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">First Name <span className="text-primary">*</span></Label>
                <Input value={form.firstName} onChange={e => setForm(f => ({ ...f, firstName: e.target.value }))} className="h-12 rounded-xl border-2 font-bold" />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Last Name <span className="text-primary">*</span></Label>
                <Input value={form.lastName} onChange={e => setForm(f => ({ ...f, lastName: e.target.value }))} className="h-12 rounded-xl border-2 font-bold" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Date of Birth</Label>
                <Input type="date" value={form.dateOfBirth} onChange={e => setForm(f => ({ ...f, dateOfBirth: e.target.value }))} className="h-12 rounded-xl border-2 font-black" />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Age Group / Division</Label>
                <Input placeholder="e.g. U14, 10U, Bantam" value={form.ageGroup} onChange={e => setForm(f => ({ ...f, ageGroup: e.target.value }))} className="h-12 rounded-xl border-2 font-bold" />
              </div>
            </div>
            <div className="space-y-3 p-4 bg-primary/5 rounded-2xl border border-dashed border-primary/20">
              <Label className="text-[10px] font-black uppercase tracking-widest ml-1 text-primary">Athlete Email (Teen Independent Login)</Label>
              <Input 
                type="email" 
                placeholder="athlete@email.com" 
                value={form.pendingInviteEmail} 
                onChange={e => setForm(f => ({ ...f, pendingInviteEmail: e.target.value }))} 
                className="h-12 rounded-xl border-2 font-bold focus-visible:ring-primary/20" 
              />
              <div className="flex gap-2">
                <Info className="h-4 w-4 text-primary shrink-0" />
                <p className="text-[9px] font-bold text-muted-foreground uppercase leading-relaxed">
                  Required for teens to activate their own login and recruitment dashboard.
                </p>
              </div>
            </div>
          </div>

          {/* Sports */}
          <div className="space-y-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground border-b pb-2">Sports</p>
            <div className="flex flex-wrap gap-2">
              {COMMON_SPORTS.map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleSport(s)}
                  className={cn(
                    "px-3 h-8 rounded-xl text-[10px] font-black uppercase tracking-tight transition-all border-2 active:scale-95",
                    sports.includes(s)
                      ? "bg-primary text-white border-primary shadow-md"
                      : "bg-muted/20 text-muted-foreground border-transparent hover:border-primary/30 hover:bg-primary/5"
                  )}
                >
                  {sports.includes(s) && <Check className="h-3 w-3 mr-1 inline" />}{s}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="Add custom sport..."
                value={sportInput}
                onChange={e => setSportInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addCustomSport())}
                className="h-10 rounded-xl border-2 font-bold"
              />
              <Button type="button" variant="outline" onClick={addCustomSport} className="h-10 rounded-xl border-2 font-black text-[10px] uppercase">
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            {sports.length > 0 && (
              <div className="space-y-3 pt-1">
                <div className="flex flex-wrap gap-1">
                  {sports.map(s => (
                    <Badge key={s} className="bg-primary/10 text-primary border-none font-black text-[9px] uppercase px-2 gap-1">
                      {s}
                      <button type="button" onClick={() => toggleSport(s)}><X className="h-2.5 w-2.5" /></button>
                    </Badge>
                  ))}
                </div>
                
                {/* Position/Role assignments for ALL selected sports */}
                {sports.length > 0 && (
                  <div className="bg-muted/10 p-4 rounded-2xl border border-dashed space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                    <p className="text-[9px] font-black uppercase text-primary tracking-widest flex items-center gap-2">
                       <Activity className="h-3 w-3" /> Sport-Specific Role Assignments
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {sports.map(s => (
                        <div key={s} className="space-y-1.5">
                          <Label className="text-[8px] font-black uppercase tracking-widest ml-1 opacity-60">Primary Role in {s}</Label>
                          <Input 
                            placeholder={`e.g. ${s === 'Soccer' ? 'Striker' : s === 'Basketball' ? 'Point Guard' : 'Key Role'}`}
                            value={form.sportPositions?.[s] || ''} 
                            onChange={e => setForm(f => ({ 
                              ...f, 
                              sportPositions: { ...(f.sportPositions || {}), [s]: e.target.value } 
                            }))} 
                            className="h-10 rounded-xl border-2 font-bold text-xs" 
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Athletic Stats */}
          <div className="space-y-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground border-b pb-2">Athletic Profile</p>
            <div className="grid grid-cols-3 gap-4">
              <div className="col-span-3 sm:col-span-1 space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Primary Position</Label>
                <Input placeholder="e.g. Point Guard" value={form.primaryPosition} onChange={e => setForm(f => ({ ...f, primaryPosition: e.target.value }))} className="h-12 rounded-xl border-2 font-bold" />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Height</Label>
                <Input placeholder="e.g. 5ft 8in" value={form.height} onChange={e => setForm(f => ({ ...f, height: e.target.value }))} className="h-12 rounded-xl border-2 font-bold" />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Weight</Label>
                <Input placeholder="e.g. 140 lbs" value={form.weight} onChange={e => setForm(f => ({ ...f, weight: e.target.value }))} className="h-12 rounded-xl border-2 font-bold" />
              </div>
            </div>
          </div>

          {/* Academic */}
          <div className="space-y-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground border-b pb-2">Academic</p>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">School</Label>
                <Input placeholder="e.g. Lincoln High" value={form.school} onChange={e => setForm(f => ({ ...f, school: e.target.value }))} className="h-12 rounded-xl border-2 font-bold" />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Grad Year</Label>
                <Input placeholder="e.g. 2028" value={form.gradYear} onChange={e => setForm(f => ({ ...f, gradYear: e.target.value }))} className="h-12 rounded-xl border-2 font-bold" />
              </div>
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label className="text-[10px] font-black uppercase tracking-widest ml-1">Guardian Notes</Label>
            <Textarea placeholder="Medical notes, dietary needs, emergency contacts, coach instructions..." value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} className="rounded-xl border-2 min-h-[100px] font-medium" />
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={onClose} className="rounded-2xl font-black uppercase text-[10px]">Cancel</Button>
            <Button className="h-14 px-10 rounded-2xl font-black shadow-xl shadow-primary/20 active:scale-[0.98] transition-all" onClick={handleSave} disabled={isSaving}>
              {isSaving ? <Loader2 className="h-5 w-5 animate-spin" /> : "Save Profile"}
            </Button>
          </DialogFooter>
        </div>
      </div>
    </DialogContent>
  );
}

// --- Login Enabled Info Modal ---
export function LoginEnabledInfoModal() {
  return (
    <DialogContent className="rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden sm:max-w-lg bg-white text-foreground">
      <DialogTitle className="sr-only">Login Enabled Explained</DialogTitle>

      <div className="p-8 lg:p-10 space-y-6">
        <DialogHeader>
          <DialogTitle className="text-3xl font-black uppercase tracking-tight flex items-center gap-3">
            <div className="bg-primary/10 p-3 rounded-2xl text-primary"><Key className="h-6 w-6" /></div>
            Login Enabled
          </DialogTitle>
          <DialogDescription className="text-[10px] font-black uppercase tracking-widest text-primary">Youth Account Access System</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="bg-primary/5 p-6 rounded-2xl border-2 border-primary/10 space-y-3">
            <p className="text-xs font-black uppercase tracking-widest text-primary">What it does</p>
            <p className="text-sm font-medium leading-relaxed text-foreground/80">
              When you click <strong>Enable Login</strong> for a child, it flags their athlete profile as <em>eligible for an independent login account</em>. This allows the player to sign in directly with their own credentials rather than being exclusively managed through your guardian account.
            </p>
          </div>

          <div className="space-y-3">
            {[
              { icon: UserCheck, title: "Independent Access", desc: "Your child can log in and view their own schedule, team documents, and profile without signing in through you." },
              { icon: ShieldCheck, title: "Parent Stays In Control", desc: "You remain the guardian administrator. Your child's account is linked to your household and you retain full visibility." },
              { icon: Trophy, title: "Recruiting Eligibility", desc: "Players with login-enabled accounts can activate their recruiting profile, making them visible to coaches and programs." },
            ].map(({ icon: Icon, title, desc }) => (
              <div key={title} className="flex gap-4 p-4 rounded-2xl bg-muted/20 border">
                <div className="bg-primary p-2.5 rounded-xl text-white shrink-0 h-fit"><Icon className="h-4 w-4" /></div>
                <div>
                  <p className="font-black text-xs uppercase tracking-tight">{title}</p>
                  <p className="text-xs font-medium text-muted-foreground mt-0.5 leading-relaxed">{desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl flex gap-3">
            <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-[10px] font-black uppercase text-amber-700 leading-relaxed tracking-tight">
              After enabling, the player will need to create an account using their registered email or a parent-provided invitation to link their credentials.
            </p>
          </div>
        </div>
      </div>
    </DialogContent>
  );
}

// --- Child Card ---
