// @polsia:user-owned — Windows-compatible test aliases; protected template config stays intact.
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vitest/config';
import templateConfig from './vitest.config';

export default mergeConfig(
  templateConfig,
  defineConfig({
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        'server-only': fileURLToPath(new URL('./tests/helpers/server-only.ts', import.meta.url)),
      },
    },
  }),
);
