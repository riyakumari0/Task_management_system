import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Same "@/..." imports as the app (see tsconfig.json)
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Each test starts clean: spies, env variables and globals like fetch are put back
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
  },
});
