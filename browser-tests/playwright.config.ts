import { defineConfig } from '@playwright/test';

/** The site has the same path as on GitHub Pages. */
const SITE = 'http://localhost:4300/ForeverLogs/';

/** Tests what `make build` wrote, in the Chrome of this computer. */
export default defineConfig({
  forbidOnly: 'CI' in process.env,
  use: {
    baseURL: SITE,
    channel: 'chrome',
    timezoneId: 'UTC',
    // Neither the tests nor the pictures of the README may have the icons, which belong to Blizzard.
    launchOptions: { args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'] },
  },
  webServer: {
    // Vite comes with Vitest.
    command: 'npx vite preview --base /ForeverLogs/ --port 4300 --strictPort',
    cwd: '..',
    url: SITE,
  },
});
