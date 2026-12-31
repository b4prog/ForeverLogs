import { expect, test } from '@playwright/test';
import { ONYXIA_FILE } from './invented-onyxia';
import { openReplay } from './open-replay';

test('stays in sight, but never in front of what has the focus', async ({ page }) => {
  const header = page.getByRole('banner');
  const links = page.getByRole('main').getByRole('link');
  await page.goto('');
  await page.getByLabel('Import combat logs').setInputFiles(ONYXIA_FILE);
  await page.getByRole('link', { name: `Open ${ONYXIA_FILE.name}` }).click();
  await page.getByRole('link', { name: 'Kill' }).click();
  await page.getByRole('link', { name: 'Player analysis' }).click();
  await expect(page.getByRole('heading', { name: 'What went well' })).toBeVisible();
  await links.last().focus();
  await expect(header).toBeInViewport({ ratio: 1 });
  const covered: string[] = [];
  /** What has the focus, if it is still a part of the page and not of the header. */
  const findCovered = () =>
    header.evaluate((element) => {
      const focused = document.activeElement;
      if (!focused || element.contains(focused)) {
        return undefined;
      }
      const isCovered =
        focused.getBoundingClientRect().top < element.getBoundingClientRect().bottom;
      return { isCovered, name: focused.textContent };
    });
  // From the end of the page to its start, because the header is above what comes next then.
  for (let state = await findCovered(); state; state = await findCovered()) {
    covered.push(...(state.isCovered ? [state.name] : []));
    await page.keyboard.press('Shift+Tab');
  }
  expect(covered).toEqual([]);
  await test.step('scrolls away on a small screen, which has no room for it', async () => {
    await page.setViewportSize({ width: 390, height: 640 });
    await links.last().focus();
    await expect(header).not.toBeInViewport();
  });
});

test('leaves the whole window to a replay, so that a laptop shows all of it at once', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1470, height: 800 });
  await openReplay(page);
  await expect(page.getByRole('img', { name: /^The room of/ })).toBeVisible();
  const gaps = await page.locator('.stage').evaluate((stage) => {
    const boxOf = (selector: string) =>
      document.querySelector(selector)?.getBoundingClientRect() ?? new DOMRect(NaN, NaN);
    stage.scrollIntoView();
    return {
      headerToBosses: stage.getBoundingClientRect().top - boxOf('header').bottom,
      roomToControls: boxOf('app-replay-controls').top - boxOf('.view').bottom,
    };
  });
  expect(gaps.headerToBosses).toBeGreaterThanOrEqual(0);
  expect(gaps.roomToControls).toBeGreaterThanOrEqual(0);
});
