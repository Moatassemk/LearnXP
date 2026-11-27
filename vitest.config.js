import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Tests run in a simulated browser (jsdom) so localStorage, sessionStorage and React components behave as they do for users.
export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', globals: false, setupFiles: ['./src/test/setup.js'], restoreMocks: true },
});
