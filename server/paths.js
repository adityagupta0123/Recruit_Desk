import { fileURLToPath } from 'node:url';

/** Where the app's data lives (ignored by git; rebuilt with `npm run reset`). */
export const DATA_FILE = fileURLToPath(new URL('./data.json', import.meta.url));
