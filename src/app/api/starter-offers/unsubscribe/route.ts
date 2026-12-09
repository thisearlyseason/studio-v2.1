import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { offerPreference } from '@/lib/starter-offers';
import { validNewsletterUnsubscribeToken } from '@/lib/server-newsletter';

function read(req: NextRequest) {
  const uid = req.nextUrl.searchParams.get('uid') || '';
  const token = req.nextUrl.searchParams.get('token') || '';
  return /^[\w-]{1,128}$/.test(uid) && validNewsletterUnsubscribeToken('starter-offers-' + createHash('sha256').update(uid).digest('hex'), token) ? uid : null;
}
export async function GET(req: NextRequest) {
  if (!read(req)) return new NextResponse('Invalid unsubscribe link.', { status: 400 });
  return new NextResponse('<!doctype html><meta name="viewport" content="width=device-width"><title>The Squad organizer emails</title><h1>Stop organizer upgrade emails?</h1><form method="post"><button>Unsubscribe from organizer emails</button></form>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
export async function POST(req: NextRequest) {
  const uid = read(req);
  if (!uid) return new NextResponse('Invalid unsubscribe link.', { status: 400 });
  await offerPreference(uid).set({ enabled: false, updatedAt: new Date(), source: 'email_unsubscribe' }, { merge: true });
  return new NextResponse('You have unsubscribed from organizer upgrade emails.');
}
