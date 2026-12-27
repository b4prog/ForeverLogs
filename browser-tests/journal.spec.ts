import { expect, type Locator, type Page, test } from '@playwright/test';
import { openReplay } from './open-replay';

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
  await openReplay(page, 112);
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
  await openReplay(page);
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

test('has a place for the raid and the journal in every window', async ({ page }) => {
  const [stage, raid, journal, list] = [
    ...['.stage', 'app-raid-list', 'app-journal-list', 'app-output-list'],
  ].map((selector) => page.locator(selector)) as [Locator, Locator, Locator, Locator];
  const box = page.locator('app-journal-list .box');
  /** The edges of something on the page. */
  const measure = async (locator: Locator) => {
    const { x, y, width, height } = await locator.evaluate((element) => {
      const { width, height, x, y } = element.getBoundingClientRect();
      return { x: x + window.scrollX, y: y + window.scrollY, width, height };
    });
    const [left, right, top, bottom] = [x, x + width, y, y + height].map(Math.round);
    return { left, right, top, bottom };
  };
  const isScrollable = () =>
    box.evaluate(({ scrollHeight, clientHeight }) => scrollHeight > clientHeight);
  await page.setViewportSize({ width: 1100, height: 700 });
  await openReplay(page);
  await expect(journal).toBeVisible();
  await test.step('have the journal below the raid, next to the drawing', async () => {
    const [above, below] = [await measure(raid), await measure(journal)];
    expect([below.left, below.right]).toEqual([above.left, above.right]);
    expect(below.top).toBe((above.bottom ?? NaN) + 16);
    expect(above.top).toBe((await measure(stage)).top);
    // This raid is about as high as the drawing, but the journal still has 20rem.
    expect(below.bottom).toBe((below.top ?? NaN) + 320);
    expect(await isScrollable()).toBe(true);
  });
  await test.step('minimize the raid, whose place goes to the journal', async () => {
    await page.getByRole('button', { name: 'Minimize the raid' }).click();
    await expect
      .poll(async () => (await measure(journal)).bottom)
      .toBe((await measure(stage)).bottom);
    // Below the lines, there is only the padding of the panel.
    expect((await measure(box)).bottom).toBe(((await measure(journal)).bottom ?? NaN) - 17);
    expect(await isScrollable()).toBe(true);
  });
  await test.step('choose the boss, whose damage is below the journal', async () => {
    await page.getByRole('button', { name: /^Anara Chillwind/ }).click();
    await expect(list).toBeVisible();
    const damage = await measure(list);
    expect(damage.top).toBe(((await measure(journal)).bottom ?? NaN) + 16);
    expect(damage.bottom).toBe((await measure(stage)).bottom);
    await page.getByRole('button', { name: 'Show the raid' }).click();
    await expect(raid.getByRole('listitem').first()).toBeVisible();
  });
  await test.step('have both next to each other below the drawing', async () => {
    await page.setViewportSize({ width: 900, height: 700 });
    await expect.poll(async () => (await measure(raid)).top).not.toBe((await measure(stage)).top);
    const [left, right] = [await measure(raid), await measure(journal)];
    expect([right.top, right.bottom]).toEqual([left.top, left.bottom]);
    expect(right.left).toBe((left.right ?? NaN) + 16);
    expect(right.right).toBe((await measure(stage)).right);
  });
  await test.step('have one below the other on a phone', async () => {
    await page.setViewportSize({ width: 320, height: 800 });
    await expect.poll(async () => (await box.boundingBox())?.height).toBe(480);
    expect((await measure(journal)).top).toBe(((await measure(raid)).bottom ?? NaN) + 16);
    expect(await box.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });
});
