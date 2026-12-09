export function teamShareLink(origin: string, teamId: string, code: string) {
  if (!teamId || !code.trim()) return "";
  return `${origin}/join-team/${encodeURIComponent(teamId)}#code=${encodeURIComponent(code.trim())}`;
}
