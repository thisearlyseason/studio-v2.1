// A signup intent is staff-directory information only. It is never a membership.
export function pendingAthleteCode(path: string | null) {
  const match = path?.match(/^\/(?:teams\/join|register\/squad\/([\w-]+))[?#]code=([A-Z0-9_-]{4,32})$/);
  return match ? { code: match[2], teamId: match[1] } : null;
}
export function pendingAthleteLabel(verified: boolean) {
  return verified ? 'Email verified · team join pending' : 'Email unverified';
}

export function pendingCoachInviteMatches(invite: Record<string, unknown> | undefined, teamId: string, seasonId: string, email: string) {
  return !!invite && invite.teamId===teamId && invite.seasonId===seasonId && invite.role==='coach' && invite.state==='outstanding'
    && typeof invite.expiresAt==='number' && invite.expiresAt>Date.now()
    && (invite.mode==='shared' && invite.reusable===true || !!email && invite.email===email.toLowerCase());
}

export function pendingParentInviteMatches(invite: Record<string, unknown> | undefined, teamId: string, seasonId: string, email: string) {
  return !!invite && invite.teamId === teamId && (invite.seasonId || 'original') === seasonId
    && (invite.role === 'parent' || invite.role === 'either') && !invite.playerMember
    && ['outstanding','pending approval'].includes(String(invite.state))
    && typeof invite.expiresAt === 'number' && invite.expiresAt > Date.now()
    && !!email && invite.email === email.toLowerCase();
}
