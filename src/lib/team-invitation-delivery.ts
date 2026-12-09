import { createHash } from "node:crypto";
import { adminDb } from "@/lib/firebase-admin";

// The signed Resend webhook already records the timestamps for each message.
export function deliveryEventRef(id: string) {
  return adminDb
    .collection("newsletter_email_events")
    .doc(createHash("sha256").update(id).digest("hex"));
}
export function deliveryStatus(
  event: FirebaseFirestore.DocumentData | undefined,
  fallback: string,
) {
  if (event?.complainedAt || event?.suppressedAt) return "suppressed";
  if (event?.bouncedAt || event?.failedAt) return "delivery failed";
  if (event?.deliveredAt) return "delivered";
  if (event?.deliveryDelayedAt) return "delayed";
  return fallback;
}
