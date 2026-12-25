import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '@n1/shared': path.resolve(__dirname, 'packages/shared/src/index.ts'),
      '@n1/cryptography': path.resolve(__dirname, 'packages/cryptography/src/index.ts'),
      '@n1/protocol': path.resolve(__dirname, 'packages/protocol/src/index.ts'),
      '@n1/provenance': path.resolve(__dirname, 'packages/provenance/src/index.ts'),
      '@n1/contingency': path.resolve(__dirname, 'packages/contingency/src/index.ts'),
      '@n1/discovery': path.resolve(__dirname, 'packages/discovery/src/index.ts'),
      '@n1/decision-gateway': path.resolve(__dirname, 'packages/decision-gateway/src/index.ts'),
      '@n1/evidence-recall': path.resolve(__dirname, 'packages/evidence-recall/src/index.ts'),
      '@n1/sdk': path.resolve(__dirname, 'packages/sdk/src/index.ts'),
    },
  },
});
