import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The React app lives in client/. Calls to /api are forwarded to the Node server.
export default defineConfig({
  root: 'client',
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:3001' } },
  build: { outDir: 'dist', emptyOutDir: true },
});
