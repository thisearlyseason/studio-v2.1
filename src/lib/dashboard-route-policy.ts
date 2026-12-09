export type DashboardAccessProfile = {
  role?: string | null;
  plan_type?: string | null;
  planId?: string | null;
  activePlanId?: string | null;
  isPrimaryClubAuthority?: boolean;
  accountStatus?: unknown;
  deletionStatus?: unknown;
};

type RouteDecision =
  | { allowed: true }
  | { allowed: false; redirectTo: string };

const PROTECTED_EXACT_PATHS = new Set([
  '/calendar', '/family-connections', '/dashboard', '/drills', '/equipment', '/events', '/facilities',
  '/feed', '/files', '/fundraising', '/games', '/leagues', '/practice', '/pricing',
  '/payments', '/roster', '/seasons', '/settings', '/team', '/tournaments', '/volunteers',
]);

const PROTECTED_PREFIXES = [
  '/admin', '/chats', '/club', '/coaches-corner', '/competition', '/dashboard',
  '/family', '/leagues/registration', '/manage-tournaments', '/teams/join', '/teams/new',
];

const STAFF_PREFIXES = [
  '/coaches-corner', '/facilities',
  '/manage-tournaments', '/teams/new',
];

const MANAGEMENT_ROLES = new Set(['coach', 'admin', 'league_creator', 'superadmin']);
const INSTITUTION_PLANS = new Set(['elite', 'elite_teams', 'league', 'elite_league', 'school']);

export function canViewPersonalPayments(role: unknown): boolean {
  return ['parent', 'guardian', 'adult_player', 'coach', 'admin', 'league_creator', 'superadmin'].includes(String(role || '').trim().toLowerCase());
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function normalizedRole(profile: DashboardAccessProfile | null, claimsRole?: unknown): string {
  const claim = typeof claimsRole === 'string' ? claimsRole.trim().toLowerCase() : '';
  const profileRole = String(profile?.role || '').trim().toLowerCase();

  // Platform-wide superadmin authority is valid only when Firebase Auth signed
  // the custom claim. A Firestore profile is user-associated data and must not
  // be able to promote itself into the global administration surface.
  if (claim === 'superadmin') return claim;
  if (profileRole === 'superadmin') return '';
  return claim || profileRole;
}

function normalizedPlan(profile: DashboardAccessProfile | null): string {
  return String(profile?.plan_type || profile?.planId || profile?.activePlanId || 'free')
    .trim()
    .toLowerCase();
}

export function isProtectedDashboardPath(pathname: string): boolean {
  return PROTECTED_EXACT_PATHS.has(pathname) ||
    PROTECTED_PREFIXES.some(prefix => matchesPrefix(pathname, prefix));
}

export function isSensitiveDashboardPath(pathname: string): boolean {
  return ['/equipment', '/fundraising'].includes(pathname) || matchesPrefix(pathname, '/payments') || matchesPrefix(pathname, '/admin') ||
    matchesPrefix(pathname, '/club') ||
    matchesPrefix(pathname, '/competition') ||
    matchesPrefix(pathname, '/dashboard/billing') ||
    matchesPrefix(pathname, '/family/payments') ||
    STAFF_PREFIXES.some(prefix => matchesPrefix(pathname, prefix));
}

export function authorizeDashboardRoute(
  pathname: string,
  profile: DashboardAccessProfile | null,
  claimsRole?: unknown,
  isTeamParent?: boolean,
): RouteDecision {
  const role = normalizedRole(profile, claimsRole);
  const isSuperAdmin = role === 'superadmin';
  const isManagement = MANAGEMENT_ROLES.has(role) || profile?.isPrimaryClubAuthority === true;

  if (matchesPrefix(pathname, '/admin')) {
    return isSuperAdmin ? { allowed: true } : { allowed: false, redirectTo: '/dashboard' };
  }

  if (['/equipment', '/fundraising'].includes(pathname)) {
    return isManagement || role === 'parent' || role === 'guardian' || (Boolean(role) && isTeamParent === true)
      ? { allowed: true } : { allowed: false, redirectTo: '/dashboard' };
  }

  if (matchesPrefix(pathname, '/payments')) {
    return canViewPersonalPayments(role) ? { allowed: true } : { allowed: false, redirectTo: '/dashboard' };
  }

  if (matchesPrefix(pathname, '/family')) {
    return (isTeamParent ?? (role === 'parent' || role === 'guardian')) || isSuperAdmin
      ? { allowed: true }
      : { allowed: false, redirectTo: '/dashboard' };
  }

  if (matchesPrefix(pathname, '/dashboard/billing')) {
    return isManagement ? { allowed: true } : { allowed: false, redirectTo: '/dashboard' };
  }

  if (matchesPrefix(pathname, '/club')) {
    const hasInstitutionAccess = isSuperAdmin || profile?.isPrimaryClubAuthority === true ||
      (isManagement && INSTITUTION_PLANS.has(normalizedPlan(profile)));
    return hasInstitutionAccess ? { allowed: true } : { allowed: false, redirectTo: '/dashboard' };
  }

  if (matchesPrefix(pathname, '/competition')) {
    const hasCompetitionAccess = isSuperAdmin || role === 'league_creator' ||
      (isManagement && ['league', 'elite_league', 'school'].includes(normalizedPlan(profile)));
    return hasCompetitionAccess ? { allowed: true } : { allowed: false, redirectTo: '/dashboard' };
  }

  if (STAFF_PREFIXES.some(prefix => matchesPrefix(pathname, prefix))) {
    return isManagement ? { allowed: true } : { allowed: false, redirectTo: '/dashboard' };
  }

  return { allowed: true };
}

/** Team-hosted leagues can also use an allocated Pro squad seat. */
export function canHostTeamLeague(planId: unknown, isPro: unknown): boolean {
  const plan = String(planId || '').trim().toLowerCase();
  return ['league', 'elite_league', 'school'].includes(plan) ||
    (isPro === true && ['team', 'elite', 'elite_teams', 'squad_pro'].includes(plan));
}

export function canHostBasicLeague(planId: unknown, isPro: unknown): boolean {
  return ['free', 'starter', 'starter_squad'].includes(String(planId || '').trim().toLowerCase()) || canHostTeamLeague(planId, isPro);
}
