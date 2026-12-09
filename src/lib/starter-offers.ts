import 'server-only';
import { adminDb } from '@/lib/firebase-admin';
import { isAccountAccessBlocked } from '@/lib/account-access-policy';
import { hasCurrentPaidSubscription } from '@/lib/native-billing/entitlements';
import { activeNativeEntitlement } from '@/lib/native-billing/catalog';

export const offerPreference = (uid: string) => adminDb.collection('starter_offer_preferences').doc(uid);

export async function eligibleStarterOrganizer(uid: string) {
  const user = (await adminDb.collection('users').doc(uid).get()).data();
  if (!user || isAccountAccessBlocked(user) || user.isDemo || user.isMinor || user.isPro ||
      !['admin', 'coach', 'league_creator'].includes(user.role) ||
      !['free', 'starter', ''].includes(user.plan_type ?? '') ||
      hasCurrentPaidSubscription(user) || activeNativeEntitlement(user.native_subscription) ||
      user.stripe_seat_grant?.entitled || user.stripe_subscription_id ||
      (Array.isArray(user.roles) && user.roles.some((role: string) => /parent|player|athlete|guardian/i.test(role)))) return false;
  const records = async (collection: string, field: string) =>
    !(await adminDb.collection(collection).where(field, '==', uid).limit(1).get()).empty;
  const [parent, player] = await Promise.all([records('players', 'parentId'), records('players', 'userId')]);
  if (parent || player) return false;
  if (user.role === 'league_creator' || (user.role === 'admin' && user.organizationType === 'school') || user.clubName?.trim()) return true;
  const [club, league] = await Promise.all([records('clubs', 'ownerUserId'), records('leagues', 'creatorId')]);
  return club || league;
}
