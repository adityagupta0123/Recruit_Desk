// `npm run reset`: rebuilds data.json from the CSV (removes all moves and uploads).
import { DATA_FILE } from './paths.js';
import { buildSeedData } from './seed.js';
import { getData, initStore } from './store.js';

initStore(DATA_FILE, buildSeedData());
const { candidates, jobs } = getData();
console.log(`Data reset: ${jobs.length} jobs, ${candidates.length} candidates.`);
for (const candidate of candidates) {
  for (const note of candidate.importNotes) console.log(`  ${candidate.name}: ${note}`);
}
