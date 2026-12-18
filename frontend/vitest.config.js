import { defineConfig } from 'vitest/config';

// Unit tests for the pure helpers in src/lib. The app's Vite plugins (PWA, Tailwind) are not needed here.
export default defineConfig({
  test: {
    include: ['src/**/*.test.{js,jsx}'],
    environment: 'node',
    env: { TZ: 'Asia/Kolkata' },
  },
});
