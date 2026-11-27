import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The browser talks to /api on its own origin; Vite forwards that to the Express server.
// In production `npm run build` output is served by the same Express server, so the session cookie stays first-party.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET || 'http://127.0.0.1:4000',
        changeOrigin: false,
      },
    },
  },
  build: { outDir: 'dist', sourcemap: false },
});
