import { defineConfig } from 'vitest/config';
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: { environment: 'jsdom', setupFiles: ['./test/setup.ts'], testTimeout: 20000, hookTimeout: 30000 },
});
