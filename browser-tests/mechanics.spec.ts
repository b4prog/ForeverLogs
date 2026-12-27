import { expect, type Page, test } from '@playwright/test';
import { PRIESTESS_FILE } from './invented-priestess';

/** When three players carry something, and something just hit three of the raid. In seconds after the pull. */
const TIME = 107.2;

/** Imports the invented fight, then opens its replay at that time. */
async function openReplay(page: Page): Promise<void> {
  await page.goto('');
  await page.getByLabel('Import combat logs').setInputFiles(PRIESTESS_FILE);
  await page.getByRole('link', { name: `Open ${PRIESTESS_FILE.name}` }).click();
  await page.getByRole('link', { name: 'Try 1' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Priestess of the Eclipse, try 1',
  );
  await page.goto(`${page.url()}?show=replay&at=${TIME.toString()}`);
}

/** Measures the signs of the mechanics in pixels, all at the same moment, because the room moves after a zoom. */
function measure(page: Page) {
  return page.evaluate(() => {
    const findBoxes = (selector: string) =>
      [...document.querySelectorAll(selector)].map((element) => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return { x: left + width / 2, y: top + height / 2, width };
      });
    /** How far each of them is from the closest one of the others. */
    const measureGaps = (selector: string, others: string) => {
      const places = findBoxes(others);
      return findBoxes(selector).map(({ x, y }) =>
        Math.min(...places.map((place) => Math.hypot(place.x - x, place.y - y))),
      );
    };
    const marks = '.drawing app-mechanic-marks';
    return {
      players: measureGaps(`${marks} :is(.carried, .hit)`, 'app-unit-marks .player'),
      pools: measureGaps(`${marks} app-spell-icon.mark`, `${marks} .active`),
      star: findBoxes(`${marks} .active`)[0]?.width,
      bar: findBoxes('.sizes > .bar')[0]?.width,
    };
  });
}

test('shows the mechanics of a boss at their places in the room, or hides them', async ({
  page,
}) => {
  const signs = page.locator('.drawing app-mechanic-marks');
  const time = page.getByRole('slider', { name: 'Time' });
  /** Checks that rings and rays are around players, and that an area is as large as in the game. */
  const expectPlaces = async () => {
    const { players, pools, star = NaN, bar = NaN } = await measure(page);
    expect(players).toHaveLength(6);
    expect(Math.max(...players)).toBeLessThan(1);
    expect(pools).toHaveLength(8);
    expect(Math.max(...pools)).toBeLessThan(1);
    // The first area is a star, which hurts everybody within 9 yards. The bar shows 20 yards.
    expect((20 * star) / bar).toBeCloseTo(18, 0);
  };
  await openReplay(page);
  await expect(signs.locator('.active')).toHaveCount(9);
  await expectPlaces();
  await test.step('zoom in', async () => {
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect(page.getByRole('button', { name: '200% zoom' })).toBeVisible();
    await expectPlaces();
  });
  await test.step('choose a player who has a ring around', async () => {
    // The signs of the units are on top, which a normal click would report as a mistake.
    await signs.locator('.carried').first().click({ force: true });
    await expect(page).toHaveURL(/player=/);
    await expect(signs.locator('.chosen')).toHaveCount(1);
  });
  await test.step('hide the mechanics, then show them again', async () => {
    const address = page.url();
    const legend = page.getByText('Hurts whoever stands in it');
    await page.getByLabel('Show mechanics').uncheck();
    await expect(signs).toHaveCount(0);
    await expect(legend).toHaveCount(0);
    await expect(time).toHaveValue((1000 * TIME).toString());
    await expect(page).toHaveURL(address);
    await page.getByLabel('Show mechanics').check();
    await expect(legend).toBeVisible();
    await expect(signs.locator('.chosen')).toHaveCount(1);
    await expectPlaces();
  });
  await test.step('go through the phases, while the slider stays where it is', async () => {
    // Other bosses have phases with a longer name.
    await page.locator('.names').evaluate((names) => {
      names.style.letterSpacing = '0.5em';
    });
    const box = await time.boundingBox();
    const names = ['Moon', 'Intermission', 'Shadow'];
    for (const [second, current] of [
      [70, 'Intermission'],
      [20, 'Moon'],
      [TIME, 'Shadow'],
    ] as const) {
      await time.fill((1000 * second).toString());
      await expect(time).toHaveAttribute('aria-valuetext', new RegExp(` of 2:23, ${current}$`));
      for (const name of names) {
        await expect(page.getByText(name, { exact: true })).toBeVisible({
          visible: name === current,
        });
      }
      expect(await time.boundingBox()).toEqual(box);
    }
  });
  await test.step('use a narrow screen', async () => {
    await page.setViewportSize({ width: 320, height: 800 });
    await expectPlaces();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });
});
