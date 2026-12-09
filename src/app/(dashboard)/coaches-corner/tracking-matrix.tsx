"use client";

import { useClockFormat } from '@/hooks/use-clock-format';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useState } from 'react';
import type { Member, TeamEvent } from '@/components/providers/team-provider';
import { ShieldCheck, Trophy, AlertCircle, Check } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

function MemberDetailsDialog({ member, protocols, volunteerOpps, events, isOpen, onOpenChange }: { 
  member: Member; 
  protocols: any[]; 
  volunteerOpps: any[]; 
  events: TeamEvent[];
  isOpen: boolean; 
  onOpenChange: (open: boolean) => void 
}) {
  const signatures = member.signatures || {};
  
  // Calculate verified volunteer missions (include parent's work for family tracking)
  const missionHistory = volunteerOpps
    .filter(opp => {
      const signup = (member.userId && opp.signups?.[member.userId]) || 
                    (member.parentId && opp.signups?.[member.parentId]);
      return !!signup;
    })
    .map(opp => {
      const signup = (member.userId && opp.signups?.[member.userId]) || 
                    (member.parentId && opp.signups?.[member.parentId]);
      return {
        title: opp.title,
        date: opp.date,
        endDate: opp.endDate,
        status: signup.status,
        id: opp.id,
        type: 'volunteer'
      };
    });

  // Calculate event assignments
  const assignmentHistory = events.flatMap(ev => 
    (ev.assignments || [])
      .filter((a: any) => 
        (member.userId && a.assigneeId === member.userId) || 
        (member.parentId && a.assigneeId === member.parentId)
      )
      .map((a: any) => ({
        title: `${ev.title}: ${a.title}`,
        date: ev.date,
        status: a.status,
        id: a.id,
        type: 'assignment'
      }))
  );

  const serviceHistory = [...missionHistory, ...assignmentHistory].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-[3rem] sm:max-w-3xl p-0 overflow-hidden border-none shadow-2xl bg-white">

        <div className="p-8 lg:p-12 space-y-10 overflow-y-auto max-h-[90vh] custom-scrollbar">
          <DialogHeader>
            <div className="flex items-center gap-6 mb-4">
              <Avatar className="h-20 w-20 rounded-4xl border-4 border-white shadow-xl">
                <AvatarImage src={member.avatar} />
                <AvatarFallback className="font-black text-2xl">{member.name[0]}</AvatarFallback>
              </Avatar>
              <div className="space-y-1">
                <DialogTitle className="text-4xl font-black uppercase tracking-tight leading-none">{member.name}</DialogTitle>
                <div className="flex items-center gap-3">
                  <Badge className="bg-primary/10 text-primary border-none font-black uppercase text-[10px] h-6 px-3">{member.position}</Badge>
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest">{member.role}</span>
                </div>
              </div>
            </div>
          </DialogHeader>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Compliance Section */}
            <div className="space-y-6">
              <div className="flex items-center gap-2 px-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Institutional Protocols</h3>
              </div>
              <div className="bg-muted/10 rounded-[2.5rem] p-6 space-y-3 shadow-inner border border-black/5">
                {protocols.map(p => {
                  const isSigned = !!signatures[p.id];
                  return (
                    <div key={p.id} className="flex items-center justify-between p-4 bg-white rounded-2xl shadow-sm">
                      <p className="text-[10px] font-black uppercase tracking-tight truncate max-w-[180px]">{p.title}</p>
                      <div className={cn(
                        "h-8 w-8 rounded-xl flex items-center justify-center border-2 transition-all",
                        isSigned ? "bg-green-50 border-green-100 text-green-600" : "bg-red-50 border-red-100 text-red-600"
                      )}>
                        {isSigned ? <Check className="h-4 w-4" strokeWidth={3} /> : <AlertCircle className="h-4 w-4" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Volunteer service history (Reward Points retired). */}
            <div className="space-y-6">
              <div className="flex items-center gap-2 px-2">
                <Trophy className="h-4 w-4 text-primary" />
                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">Planning</h3>
              </div>
              <ScrollArea className="h-[280px] bg-muted/10 rounded-[2.5rem] p-4 shadow-inner border border-black/5">
                <div className="space-y-2">
                  {serviceHistory.map((h, i) => (
                    <div key={`${h.id}-${i}`} className="bg-white p-4 rounded-xl shadow-sm flex items-center justify-between">
                      <div className="min-w-0">
                        <p className="text-[10px] font-black uppercase tracking-tight truncate leading-none mb-1">{h.title}</p>
                        <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">
                          {h.date}{(h as any).endDate && (h as any).endDate !== h.date ? ` - ${(h as any).endDate}` : ''} • {h.type === 'volunteer' ? 'Mission' : 'Event Task'}
                        </p>
                      </div>
                      <Badge className={cn(
                        "border-none font-black text-[8px] uppercase px-2 h-5 shrink-0",
                        (h.status === 'verified' || h.status === 'completed') ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
                      )}>
                        {(h.status === 'verified' || h.status === 'completed') ? 'Completed' : 'Pending'}
                      </Badge>
                    </div>
                  ))}
                  {serviceHistory.length === 0 && (
                    <div className="py-20 text-center opacity-20 italic text-[10px] font-black uppercase">No past activities</div>
                  )}
                </div>
              </ScrollArea>
            </div>
          </div>

          <DialogFooter className="pt-6">
            <Button onClick={() => onOpenChange(false)} className="w-full h-14 rounded-2xl font-black uppercase text-xs tracking-widest bg-black text-white hover:bg-black/90">Institutional Record Closed</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function TrackingMatrix({ members, protocols, volunteerOpps, events }: { members: Member[], protocols: any[], volunteerOpps: any[], events: TeamEvent[] }) {
  const clockMode = useClockFormat();
  const [view, setView] = useState<'compliance' | 'volunteers'>('compliance');
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);

  return (
    <Card className="rounded-[3rem] border-none shadow-2xl bg-white overflow-hidden">
      <div className="p-8 border-b bg-muted/5 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-1">
          <h3 className="text-2xl font-black uppercase tracking-tight">Institutional Tracking</h3>
          <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.2em]">See team availability and volunteer sign-ups</p>
        </div>
        <div className="flex bg-muted/20 p-1.5 rounded-2xl border-2 border-primary/5 shadow-inner">
          <button 
            onClick={() => setView('compliance')}
            className={cn(
              "px-6 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all",
              view === 'compliance' ? "bg-primary text-white shadow-lg" : "text-muted-foreground hover:text-foreground"
            )}
          >
            Protocol Sync
          </button>
          <button 
            onClick={() => setView('volunteers')}
            className={cn(
              "px-6 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all",
              view === 'volunteers' ? "bg-primary text-white shadow-lg" : "text-muted-foreground hover:text-foreground"
            )}
          >
            Volunteer Intel
          </button>
        </div>
      </div>

      <ScrollArea className="h-[600px] w-full">
        {/* Desktop Table View */}
        <div className="hidden md:block">
          <div className="min-w-[800px]">
            <Table>
              <TableHeader className="bg-muted/30 sticky top-0 z-20">
                <TableRow className="hover:bg-transparent border-none">
                  <TableHead className="w-[280px] h-16 font-black uppercase text-[10px] tracking-widest pl-8 text-primary/60">Personnel</TableHead>
                  {view === 'compliance' ? protocols.map(p => (
                    <TableHead key={p.id} className="text-center font-black uppercase text-[10px] tracking-widest text-primary/60">{p.title}</TableHead>
                  )) : (
                    <TableHead className="font-black uppercase text-[10px] tracking-widest text-primary/60 pl-6">Claimed Opportunities</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((m, idx) => {
                  const signatures = m.signatures || {};
                  
                  // Calculate mobilization metrics
                  let totalPoints = 0;
                  let activeAssignmentsCount = 0;
                  
                  // 1. Volunteer Opportunities (Include parent contributions)
                  volunteerOpps.forEach(opp => {
                    const signup = (m.userId && opp.signups?.[m.userId]) || 
                                  (m.parentId && opp.signups?.[m.parentId]);
                    if (signup) {
                      if (signup.status === 'verified') {
                        totalPoints += (opp.points || 0);
                      } else {
                        activeAssignmentsCount++;
                      }
                    }
                  });

                  // 2. Event Assignments (Include parent contributions)
                  events.forEach(ev => {
                    (ev.assignments || []).forEach((a: any) => {
                      const isAssignedToMember = (m.userId && a.assigneeId === m.userId) || 
                                                (m.parentId && a.assigneeId === m.parentId);
                      if (isAssignedToMember) {
                        if (a.status === 'completed' || a.status === 'verified') {
                          totalPoints += (a.points || 25);
                        } else {
                          activeAssignmentsCount++;
                        }
                      }
                    });
                  });

                  return (
                    <TableRow 
                      key={m.id} 
                      className={cn("hover:bg-muted/5 transition-colors border-b-2 border-muted/20 cursor-pointer", idx % 2 === 1 && "bg-muted/5")}
                      onClick={() => setSelectedMember(m)}
                    >
                      <TableCell className="py-5 pl-8">
                        <div className="flex items-center gap-4">
                          <Avatar className="h-10 w-10 rounded-xl border-2 border-white shadow-sm hover:scale-110 transition-transform">
                            <AvatarImage src={m.avatar} />
                            <AvatarFallback className="font-black text-xs">{m.name[0]}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="font-black text-xs uppercase tracking-tight truncate leading-none mb-1">{m.name}</p>
                            <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest">
                              {m.position} • {m.role}
                            </p>
                          </div>
                        </div>
                      </TableCell>

                      {view === 'compliance' ? protocols.map(p => {
                        const isSigned = !!signatures[p.id];
                        const sigData = signatures[p.id];
                        const signedAt = sigData?.signedAt;
                        return (
                          <TableCell key={p.id} className="text-center">
                            <div className="flex justify-center">
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <div className={cn(
                                    "h-10 w-10 rounded-xl flex items-center justify-center border-2 transition-all shadow-sm cursor-pointer",
                                    isSigned ? "bg-green-50 border-green-200 text-green-600" : "bg-red-50/50 border-red-100 text-red-300 opacity-40 grayscale"
                                  )}>
                                    {isSigned ? <Check className="h-5 w-5" strokeWidth={3} /> : <AlertCircle className="h-5 w-5" />}
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent side="top" className="max-w-[180px] text-center">
                                  {isSigned
                                    ? <><p className="font-black text-[10px] uppercase text-green-600">Verified ✓</p><p className="text-[9px] opacity-70">{signedAt ? format(new Date(signedAt), (clockMode === '24' ? 'MMM d, yyyy HH:mm' : 'MMM d, yyyy h:mm a')) : 'Signed'}</p></>
                                    : <p className="text-[10px] font-bold uppercase opacity-70">Unsigned</p>
                                  }
                                </TooltipContent>
                              </Tooltip>
                            </div>
                          </TableCell>
                        );
                      }) : (() => {
                        // Build claimed opps for this member
                        const claimedOpps = volunteerOpps.filter(opp => {
                          const signup = (m.userId && opp.signups?.[m.userId]) ||
                                        (m.parentId && opp.signups?.[m.parentId]);
                          return !!signup;
                        });
                        return (
                          <TableCell className="py-4 px-6">
                            {claimedOpps.length === 0 ? (
                              <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest italic opacity-40">No opportunities claimed</span>
                            ) : (
                              <div className="flex flex-wrap gap-2">
                                {claimedOpps.map(opp => (
                                  <div key={opp.id} className="flex items-center gap-1.5 bg-green-50 border border-green-100 rounded-xl px-3 py-1.5">
                                    <span className="text-[9px] font-black uppercase tracking-tight text-green-800 truncate max-w-[120px]">{opp.title}</span>
                                    <Badge className="bg-green-100 text-green-700 border-none text-[7px] font-black h-4 px-1.5 shrink-0">READY</Badge>
                                  </div>
                                ))}
                              </div>
                            )}
                          </TableCell>
                        );
                      })()}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden space-y-3 p-4">
          {members.map((m) => {
            const signatures = m.signatures || {};
            let totalPoints = 0;
            let activeAssignmentsCount = 0;
            
            volunteerOpps.forEach(opp => {
              const signup = (m.userId && opp.signups?.[m.userId]) || (m.parentId && opp.signups?.[m.parentId]);
              if (signup) {
                if (signup.status === 'verified') {
                  totalPoints += (opp.points || 0);
                } else {
                  activeAssignmentsCount++;
                }
              }
            });

            events.forEach(ev => {
              (ev.assignments || []).forEach((a: any) => {
                const isAssignedToMember = (m.userId && a.assigneeId === m.userId) || (m.parentId && a.assigneeId === m.parentId);
                if (isAssignedToMember) {
                  if (a.status === 'completed' || a.status === 'verified') {
                    totalPoints += (a.points || 25);
                  } else {
                    activeAssignmentsCount++;
                  }
                }
              });
            });

            return (
              <Card key={m.id} className="rounded-2xl overflow-hidden" onClick={() => setSelectedMember(m)}>
                <div className="p-4 flex items-center gap-3">
                  <Avatar className="h-12 w-12 rounded-xl border-2 border-white shadow-sm">
                    <AvatarImage src={m.avatar} />
                    <AvatarFallback className="font-black text-sm">{m.name[0]}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="font-black text-sm uppercase truncate">{m.name}</p>
                    <p className="text-[10px] text-muted-foreground uppercase">{m.position} • {m.role}</p>
                  </div>
                  {view === 'volunteers' && (
                    <div className="text-right">
                      <p className="text-lg font-black text-primary">{totalPoints}</p>
                      <p className="text-[8px] text-muted-foreground uppercase tracking-widest">PTS</p>
                    </div>
                  )}
                </div>
                
                <div className="px-4 pb-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-primary/60 italic">Click to view details</p>
                </div>
              </Card>
            );
          })}
        </div>
      </ScrollArea>

      {selectedMember && (
        <MemberDetailsDialog 
          member={selectedMember} 
          protocols={protocols}
          volunteerOpps={volunteerOpps}
          events={events}
          isOpen={!!selectedMember} 
          onOpenChange={(o) => !o && setSelectedMember(null)} 
        />
      )}
    </Card>
  );
}
