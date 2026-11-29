import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
    // Worker forks crash intermittently on Windows/OneDrive; threads are
    // stable here and keep the full suite green without special CLI flags.
    pool: 'threads',
    globals: true,
    testTimeout: 15000,
    hookTimeout: 30000,
    include: [
      'backend/tests/**/*.test.{js,jsx}',
      'frontend/src/**/*.test.{js,jsx}',
      'scripts/**/*.test.js',
    ],
  },
});
