// All HTTP endpoints. Routes only read input and call services; logic lives in services/.
import express from 'express';
import multer from 'multer';
import { cancelAction, confirmAction } from './assistant/actions.js';
import { askAssistant } from './assistant/agent.js';
import { listDecisions } from './assistant/log.js';
import { AppError } from './errors.js';
import { getCandidate, getHistory, listCandidates, listJobs, moveCandidate } from './services/candidates.js';
import { addDocument, listDocuments } from './services/documents.js';
import { getData } from './store.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

export const router = express.Router();

// Public: the "Acting as" switcher needs the list of users.
router.get('/users', (req, res) => res.json(getData().users));

// Everything below needs a known user (sent by the UI as the x-user-id header).
router.use(identifyUser);

router.get('/jobs', (req, res) => res.json(listJobs()));

router.get('/jobs/:id/candidates', (req, res) => res.json(listCandidates(toId(req.params.id))));

router.get('/candidates/:id/history', (req, res) => {
  const candidate = getCandidate(toId(req.params.id));
  res.json({ candidate, history: getHistory(candidate.id) });
});

router.patch('/candidates/:id/stage', (req, res) => {
  const candidate = moveCandidate(req.user, toId(req.params.id), req.body?.toStage, 'ui');
  res.json(candidate);
});

router.get('/documents', (req, res) => res.json(listDocuments()));

router.post('/documents', upload.single('file'), async (req, res) => {
  if (!req.file) throw new AppError(400, 'Choose a file to upload.');
  res.status(201).json(await addDocument(req.user, req.file));
});

router.post('/assistant', async (req, res) => {
  res.json(await askAssistant(req.user, req.body?.messages));
});

// Read-only for everyone: managers (viewers) can check what the assistant did.
router.get('/assistant-log', (req, res) => res.json(listDecisions()));

router.post('/actions/:id/confirm', (req, res) => {
  res.json({ moved: confirmAction(req.user, req.params.id) });
});

router.post('/actions/:id/cancel', (req, res) => {
  cancelAction(req.user, req.params.id);
  res.json({ cancelled: true });
});

// ---------- helpers ----------

/** Loads the user from the server's own data; the browser can't choose its role. */
function identifyUser(req, res, next) {
  const user = getData().users.find((u) => u.id === Number(req.get('x-user-id')));
  if (!user) throw new AppError(401, 'Unknown user. Pick a user in "Acting as".');
  req.user = user;
  next();
}

function toId(value) {
  const id = Number(value);
  if (!Number.isInteger(id)) throw new AppError(400, 'Invalid id.');
  return id;
}
