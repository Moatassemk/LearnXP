import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Tests run in a simulated browser (jsdom) so localStorage, sessionStorage and React components behave as they do for users.
export default defineConfig({
  plugins: [react()],
  // The API files included in a full run each build their own MongoDB database in a setup hook; allow for that under load.
  test: { environment: 'jsdom', globals: false, setupFiles: ['./src/test/setup.js'], restoreMocks: true, hookTimeout: 30_000, testTimeout: 20_000 },
});
