import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { cleanEmail, cleanPhone, cleanStage, importCsv, parseCtc, parseNotice } from '../import.js';
import { CSV_FILE } from '../seed.js';
import { TODAY } from './helpers.js';

test('CTC: every format becomes LPA', () => {
  assert.equal(parseCtc('8 LPA').value, 8);
  assert.equal(parseCtc('9.5L').value, 9.5);
  assert.equal(parseCtc('10.2').value, 10.2);
  assert.equal(parseCtc('700000').value, 7);
  assert.equal(parseCtc('').value, null);
});

test('Notice: every format becomes days', () => {
  assert.equal(parseNotice('30 days', TODAY).value, 30);
  assert.equal(parseNotice('1 month', TODAY).value, 30);
  assert.equal(parseNotice('2 months', TODAY).value, 60);
  assert.equal(parseNotice('60', TODAY).value, 60);
  assert.equal(parseNotice('immediate', TODAY).value, 0);
  const serving = parseNotice('serving notice (ends 15 Jan)', TODAY);
  assert.equal(serving.value, 43); // 3 Dec 2026 -> 15 Jan 2027
  assert.equal(serving.noticeNote, 'serving notice (ends 15 Jan)');
});

test('Email: lowercased; invalid removed and flagged', () => {
  assert.equal(cleanEmail('AMIT.V@outlook.com').value, 'amit.v@outlook.com');
  assert.deepEqual([cleanEmail('isha@').value, cleanEmail('isha@').review], [null, true]);
});

test('Phone: 10 digits, country code dropped, missing allowed', () => {
  assert.equal(cleanPhone('+91-9876543210').value, '9876543210');
  assert.equal(cleanPhone('98-111-22-333').value, '9811122333');
  assert.equal(cleanPhone('').value, null);
});

test('Stage: spellings mapped; "on hold" becomes a flag', () => {
  assert.equal(cleanStage('interview done').value, 'Interview');
  assert.equal(cleanStage('Selected').value, 'Offered');
  assert.equal(cleanStage('JOINED').value, 'Joined');
  const hold = cleanStage('on hold');
  assert.deepEqual([hold.value, hold.onHold, hold.review], ['Applied', true, true]);
});

test('Full import: duplicate Riya merged, "python dev" joins the Python Developer job', () => {
  const { jobs, candidates } = importCsv(fs.readFileSync(CSV_FILE, 'utf8'), TODAY);
  assert.equal(jobs.length, 3);
  assert.equal(candidates.length, 6);

  const riya = candidates.filter((c) => c.email === 'riya.mehta@gmail.com');
  assert.equal(riya.length, 1);
  assert.equal(riya[0].stage, 'Interview');
  assert.equal(riya[0].phone, '9810011223');

  const amit = candidates.find((c) => c.name === 'Amit Verma');
  const python = jobs.find((j) => j.title === 'Python Developer');
  assert.equal(amit.jobId, python.id);
});
