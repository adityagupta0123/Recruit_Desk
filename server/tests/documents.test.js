import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { runTool } from '../assistant/tools.js';
import { addDocument, searchDocuments, splitIntoSections } from '../services/documents.js';
import { freshStore, recruiter, viewer } from './helpers.js';

const POLICY = `# Acme Hiring Policy

Notice Period
Candidates with a notice period above 60 days need manager approval.

Background Checks
All offers are subject to a background check.`;

const file = (text, name = 'Acme_Policy.md') => ({ originalname: name, buffer: Buffer.from(text) });

beforeEach(() => freshStore());

test('Headings become section names', () => {
  const sections = splitIntoSections(POLICY);
  assert.deepEqual(sections.map((s) => s.section), ['Notice Period', 'Background Checks']);
});

test('Search finds the matching section with its document name', async () => {
  await addDocument(recruiter(), file(POLICY));
  const [best] = searchDocuments('What is the notice period rule?');
  assert.equal(best.document, 'Acme_Policy.md');
  assert.equal(best.section, 'Notice Period');
});

test('Viewer cannot upload; wrong file type rejected', async () => {
  await assert.rejects(addDocument(viewer(), file(POLICY)), { status: 403 });
  await assert.rejects(addDocument(recruiter(), file('x', 'policy.docx')), { status: 400 });
});

test('Assistant document search returns the exact quote for each source', async () => {
  await addDocument(recruiter(), file(POLICY));
  const output = runTool('search_documents', { query: 'notice period' }, recruiter());
  assert.deepEqual(output.sources[0], {
    label: 'Acme_Policy.md · Notice Period',
    quote: 'Candidates with a notice period above 60 days need manager approval.',
  });
});
