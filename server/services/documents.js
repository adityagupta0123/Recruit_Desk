// Uploaded documents (policies, JDs): text is split into sections and searched by keyword.
import path from 'node:path';
import { PDFParse } from 'pdf-parse';
import { AppError } from '../errors.js';
import { assertCan } from '../permissions.js';
import { getData, nextId, save } from '../store.js';

export const ALLOWED_EXTENSIONS = ['.txt', '.md', '.pdf'];

const STOP_WORDS = new Set(
  'the a an and or of to in on for is are was what does do say says about with by at from this that which who how our their policy'.split(' '),
);

export function listDocuments() {
  const { documents, users } = getData();
  return documents.map(({ chunks, ...doc }) => ({
    ...doc,
    sections: chunks.length,
    uploadedByName: users.find((u) => u.id === doc.uploadedBy)?.name,
  }));
}

/** Saves an uploaded file. A file with the same name replaces the old one. */
export async function addDocument(user, file) {
  assertCan(user, 'upload');
  const extension = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(extension)) {
    throw new AppError(400, `Only ${ALLOWED_EXTENSIONS.join(', ')} files are supported.`);
  }

  const text = await extractText(file.buffer, extension);
  const chunks = splitIntoSections(text);
  if (!chunks.length) throw new AppError(400, 'The document has no readable text.');

  const data = getData();
  data.documents = data.documents.filter((d) => d.name !== file.originalname);
  const doc = { id: nextId(data.documents), name: file.originalname, uploadedBy: user.id, at: new Date().toISOString(), chunks };
  data.documents.push(doc);
  save();
  return { id: doc.id, name: doc.name, sections: chunks.length };
}

async function extractText(buffer, extension) {
  if (extension !== '.pdf') return buffer.toString('utf8');
  const parser = new PDFParse({ data: buffer });
  try {
    return (await parser.getText()).text;
  } finally {
    await parser.destroy();
  }
}

/**
 * Splits text into paragraphs. A short line without a full stop is treated as a
 * heading and becomes the section name of the paragraphs under it.
 */
export function splitIntoSections(text) {
  const chunks = [];
  let heading = null;
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  for (const paragraph of paragraphs) {
    const lines = paragraph.split('\n');
    if (isHeading(lines[0])) {
      heading = lines[0].replace(/^#+\s*/, '').trim();
      lines.shift();
    }
    const body = lines.join(' ').replace(/\s+/g, ' ').trim();
    if (body) chunks.push({ section: heading ?? `Paragraph ${chunks.length + 1}`, text: body });
  }
  return chunks;
}

function isHeading(line) {
  const trimmed = line.trim();
  return trimmed.startsWith('#') || (trimmed.length < 70 && !/[.:,;]$/.test(trimmed) && /^[A-Z0-9]/.test(trimmed));
}

/** Scores each section by how many query words it contains; returns the best ones. */
export function searchDocuments(query, limit = 3) {
  const words = tokenize(query);
  if (!words.length) return [];
  const results = [];
  for (const doc of getData().documents) {
    for (const chunk of doc.chunks) {
      const haystack = `${chunk.section} ${chunk.text}`.toLowerCase();
      const score = words.filter((word) => haystack.includes(word)).length;
      if (score > 0) results.push({ document: doc.name, section: chunk.section, text: chunk.text, score });
    }
  }
  // Keep only sections nearly as relevant as the best one, so weak matches don't show as sources.
  const best = Math.max(0, ...results.map((r) => r.score));
  return results
    .filter((r) => r.score >= best * 0.6)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

function tokenize(text) {
  return String(text)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word))
    .map((word) => (word.length > 5 ? word.replace(/(ing|ed|es|s)$/, '') : word)); // light stemming
}
