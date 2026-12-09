'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import BrandLogo from '@/components/BrandLogo';
import { Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { isStoreDistribution } from '@/lib/app-distribution';

export function NotificationReminder({ uid, enabled }: { uid: string; enabled: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const key = 'squad-notification-reminder-' + uid;
  useEffect(() => {
    try {
      setOpen(!localStorage.getItem(key) && !(enabled && 'Notification' in window && Notification.permission === 'granted'));
    } catch { setOpen(false); }
  }, [key, enabled]);

  function dismiss() {
    setOpen(false);
    try { localStorage.setItem(key, 'seen'); } catch {}
  }

  return <Dialog open={open && pathname !== '/settings'} onOpenChange={value => { if (!value) dismiss(); }}>
    <DialogContent className="left-1/2 top-1/2 h-auto max-h-[calc(100dvh-2rem)] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-3xl border-0 bg-white p-0 sm:max-w-md sm:rounded-3xl [&>button]:text-white [&>button:hover]:bg-white/15">
      <div className="shrink-0 border-b-4 border-[#cf1029] bg-[#0b2140] px-6 py-4 sm:px-8">
        <BrandLogo variant="dark-background" className="h-9 w-24" />
      </div>
      <div className="space-y-6 px-6 py-6 sm:px-8 sm:py-7">
        <DialogHeader className="space-y-3 text-left">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-[#bf1027]">
            <Bell aria-hidden="true" size={22} />
          </span>
          <DialogTitle className="text-2xl font-bold leading-tight text-[#0b2140]">Turn on team notifications</DialogTitle>
          <DialogDescription className="text-base font-normal leading-relaxed text-slate-600">
            Get team updates and a reminder on the day of each game or practice.
          </DialogDescription>
        </DialogHeader>
        {isStoreDistribution && <p className="rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">To get alerts on iPhone, open The Squad in Safari and add it to your Home Screen. Open Settings in the Home Screen app to turn on both alerts.</p>}
        <div className="grid gap-2">
          <Button asChild className="min-h-12 rounded-xl bg-[#c8102e] font-semibold text-white hover:bg-[#aa1028]">
            <a href={isStoreDistribution ? 'https://www.thesquad.pro/settings#team-notifications' : '/settings#team-notifications'} target={isStoreDistribution ? '_blank' : undefined} rel={isStoreDistribution ? 'noopener' : undefined} onClick={dismiss}>
              {isStoreDistribution ? 'Open web notification settings' : 'Set up notifications'}
            </a>
          </Button>
          <Button variant="ghost" className="min-h-11 rounded-xl text-slate-600" onClick={dismiss}>Maybe later</Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}
