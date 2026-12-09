
"use client";

import { StarterNewsletterSignup, enrollStarterNewsletter } from '@/components/starter-newsletter-signup';
import { useBillingDisplayPrices } from '@/lib/use-billing-display-prices';
import { authFailureMessage, signupPasswordRequirements } from '@/lib/auth-form-feedback';
import { flushSync } from 'react-dom';
import { PasswordInput } from '@/components/ui/password-input';


import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CardFooter, CardTitle, CardDescription } from '@/components/ui/card';
import { useAuth, useFirestore } from '@/firebase';
import { createUserWithEmailAndPassword, validatePassword, deleteUser, updateProfile, type PasswordPolicy, type User as FirebaseUser } from 'firebase/auth';
import { doc, writeBatch } from 'firebase/firestore';
import { toast } from '@/hooks/use-toast';
import {
  User, Baby, ArrowRight, Check, ShieldCheck, Trophy, ChevronLeft,
  GraduationCap, Medal, Sparkles, Hash, Zap, Clock, Star
} from 'lucide-react';
import BrandLogo from '@/components/BrandLogo';
import { cn } from '@/lib/utils';
import { PRICING_CONFIG } from '@/lib/pricing';
import { sendBrandedVerificationEmail } from '@/lib/client-auth';
import { APP_DISTRIBUTION, isStoreDistribution, safeReturnPath } from '@/lib/app-distribution';
import {
  signupBackStep,
  signupNextState,
  signupPostVerificationPath,
  signupSteps,
} from '@/lib/store-signup-policy';

type RegTarget = 'self' | 'child' | 'coach' | 'league_creator' | 'school_ad' | 'nonprofit_manager' | null;
type PlanChoice = 'starter' | 'pro_team' | 'elite_teams' | 'elite_league' | 'school' | null;
type SignupStep = 'target' | 'plan' | 'join_team' | 'account';
type BillingCycle = 'monthly' | 'annual';

const SIGNUP_OPTIONS: { id: RegTarget; icon: any; label: string; desc: string; badge: string }[] = [
  {
    id: 'self',
    icon: User,
    label: 'Athlete',
    desc: 'Create your own player account. Under 18? Start with an invitation from your coach or guardian. Your parent can connect later.',
    badge: 'Athlete Hub',
  },
  {
    id: 'child',
    icon: Baby,
    label: 'Parent / Guardian',
    desc: "If your player already has an account, enter their Squad sign-in email in Family Connections. They’ll confirm the request.",
    badge: 'Parent Hub',
  },
  {
    id: 'coach',
    icon: Trophy,
    label: 'Coach / Team Manager',
    desc: 'I create and run a team',
    badge: 'Coach Hub',
  },
  {
    id: 'school_ad',
    icon: GraduationCap,
    label: 'School / Athletic Director',
    desc: 'I manage a school athletic program',
    badge: 'School Hub',
  },
  {
    id: 'nonprofit_manager',
    icon: GraduationCap,
    label: 'Nonprofit / Program Manager',
    desc: 'I manage a nonprofit sports program',
    badge: 'Nonprofit Hub',
  },
  {
    id: 'league_creator',
    icon: Medal,
    label: 'League / Tournament Organizer',
    desc: 'I create and run leagues or tournaments',
    badge: 'Competition Hub',
  },
];

// Plan definitions keyed by plan choice ID
const PLAN_DEFS: Record<string, {
  id: string; label: string;
  monthlyPrice: string; annualPrice: string;
  monthlyPriceId: string; annualPriceId: string;
  desc: string;
  features: string[];
  highlight?: boolean; trial?: boolean; teamLimit: number;
  savingsLabel?: string;
}> = {
  starter: {
    id: 'starter', label: 'Starter',
    monthlyPrice: 'Free', annualPrice: 'Free',
    monthlyPriceId: '', annualPriceId: '',
    desc: 'Core coordination tools, no commitment',
    features: ['1 Team Hub', 'Scheduling & Chats', 'Score Tracking'],
    teamLimit: 1,
  },
  pro_team: {
    id: 'pro_team', label: 'Pro Team',
    monthlyPrice: '$19.99 USD /mo', annualPrice: '$199 USD /yr',
    monthlyPriceId: PRICING_CONFIG.find(p => p.id === 'team')?.monthlyPriceId || '',
    annualPriceId:  PRICING_CONFIG.find(p => p.id === 'team')?.annualPriceId  || '',
    desc: 'Championship tools for one competitive team',
    features: ['1 Pro Team Hub', 'Unlimited Athletes', 'Digital Waivers & Payments', 'Advanced Analytics'],
    highlight: true, trial: true, teamLimit: 1, savingsLabel: 'Save ~17%',
  },
  elite_teams: {
    id: 'elite_teams', label: 'Elite Teams',
    monthlyPrice: '$119 USD /mo', annualPrice: '$1,119 USD /yr',
    monthlyPriceId: PRICING_CONFIG.find(p => p.id === 'elite')?.monthlyPriceId || '',
    annualPriceId:  PRICING_CONFIG.find(p => p.id === 'elite')?.annualPriceId  || '',
    desc: 'Multi-squad management for growing clubs',
    features: ['Up to 8 Pro Team Hubs', 'Master Club Dashboard', 'Staff Role Management', 'League & Tournament Architect'],
    highlight: true, trial: true, teamLimit: 8, savingsLabel: 'Save ~22%',
  },
  elite_league: {
    id: 'elite_league', label: 'Elite League',
    monthlyPrice: '$279 USD /mo', annualPrice: '$2,790 USD /yr',
    monthlyPriceId: PRICING_CONFIG.find(p => p.id === 'league')?.monthlyPriceId || '',
    annualPriceId:  PRICING_CONFIG.find(p => p.id === 'league')?.annualPriceId  || '',
    desc: 'Institutional scale for series and leagues',
    features: ['Up to 18 Pro Team Hubs', 'League Series Architect', 'Global Tournament Hosting', 'Advanced Standings & Reporting'],
    trial: true, teamLimit: 18, savingsLabel: 'Save ~17%',
  },
  school: {
    id: 'school', label: 'Schools Plan',
    monthlyPrice: '$175 USD /mo', annualPrice: '$1,750 USD /yr',
    monthlyPriceId: PRICING_CONFIG.find(p => p.id === 'school')?.monthlyPriceId || '',
    annualPriceId:  PRICING_CONFIG.find(p => p.id === 'school')?.annualPriceId  || '',
    desc: '15 squads included · add more anytime at the lowest per-squad rate on the platform',
    features: ['15 Pro Squad Hubs Included', 'Athletic Director Dashboard', 'Academic Eligibility Sync', 'Extra squads at school-exclusive discount'],
    highlight: true, trial: true, teamLimit: 15, savingsLabel: 'Save ~17%',
  },
};

