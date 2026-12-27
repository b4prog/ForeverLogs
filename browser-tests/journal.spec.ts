import { expect, type Locator, type Page, test } from '@playwright/test';
import { openReplay } from './open-replay';

/** Opens the journal of the replay, at a number of seconds after the pull. */
async function openJournal(page: Page, second?: number): Promise<void> {
  await openReplay(page, second);
  await page.getByRole('radio', { name: 'Journal' }).check();
  await expect(page.locator('app-journal-list')).toBeVisible();
}

/** The time of the marked line, and whether the visitor sees all of it. */
function readMark(page: Page): Promise<string> {
  return page.locator('app-journal-list .box').evaluate((box) => {
    const line = box.querySelector('.current');
    const [seen, place] = [box, line ?? box].map((element) => element.getBoundingClientRect());
    const isSeen = seen && place && place.top > seen.top - 1 && place.bottom < seen.bottom + 1;
    return [line?.querySelector('button')?.textContent.trim(), isSeen ? 'seen' : 'gone'].join(' ');
  });
}

test('keeps what just happened in sight, unless somebody scrolls the journal while the replay plays', async ({
  page,
}) => {
  const slider = page.getByRole('slider', { name: 'Time' });
  const expectMark = (mark: string) => expect.poll(() => readMark(page)).toBe(mark);
  const scroll = async (distance: number) => {
    await page.locator('app-journal-list .box').hover();
    await page.mouse.wheel(0, distance);
  };
  // The journal is longer than its place there.
  await page.setViewportSize({ width: 900, height: 600 });
  await openJournal(page, 112);
  await expectMark('1:50 seen');
  await test.step('read another part, then look for another time', async () => {
    await scroll(-1000);
    await expectMark('1:50 gone');
    await slider.scrollIntoViewIfNeeded();
    const place = await page.evaluate(() => window.scrollY);
    await slider.fill('101500');
    await expectMark('1:33 seen');
    await slider.fill('12000');
    await expectMark('0:10 seen');
    expect(await page.evaluate(() => window.scrollY)).toBe(place);
  });
  await test.step('read another part, then play the replay', async () => {
    await slider.fill('101500');
    await expectMark('1:33 seen');
    await scroll(-1000);
    await expectMark('1:33 gone');
    await page.getByRole('button', { name: 'Play' }).click();
    await expectMark('1:33 seen');
  });
  await test.step('read another part while the replay plays', async () => {
    await scroll(-1000);
    await expectMark('1:33 gone');
    await expectMark('1:43 gone');
  });
});

test('goes to the time of a line in the journal, also with the keyboard', async ({ page }) => {
  const slider = page.getByRole('slider', { name: 'Time' });
  const expectTime = (time: string) =>
    expect(slider).toHaveAttribute('aria-valuetext', new RegExp(`^${time} of 2:23`));
  await page.setViewportSize({ width: 900, height: 600 });
  await openJournal(page);
  // The button with the time covers the whole line, which a normal click would report as a mistake.
  await page.getByText('Umbral Mark on Tessa and Morthan').click({ force: true });
  await expectTime('1:19');
  await page.getByRole('button', { name: '1:16' }).click();
  await expectTime('1:13');
  await page.getByRole('button', { name: '2:15' }).focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expectTime('1:47');
  await test.step('keep the place of the keyboard, whatever the replay shows', async () => {
    const line = page.getByRole('button', { name: '1:50' });
    await expect(line).toBeFocused();
    await expect(line).toBeInViewport({ ratio: 1 });
    await slider.evaluate((input: HTMLInputElement) => {
      input.valueAsNumber = 12_000;
      input.dispatchEvent(new Event('input'));
    });
    await expect.poll(() => readMark(page)).toBe('0:10 gone');
    await expect(line).toBeInViewport({ ratio: 1 });
  });
});

test('has a journal that is as high as the drawing next to it', async ({ page }) => {
  const [stage, panel, list] = ['.stage', 'app-side-panel', 'app-output-list'].map((selector) =>
    page.locator(selector),
  ) as [Locator, Locator, Locator];
  const box = page.locator('app-journal-list .box');
  /** Where something starts and ends, from the top of the page. */
  const measure = async (locator: Locator) => {
    const { y, height } = (await locator.boundingBox()) ?? { y: NaN, height: NaN };
    return [y, y + height].map(Math.round);
  };
  await page.setViewportSize({ width: 1100, height: 500 });
  await openJournal(page);
  expect(await measure(panel)).toEqual(await measure(stage));
  expect(await box.evaluate((element) => element.scrollHeight - element.clientHeight)).not.toBe(0);
  // Below the journal, there is only the padding of the panel.
  expect((await measure(box))[1]).toBeGreaterThan(((await measure(panel))[1] ?? NaN) - 20);
  await test.step('choose the boss, whose damage is below the journal', async () => {
    await page.getByRole('button', { name: /^Anara Chillwind/ }).click();
    await expect(list).toBeVisible();
    const [[top, bottom], [start, end]] = [await measure(panel), await measure(list)];
    expect([top, end]).toEqual(await measure(stage));
    expect(start).toBe((bottom ?? NaN) + 16);
  });
  await test.step('use a narrow screen', async () => {
    await page.setViewportSize({ width: 320, height: 800 });
    await expect.poll(async () => (await box.boundingBox())?.height).toBe(480);
    expect(await box.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });
});
