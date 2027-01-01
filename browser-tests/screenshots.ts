import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { ONYXIA_FILE } from './invented-onyxia';
import { PRIESTESS_FILE } from './invented-priestess';
import { guidOf, WARLOCK } from './invented-raid';

const FOLDER = join(__dirname, '../docs');

/** The size of the window for most of the pictures. */
const SIZE = { width: 1100, height: 880 };

/**
 * What the README shows of each invented log, and what has to be there before the picture. The replay is at
 * a time with all signs of the mechanics, in a window that has room for the journal. The survivability shows
 * the largest hit of the tank, in a window that has room for the details of it. The address has this hit by
 * its place in the log, which changes with the log.
 */
const LOGS = [
  {
    file: ONYXIA_FILE,
    title: 'Onyxia, kill',
    views: [
      { id: 'damage-done', choices: '', content: 'app-time-chart', size: SIZE },
      { id: 'deaths', choices: '&death=0', content: 'app-death-recap', size: SIZE },
      {
        id: 'survivability',
        choices: '&from=24&to=74&hit=832',
        content: 'app-hit-inspector',
        size: { width: 1240, height: 1056 },
      },
      {
        id: 'players',
        choices: `&player=${guidOf(WARLOCK.unit)}`,
        content: 'app-player-report',
        size: SIZE,
      },
    ],
  },
  {
    file: PRIESTESS_FILE,
    title: 'Priestess of the Eclipse, kill',
    views: [
      {
        id: 'replay',
        choices: '&at=107.2',
        content: 'app-replay-stage',
        size: { ...SIZE, height: 1105 },
      },
    ],
  },
];

/**
 * Waits for the icons of the game that are in the window. The others only load once they are in sight. A
 * class whose icon does not come fails here, instead of having our own drawing in the picture.
 */
async function waitForIcons(page: Page): Promise<void> {
  const countMissing = () =>
    page.locator('app-class-icon, app-wowhead-picture img').evaluateAll((elements) => {
      const visible = elements.filter((element) => {
        const { top, bottom } = element.getBoundingClientRect();
        // A closed list, such as the one of the players to compare, also has a place.
        return element.checkVisibility() && bottom > 0 && top < window.innerHeight;
      });
      return visible.filter((element) => {
        const image = element.matches('img') ? element : element.querySelector('img');
        return !(image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0);
      }).length;
    });
  await expect.poll(countMissing).toBe(0);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(colorScheme, () => {
    // Sharp enough for the README on GitHub, which shows them smaller than this.
    test.use({ colorScheme, deviceScaleFactor: 1.5 });

    for (const { file, title, views } of LOGS) {
      test(`takes the pictures of ${title}`, async ({ page }) => {
        await page.goto('');
        await page.getByLabel('Import combat logs').setInputFiles(file);
        await page.getByRole('link', { name: `Open ${file.name}` }).click();
        await page.getByRole('link', { name: 'Kill' }).click();
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
        const address = page.url();
        for (const { id, choices, content, size } of views) {
          await page.setViewportSize(size);
          await page.goto(`${address}?show=${id}${choices}`);
          // The site asks Wowhead for the icons that it does not know, and this waits for all the answers.
          await page.reload({ waitUntil: 'networkidle' });
          // The room of the replay opens later than the rest. Without it, the page is too short to scroll.
          await expect(page.locator(content)).toBeVisible();
          await page.getByRole('navigation', { name: 'Analyses of this try' }).evaluate((links) => {
            const root = document.documentElement.style;
            // The header has the number of the version, so each new one would need other pictures.
            root.setProperty('--header-position', 'static');
            root.setProperty('scroll-padding-top', '1rem');
            links.scrollIntoView();
          });
          await waitForIcons(page);
          // Not as PNG, which cannot compress the soft light behind the page.
          const path = join(FOLDER, `${id}-${colorScheme}.webp`);
          await page.screenshot({ path, quality: 90 });
        }
      });
    }
  });
}
