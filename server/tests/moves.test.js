import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { cancelAction, confirmAction, createProposal } from '../assistant/actions.js';
import { cacheKey } from '../assistant/cache.js';
import { listDecisions } from '../assistant/log.js';
import { runTool } from '../assistant/tools.js';
import { getHistory, moveCandidate } from '../services/candidates.js';
import { candidateNamed, freshStore, recruiter, viewer } from './helpers.js';

beforeEach(() => freshStore());

test('Recruiter move updates the stage and appends one history row', () => {
  const riya = candidateNamed('Riya Mehta');
  moveCandidate(recruiter(), riya.id, 'Offered');

  const history = getHistory(riya.id);
  assert.equal(riya.stage, 'Offered');
  assert.equal(history.length, 2); // import row + this move
  assert.deepEqual(
    [history[1].fromStage, history[1].toStage, history[1].byName, history[1].via],
    ['Interview', 'Offered', 'Priya', 'ui'],
  );
});

test('Viewer cannot move: 403 and nothing changes', () => {
  const riya = candidateNamed('Riya Mehta');
  assert.throws(() => moveCandidate(viewer(), riya.id, 'Offered'), { status: 403 });
  assert.equal(riya.stage, 'Interview');
  assert.equal(getHistory(riya.id).length, 1);
});

test('Unknown stage and same stage are rejected', () => {
  const riya = candidateNamed('Riya Mehta');
  assert.throws(() => moveCandidate(recruiter(), riya.id, 'On hold'), { status: 400 });
  assert.throws(() => moveCandidate(recruiter(), riya.id, 'Interview'), { status: 400 });
});

test('Assistant: viewer gets a refusal, no proposal', () => {
  const output = runTool('propose_stage_move', { moves: [{ candidateName: 'Riya', toStage: 'Offered' }] }, viewer());
  assert.equal(output.result.error, 'not_allowed');
  assert.equal(output.proposal, undefined);
});

test('Assistant: proposal changes nothing until confirmed', () => {
  const riya = candidateNamed('Riya Mehta');
  const output = runTool('propose_stage_move', { moves: [{ candidateName: 'Riya', toStage: 'Offered' }] }, recruiter());
  assert.equal(riya.stage, 'Interview');

  confirmAction(recruiter(), output.proposal.id);
  assert.equal(riya.stage, 'Offered');
  assert.equal(getHistory(riya.id).at(-1).via, 'assistant');
});

test('Confirm is refused if the stage changed after the proposal', () => {
  const riya = candidateNamed('Riya Mehta');
  const proposal = createProposal(recruiter(), [
    { candidateId: riya.id, name: riya.name, fromStage: 'Interview', toStage: 'Offered' },
  ]);
  moveCandidate(recruiter(), riya.id, 'Rejected'); // someone else moves her meanwhile

  assert.throws(() => confirmAction(recruiter(), proposal.id), { status: 409 });
  assert.equal(riya.stage, 'Rejected');
});

test('Only the person who asked can confirm or cancel', () => {
  const riya = candidateNamed('Riya Mehta');
  const proposal = createProposal(recruiter(), [
    { candidateId: riya.id, name: riya.name, fromStage: 'Interview', toStage: 'Offered' },
  ]);
  assert.throws(() => confirmAction(viewer(), proposal.id), { status: 403 });
  cancelAction(recruiter(), proposal.id);
  assert.throws(() => confirmAction(recruiter(), proposal.id), { status: 404 });
});

test('Ambiguous names are not guessed', () => {
  const output = runTool('get_history', { candidateName: 'a' }, recruiter());
  assert.equal(output.result.error, 'ambiguous');
});

test('Cache: any change makes the old answer unreachable', () => {
  const before = cacheKey('How many in Interview?', 'recruiter');
  assert.equal(cacheKey('how many in interview', 'recruiter'), before); // same question, normalised
  assert.notEqual(cacheKey('How many in Interview?', 'viewer'), before); // roles never share
  moveCandidate(recruiter(), candidateNamed('Riya Mehta').id, 'Offered');
  assert.notEqual(cacheKey('How many in Interview?', 'recruiter'), before);
});

test('Assistant log records proposed, confirmed, refused and cancelled', () => {
  const run = (user, toStage) => runTool('propose_stage_move', { moves: [{ candidateName: 'Riya', toStage }] }, user);

  run(viewer(), 'Offered');
  const first = run(recruiter(), 'Offered');
  confirmAction(recruiter(), first.proposal.id);
  const second = run(recruiter(), 'Joined');
  cancelAction(recruiter(), second.proposal.id);

  const events = listDecisions().map((row) => `${row.userName}:${row.event}`);
  assert.deepEqual(events, ['Priya:cancelled', 'Priya:proposed', 'Priya:confirmed', 'Priya:proposed', 'Meera:refused']);
});

test('Writing the log does not invalidate cached answers', () => {
  const before = cacheKey('How many in Interview?', 'recruiter');
  runTool('propose_stage_move', { moves: [{ candidateName: 'Riya', toStage: 'Offered' }] }, viewer()); // logs only
  assert.equal(cacheKey('How many in Interview?', 'recruiter'), before);
});
