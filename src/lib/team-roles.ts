export const teamRoles = {
  scorekeeper: 'Scorekeeper', equipment: 'Equipment Manager', payments: 'Payment Manager',
  fundraising: 'Fundraising Manager', volunteers: 'Volunteer Manager',
} as const;
export type TeamRole = keyof typeof teamRoles;
export const validTeamRole = (value:unknown):value is TeamRole => typeof value==='string' && Object.hasOwn(teamRoles,value);
export function parentRow(row:Record<string,unknown> | undefined) {
  return !!row && row.status!=='removed' && !row.isDeleted && (row.enrollmentRole==='parent' || /^(parent|guardian)$/i.test(String(row.position||'')));
}

/** A missing birth date is common for adult accounts. An explicitly recorded minor is never eligible. */
export function eligibleAdult(profile:Record<string,unknown>|undefined,member:Record<string,unknown>,today=new Date()) {
  if (!profile || !['parent','guardian','adult_player','coach','admin','league_creator'].includes(String(profile.role)) ||
      profile.isMinor===true || member.isMinor===true) return false;
  for(const value of [profile.dateOfBirth,profile.birthDate,profile.dob,member.dateOfBirth,member.birthDate,member.dob]) {
    if(value==null || value==='')continue;
    const date=typeof value==='string'?new Date(value):value instanceof Date?value:
      typeof (value as {toDate?:unknown}).toDate==='function'?(value as {toDate:()=>Date}).toDate():null;
    if(!date || !Number.isFinite(date.getTime()))return false;
    const cutoff=new Date(Date.UTC(today.getUTCFullYear()-18,today.getUTCMonth(),today.getUTCDate()));
    if(date.getTime()>cutoff.getTime())return false;
  }
  return true;
}
