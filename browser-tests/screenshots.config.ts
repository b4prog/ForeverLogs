import { defineConfig } from '@playwright/test';
import config from './playwright.config';

/** Wowhead, which has the icons of the game: see `src/app/spell-icon/wowhead.ts`. */
const ICON_HOSTS = ['wow.zamimg.com', 'nether.wowhead.com'];

const EXCEPTIONS = ['localhost', ...ICON_HOSTS].map((host) => `EXCLUDE ${host}`).join(', ');

/** Takes the pictures of the README instead of testing the site. Only these can have the icons. */
export default defineConfig(config, {
  testMatch: 'screenshots.ts',
  fullyParallel: true,
  use: { launchOptions: { args: [`--host-resolver-rules=MAP * ~NOTFOUND, ${EXCEPTIONS}`] } },
});
