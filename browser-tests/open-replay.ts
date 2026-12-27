import { expect, type Page } from '@playwright/test';
import { PRIESTESS_FILE } from './invented-priestess';

/** Imports the invented fight against the Priestess, then opens its replay at a number of seconds after the pull. */
export async function openReplay(page: Page, second = 0): Promise<void> {
  await page.goto('');
  await page.getByLabel('Import combat logs').setInputFiles(PRIESTESS_FILE);
  await page.getByRole('link', { name: `Open ${PRIESTESS_FILE.name}` }).click();
  await page.getByRole('link', { name: 'Try 1' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Priestess of the Eclipse, try 1',
  );
  await page.goto(`${page.url()}?show=replay&at=${second.toString()}`);
}
