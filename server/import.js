// Turns the messy CSV export into clean jobs and candidates.
// Every function here is pure (no file or store access), so it is easy to test.
// Each cleaner returns { value, note?, review? }: `note` explains a change, `review` flags bad data.
import { STAGES, findStage } from './constants.js';

const JOB_ALIASES = { 'python dev': 'Python Developer' };

const STAGE_ALIASES = {
  'interview done': 'Interview',
  selected: 'Offered',
};

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY_MS = 24 * 60 * 60 * 1000;

// ---------- CSV ----------

/** Minimal CSV parser: header row + rows, supports "quoted, values". */
export function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  const headers = splitCsvLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = splitCsvLine(line);
    return Object.fromEntries(headers.map((h, i) => [h, (cells[i] ?? '').trim()]));
  });
}

function splitCsvLine(line) {
  const cells = [];
  let cell = '';
  let inQuotes = false;
  for (const char of line) {
    if (char === '"') inQuotes = !inQuotes;
    else if (char === ',' && !inQuotes) {
      cells.push(cell);
      cell = '';
    } else cell += char;
  }
  cells.push(cell);
  return cells;
}

// ---------- Field cleaners ----------

export function cleanName(raw) {
  const value = raw
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
  return { value, note: value !== raw.trim() ? `Name "${raw}" re-cased to "${value}"` : null };
}

export function cleanEmail(raw) {
  const value = raw.trim().toLowerCase();
  if (!value) return { value: null, note: 'Email missing', review: true };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return { value: null, note: `Invalid email "${raw}" removed`, review: true };
  }
  return { value, note: value !== raw.trim() ? `Email lowercased` : null };
}

/** Keeps a 10-digit Indian mobile number. Drops a leading 91 country code. */
export function cleanPhone(raw) {
  let digits = raw.replace(/\D/g, '');
  if (!digits) return { value: null, note: 'Phone missing' };
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length !== 10) return { value: null, note: `Invalid phone "${raw}" removed`, review: true };
  return { value: digits, note: digits !== raw.trim() ? `Phone "${raw}" normalised` : null };
}

export function cleanJobTitle(raw) {
  const alias = JOB_ALIASES[raw.trim().toLowerCase()];
  if (alias) return { value: alias, note: `Job "${raw}" treated as "${alias}"` };
  return { value: raw.trim() };
}

/** Maps sheet stages to the official list. "on hold" is a flag, not a stage. */
export function cleanStage(raw) {
  const key = raw.trim().toLowerCase();
  if (key === 'on hold') {
    return {
      value: 'Applied',
      onHold: true,
      note: '"on hold" is not a stage: set On hold flag, stage Applied (real stage unknown)',
      review: true,
    };
  }
  const alias = STAGE_ALIASES[key];
  if (alias) return { value: alias, note: `Stage "${raw}" mapped to "${alias}"` };
  const stage = findStage(key);
  if (stage) return { value: stage };
  return { value: 'Applied', note: `Unknown stage "${raw}": set to Applied`, review: true };
}

/**
 * Converts any CTC format to LPA (lakhs per annum).
 * "8 LPA" / "9.5L" -> as is; bare number < 1000 -> already LPA; bare number >= 1000 -> rupees.
 */
export function parseCtc(raw) {
  const text = raw.trim();
  if (!text) return { value: null, note: 'CTC missing' };
  const match = text.match(/^(\d+(?:\.\d+)?)\s*(lpa|l)?$/i);
  if (!match) return { value: null, note: `Unreadable CTC "${raw}" removed`, review: true };
  const amount = Number(match[1]);
  if (match[2] || amount < 1000) return { value: amount };
  const lpa = Math.round((amount / 100000) * 100) / 100;
  return { value: lpa, note: `CTC ${raw} rupees converted to ${lpa} LPA` };
}

