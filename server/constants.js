// Single source of truth for values used across the server.

/** Hiring stages in pipeline order. "Rejected" can be reached from any stage. */
export const STAGES = ['Applied', 'Screened', 'Interview', 'Offered', 'Joined', 'Rejected'];

export const ROLES = { RECRUITER: 'recruiter', VIEWER: 'viewer' };

export const SEED_USERS = [
  { id: 1, name: 'Priya', role: ROLES.RECRUITER },
  { id: 2, name: 'Arjun', role: ROLES.RECRUITER },
  { id: 3, name: 'Meera', role: ROLES.VIEWER },
];

/** Finds the official stage name, ignoring case ("interview" -> "Interview"). */
export function findStage(name) {
  const wanted = String(name ?? '').trim().toLowerCase();
  return STAGES.find((stage) => stage.toLowerCase() === wanted) ?? null;
}
