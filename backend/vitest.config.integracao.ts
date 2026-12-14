import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['test/**/*.integration.ts'], hookTimeout: 60_000 },
});
