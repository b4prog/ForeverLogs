import { defineConfig } from '@playwright/test';

const ORIGIN = 'http://localhost:4300';

/** The site has the same path as on GitHub Pages. */
const SITE = `${ORIGIN}/ForeverLogs/`;

/** The visitor has declined to be counted, so that the question is neither in a test nor in a picture. */
const ANSWER = { name: 'foreverlogs.analytics', value: 'declined' };

/** Tests what `make build` wrote, in the Chrome of this computer. */
export default defineConfig({
  forbidOnly: 'CI' in process.env,
  use: {
    baseURL: SITE,
    channel: 'chrome',
    timezoneId: 'UTC',
    storageState: { cookies: [], origins: [{ origin: ORIGIN, localStorage: [ANSWER] }] },
    // The tests have to work without Wowhead, which has the icons.
    launchOptions: { args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'] },
  },
  webServer: {
    // Vite comes with Vitest.
    command: 'npx vite preview --base /ForeverLogs/ --port 4300 --strictPort',
    cwd: '..',
    url: SITE,
  },
});
