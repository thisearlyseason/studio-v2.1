export function invitationState(
  data: { state?: string; expiresAt?: number },
  now = Date.now(),
) {
  if (data.state === "joined" || data.state === "revoked") return data.state;
  return !data.expiresAt || data.expiresAt <= now
    ? "expired"
    : data.state === "pending approval"
      ? "pending approval"
      : "outstanding";
}
