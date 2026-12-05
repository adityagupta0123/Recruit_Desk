// Jobs, candidates and stage history. moveCandidate() is the ONLY way a stage changes.
import { STAGES, findStage } from '../constants.js';
import { AppError } from '../errors.js';
import { assertCan } from '../permissions.js';
import { getData, nextId, save } from '../store.js';

const CLOSED_STAGES = ['Joined', 'Rejected'];

export function listJobs() {
  const { jobs, candidates } = getData();
  return jobs.map((job) => {
    const ofJob = candidates.filter((c) => c.jobId === job.id);
    return { ...job, total: ofJob.length, byStage: countStages(ofJob) };
  });
}

export function listCandidates(jobId) {
  return getData().candidates.filter((c) => c.jobId === jobId);
}

export function getCandidate(id) {
  const candidate = getData().candidates.find((c) => c.id === id);
  if (!candidate) throw new AppError(404, 'Candidate not found.');
  return candidate;
}

/** History of one candidate, oldest first, with the mover's name. */
export function getHistory(candidateId) {
  const { history, users } = getData();
  return history
    .filter((h) => h.candidateId === candidateId)
    .map((h) => ({ ...h, byName: users.find((u) => u.id === h.byUserId)?.name ?? 'CSV import' }));
}

/**
 * Moves a candidate to another stage and records it in history.
 * Permission check, validation and the history row all happen here, so neither
 * the UI nor the assistant can change a stage without leaving a record.
 */
export function moveCandidate(user, candidateId, toStageName, via = 'ui') {
  assertCan(user, 'move');
  const candidate = getCandidate(candidateId);
  const toStage = findStage(toStageName);
  if (!toStage) throw new AppError(400, `Unknown stage "${toStageName}". Stages: ${STAGES.join(', ')}.`);
  if (candidate.stage === toStage) throw new AppError(400, `${candidate.name} is already in ${toStage}.`);

  const { history } = getData();
  history.push({
    id: nextId(history),
    candidateId: candidate.id,
    fromStage: candidate.stage,
    toStage,
    byUserId: user.id,
    at: new Date().toISOString(),
    via,
  });
  candidate.stage = toStage;
  save();
  return candidate;
}

// ---------- Read helpers used by the assistant ----------

/** Candidates with their job title and client attached. */
export function candidatesWithJob() {
  const { candidates, jobs } = getData();
  return candidates.map((c) => {
    const job = jobs.find((j) => j.id === c.jobId);
    return { ...c, jobTitle: job.title, client: job.client };
  });
}

/** Filters candidates. Text filters match part of the value, ignoring case. */
export function findCandidates({ name, jobTitle, client, stage, maxNoticeDays, activeOnly } = {}) {
  return candidatesWithJob().filter(
    (c) =>
      matches(c.name, name) &&
      matches(c.jobTitle, jobTitle) &&
      matches(c.client, client) &&
      (!stage || c.stage.toLowerCase() === stage.toLowerCase()) &&
      (maxNoticeDays == null || (c.noticeDays != null && c.noticeDays <= maxNoticeDays)) &&
      (!activeOnly || !CLOSED_STAGES.includes(c.stage)),
  );
}

/** Finds candidates by name; an exact full-name match wins over partial matches. */
export function findByName(name) {
  const all = candidatesWithJob();
  const exact = all.filter((c) => c.name.toLowerCase() === String(name).trim().toLowerCase());
  return exact.length ? exact : all.filter((c) => matches(c.name, name));
}

export function countStages(candidates) {
  return Object.fromEntries(STAGES.map((s) => [s, candidates.filter((c) => c.stage === s).length]));
}

function matches(value, query) {
  return !query || value.toLowerCase().includes(String(query).trim().toLowerCase());
}
