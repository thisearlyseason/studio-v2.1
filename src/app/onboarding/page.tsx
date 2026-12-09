"use client";

import { StarterNewsletterSignup, enrollStarterNewsletter } from '@/components/starter-newsletter-signup';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { doc, getDoc, writeBatch } from 'firebase/firestore';
import { Loader2 } from 'lucide-react';
import { useFirestore, useUser } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import BrandLogo from '@/components/BrandLogo';
import { toast } from '@/hooks/use-toast';
import { APP_DISTRIBUTION, isStoreDistribution, safeReturnPath } from '@/lib/app-distribution';
import { onboardingDestinationForRole } from '@/lib/store-signup-policy';

const ROLES = [
  { value: 'adult_player', label: 'Player', destination: '/teams/join' },
  { value: 'parent', label: 'Parent or guardian', destination: '/family' },
  { value: 'coach', label: 'Coach', destination: '/teams/new' },
  { value: 'admin', label: 'School or club administrator', destination: '/teams/new' },
  { value: 'league_creator', label: 'League organizer', destination: '/competition' },
] as const;

function takeReturnPath(fallback: string) {
  const path = sessionStorage.getItem('squad_return_path');
  sessionStorage.removeItem('squad_return_path');
  return safeReturnPath(path || fallback, APP_DISTRIBUTION);
}

export default function OnboardingPage() {
  const { user, isUserLoading } = useUser();
  const db = useFirestore();
  const router = useRouter();
  const [newsletter, setNewsletter] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState<(typeof ROLES)[number]['value']>('adult_player');
  const [saving, setSaving] = useState(false);

  const [missingUid, setMissingUid] = useState("");
  const [lookupFailed, setLookupFailed] = useState(false);
  const [attempt, retry] = useState(0);

  useEffect(() => {
    let active = true;
    setMissingUid("");
    setLookupFailed(false);
    if (!isUserLoading && !user) router.replace('/login');
    if (user?.displayName) setName(current => current || user.displayName || '');
    if (user && db) {
      getDoc(doc(db, 'users', user.uid)).then(snapshot => {
        if (!active) return;
        if (snapshot.exists()) router.replace(takeReturnPath('/dashboard'));
        else setMissingUid(user.uid);
      }).catch(() => { if (active) setLookupFailed(true); });
    }
    return () => { active = false; };
  }, [db, isUserLoading, router, user, attempt]);

  const completeProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !db || user.uid !== missingUid) return;
    const fullName = name.trim().replace(/\s+/g, ' ');
    if (!fullName || fullName.length > 120) {
      toast({ title: 'Valid name required', description: 'Enter a name between 1 and 120 characters.', variant: 'destructive' });
      return;
    }

    setSaving(true);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', user.uid), {
        id: user.uid,
        fullName,
        email: String(user.email || '').trim().toLowerCase(),
        role,
        notificationInvitationPending: true, notificationsEnabled: false,
        upcomingEventNotificationsEnabled: false,
        createdAt: new Date().toISOString(),
        avatarUrl: user.photoURL || `https://picsum.photos/seed/${user.uid}/150/150`,
      });
      if (role === 'adult_player') {
        const [firstName, ...lastName] = fullName.split(' ');
        batch.set(doc(db, 'players', `p_${user.uid}`), {
          firstName,
          lastName: lastName.join(' '),
          isMinor: false,
          userId: user.uid,
          parentId: '',
          hasLogin: true,
          recruitingProfileEnabled: false,
          createdAt: new Date().toISOString(),
        });
      }
      await batch.commit();
      if (newsletter && user.email) await enrollStarterNewsletter(user.email, fullName);
      const destination = onboardingDestinationForRole(role, APP_DISTRIBUTION);
      router.replace(takeReturnPath(destination));
    } catch {
      toast({ title: 'Profile setup failed', description: 'Your profile could not be created. Please try again.', variant: 'destructive' });
      setSaving(false);
    }
  };

  if (lookupFailed) return <main className="p-8 text-center space-y-4"><p>We couldn’t load your profile. Check your connection and try again.</p><Button onClick={() => retry(n => n + 1)}>Try again</Button></main>;
  if (isUserLoading || !user || user.uid !== missingUid) {
    return <main className="min-h-screen grid place-items-center"><Loader2 className="h-8 w-8 animate-spin" aria-label="Loading account" /></main>;
  }

  return (
    <main className="min-h-screen bg-muted/30 px-4 py-10 grid place-items-center">
      <form onSubmit={completeProfile} className="w-full max-w-lg bg-background border shadow-xl rounded-lg p-6 sm:p-8 space-y-7">
        <BrandLogo variant="light-background" className="h-12 w-40" priority />
        <div>
          <h1 className="text-3xl font-black uppercase">Complete your profile</h1>
          <p className="text-sm text-muted-foreground mt-2">
            {isStoreDistribution
              ? 'Create a free profile. Roles organize your starting view; team and organization permissions still require existing access or an invitation.'
              : 'Choose your starting workspace. Team and organization access depend on your membership.'}
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="onboarding-name">Full name</Label>
          <Input id="onboarding-name" value={name} onChange={event => setName(event.target.value)} autoComplete="name" maxLength={120} required />
        </div>
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Account role</legend>
          <RadioGroup value={role} onValueChange={value => setRole(value as typeof role)} className="space-y-2">
            {ROLES.map(option => (
              <Label key={option.value} htmlFor={`role-${option.value}`} className="flex items-center gap-3 border rounded-md p-3 cursor-pointer">
                <RadioGroupItem id={`role-${option.value}`} value={option.value} />
                <span>{option.label}</span>
              </Label>
            ))}
          </RadioGroup>
        </fieldset>
        {user.email && <StarterNewsletterSignup checked={newsletter} onChange={setNewsletter} />}
        <Button type="submit" className="w-full" disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Continue
        </Button>
      </form>
    </main>
  );
}
