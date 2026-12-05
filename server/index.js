// Starts the API server. On first run it builds data.json from the CSV.
import fs from 'node:fs';
import express from 'express';
import { errorHandler } from './errors.js';
import { DATA_FILE } from './paths.js';
import { router } from './routes.js';
import { buildSeedData } from './seed.js';
import { initStore } from './store.js';

initStore(DATA_FILE, fs.existsSync(DATA_FILE) ? undefined : buildSeedData());

const app = express();
app.use(express.json());
app.use('/api', router);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
app.use(errorHandler);

const port = Number(process.env.PORT) || 3001;
app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
  if (!process.env.GROQ_API_KEY) console.warn('GROQ_API_KEY not set: the assistant will be unavailable.');
});
