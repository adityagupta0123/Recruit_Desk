// Changes the assistant has PROPOSED but the user has not confirmed yet.
// Nothing here changes data until confirmAction(); it then goes through moveCandidate().
// Every outcome is written to the assistant decision log (log.js).
import { randomUUID } from 'node:crypto';
import { AppError } from '../errors.js';
import { assertCan } from '../permissions.js';
import { getCandidate, moveCandidate } from '../services/candidates.js';
import { EVENTS, logDecision } from './log.js';

const EXPIRY_MS = 10 * 60 * 1000;
const pending = new Map(); // id -> { id, userId, items, expiresAt }

/** items: [{ candidateId, name, jobLabel, fromStage, toStage }] */
export function createProposal(user, items) {
  assertCan(user, 'move');
  const proposal = { id: randomUUID(), userId: user.id, items, expiresAt: Date.now() + EXPIRY_MS };
  pending.set(proposal.id, proposal);
  logDecision(user, EVENTS.PROPOSED, { proposalId: proposal.id, items });
  return proposal;
}

/**
 * Applies a proposal. All checks run BEFORE any change, so either every move
 * on the card happens or none does.
 */
export function confirmAction(user, id) {
  const proposal = takeOwnProposal(user, id);
  assertCan(user, 'move');
  const logEntry = { proposalId: id, items: proposal.items };

  const changed = proposal.items.filter((item) => getCandidate(item.candidateId).stage !== item.fromStage);
  if (changed.length) {
    pending.delete(id);
    const names = changed.map((item) => item.name).join(', ');
    logDecision(user, EVENTS.BLOCKED, { ...logEntry, detail: `Stage of ${names} changed since the proposal` });
    throw new AppError(409, `Not applied: the stage of ${names} changed since this was proposed. Please ask again.`);
  }

  pending.delete(id);
  const moved = proposal.items.map((item) => moveCandidate(user, item.candidateId, item.toStage, 'assistant'));
  logDecision(user, EVENTS.CONFIRMED, logEntry);
  return moved;
}

export function cancelAction(user, id) {
  const proposal = takeOwnProposal(user, id);
  pending.delete(id);
  logDecision(user, EVENTS.CANCELLED, { proposalId: id, items: proposal.items });
}

function takeOwnProposal(user, id) {
  const proposal = pending.get(id);
  if (!proposal) throw new AppError(404, 'This proposal no longer exists. Please ask again.');
  if (proposal.userId !== user.id) {
    logDecision(user, EVENTS.REFUSED, { proposalId: id, items: proposal.items, detail: 'Not the person who asked' });
    throw new AppError(403, 'Only the person who asked can confirm this change.');
  }
  if (Date.now() > proposal.expiresAt) {
    pending.delete(id);
    logDecision(user, EVENTS.EXPIRED, { proposalId: id, items: proposal.items });
    throw new AppError(410, 'This proposal expired. Please ask again.');
  }
  return proposal;
}
