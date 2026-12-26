import { defineConfig } from '@playwright/test';
import config from './playwright.config';

/** Takes the pictures of the README instead of testing the site. */
export default defineConfig(config, { testMatch: 'screenshots.ts', fullyParallel: true });
