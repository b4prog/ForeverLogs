import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  at,
  BOSS,
  header,
  hit,
  KILL,
  MAGE,
  OTHER_BOSS,
  START,
  unit,
  WIPE,
} from '../src/app/combat-log/testing/invented-log';
import { importFile } from './invented-file';

/** So long that a phone has no room for it next to the result of a try. */
const LONG_NAME = 'Ice Queen of the Endless Winter';

/** A night in December with a long wipe at two bosses, and then a kill of one of them. */
function inventNight(day: string) {
  const withIceQueen = (fields: string) =>
    fields.replace('3999,"Frost Warden"', '4000,"Ice Queen"');
  const lines = [
    at(0, header()),
    at(1, 'ZONE_CHANGE,3052,"The Deeps",243'),
    at(60, START),
    at(90, hit(unit(MAGE), unit(BOSS), { health: 420 })),
    at(100, hit(unit(MAGE), unit(OTHER_BOSS).replace('Ice Queen', LONG_NAME), { health: 840 })),
    at(700, WIPE),
    at(900, withIceQueen(START)),
    at(960, withIceQueen(KILL)),
  ];
  const text = lines.map((line) => `${line}\r\n`.replace('12/24/2026', `12/${day}/2026`)).join('');
  return {
    name: `WoWCombatLog-12${day}26_200000.txt`,
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  };
}

/** Where the text is, because an element can be higher than its text. */
function measureText(page: Page, text: string) {
  return page.getByText(text, { exact: true }).evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const { left, right, top, bottom } = range.getBoundingClientRect();
    return { left, right, top, bottom };
  });
}

/** How the items fill a window of that width. */
async function measureItems(page: Page, items: Locator, width: number) {
  await page.setViewportSize({ width, height: 800 });
  return items.evaluateAll((elements) => {
    const boxes = elements.map((element) => element.getBoundingClientRect());
    const starts = boxes.map(({ left }) => left);
    const end = Math.max(...boxes.map(({ right }) => right));
    return {
      columns: new Set(starts).size,
      fillWindow: end - Math.min(...starts) > 0.8 * innerWidth,
    };
  });
}

test('imports a log, opens it and deletes it', async ({ page }) => {
  const rows = page.getByRole('listitem');
  const log = rows.filter({ hasText: 'The Deeps' });
  const question = page.getByRole('dialog', { name: 'Delete this log?' });
  await test.step('import a file', async () => {
    await importFile(page);
    await expect(log).toContainText('December 24, 2026 at 20:00');
  });
  await test.step('open the log, which stays in the browser', async () => {
    await log.getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Deeps');
    await page.reload();
    await expect(page).toHaveTitle('The Deeps, December 24, 2026 at 20:00 - ForeverLogs');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('Frost Warden');
    await expect(rows).toHaveText(['Try 1 20:01 1 min 0 s Wipe 42% left', 'Kill 20:05 1 min 5 s'], {
      useInnerText: true,
    });
  });
  await test.step('cancel, then delete the log', async () => {
    await page.getByRole('link', { name: 'Back to your logs' }).click();
    await log.getByRole('button', { name: 'Delete' }).click();
    await expect(question.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(question).toBeHidden();
    await log.getByRole('button', { name: 'Delete' }).click();
    await question.getByRole('button', { name: 'Delete' }).click();
    await expect(log).toBeHidden();
    await expect(page.getByLabel('Import combat logs')).toBeFocused();
  });
  await test.step('the browser no longer has the log', async () => {
    await page.goBack();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Log not found' })).toBeVisible();
  });
});

test('fills the window, with two columns if there is room', async ({ page }) => {
  const heading = page.getByRole('heading', { level: 1 });
  const items = page.getByRole('main').getByRole('listitem');
  const expectColumns = async (itemCount: number) => {
    await expect(items).toHaveCount(itemCount);
    expect(await measureItems(page, items, 1440)).toEqual({ columns: 2, fillWindow: true });
    expect(await measureItems(page, items, 390)).toEqual({ columns: 1, fillWindow: true });
  };
  await test.step('the logs', async () => {
    await importFile(page, inventNight('23'));
    await importFile(page, inventNight('24'));
    await page.goto('');
    await expectColumns(2);
  });
  await test.step('the bosses of a log', async () => {
    await items.first().getByRole('link').click();
    await expect(heading).toHaveText('The Deeps');
    await expectColumns(2);
  });
  await test.step('the bosses of a wipe, each on a line of its own next to the result', async () => {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 800 });
      const result = await measureText(page, 'Wipe');
      const first = await measureText(page, 'Frost Warden 42% left');
      const second = await measureText(page, `${LONG_NAME} 84% left`);
      expect(first.left).toBeGreaterThan(result.right);
      expect(second.left).toBe(first.left);
      expect(second.top).toBeGreaterThanOrEqual(first.bottom);
      // The result is at half their height.
      expect(result.top - first.top).toBeCloseTo(second.bottom - result.bottom);
    }
  });
  await test.step('a time of more than 10 minutes, on a single line before the result', async () => {
    await page.setViewportSize({ width: 1440, height: 800 });
    // Some visitors need more space between letters and words.
    for (const [letterSpacing, wordSpacing] of [
      ['0.12em', '0.16em'],
      ['normal', 'normal'],
    ] as const) {
      await page.locator('body').evaluate(
        ({ style }, spacing) => {
          Object.assign(style, spacing);
        },
        { letterSpacing, wordSpacing },
      );
      const time = await measureText(page, '10 min 40 s');
      const result = await measureText(page, 'Wipe');
      expect([time.top, time.bottom]).toEqual([result.top, result.bottom]);
      expect(time.right).toBeLessThan(result.left);
    }
  });
  await test.step('the steps of the guide', async () => {
    await page.getByRole('link', { name: 'Guide' }).click();
    await expect(heading).toHaveText('Record a combat log');
    await expectColumns(4);
  });
});
