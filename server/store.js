// The only file that reads or writes data.json.
// Data is kept in memory; every change is written to disk straight away.
import fs from 'node:fs';

let filePath = null;
let data = null;
let version = 0; // goes up on every save; the assistant cache uses it to spot stale answers

/** Loads data from `file`, or starts from `seed` (and writes it) when given. */
export function initStore(file, seed) {
  filePath = file;
  if (seed) {
    data = seed;
    save();
  } else {
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
}

export function getData() {
  if (!data) throw new Error('Store not initialised: call initStore() first.');
  return data;
}

/**
 * Writes to a temp file, then renames it, so data.json is never half-written.
 * `dataChanged: false` is for writes that can't change any answer (the assistant log),
 * so cached answers stay valid.
 */
export function save({ dataChanged = true } = {}) {
  const tempFile = `${filePath}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2));
  fs.renameSync(tempFile, filePath);
  if (dataChanged) version += 1;
}

export function getDataVersion() {
  return version;
}

/** Next numeric id for a list of records. */
export function nextId(list) {
  return list.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}
