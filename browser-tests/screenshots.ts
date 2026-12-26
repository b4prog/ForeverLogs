import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { RAID_FILE } from './invented-raid';

const FOLDER = join(__dirname, '../docs');

/**
 * What the README shows, and what has to be there before the picture. The replay is at a time when the
 * dragon and most of the raid cast something.
 */
const VIEWS = [
  { id: 'damage-done', choices: '', content: 'app-time-chart' },
  { id: 'deaths', choices: '&death=0', content: 'app-death-recap' },
  { id: 'replay', choices: '&at=118.1', content: 'app-replay-stage' },
];

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(colorScheme, () => {
    // Sharp enough for the README on GitHub, which shows them smaller than this.
    test.use({ colorScheme, deviceScaleFactor: 1.5, viewport: { width: 1100, height: 880 } });

    test('takes the pictures of the README', async ({ page }) => {
      await page.goto('');
      await page.getByLabel('Import combat logs').setInputFiles(RAID_FILE);
      await page.getByRole('link', { name: `Open ${RAID_FILE.name}` }).click();
      await page.getByRole('link', { name: 'Try 1' }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Onyxia, try 1');
      const address = page.url();
      for (const { id, choices, content } of VIEWS) {
        await page.goto(`${address}?show=${id}${choices}`);
        // The room of the replay opens later than the rest. Without it, the page is too short to scroll.
        await expect(page.locator(content)).toBeVisible();
        await page.getByRole('navigation', { name: 'Analyses of this try' }).evaluate((links) => {
          links.style.scrollMarginTop = '1rem';
          links.scrollIntoView();
        });
        await page.screenshot({ path: join(FOLDER, `${id}-${colorScheme}.png`) });
      }
    });
  });
}
