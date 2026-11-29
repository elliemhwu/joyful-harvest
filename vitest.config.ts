import { defineConfig } from 'vitest/config'

// Unit tests cover pure logic only (no IndexedDB, no DOM); the app is exercised by Playwright in e2e/.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
