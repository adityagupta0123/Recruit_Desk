// Builds the starting data.json content from the CSV export.
import fs from 'node:fs';
import { SEED_USERS } from './constants.js';
import { importCsv } from './import.js';

export const CSV_FILE = new URL('../data/candidates.csv', import.meta.url);

export function buildSeedData(today = new Date()) {
  const { jobs, candidates } = importCsv(fs.readFileSync(CSV_FILE, 'utf8'), today);

  // The first history row of every candidate records where the import put them.
  const history = candidates.map((candidate, index) => ({
    id: index + 1,
    candidateId: candidate.id,
    fromStage: null,
    toStage: candidate.stage,
    byUserId: null,
    at: today.toISOString(),
    via: 'import',
  }));

  return { users: SEED_USERS, jobs, candidates, history, documents: [], assistantLog: [] };
}
