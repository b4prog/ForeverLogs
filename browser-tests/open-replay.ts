import { expect, type Page } from '@playwright/test';
import { PRIESTESS_FILE } from './invented-priestess';

/**
 * Imports a log, then opens the replay of its first try at a number of seconds after the pull. This is the invented
 * fight against the Priestess if it is no other log.
 */
export async function openReplay(page: Page, second = 0, file = PRIESTESS_FILE): Promise<void> {
  await page.goto('');
  await page.getByLabel('Import combat logs').setInputFiles(file);
  await page.getByRole('link', { name: `Open ${file.name}` }).click();
  await page
    .getByRole('link', { name: /^(Try 1|Kill)$/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/, (try 1|kill)$/);
  await page.goto(`${page.url()}?show=replay&at=${second.toString()}`);
}
