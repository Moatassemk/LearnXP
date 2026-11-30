import { defineConfig } from 'vitest/config';

// Every API file connects to its own throwaway MongoDB database and builds indexes in `beforeAll`. On a busy machine
// eight of those at once can take longer than Vitest's 10-second hook default, so give setup room without weakening
// any assertion.
export default defineConfig({
  test: { hookTimeout: 30_000, testTimeout: 20_000 },
});