// Which plan options appear per role
const ROLE_PLANS: Record<string, PlanChoice[]> = {
  coach:          ['starter', 'pro_team'],
  school_ad:      ['school'],
  nonprofit_manager: ['school'],
  league_creator: ['starter', 'elite_teams', 'elite_league'],
};

function validYouthBirthdate(value: string) {
  const birth = new Date(value + 'T00:00:00Z');
  const adult = new Date(birth);
  adult.setUTCFullYear(adult.getUTCFullYear() + 18);
  return Number.isFinite(+birth) && +birth <= Date.now() && +adult > Date.now();
}

export default function SignupPage() {
  const displayPrices = useBillingDisplayPrices(!isStoreDistribution);
  const [newsletter, setNewsletter] = useState(false);
  const [step, setStep] = useState<SignupStep>('target');
  const draftKey = 'squad_signup_role';
  const [inviteAccount, setInviteAccount] = useState(false);
  const [regTarget, setRegTarget] = useState<RegTarget>(null);
  const [planChoice, setPlanChoice] = useState<PlanChoice>(null);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [youthBirthdate, setYouthBirthdate] = useState('');
  const [under18, setUnder18] = useState(false);
  const [linkedInvite, setLinkedInvite] = useState('');
  const personalInvite = /^\/invitation\/[a-f0-9]{48}$/.test(linkedInvite);
  const organizerInvite = personalInvite || /^\/teams\/join[?#]/.test(linkedInvite);
  const youthSignup = organizerInvite && regTarget === 'self' && under18;
  const [joinCode, setJoinCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [confirmEmail, setConfirmEmail] = useState('');
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const emailMatches = email.trim().toLowerCase() === confirmEmail.trim().toLowerCase();
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [formError, setFormError] = useState('');
  const [invalidField, setInvalidField] = useState('');
  const errorRef = React.useRef<HTMLParagraphElement>(null);
  const [signupComplete, setSignupComplete] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [requirements, setRequirements] = useState(signupPasswordRequirements());
  const [policy, setPolicy] = useState<PasswordPolicy>();
  const rules = policy?.enforcementState === 'ENFORCE' ? policy.customStrengthOptions : undefined;
  const passwordValid = password.length >= Math.max(8, rules?.minPasswordLength ?? 8)
    && password.length <= Math.min(128, rules?.maxPasswordLength ?? 128)
    && (!rules?.containsUppercaseLetter || /[A-Z]/.test(password))
    && (!rules?.containsLowercaseLetter || /[a-z]/.test(password))
    && (!rules?.containsNumericCharacter || /[0-9]/.test(password))
    && (!rules?.containsNonAlphanumericCharacter || [...password].some(c => policy?.allowedNonAlphanumericCharacters.includes(c)));
  const signupPending = React.useRef(false);
  const [isLoading, setIsLoading] = useState(false);

  const auth = useAuth();
  const db = useFirestore();
  const router = useRouter();

  React.useEffect(() => {
    const draft = sessionStorage.getItem(draftKey);
    const saved = SIGNUP_OPTIONS.find(option => option.id === draft);
    if (saved) setRegTarget(saved.id);
    const storedReturnPath = new URLSearchParams(window.location.search).get('returnTo') || sessionStorage.getItem('squad_return_path');
    const returnPath = storedReturnPath
      ? safeReturnPath(storedReturnPath, APP_DISTRIBUTION)
      : null;
    if (returnPath && /^\/invitation\/[a-f0-9]{48}$/.test(returnPath)) {
      sessionStorage.setItem('squad_return_path', returnPath);
      setLinkedInvite(returnPath);
      const hint = new URLSearchParams(window.location.search).get('account');
      const target = hint === 'parent' ? 'child' : hint === 'player' ? 'self' : hint === 'coach' ? 'coach' : null;
      if (target) {
        setInviteAccount(true);
        setRegTarget(target);
        setPlanChoice('starter');
        setStep('account');
      }
      return;
    }
    if (!returnPath || !(returnPath.startsWith('/teams/join?') || returnPath.startsWith('/teams/join#') || returnPath.startsWith('/register/squad/'))) return;
    const queryIndex = returnPath.search(/[?#]/);
    const linkedCode = new URLSearchParams(returnPath.slice(queryIndex + 1))
      .get('code')
      ?.trim()
      .toUpperCase();
    if (linkedCode) {
      sessionStorage.setItem('squad_return_path', returnPath);
      setLinkedInvite(returnPath);
      setJoinCode(linkedCode);
    }
  }, []);

  React.useEffect(() => { setIsHydrated(true); }, []);
  React.useEffect(() => {
    if (step !== 'account') return;
    let current = true;
    // Firebase fetches public policy; the candidate password stays local.
    validatePassword(auth, '').then(result => {
      if (current) { setPolicy(result.passwordPolicy); setRequirements(signupPasswordRequirements(result.passwordPolicy)); }
    }).catch(() => { /* Submit checks policy again and shows a retryable error. */ });
    return () => { current = false; };
  }, [auth, step]);

  React.useEffect(() => { if (formError && !isLoading) errorRef.current?.focus(); }, [formError, isLoading]);

  const selectedOption = SIGNUP_OPTIONS.find(o => o.id === regTarget);
  const rolePlans = !isStoreDistribution && regTarget ? ROLE_PLANS[regTarget as string] ?? [] : [];

  function selectTarget(target: RegTarget) {
    setRegTarget(target);
    if (target) sessionStorage.setItem(draftKey, target);
  }

  const handleTargetContinue = () => {
    if (!regTarget) return;
    const next = signupNextState(regTarget, APP_DISTRIBUTION);
    setPlanChoice(next.planChoice);
    setStep(linkedInvite && next.step === 'join_team' ? 'account' : next.step);
  };

  const handlePlanContinue = () => {
    if (!planChoice) return;
    setStep('account');
  };

  const handleSignup = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isHydrated || signupPending.current) return;
    const form = e.currentTarget;
    const value = (field: string) => (form.elements.namedItem(field) as HTMLInputElement).value;
    const email = value('email'), name = value('name'), password = value('password'), passwordConfirmation = value('passwordConfirmation');
    const invalid = (message: string, field: string) => { setFormError(message); setInvalidField(field); (form.elements.namedItem(field) as HTMLInputElement)?.focus(); };
    setFormError('');
    setInvalidField('');
    if(!isStoreDistribution && planChoice && planChoice!=='starter' && displayPrices.quote(billingCycle==='annual'?PLAN_DEFS[planChoice].annualPriceId:PLAN_DEFS[planChoice].monthlyPriceId)?.currency!=='USD'){toast({title:'Current price unavailable',description:'Refresh prices before creating a paid plan.'});return;}

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim().replace(/\s+/g, ' ');
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      invalid("Enter a valid email address, such as name@example.com.", 'email');
      return;
    }
    if (cleanEmail !== value('confirmEmail').trim().toLowerCase()) {
      invalid('Both email addresses must match.', 'confirmEmail');
      return;
    }
    if (!cleanName || cleanName.length > 120) {
      invalid("Enter a name between 1 and 120 characters.", 'name');
      return;
    }
    if (password.length < 8 || password.length > 128) {
      invalid(requirements, 'password');
      return;
    }
    if (password !== passwordConfirmation) {
      invalid("Re-enter the same password in both fields.", 'passwordConfirmation');
      return;
    }

    if (youthSignup && !validYouthBirthdate(youthBirthdate)) {
      setFormError('Enter a date of birth for a player under 18.');
      return;
    }
    signupPending.current = true;
    flushSync(() => setIsLoading(true));
    let completed = false;
    let policyChecked = false;
    let createdUser: FirebaseUser | null = null;
    try {
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const validation = await validatePassword(auth, password);
      policyChecked = true;
      setPolicy(validation.passwordPolicy);
      setRequirements(signupPasswordRequirements(validation.passwordPolicy));
      if (validation.passwordPolicy.enforcementState !== 'OFF' && !validation.isValid) {
        setInvalidField('password');
        setFormError(signupPasswordRequirements(validation.passwordPolicy));
        return;
      }
      if (youthSignup) {
        const eligibility = await fetch('/api/teams/invitations/youth-eligibility', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({...(personalInvite ? {id:linkedInvite.split('/').pop()} : {code:joinCode}), email:cleanEmail})});
        if (!eligibility.ok) { setFormError((await eligibility.json()).error || 'Please check your player invitation.'); return; }
      }
      const userCredential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      const user = userCredential.user;
      createdUser = user;
      await updateProfile(user, { displayName: cleanName });

      const roleMap: Record<string, string> = {
        self: youthSignup ? 'youth_player' : 'adult_player',
        child: 'parent',
        coach: 'coach',
        school_ad: 'admin',
        nonprofit_manager: 'admin',
        league_creator: 'league_creator',
      };
      const role = roleMap[regTarget as string] || 'adult_player';

      const normalizedJoinCode = joinCode.trim().toUpperCase();
      const postVerificationPath = signupPostVerificationPath({
        target: regTarget,
        joinCode: normalizedJoinCode,
        planChoice,
      }, APP_DISTRIBUTION);
      sessionStorage.setItem('squad_post_verify_path', linkedInvite || postVerificationPath);

      const profileBatch = writeBatch(db);
      profileBatch.set(doc(db, 'users', user.uid), {
        id: user.uid,
        fullName: cleanName,
        ...(youthSignup ? {dateOfBirth:youthBirthdate} : {}),
        email: cleanEmail,
        role,
        ...(regTarget === 'school_ad' || regTarget === 'nonprofit_manager'
          ? { organizationType: regTarget === 'school_ad' ? 'school' : 'nonprofit' } : {}),
        notificationInvitationPending: true, notificationsEnabled: false,
        upcomingEventNotificationsEnabled: false,
        createdAt: new Date().toISOString(),
        avatarUrl: `https://picsum.photos/seed/${user.uid}/150/150`,
        ...(!linkedInvite && regTarget === 'self' && normalizedJoinCode ? { pendingTeamJoinCode: normalizedJoinCode } : {}),
      });

      // Adult player: create matching player record
      if (regTarget === 'self' && !youthSignup && !linkedInvite.startsWith('/invitation/')) {
        profileBatch.set(doc(db, 'players', `p_${user.uid}`), {
          firstName: cleanName.split(' ')[0],
          lastName: cleanName.split(' ').slice(1).join(' '),
          isMinor: false,
          userId: user.uid,
          hasLogin: true,
          recruitingProfileEnabled: false,
          createdAt: new Date().toISOString(),
        });
      }
      await profileBatch.commit();
      completed = true;
      sessionStorage.removeItem(draftKey);
      const sent = await sendBrandedVerificationEmail(user).then(() => true, () => false);
      if (newsletter && (!planChoice || planChoice === 'starter')) void enrollStarterNewsletter(cleanEmail, cleanName).catch(() => undefined);
      setSignupComplete(true);
      // Notification delivery must not delay verification navigation or roll back the account.
      void (async () => { try {
        const token = await user.getIdToken();
        await fetch('/api/admin/signup-alerts', {method:'POST',headers:{Authorization:`Bearer ${token}`}});
      } catch { /* The first verified session retries delivery. */ } })();
      toast({ title: "Verify Your Email", description: sent ? "Open the link we sent to your email." : "Your account is saved. Choose Resend Verification to request your link." });
      router.push('/verify-email');
    } catch (error: any) {
      if (createdUser && !completed) {
        sessionStorage.removeItem('squad_post_verify_path');
        await deleteUser(createdUser).catch(() => {
          // A very recent signup normally requires no reauthentication. If the
          // provider refuses cleanup, the unverified identity remains blocked
          // by API, middleware, Firestore, and Storage verification gates.
        });
      }
      if (!completed) setFormError(policyChecked ? authFailureMessage(error, true) : 'Password requirements could not be checked. Check your connection and try again.');
    } finally {
      if (!completed) { signupPending.current = false; setIsLoading(false); }
    }
  };

  // ── Step labels for the breadcrumb ──
  const stepLabels: Record<SignupStep, string> = {
    target: 'Role',
    plan: 'Plan',
    join_team: 'Join Team',
    account: 'Account',
  };

  const activeSteps: SignupStep[] = inviteAccount ? ['account'] : signupSteps(regTarget, APP_DISTRIBUTION).filter(step => !linkedInvite || step !== 'join_team');

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-start lg:justify-center p-4 sm:p-6 relative overflow-y-auto overflow-x-hidden">

      {/* Back Button */}
      <div className="relative z-30 w-full max-w-md flex items-start mb-4">
        <Link href={isStoreDistribution ? '/login' : '/'}>
          <Button variant="ghost" className="text-white hover:bg-white/10 font-black uppercase text-[10px] tracking-widest h-10 px-4 rounded-full border border-white/10 backdrop-blur-sm">
            <ChevronLeft className="mr-2 h-4 w-4" /> {isStoreDistribution ? 'Back to Login' : 'Back to Home'}
          </Button>
        </Link>
      </div>

      <BrandLogo variant="dark-background" className="h-12 w-40 mb-6 sm:mb-8 relative z-10" priority />

      <Link className="mb-4 text-sm text-white underline" href="/getting-started">Getting started with The Squad</Link>
      {/* Step breadcrumb */}
      <div className="relative z-10 flex items-center gap-2 mb-6" aria-label="Signup progress">
        {activeSteps.map((s, i) => (
          <React.Fragment key={s}>
            <span className={cn(
              'text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full transition-all',
              step === s
                ? 'bg-primary text-white'
                : activeSteps.indexOf(step) > i
                  ? 'bg-white/20 text-white/80'
                  : 'bg-white/5 text-white/70'
            )} aria-current={step === s ? 'step' : undefined}>
              {stepLabels[s]}
            </span>
            {i < activeSteps.length - 1 && (
              <div className="w-4 h-px bg-white/20" />
            )}
          </React.Fragment>
        ))}
      </div>

      <div className="w-full max-w-md relative z-10">
        <h1 className="sr-only">Create your The Squad account</h1>
        <div className="rounded-[2.5rem] bg-white/95 backdrop-blur-md shadow-2xl overflow-hidden">
          {/* Brand accent bar */}


          {/* ── STEP 1: WHO'S JOINING ── */}
          {step === 'target' && (
            <div className="p-5 sm:p-8 space-y-5 sm:space-y-6 animate-in fade-in duration-500">
              <div className="text-center space-y-1.5">
                <CardTitle id="signup-role-heading" className="text-2xl font-black uppercase tracking-tight">Who&apos;s Joining?</CardTitle>
                <CardDescription className="text-[11px] font-semibold text-muted-foreground">
                  Choose how you’ll use your own account. Your team manages staff permissions.
                </CardDescription>
              </div>

              <div className="space-y-2.5" role="radiogroup" aria-labelledby="signup-role-heading">
                {SIGNUP_OPTIONS.map((opt, optionIndex) => {
                  const Icon = opt.icon;
                  const isSelected = regTarget === opt.id;
                  const invitedPlayer = organizerInvite && opt.id === 'self';
                  const label = opt.label;
                  const description = invitedPlayer ? 'Join as yourself. Your parent or guardian can request a connection later using your Squad sign-in email.' : opt.desc;
                  return (
                    <button
                      type="button"
                      key={opt.id as string}
                      onClick={() => selectTarget(opt.id)}
                      role="radio"
                      tabIndex={isSelected || (!regTarget && optionIndex === 0) ? 0 : -1}
                      onKeyDown={(event) => {
                        const keys = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'];
                        if (!keys.includes(event.key)) return;
                        event.preventDefault();
                        const direction = event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 1;
                        const next = event.key === 'Home' ? 0 : event.key === 'End' ? SIGNUP_OPTIONS.length - 1
                          : (optionIndex + direction + SIGNUP_OPTIONS.length) % SIGNUP_OPTIONS.length;
                        selectTarget(SIGNUP_OPTIONS[next].id);
                        event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
                      }}
                      aria-checked={isSelected}
                      aria-label={`${label}: ${description}`}
                      className={cn(
                        "w-full p-3 sm:p-4 rounded-2xl border-2 transition-all text-left flex items-center justify-between group",
                        isSelected
                          ? "border-primary bg-primary/5 ring-4 ring-primary/10"
                          : "border-muted bg-white hover:border-primary/30 hover:bg-primary/2"
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={cn(
                          "p-2.5 rounded-xl transition-colors shrink-0",
                          isSelected
                            ? "bg-primary text-white"
                            : "bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary"
                        )}>
                          <Icon className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-black text-sm uppercase tracking-tight leading-none mb-0.5">{label}</p>
                          <p className="text-[10px] font-semibold text-muted-foreground leading-none">{description}</p>
                        </div>
                      </div>
                      <div className={cn(
                        "h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all",
                        isSelected ? "border-primary bg-primary" : "border-muted-foreground/30"
                      )}>
                        {isSelected && <Check className="h-3 w-3 text-white stroke-[3px]" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              <Button
                className="w-full h-12 rounded-2xl text-sm font-black uppercase shadow-xl shadow-primary/20"
                disabled={!regTarget}
                onClick={handleTargetContinue}
              >
                Continue <ArrowRight className="ml-2 h-4 w-4" />
              </Button>

              <p className="text-center text-[10px] font-semibold text-muted-foreground">
                Already have an account?{' '}
                <Link href="/login" className="text-red-800 font-black hover:underline">Log In</Link>
              </p>
            </div>
          )}

          {/* ── STEP 2a: JOIN TEAM (Parent / Player) ── */}
          {step === 'join_team' && (
            <div className="p-8 space-y-6 animate-in slide-in-from-right-4 duration-500">
              <div className="text-center space-y-2">
                <CardTitle className="text-2xl font-black uppercase tracking-tight">Join a Team</CardTitle>
                <CardDescription className="text-[11px] font-semibold text-muted-foreground">
                  Enter your team code to get connected right away — or skip to join later
                </CardDescription>
                {selectedOption && (
                  <span className="inline-block text-[10px] font-black uppercase text-primary tracking-widest bg-primary/8 py-1 px-3 rounded-full border border-primary/15">
                    {selectedOption.badge}
                  </span>
                )}
              </div>

              <div className="bg-primary/5 border-2 border-primary/15 rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="bg-primary p-2 rounded-lg text-white shrink-0">
                    <Hash className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-black text-sm uppercase tracking-tight leading-none">Squad Code</p>
                    <p className="text-[10px] font-medium text-muted-foreground">Provided by your team coach or manager</p>
                  </div>
                </div>
                <Input
                  placeholder="8–20 CHAR CODE"
                  value={joinCode}
                  onChange={e => setJoinCode(e.target.value.toUpperCase())}
                  maxLength={20}
                  className="h-12 text-xl font-black tracking-widest rounded-xl border-2 border-primary/20 bg-white text-center uppercase"
                />
              </div>

              <div className="space-y-2.5">
                <Button
                  className="w-full h-12 rounded-2xl text-sm font-black uppercase shadow-xl shadow-primary/20"
                  onClick={() => setStep('account')}
                >
                  {joinCode.trim() ? 'Continue with Team Code' : 'Continue'} <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
                {joinCode.trim() === '' && (
                  <button
                    type="button"
                    onClick={() => setStep('account')}
                    className="w-full text-[10px] font-black uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors py-1"
                  >
                    Skip — I'll join a team later
                  </button>
                )}
              </div>

              {regTarget === 'self' && (
                <p className="text-center text-[10px] font-semibold text-muted-foreground leading-relaxed">
                  Under 18? Youth accounts are activated from an invitation sent by a parent or coach.{' '}
                  <Link href="/signup/youth" className="text-primary font-black hover:underline">Activate a youth invitation</Link>
                </p>
              )}

              <button
                type="button"
                onClick={() => setStep('target')}
                className="w-full text-[10px] font-black uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors"
              >
                ← Change Account Type
              </button>
            </div>
          )}

          {/* ── STEP 2b: PLAN SELECTION (Coach / School / League) ── */}
          {step === 'plan' && (
            <div className="p-8 space-y-6 animate-in slide-in-from-right-4 duration-500">
              <div className="text-center space-y-2">
                <CardTitle className="text-2xl font-black uppercase tracking-tight">Choose Your Plan</CardTitle>
                {selectedOption && (
                  <span className="inline-block text-[10px] font-black uppercase text-primary tracking-widest bg-primary/8 py-1 px-3 rounded-full border border-primary/15">
                    {selectedOption.badge}
                  </span>
                )}
                {/* Trial badge for paid roles */}
                {(regTarget === 'coach' || (regTarget === 'school_ad' || regTarget === 'nonprofit_manager') || regTarget === 'league_creator') && (
                  <div className="flex items-center justify-center gap-1.5 bg-green-50 border border-green-200 rounded-full py-1.5 px-3 w-fit mx-auto">
                    <Clock className="h-3 w-3 text-green-600" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-green-700">5-Day Free Trial on All Paid Plans</span>
                  </div>
                )}
              </div>

              {/* ── Billing Cycle Toggle ── */}
              {rolePlans.some(p => p !== 'starter') && (
                <div className="flex items-center justify-center">
                  <div className="relative flex items-center bg-muted rounded-2xl p-1 gap-0">
                    <button
                      type="button"
                      onClick={() => setBillingCycle('monthly')}
                      className={cn(
                        'relative z-10 px-5 py-2 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all duration-200',
                        billingCycle === 'monthly'
                          ? 'bg-white text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      Monthly
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillingCycle('annual')}
                      className={cn(
                        'relative z-10 px-5 py-2 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all duration-200 flex items-center gap-1.5',
                        billingCycle === 'annual'
                          ? 'bg-white text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      Annual
                      <span className={cn(
                        'text-[8px] font-black uppercase tracking-widest px-1.5 py-0.5 rounded-full transition-all',
                        billingCycle === 'annual'
                          ? 'bg-green-100 text-green-700'
                          : 'bg-green-50 text-green-600'
                      )}>
                        Save up to 22%
                      </span>
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                {rolePlans.map((planId) => {
                  const plan = PLAN_DEFS[planId as string];
                  if (!plan) return null;
                  const isSelected = planChoice === planId;
                  const displayPrice = plan.id === 'starter'
                    ? 'Free'
                    : billingCycle === 'annual'
                      ? displayPrices.label(plan.annualPriceId)
                      : displayPrices.label(plan.monthlyPriceId);
                  const altPrice = plan.id === 'starter'
                    ? null
                    : billingCycle === 'annual'
                      ? `or ${displayPrices.label(plan.monthlyPriceId)} monthly`
                      : `or ${displayPrices.label(plan.annualPriceId)} annually`;
                  return (
                    <button
                      key={plan.id}
                      onClick={() => setPlanChoice(planId)}
                      className={cn(
                        "w-full p-4 rounded-2xl border-2 transition-all text-left group relative overflow-hidden",
                        isSelected
                          ? "border-primary bg-primary/5 ring-4 ring-primary/10"
                          : plan.highlight
                            ? "border-primary/30 bg-white hover:border-primary/60 hover:bg-primary/2"
                            : "border-muted bg-white hover:border-primary/30 hover:bg-primary/2"
                      )}
                    >
                      {plan.highlight && !isSelected && (
                        <div className="absolute top-2 right-2">
                          <span className="text-[8px] font-black uppercase tracking-widest bg-primary/10 text-primary px-2 py-0.5 rounded-full border border-primary/20">
                            {regTarget === 'league_creator' && plan.id === 'elite_teams' ? 'Popular' : 'Recommended'}
                          </span>
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <p className="font-black text-sm uppercase tracking-tight">{plan.label}</p>
                            {plan.trial && (
                              <span className="text-[8px] font-black uppercase tracking-widest text-green-700 bg-green-50 border border-green-200 px-1.5 py-0.5 rounded-full flex items-center gap-0.5">
                                <Clock className="h-2.5 w-2.5" /> 5-day trial
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] font-semibold text-muted-foreground mb-2 leading-snug">{plan.desc}</p>
                          <div className="flex items-baseline gap-1.5 mb-2 flex-wrap">
                            <span className={cn("text-xl font-black tracking-tight", plan.id === 'starter' ? 'text-foreground' : 'text-primary')}>
                              {displayPrice}
                            </span>
                            {altPrice && (
                              <span className="text-[9px] font-semibold text-muted-foreground">{altPrice}</span>
                            )}
                            {billingCycle === 'annual' && plan.id !== 'starter' && plan.savingsLabel && (
                              <span className="text-[8px] font-black uppercase tracking-widest bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full">
                                {plan.savingsLabel}
                              </span>
                            )}
                          </div>
                          <ul className="space-y-0.5">
                            {plan.features.slice(0, 3).map((f, i) => (
                              <li key={i} className="flex items-center gap-1.5 text-[9px] font-bold text-muted-foreground uppercase">
                                <Check className="h-2.5 w-2.5 text-primary shrink-0" /> {f}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className={cn(
                          "h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition-all",
                          isSelected ? "border-primary bg-primary" : "border-muted-foreground/30"
                        )}>
                          {isSelected && <Check className="h-3 w-3 text-white stroke-[3px]" />}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* School AD: always goes to payment — show clear CTA */}
              {(regTarget === 'school_ad' || regTarget === 'nonprofit_manager') && planChoice && (
                <div className="flex items-start gap-2.5 bg-blue-50 border border-blue-200 rounded-2xl p-4">
                  <ShieldCheck className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                  <p className="text-[10px] font-medium leading-relaxed text-blue-800">
                    You&apos;ll create your account first, then complete payment via Stripe&apos;s secure checkout. Your 5-day trial starts immediately — no charge until day 6.
                  </p>
                </div>
              )}

              <Button
                className="w-full h-12 rounded-2xl text-sm font-black uppercase shadow-xl shadow-primary/20"
                disabled={!planChoice}
                onClick={handlePlanContinue}
              >
                Continue <ArrowRight className="ml-2 h-4 w-4" />
              </Button>

              <button
                type="button"
                onClick={() => { setStep('target'); setPlanChoice(null); }}
                className="w-full text-[10px] font-black uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors"
              >
                ← Change Account Type
              </button>
            </div>
          )}

          {/* ── STEP 3: CREATE ACCOUNT ── */}
          {step === 'account' && <p role="status" aria-live="polite" aria-atomic="true" className="px-8 text-sm">{signupComplete ? 'Account created. Continue to verify your email.' : isLoading ? 'Creating account. Please wait.' : ''}{signupComplete && <Link className="underline ml-2" href="/verify-email">Verify your email</Link>}</p>}
          {step === 'account' && (
            <form onSubmit={handleSignup} aria-busy={isLoading || !isHydrated} onInvalid={() => setFormError('Complete the required fields and follow the password requirements.')} className="p-8 space-y-5 animate-in slide-in-from-right-4 duration-500">
              <div className="text-center space-y-2">
                <CardTitle className="text-2xl font-black uppercase tracking-tight">Create Account</CardTitle>
                {isStoreDistribution && (
                  <CardDescription className="text-[11px] font-semibold text-muted-foreground">
                    Free account · no payment details required
                  </CardDescription>
                )}
                {selectedOption && (
                  <span className="inline-block text-[10px] font-black uppercase text-primary tracking-widest bg-primary/8 py-1 px-3 rounded-full border border-primary/15">
                    {selectedOption.badge}
                  </span>
                )}
                {/* Chosen plan summary pill */}
                {!isStoreDistribution && planChoice && planChoice !== 'starter' && (
                  <div className="flex items-center justify-center gap-2 mt-2 flex-wrap">
                    <div className="flex items-center gap-1.5 bg-black text-white rounded-full py-1.5 px-3">
                      <Zap className="h-3 w-3 text-primary" />
                      <span className="text-[9px] font-black uppercase tracking-widest">
                        {PLAN_DEFS[planChoice]?.label}
                      </span>
                      <span className="text-[8px] text-white/50 uppercase">
                        · {displayPrices.label(billingCycle === 'annual' ? PLAN_DEFS[planChoice]?.annualPriceId || '' : PLAN_DEFS[planChoice]?.monthlyPriceId || '')}
                      </span>
                      <span className="text-[8px] text-primary/70 uppercase font-black">
                        {billingCycle === 'annual' ? '· Annual' : '· Monthly'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 bg-green-50 border border-green-200 rounded-full py-1 px-2">
                      <Clock className="h-2.5 w-2.5 text-green-600" />
                      <span className="text-[8px] font-black uppercase text-green-700">5-day free trial</span>
                    </div>
                  </div>
                )}
                {joinCode.trim() && (
                  <div className="flex items-center justify-center gap-1.5 bg-primary/5 border border-primary/20 rounded-full py-1 px-3 w-fit mx-auto">
                    <Hash className="h-3 w-3 text-primary" />
                    <span className="text-[9px] font-black uppercase text-primary tracking-wider">{joinCode}</span>
                  </div>
                )}
              </div>

              {formError && <p id="signup-error" ref={errorRef} tabIndex={-1} role="alert" className="text-sm text-destructive">{formError}</p>}
              <fieldset disabled={isLoading || !isHydrated} className="space-y-3.5">
                {organizerInvite && regTarget === 'self' && <div className="space-y-2 rounded-xl border p-3">
                  <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={under18} onChange={e => setUnder18(e.target.checked)} /> I’m a player under 18</label>
                  {under18 && <label className="grid gap-1 text-sm">Date of birth<Input required type="date" value={youthBirthdate} onChange={e => setYouthBirthdate(e.target.value)} /></label>}
                  {under18 && youthBirthdate && !validYouthBirthdate(youthBirthdate) && <p role="status">Enter the date of birth of the player under 18.</p>}
                </div>}
                <div className="space-y-1.5">
                  <Label htmlFor="signup-name" className="text-[10px] font-black uppercase tracking-widest ml-1 text-muted-foreground">Full Name</Label>
                  <Input
                    id="signup-name"
                    name="name"
                    aria-invalid={invalidField === "name" || undefined}
                    aria-describedby="signup-error"
                    autoComplete="name"
                    required
                    maxLength={120}
                    placeholder="John Smith"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="h-12 rounded-xl bg-muted/30 border-muted font-semibold"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="signup-email" className="text-[10px] font-black uppercase tracking-widest ml-1 text-muted-foreground">Email Address</Label>
                  <Input
                    id="signup-email"
                    autoCapitalize="none"
                    spellCheck={false}
                    name="email"
                    aria-invalid={invalidField === "email" || undefined}
                    aria-describedby="signup-address-feedback"
                    autoComplete="email"
                    required
                    type="email"
                    maxLength={254}
                    placeholder="you@example.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="h-12 rounded-xl bg-muted/30 border-muted font-semibold"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="signup-confirm-email">Confirm Email Address</Label>
                  <Input id="signup-confirm-email" name="confirmEmail" type="email" required maxLength={254}
                    value={confirmEmail} onChange={e => setConfirmEmail(e.target.value)} autoCapitalize="none" spellCheck={false}
                    aria-invalid={Boolean(confirmEmail && !emailMatches)} aria-describedby="signup-address-feedback"
                    className="h-12 rounded-xl bg-muted/30 border-muted font-semibold" />
                  <p id="signup-address-feedback" aria-live="polite" className="text-sm text-muted-foreground">
                    {email && !emailValid ? 'Enter a valid email address, such as name@example.com.' :
                      confirmEmail && !emailMatches ? 'Both email addresses must match.' :
                      'We’ll send a verification link to this address. Open it to verify that you own the account.'}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="signup-password" className="text-[10px] font-black uppercase tracking-widest ml-1 text-muted-foreground">Password</Label>
                  <PasswordInput
                    id="signup-password"
                    name="password"
                    aria-invalid={invalidField === "password" || undefined}
                    
                    aria-describedby="signup-password-requirements signup-error"
                    autoComplete="new-password"
                    required
                    
                    minLength={8}
                    maxLength={128}
                    placeholder="Min. 8 characters"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="h-12 rounded-xl bg-muted/30 border-muted font-semibold"
                  />
                </div>
                <p role="status" className="text-sm text-destructive">{passwordConfirmation && password !== passwordConfirmation ? "Re-enter the same password in both fields." : ""}</p>
                <p id="signup-password-requirements" className="text-sm text-muted-foreground">{requirements}</p>
                <div className="space-y-1.5">
                  <Label htmlFor="signup-password-confirmation" className="text-[10px] font-black uppercase tracking-widest ml-1 text-muted-foreground">Confirm Password</Label>
                  <PasswordInput
                    id="signup-password-confirmation"
                    name="passwordConfirmation"
                    aria-invalid={invalidField === "passwordConfirmation" || undefined}
                    aria-describedby="signup-error"
                    required
                    
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    value={passwordConfirmation}
                    onChange={e => setPasswordConfirmation(e.target.value)}
                    className="h-12 rounded-xl bg-muted/30 border-muted font-semibold"
                  />
                </div>
              </fieldset>

              <div className="bg-muted/40 p-3.5 rounded-xl flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <p className="text-[10px] font-medium leading-relaxed text-muted-foreground">
                  {youthSignup ? "Use the invitation arranged by your coach or guardian. After verifying your email, you can join your team and optionally connect your parent." : isStoreDistribution
                    ? (regTarget === 'school_ad' || regTarget === 'nonprofit_manager') || regTarget === 'league_creator'
                      ? 'This creates a free account only. Organization access comes from an existing team or administrator invitation; choosing this role does not grant paid organization privileges.'
                      : 'This creates a free account with no trial, card, or payment details. You can join an existing team after verifying your email.'
                    : planChoice && planChoice !== 'starter'
                    ? "Verify your email first. After verification, you can continue to Stripe's secure checkout for the selected 5-day trial."
                    : "By creating an account you confirm you are 18+ and authorized to manage registration data for your organization."
                  }
                </p>
              </div>

              {(!planChoice || planChoice === 'starter') && <StarterNewsletterSignup checked={newsletter} onChange={setNewsletter} />}

              <CardFooter className="flex flex-col gap-3 p-0">
                <Button
                  type="submit"
                  className="w-full h-12 rounded-2xl font-black uppercase shadow-xl"
                  disabled={isLoading || !isHydrated || !name.trim() || !emailValid || !emailMatches || !passwordValid || password !== passwordConfirmation || (youthSignup && !validYouthBirthdate(youthBirthdate))}
                >
                  {isLoading
                    ? "Creating Account..."
                    : !isStoreDistribution && planChoice && planChoice !== 'starter'
                      ? "Create Account & Verify Email"
                      : "Create Account"
                  }
                </Button>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    if (inviteAccount) { router.push(linkedInvite); return; }
                    const previous = signupBackStep(regTarget, APP_DISTRIBUTION);
                    setStep(linkedInvite && previous === 'join_team' ? 'target' : previous);
                  }}
                  className="text-[10px] font-black uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors"
                >
                  ← {inviteAccount ? 'Back to invitation' : linkedInvite ? 'Change account type' : regTarget === 'self' || regTarget === 'child'
                    ? 'Back to Join Team'
                    : isStoreDistribution
                      ? 'Change Account Type'
                      : 'Change Plan'}
                </button>
              </CardFooter>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
