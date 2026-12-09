import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb, getAdminAuth } from '@/lib/firebase-admin';
import { verifyFirebaseToken } from '@/lib/api-auth';
import { checkSeasonWrite, getSeasonAuthority, SeasonClosed } from '@/lib/server-season-access';
import { enforceUserRateLimit, readJsonBodyWithLimit, RequestBodyError } from '@/lib/server-request-guards';
import { canConnectParent } from '@/lib/family-connection-eligibility';
import { isAccountAccessBlocked } from '@/lib/account-access-policy';
import { hasStaffRole } from '@/lib/staff-position';

const error = (error: string, status: number) => NextResponse.json({error}, {status});
const validId = (id: unknown): id is string => typeof id === 'string' && /^[\w-]{1,200}$/.test(id);
const validEmail = (email: string) => email.length <= 254 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email);

export async function POST(req: NextRequest) {
  const auth = await verifyFirebaseToken(req);
  if (auth instanceof NextResponse) return auth;
  try {
    const {teamId, memberId, action, directoryParentId, accountEmail, contactEmail, contactName, expectedParentId} = await readJsonBodyWithLimit<Record<string,unknown>>(req, 4096);
    if (!validId(teamId) || !validId(memberId) || typeof expectedParentId !== 'string' || !['link','edit','remove','editParentContact'].includes(String(action))) return error('Invalid roster request.',400);
    const access = await getSeasonAuthority(teamId, auth.uid, auth.role, req.headers,true,auth);
    if (!access?.isStaff || access.status !== 'current') return error('Only current team staff can manage this link.',403);
    const limit = await enforceUserRateLimit(auth.uid,'roster-parent',40,3600000);
    if (limit) return limit;
    const address = String(accountEmail || '').trim().toLowerCase();
    const email = String(contactEmail || '').trim();
    const name = String(contactName || '').trim();
    if ((action === 'link' && !validId(directoryParentId) && !validEmail(address)) || (email && !validEmail(email)) || name.length > 100) return error('Check the name and email and try again.',400);
    const account = action === 'link' ? await (validId(directoryParentId) ? getAdminAuth().getUser(directoryParentId) : getAdminAuth().getUserByEmail(address)).catch(e => {
      if (e.code === 'auth/user-not-found') return null;
      throw e;
    }) : null;
    if (action === 'link' && (!account || account.disabled || !account.emailVerified)) return error('No verified parent account matches. Re-enter the parent’s Squad sign-in email.',404);
    return await adminDb.runTransaction(async tx => {
      await checkSeasonWrite(tx,access);
      const ref = access.collection('members').doc(memberId);
      const row = (await tx.get(ref)).data();
      if (!row || row.isDeleted || row.status === 'removed' || hasStaffRole(row)) return error('Choose an active player.',409);
      const parentRow = row.enrollmentRole === 'parent' || ['parent','guardian'].includes(String(row.position || row.role).toLowerCase());
      if (parentRow !== (action === 'editParentContact')) return error('Reopen the roster entry and try again.',409);
      if ((row.parentId || '') !== expectedParentId) return error('The parent link changed. Reopen the player and try again.',409);
      if (access.member && !access.isOwner && !access.isSuperAdmin) {
        const staff = (await tx.get(access.member.ref)).data();
        if (!staff || staff.status === 'removed' || staff.isDeleted || !hasStaffRole(staff)) return error('Team staff access required.',403);
      }
      if (account) {
        if (validId(directoryParentId)) {
          const members = access.collection('members');
          const matches = await Promise.all([tx.get(members.where('userId','==',directoryParentId)),tx.get(members.where('parentId','==',directoryParentId))]);
          if (!matches.some((list,index)=>list.docs.some(doc=>!doc.get('isDeleted') && doc.get('status') !== 'removed' && (index === 1 || doc.get('enrollmentRole') === 'parent' || ['parent','guardian'].includes(String(doc.get('position')).toLowerCase()))))) return error('This parent is no longer in the team directory.',409);
        }
        const profile = (await tx.get(adminDb.collection('users').doc(account.uid))).data();
        if (!profile || isAccountAccessBlocked(profile) || !canConnectParent(profile) || row.userId === account.uid) return error('Use a registered adult parent or guardian’s account email.',409);
      }
      const clear = FieldValue.delete();
      const contact = {parentEmail:email || clear, parentContactName:name || clear};
      if (action === 'editParentContact') tx.update(ref,{parentContactName:name,parentContactEmail:email});
      else if (action === 'edit') tx.update(ref,contact);
      else {
        const removed = row.parentId && row.parentId !== account?.uid && Array.isArray(row.guardianIds) ? {guardianIds:FieldValue.arrayRemove(row.parentId)} : {};
        tx.update(ref,{...removed,parentId:account?.uid || clear,parentEmail:account ? email || account.email || address : clear,parentContactName:account ? name || account.displayName || clear : clear});
      }
      return NextResponse.json({ok:true});
    });
  } catch(e) {
    if (e instanceof RequestBodyError || e instanceof SeasonClosed) return error(e.message,e instanceof SeasonClosed ? 409 : e.status);
    return error('Unable to save this roster change. Try again.',500);
  }
}
