// Assistant decision log: every change the assistant proposed and what happened to it.
// Append-only, like stage history: rows are added, never edited or deleted.
// Stage history shows moves that happened; this log also shows the ones that did not.
import { getData, nextId, save } from '../store.js';

export const EVENTS = {
  PROPOSED: 'proposed', // card shown, nothing changed yet
  CONFIRMED: 'confirmed', // user clicked Confirm, moves applied
  CANCELLED: 'cancelled', // user clicked Cancel
  REFUSED: 'refused', // user not allowed (viewer, or not the person who asked)
  BLOCKED: 'blocked', // a candidate's stage changed after the proposal
  EXPIRED: 'expired', // Confirm clicked after 10 minutes
};

/** items: [{ name, fromStage?, toStage }] */
export function logDecision(user, event, { proposalId = null, items = [], detail = null } = {}) {
  const data = getData();
  data.assistantLog ??= []; // data.json files created before this feature have no log yet
  data.assistantLog.push({
    id: nextId(data.assistantLog),
    at: new Date().toISOString(),
    userId: user.id,
    event,
    proposalId,
    items: items.map(({ name, fromStage = null, toStage }) => ({ name, fromStage, toStage })),
    detail,
  });
  save({ dataChanged: false });
}

/** Newest first, with the user's name. */
export function listDecisions() {
  const { assistantLog = [], users } = getData();
  return [...assistantLog]
    .reverse()
    .map((row) => ({ ...row, userName: users.find((u) => u.id === row.userId)?.name ?? 'Unknown' }));
}
