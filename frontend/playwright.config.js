// End-to-end regression suite. See e2e/README.md for setup.
import { defineConfig, devices } from '@playwright/test';
import { loadEnv } from './e2e/env.js';

loadEnv();

const PORT = 5181; // 5173 is left free for the normal dev server
export const ML_FAKE_URL = 'http://ml.e2e.invalid';

// E2E_CHANNEL=chrome uses the installed Google Chrome instead of Playwright's own Chromium
const browser = {
    ...devices['Desktop Chrome'],
    ...(process.env.E2E_CHANNEL ? { channel: process.env.E2E_CHANNEL } : {}),
};
const signedIn = { ...browser, storageState: 'e2e/.auth/user.json' };

export default defineConfig({
    testDir: './e2e',
    // Every signed-in test uses the same test account, so run one at a time
    workers: 1,
    fullyParallel: false,
    retries: process.env.CI ? 1 : 0, // CI talks to the live project over the network; a retry shows up as "flaky"
    timeout: 45_000,
    expect: { timeout: 10_000 },
    reporter: [['list']],
    globalTeardown: './e2e/global-teardown.js',
    use: {
        baseURL: `http://localhost:${PORT}`,
        trace: 'retain-on-failure',
        // Count-up numbers and list entrances skip their animation, so tests read final values
        contextOptions: { reducedMotion: 'reduce' },
        locale: 'en-IN',
        timezoneId: 'Asia/Kolkata',
    },
    projects: [
        { name: 'public', testMatch: /public\.spec\.js/, use: browser },
        { name: 'setup', testMatch: /auth\.setup\.js/, use: browser },
        {
            name: 'signed-in',
            testMatch: /app[\\/].*\.spec\.js/,
            testIgnore: /mobile\.spec\.js/,
            dependencies: ['setup'],
            use: signedIn,
        },
        {
            // The width the user checks on their phone
            name: 'mobile-618',
            testMatch: /app[\\/]mobile\.spec\.js/,
            dependencies: ['setup'],
            use: { ...signedIn, viewport: { width: 618, height: 900 } },
        },

        // Cross-browser runs (npm run test:e2e:all). The sign-in saved by `setup` is plain
        // localStorage for this origin, so every browser reuses it.
        { name: 'public-firefox', testMatch: /public\.spec\.js/, use: devices['Desktop Firefox'] },
        {
            name: 'signed-in-firefox',
            testMatch: /app[\\/].*\.spec\.js/,
            testIgnore: /mobile\.spec\.js/,
            dependencies: ['setup'],
            use: { ...devices['Desktop Firefox'], storageState: 'e2e/.auth/user.json' },
        },
        { name: 'public-webkit', testMatch: /public\.spec\.js/, use: devices['Desktop Safari'] },
        {
            name: 'signed-in-webkit',
            testMatch: /app[\\/].*\.spec\.js/,
            testIgnore: /mobile\.spec\.js/,
            dependencies: ['setup'],
            use: { ...devices['Desktop Safari'], storageState: 'e2e/.auth/user.json' },
        },
        {
            // A real phone viewport with touch: the flows whose markup is the same on phones
            // (the Transactions table becomes cards there, covered by mobile.spec.js)
            name: 'phone',
            testMatch: /app[\\/](mobile|manage|failures|planning|settings)\.spec\.js/,
            dependencies: ['setup'],
            use: { ...devices['Pixel 7'], ...(process.env.E2E_CHANNEL ? { channel: process.env.E2E_CHANNEL } : {}), storageState: 'e2e/.auth/user.json' },
        },

        // The signed-out pages on the same phone, without a saved sign-in
        {
            name: 'phone-public',
            testMatch: /public\.spec\.js/,
            use: { ...devices['Pixel 7'], ...(process.env.E2E_CHANNEL ? { channel: process.env.E2E_CHANNEL } : {}) },
        },

        // The screenshot pass (every page, light and dark, 375/768/1280): only on request
        ...(process.env.E2E_SCREENSHOTS
            ? [{ name: 'browser-check', testMatch: /browser-check\.spec\.js/, dependencies: ['setup'], use: signedIn }]
            : []),
    ],
    webServer: {
        command: `npm run dev -- --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: false,
        timeout: 120_000,
        // Production has the ML service switched on; a fake URL keeps the same UI, and the tests answer its calls
        env: { VITE_ML_API_URL: ML_FAKE_URL },
    },
});
