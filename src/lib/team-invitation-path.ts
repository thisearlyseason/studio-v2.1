// Only carry team invitations through verification. Other signup destinations
// continue to use the existing per-tab signup flow.
export function teamInvitationPath(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 512) return null;
  if (/^\/invitation\/[a-f0-9]{48}$/.test(value)) return value;
  if (/^\/teams\/join#code=[A-Z0-9_-]{4,32}$/.test(value)) return value;
  const match =
    /^(\/teams\/join|\/register\/squad\/[A-Za-z0-9_-]{1,200})\?code=([A-Za-z0-9_-]{4,32})$/.exec(
      value,
    );
  return match ? `${match[1]}?code=${match[2].toUpperCase()}` : null;
}
