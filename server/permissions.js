// Who may do what. Every change in the app (UI or assistant) checks here.
import { ROLES } from './constants.js';
import { AppError } from './errors.js';

const ALLOWED_ACTIONS = {
  [ROLES.RECRUITER]: ['move', 'upload'],
  [ROLES.VIEWER]: [],
};

const ACTION_LABELS = {
  move: 'move candidates',
  upload: 'upload documents',
};

export function can(user, action) {
  return Boolean(user && ALLOWED_ACTIONS[user.role]?.includes(action));
}

/** Throws 403 with a clear message when the user may not do `action`. */
export function assertCan(user, action) {
  if (!can(user, action)) {
    throw new AppError(403, `${user?.name ?? 'You'} has view-only access and cannot ${ACTION_LABELS[action]}.`);
  }
}