/** Converts notice to days. A bare number means days; a month counts as 30 days. */
export function parseNotice(raw, today) {
  const text = raw.trim().toLowerCase();
  if (!text) return { value: null, note: 'Notice missing' };
  if (text === 'immediate') return { value: 0 };

  const days = text.match(/^(\d+)\s*(days?)?$/);
  if (days) return { value: Number(days[1]) };

  const months = text.match(/^(\d+)\s*months?$/);
  if (months) return { value: Number(months[1]) * 30, note: `Notice "${raw}" counted as ${Number(months[1]) * 30} days` };

  const endDate = text.match(/ends\s+(\d{1,2})\s+([a-z]{3})/);
  if (endDate) {
    const remaining = daysUntil(Number(endDate[1]), MONTHS.indexOf(endDate[2]), today);
    return { value: remaining, noticeNote: raw.trim(), note: `Notice "${raw}" counted as ${remaining} days from import date` };
  }
  return { value: null, note: `Unreadable notice "${raw}"`, review: true };
}

/** Days from `today` until the next date with this day and month. */
function daysUntil(day, monthIndex, today) {
  const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  let target = Date.UTC(today.getUTCFullYear(), monthIndex, day);
  if (target < start) target = Date.UTC(today.getUTCFullYear() + 1, monthIndex, day);
  return Math.round((target - start) / DAY_MS);
}

// ---------- Rows ----------

/** Cleans one CSV row into a candidate draft (job is kept as title + client). */
export function cleanRow(row, today) {
  const fields = {
    name: cleanName(row.name),
    email: cleanEmail(row.email),
    phone: cleanPhone(row.phone),
    jobTitle: cleanJobTitle(row.job),
    stage: cleanStage(row.stage),
    currentCtcLpa: parseCtc(row.current_ctc),
    expectedCtcLpa: parseCtc(row.expected_ctc),
    noticeDays: parseNotice(row.notice, today),
  };
  const draft = Object.fromEntries(Object.entries(fields).map(([key, result]) => [key, result.value]));
  const results = Object.values(fields);
  return {
    ...draft,
    client: row.client.trim(),
    onHold: Boolean(fields.stage.onHold),
    noticeNote: fields.noticeDays.noticeNote ?? null,
    needsReview: results.some((r) => r.review),
    importNotes: results.map((r) => r.note).filter(Boolean),
  };
}

/**
 * Same email + same job = same person. Keeps the row furthest along the pipeline
 * and fills its empty fields from the duplicate.
 */
export function mergeDuplicates(drafts) {
  const byKey = new Map();
  for (const draft of drafts) {
    const key = draft.email ? `${draft.email}|${draft.jobTitle}|${draft.client}`.toLowerCase() : Symbol();
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, draft);
      continue;
    }
    const [keep, drop] =
      STAGES.indexOf(draft.stage) > STAGES.indexOf(existing.stage) ? [draft, existing] : [existing, draft];
    const merged = { ...keep };
    for (const field of Object.keys(merged)) {
      if (merged[field] === null && drop[field] !== null) merged[field] = drop[field];
    }
    merged.importNotes = [
      ...keep.importNotes,
      `Merged duplicate row (same email and job): kept stage "${keep.stage}" over "${drop.stage}"`,
    ];
    byKey.set(key, merged);
  }
  return [...byKey.values()];
}

/** Full import: CSV text -> { jobs, candidates } with ids. */
export function importCsv(csvText, today = new Date()) {
  const drafts = mergeDuplicates(parseCsv(csvText).map((row) => cleanRow(row, today)));

  const jobs = [];
  const candidates = drafts.map((draft, index) => {
    let job = jobs.find((j) => j.title === draft.jobTitle && j.client === draft.client);
    if (!job) {
      job = { id: jobs.length + 1, title: draft.jobTitle, client: draft.client };
      jobs.push(job);
    }
    const { jobTitle, client, ...candidate } = draft;
    return { id: index + 1, jobId: job.id, ...candidate };
  });

  return { jobs, candidates };
}
