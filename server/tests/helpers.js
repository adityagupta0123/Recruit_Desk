// Gives each test a fresh copy of the seed data in a temp file.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildSeedData } from '../seed.js';
import { getData, initStore } from '../store.js';

export const TODAY = new Date('2026-12-03T00:00:00Z');

export function freshStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recruit-desk-'));
  initStore(path.join(dir, 'data.json'), buildSeedData(TODAY));
  return getData();
}

export const recruiter = () => getData().users.find((u) => u.role === 'recruiter');
export const viewer = () => getData().users.find((u) => u.role === 'viewer');
export const candidateNamed = (name) => getData().candidates.find((c) => c.name === name);
