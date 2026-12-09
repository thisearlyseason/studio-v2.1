import 'server-only';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getAdminAuth, adminDb } from '@/lib/firebase-admin';
import {
  authorizeDashboardRoute,
  isSensitiveDashboardPath,
  type DashboardAccessProfile,
} from '@/lib/dashboard-route-policy';
import { isAccountAccessBlocked } from '@/lib/account-access-policy';

export const SESSION_COOKIE_NAME = '__session';

function invalidSessionPath(pathname: string): string {
  return `/api/auth/session?returnTo=${encodeURIComponent(pathname)}`;
}

export async function requireDashboardSession(pathname: string): Promise<void> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) redirect(invalidSessionPath(pathname));

  let decoded;
  try {
    decoded = await getAdminAuth().verifySessionCookie(
      sessionCookie,
      isSensitiveDashboardPath(pathname),
    );
  } catch {
    redirect(invalidSessionPath(pathname));
  }

  const snapshot = await adminDb.collection('users').doc(decoded.uid).get();
  const profile = snapshot.exists ? snapshot.data() as DashboardAccessProfile : null;
  if (!profile) redirect('/onboarding');
  if (isAccountAccessBlocked(profile)) redirect(invalidSessionPath(pathname));
  const decision = authorizeDashboardRoute(pathname, profile, decoded.role);
  if (!decision.allowed && (pathname === '/family' || pathname.startsWith('/family/'))) {
    const memberships = await snapshot.ref.collection('teamMemberships').where('enrollmentRole', '==', 'parent').get();
    if (memberships.docs.some(doc => doc.get('status') !== 'removed' && doc.get('isDeleted') !== true)) return;
  }
  if (!decision.allowed && pathname === '/family') {
    const children = await adminDb.collection('players').where('parentId', '==', decoded.uid).limit(1).get();
    if (!children.empty && (await adminDb.collection('verified_family_guardians').doc(decoded.uid).get()).exists) return;
  }
  if (!decision.allowed) redirect(decision.redirectTo);
}
