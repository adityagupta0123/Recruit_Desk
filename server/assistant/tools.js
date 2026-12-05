// The tools the LLM may call. Each one runs AS THE LOGGED-IN USER.
// Read tools return data + a source label. The only "write" tool just creates a proposal.
import { STAGES, findStage } from '../constants.js';
import { can } from '../permissions.js';
import { countStages, findByName, findCandidates, getHistory } from '../services/candidates.js';
import { searchDocuments } from '../services/documents.js';
import { getData } from '../store.js';
import { createProposal } from './actions.js';
import { EVENTS, logDecision } from './log.js';

const LIVE_DATA = 'Live data: candidates';

export const TOOL_DEFINITIONS = [
  tool('count_by_stage', 'Count candidates in each hiring stage, for all jobs or one job.', {
    jobTitle: { type: 'string', description: 'Optional job title, e.g. "Python Developer"' },
  }),
  tool('find_candidates', 'List candidates matching filters. All filters are optional.', {
    name: { type: 'string' },
    jobTitle: { type: 'string' },
    client: { type: 'string' },
    stage: { type: 'string', enum: STAGES },
    maxNoticeDays: { type: 'number', description: 'Only candidates whose notice period is at most this many days' },
    activeOnly: { type: 'boolean', description: 'Exclude candidates who already Joined or were Rejected' },
  }),
  tool('get_history', 'Stage history of one candidate: who moved them, from which stage to which, and when.', {
    candidateName: { type: 'string' },
  }, ['candidateName']),
  tool('search_documents', 'Search uploaded documents (client policies, job descriptions).', {
    query: { type: 'string', description: 'Keywords, e.g. "Acme notice period"' },
  }, ['query']),
  tool(
    'propose_stage_move',
    'Propose moving one or more candidates to a new stage. This does NOT change anything: the user must click Confirm.',
    {
      moves: {
        type: 'array',
        items: {
          type: 'object',
          properties: { candidateName: { type: 'string' }, toStage: { type: 'string', enum: STAGES } },
          required: ['candidateName', 'toStage'],
        },
      },
    },
    ['moves'],
  ),
];

const HANDLERS = {
  count_by_stage({ jobTitle }) {
    const candidates = findCandidates({ jobTitle });
    return { result: { scope: jobTitle || 'all jobs', total: candidates.length, byStage: countStages(candidates) }, source: LIVE_DATA };
  },

  find_candidates(filters) {
    const found = findCandidates(filters).map(summarize);
    return { result: { count: found.length, candidates: found }, source: found.length ? LIVE_DATA : null };
  },

  get_history({ candidateName }) {
    const match = resolveOne(candidateName);
    if (match.error) return { result: match };
    const history = getHistory(match.candidate.id).map(({ fromStage, toStage, byName, at, via }) => ({ fromStage, toStage, by: byName, at, via }));
    return { result: { candidate: match.candidate.name, history }, source: 'Live data: stage history' };
  },

  search_documents({ query }) {
    if (!getData().documents.length) return { result: { message: 'No documents have been uploaded.' } };
    const matches = searchDocuments(query);
    if (!matches.length) return { result: { message: 'No section of the uploaded documents matches this.' } };
    return {
      result: { matches: matches.map(({ document, section, text }) => ({ document, section, text })) },
      // The quote lets the user see the exact text behind the answer (click the source chip).
      sources: matches.map((m) => ({ label: `${m.document} · ${m.section}`, quote: m.text })),
    };
  },

  propose_stage_move({ moves = [] }, user) {
    if (!can(user, 'move')) {
      const items = moves.map((m) => ({ name: m.candidateName, toStage: m.toStage }));
      logDecision(user, EVENTS.REFUSED, { items, detail: 'View-only access' });
      return { result: { error: 'not_allowed', message: `${user.name} has view-only access and cannot move candidates.` } };
    }
    const items = [];
    for (const move of moves) {
      const toStage = findStage(move.toStage);
      if (!toStage) return { result: { error: `Unknown stage "${move.toStage}". Stages: ${STAGES.join(', ')}` } };
      const match = resolveOne(move.candidateName);
      if (match.error) return { result: match };
      const c = match.candidate;
      if (c.stage === toStage) return { result: { error: `${c.name} is already in ${toStage}.` } };
      items.push({ candidateId: c.id, name: c.name, jobLabel: `${c.jobTitle} · ${c.client}`, fromStage: c.stage, toStage });
    }
    if (!items.length) return { result: { error: 'No moves were given.' } };
    const proposal = createProposal(user, items);
    return {
      result: { status: 'waiting_for_user_confirmation', changes: items.map((i) => `${i.name}: ${i.fromStage} -> ${i.toStage}`) },
      proposal,
    };
  },
};

/** Runs one tool call. Unknown tools and bad arguments come back as errors the LLM can read. */
export function runTool(name, args, user) {
  const handler = HANDLERS[name];
  if (!handler) return { result: { error: `Unknown tool "${name}".` } };
  return handler(args ?? {}, user);
}

// ---------- helpers ----------

/** Builds a tool definition. Optional fields also accept null (models often send null for "not given"). */
function tool(name, description, properties, required = []) {
  const props = Object.fromEntries(
    Object.entries(properties).map(([key, schema]) => [
      key,
      required.includes(key) ? schema : { ...schema, type: [schema.type, 'null'], enum: schema.enum && [...schema.enum, null] },
    ]),
  );
  return { type: 'function', function: { name, description, parameters: { type: 'object', properties: props, required } } };
}

/** Exactly one candidate for a name, or an error asking the user to be specific. */
function resolveOne(name) {
  const found = findByName(name ?? '');
  if (found.length === 1) return { candidate: found[0] };
  if (!found.length) return { error: 'not_found', message: `No candidate named "${name}".` };
  return {
    error: 'ambiguous',
    message: `"${name}" matches ${found.length} candidates. Ask the user which one.`,
    matches: found.map((c) => `${c.name} (${c.jobTitle} · ${c.client})`),
  };
}

function summarize(c) {
  return {
    name: c.name,
    job: `${c.jobTitle} · ${c.client}`,
    stage: c.stage,
    onHold: c.onHold,
    notice: c.noticeDays === 0 ? 'Immediate (0 days)' : c.noticeDays == null ? 'Unknown' : `${c.noticeDays} days`,
    noticeNote: c.noticeNote,
    currentCtcLpa: c.currentCtcLpa,
    expectedCtcLpa: c.expectedCtcLpa,
    email: c.email,
    phone: c.phone,
    needsReview: c.needsReview,
  };
}
