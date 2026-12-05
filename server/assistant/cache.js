// Remembers answers to repeated questions so we don't call the LLM again.
// The key includes the data version: any change to the data makes old answers unreachable.
import { getDataVersion } from '../store.js';

const MAX_ENTRIES = 100;
const answers = new Map();

export function cacheKey(question, role) {
  const normalized = question.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  return `${role}|${getDataVersion()}|${normalized}`;
}

export function getCached(key) {
  return answers.get(key);
}

export function setCached(key, answer) {
  answers.set(key, answer);
  if (answers.size > MAX_ENTRIES) answers.delete(answers.keys().next().value); // drop the oldest
}
