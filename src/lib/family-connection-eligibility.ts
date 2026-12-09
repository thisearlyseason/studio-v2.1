type Profile = { role?: unknown; dateOfBirth?: unknown; isDemo?: unknown };

function ageGroup(date: unknown): 'minor' | 'adult' | 'invalid' {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'invalid';
  const birthday = new Date(date + 'T00:00:00Z');
  if (!Number.isFinite(+birthday) || birthday.toISOString().slice(0, 10) !== date || +birthday > Date.now()) return 'invalid';
  birthday.setUTCFullYear(birthday.getUTCFullYear() + 18);
  return Date.now() < +birthday ? 'minor' : 'adult';
}

export function canConnectYouth(profile?: Profile | null, playerBirthdate?: unknown) {
  if (profile?.role !== 'youth_player' || profile.isDemo) return false;
  // Legacy youth activations can have the birthdate on the player record alone.
  const date = profile.dateOfBirth || playerBirthdate;
  return !date || ageGroup(date) === 'minor';
}

export function canConnectParent(profile?: Profile | null) {
  if (!profile || profile.isDemo) return false;
  const adultRoles = ['parent', 'guardian', 'adult_player', 'coach', 'admin', 'superadmin', 'league_creator'];
  return adultRoles.includes(String(profile.role)) && (!profile.dateOfBirth || ageGroup(profile.dateOfBirth) === 'adult');
}
