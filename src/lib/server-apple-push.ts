import { sendAppleTokens, type AppleEnvironment } from '../../functions/src/apple-alerts';
import { createHash } from 'node:crypto';
import { adminDb } from '@/lib/firebase-admin';

const devices = () => adminDb.collection('nativeApplePushDevices');
export const validAppleToken = (token: unknown): token is string =>
  typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);

export function applePushConfigured(environment: AppleEnvironment) {
  const prefix = environment === 'sandbox' ? 'APNS_SANDBOX_' : 'APNS_';
  return Boolean(process.env[prefix+'KEY_ID'] && process.env.APNS_TEAM_ID && process.env[prefix+'PRIVATE_KEY']);
}

export async function saveAppleDevice(uid: string, token: string, remove: boolean, environment: AppleEnvironment = 'production') {
  const ref = devices().doc(createHash('sha256').update(token).digest('hex'));
  if (!remove) {
    const batch = adminDb.batch();
    batch.set(ref, { uid, token, environment });
    batch.update(adminDb.collection('users').doc(uid), { notificationsEnabled: true });
    await batch.commit();
    return;
  }
  await adminDb.runTransaction(async tx => {
    if ((await tx.get(ref)).get('uid') === uid) tx.delete(ref);
  });
}

export async function sendAppleAlerts(uids: string[], title: string, body: string) {
  if (!uids.length) return;
  const records = (await Promise.all(uids.map(uid => devices().where('uid', '==', uid).get()))).flatMap(s => s.docs);
  if (!records.length) return;
  for (const environment of ['production', 'sandbox'] as const) {
    const tokens = records.filter(r => (r.get('environment') || 'production') === environment).map(r => r.get('token'));
    if (tokens.length && applePushConfigured(environment)) await sendAppleTokens(tokens, title, body, environment);
  }
}

export async function testRegisteredDevice(uid: string, token: string) {
  const ref = devices().doc(createHash('sha256').update(token).digest('hex'));
  const [device, profile] = await Promise.all([ref.get(), adminDb.collection('users').doc(uid).get()]);
  if (!device.exists || device.get('uid') !== uid || profile.get('notificationsEnabled') !== true) return false;
  const result = await sendAppleTokens([token], 'The Squad · Team alert', 'Your in-app Team alerts test reached this device.', device.get('environment') || 'production');
  return result.successCount === 1;
}
