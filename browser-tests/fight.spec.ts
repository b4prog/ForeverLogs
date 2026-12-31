import { expect, type Locator, type Page, test } from '@playwright/test';
import { at, hit, MAGE, OTHER_BOSS, unit, WIPE } from '../src/app/combat-log/testing/invented-log';
import { FILE, importFile } from './invented-file';

const COLUMNS = 'Damage Share Per second Hits Average hit Critical';

/**
 * Keeps the browser from opening a try, as another tab does while it stores a log. Gives a function that ends
 * that.
 */
async function holdTries(page: Page): Promise<() => Promise<void>> {
  const hold = await page.evaluateHandle(async () => {
    const database = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('foreverlogs');
      request.onsuccess = () => {
        resolve(request.result);
      };
    });
    const fights = database.transaction('fights', 'readwrite').objectStore('fights');
    const hold = { isOver: false };
    // The other requests wait for as long as this one always has a next one.
    const goOn = () => {
      if (hold.isOver) {
        database.close();
      } else {
        fights.count().onsuccess = goOn;
      }
    };
    goOn();
    return hold;
  });
  return () =>
    hold.evaluate((hold) => {
      hold.isOver = true;
    });
}

/** Imports the file, then opens the kill from its log. */
async function openKill(page: Page, file = FILE): Promise<void> {
  const heading = page.getByRole('heading', { level: 1 });
  await importFile(page, file);
  await page.getByRole('link', { name: 'The Deeps' }).click();
  await expect(heading).toHaveText('The Deeps');
  // Anywhere on its row.
  await page.getByRole('listitem').filter({ hasText: 'Kill' }).click();
  await expect(heading).toHaveText('Frost Warden, kill');
}

test('shows the damage of a try, and of a part of it', async ({ page }) => {
  const chart = page.getByRole('img', { name: /^Damage per second/ });
  const expectRows = (...rows: string[]) =>
    expect(page.getByRole('row')).toHaveText(rows, { useInnerText: true });
  await test.step('open a try from its log', async () => {
    await openKill(page);
    await expectRows(
      `Player ${COLUMNS}`,
      'Ilvara Dawnwhisper Mage 700 70.0% 10.8 1 700 0.0%',
      'Morthan Duskweaver Warlock 300 30.0% 4.6 1 300 0.0%',
      'Total 1,000 100.0% 15.4 2 500 0.0%',
    );
  });
  await test.step('drag over a part of the fight', async () => {
    const width = await chart.evaluate((element) => element.clientWidth);
    await chart.dragTo(chart, {
      sourcePosition: { x: 0.25 * width, y: 80 },
      targetPosition: { x: 0.69 * width, y: 80 },
    });
    await expect(page.getByText('0:16 to 0:45')).toBeVisible();
    await expectRows(
      `Player ${COLUMNS}`,
      'Ilvara Dawnwhisper Mage 700 100.0% 24.1 1 700 0.0%',
      'Total 700 100.0% 24.1 1 700 0.0%',
    );
  });
  await test.step('move the start with the keyboard, and refresh the page', async () => {
    await page.getByRole('slider', { name: 'Start' }).press('ArrowRight');
    await expect(page).toHaveURL(/\?from=17&to=45$/);
    await page.reload();
    await expect(page.getByText('0:17 to 0:45')).toBeVisible();
  });
  await test.step('open the abilities of a player, and go back', async () => {
    await page.getByRole('link', { name: 'Ilvara Dawnwhisper' }).click();
    await expectRows(
      `Ability ${COLUMNS}`,
      'Frostbolt 700 100.0% 25.0 1 700 0.0%',
      'Total 700 100.0% 25.0 1 700 0.0%',
    );
    await expect(page.getByRole('region', { name: /^Damage done by ability/ })).toBeFocused();
    await page.goBack();
    await expect(page.getByRole('link', { name: 'Ilvara Dawnwhisper' })).toBeVisible();
    await expect(page.getByText('0:17 to 0:45')).toBeVisible();
  });
  await test.step('show the whole fight again', async () => {
    await page.getByRole('button', { name: 'Show whole fight' }).click();
    await expect(page.getByRole('row')).toHaveCount(4);
    await expect(page).toHaveURL(/\/logs\/\d+\/1$/);
  });
});

test('stays where it is on the page when the visitor switches to another try', async ({ page }) => {
  const fights = page.getByRole('navigation', { name: 'Fights against this boss' });
  // The wipe has two bosses, so its result is longer than the one of the kill.
  const [end, hitOnOther] = [at(120, WIPE), at(100, hit(unit(MAGE), unit(OTHER_BOSS)))];
  const lines = FILE.buffer.toString().replace(end, `${hitOnOther}\r\n${end}`);
  // The window has room for this result on a single line, even if the font of the computer is a wide one.
  await openKill(page, { ...FILE, buffer: Buffer.from(lines) });
  for (const view of ['Damage done', 'Replay']) {
    await test.step(view, async () => {
      await page.getByRole('link', { name: view }).click();
      await expect(page.getByRole('heading', { level: 2, name: view })).toBeVisible();
      // The title is still in sight. Without it, the browser would hide that something above the links moves.
      const scroll = () =>
        page.evaluate(() => {
          window.scrollTo(0, 100);
          return window.scrollY;
        });
      // The page is too short for that until the room of the replay is open.
      await expect.poll(scroll).toBe(100);
      const place = await fights.boundingBox();
      for (const name of ['Try 1', 'Kill']) {
        await fights.getByRole('link', { name }).click();
        await expect(page).toHaveTitle(new RegExp(`^Frost Warden, ${name.toLowerCase()}, `));
        await expect(page.locator('[inert]')).toHaveCount(0);
        expect(await fights.boundingBox()).toEqual(place);
      }
    });
  }
});

test('keeps the clicks and the focus out of a try while the next one opens', async ({ page }) => {
  const heading = page.getByRole('heading', { level: 1 });
  const nobodyDied = page.getByText('Nobody died in this try.');
  await openKill(page);
  await page.getByRole('link', { name: 'Deaths' }).click();
  const death = page.getByRole('button', { name: 'Morthan Duskweaver' });
  await death.click();
  await test.step('click on a link of the kill, which would lead to a moment of it', async () => {
    const endHold = await holdTries(page);
    await page.getByRole('link', { name: 'Try 1' }).click();
    await expect(heading).toHaveText('Frost Warden, try 1');
    // Presses the mouse on the link, even if nothing happens then.
    await page.getByText('Watch it in the replay').click({ force: true });
    await endHold();
    await expect(nobodyDied).toBeVisible();
    await expect(page).toHaveURL(/\/0\?show=deaths$/);
  });
  await test.step('go back from the kill while something in it has the focus', async () => {
    await page.getByRole('link', { name: 'Kill' }).click();
    await death.focus();
    const endHold = await holdTries(page);
    await page.goBack();
    await expect(heading).toHaveText('Frost Warden, try 1');
    await expect(page.getByRole('link', { name: 'Deaths' })).toBeFocused();
    await endHold();
    await expect(nobodyDied).toBeVisible();
    await expect(page.getByRole('link', { name: 'Deaths' })).toBeFocused();
  });
});

test('never hides the title that has the focus behind the names, on a narrow screen', async ({
  page,
}) => {
  const lines = FILE.buffer.toString().replaceAll('Morthan-Duskweaver', 'Bartholomew-Quickthistle');
  await openKill(page, { ...FILE, buffer: Buffer.from(lines) });
  await page.setViewportSize({ width: 320, height: 640 });
  // Too long for a single line there.
  await expect(page.getByRole('link', { name: 'Bartholomew Quickthistle' })).toBeVisible();
  const titles = page.getByRole('columnheader').getByRole('button');
  await titles.first().focus();
  /** The titles that a visitor sees while going through all of them with a key. */
  const goThrough = async (key: string) => {
    const seen: string[] = [];
    for (let count = await titles.count(); count > 1; count--) {
      await page.keyboard.press(key);
      const title = page.locator(':focus');
      const isOnTop = await title.evaluate((element) => {
        const { left, top, width, height } = element.getBoundingClientRect();
        const hits = [0.1, 0.9].map((part) =>
          document.elementFromPoint(left + part * width, top + height / 2),
        );
        return hits.every((hit) => hit === element);
      });
      seen.push(...(isOnTop ? [await title.innerText()] : []));
    }
    return seen;
  };
  const others = ['Damage', 'Share', 'Per second', 'Hits', 'Average hit', 'Critical'];
  expect(await goThrough('Tab')).toEqual(others);
  expect(await goThrough('Shift+Tab')).toEqual([...others.slice(0, -1).reverse(), 'Player']);
  const namesOverNumbers = await page.getByRole('rowheader').evaluateAll((names) => {
    const tooWide = names.filter(({ clientWidth, scrollWidth }) => scrollWidth > clientWidth);
    return tooWide.map(({ textContent }) => textContent);
  });
  expect(namesOverNumbers).toEqual([]);
});

test('lets nothing shine through the names while the table is scrolled', async ({ page }) => {
  await openKill(page);
  await page.setViewportSize({ width: 320, height: 640 });
  const table = page.getByRole('region', { name: /^Damage done by player/ });
  const names = page.getByRole('rowheader');
  const [glass, solid] = [/^rgba\(0, 0, 0, 0\)$/, /^rgb\(/];
  for (const [distance, background] of [
    [0, glass],
    [40, solid],
    [0, glass],
  ] as const) {
    await table.evaluate((element, left) => {
      element.scrollTo(left, 0);
    }, distance);
    for (const name of await names.all()) {
      await expect(name).toHaveCSS('background-color', background);
    }
  }
});

test('sorts by a title that is partly out of sight, with the mouse', async ({ page }) => {
  await openKill(page);
  await page.setViewportSize({ width: 320, height: 640 });
  const column = page.getByRole('columnheader', { name: 'Average hit' });
  const title = column.getByRole('button');
  // Leaves only the start of the title in sight.
  await title.evaluate((button) => {
    button.scrollIntoView({ inline: 'end' });
    button.closest('[role=region]')?.scrollBy(-button.clientWidth, 0);
  });
  await expect(title).toBeInViewport();
  await expect(title).not.toBeInViewport({ ratio: 1 });
  // It must not move when the mouse presses it, or the click misses it. The click of a locator would try again.
  const box = await title.boundingBox();
  await page.mouse.click((box?.x ?? 0) + 4, (box?.y ?? 0) + 10);
  await expect(column).toHaveAttribute('aria-sort', 'descending');
});

test('shows when the enemies had a debuff, right under the same times of the chart', async ({
  page,
}) => {
  const chart = page.getByRole('img', { name: /^Active debuffs/ });
  const timeline = page.getByRole('slider', { name: 'Sunder Armor: 0:19 to 0:45' });
  /** Where something is from left to right, in pixels. */
  const sidesOf = (locator: Locator) =>
    locator.evaluate((element) => {
      const { left, right } = element.getBoundingClientRect();
      return [Math.round(left), Math.round(right)];
    });
  await openKill(page);
  await page.getByRole('link', { name: 'Debuffs' }).click();
  await expect(page.getByRole('row').nth(1)).toHaveText('Sunder Armor 39.2% 1 1', {
    useInnerText: true,
  });
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await sidesOf(timeline)).toEqual(await sidesOf(chart));
  }
  await test.step('read it with a pointer', async () => {
    const [left = 0, right = 0] = await sidesOf(timeline);
    // The slider leaves the pointer to what is around it.
    const strip = timeline.locator('..');
    await strip.hover({ position: { x: (right - left) / 2, y: 5 } });
    await expect(page.getByText('1 active from 0:19 to 0:45')).toBeVisible();
    await strip.hover({ position: { x: right - left - 1, y: 5 } });
    // It does not get wider than the timeline, or the table would scroll.
    const [, end] = await sidesOf(page.getByText('0 active from 0:45 to 1:05'));
    expect(end).toBeLessThanOrEqual(right);
  });
  await test.step('read it with the keyboard', async () => {
    await page.getByRole('link', { name: 'Sunder Armor' }).focus();
    await page.keyboard.press('Tab');
    await expect(timeline).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByText('1 active from 0:19 to 0:45')).toBeVisible();
    await expect(timeline).toHaveValue('19.5');
    await page.keyboard.press('End');
    await expect(page.getByText('0 active from 0:45 to 1:05')).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.getByText('0 active from 0:45 to 1:05')).toBeHidden();
  });
});

test('has room for what a timeline tells, also on a narrow screen', async ({ page }) => {
  await openKill(page);
  await page.getByRole('link', { name: 'Casts' }).click();
  await expect(page.getByRole('row').nth(1)).toHaveText('Ilvara Dawnwhisper Mage 2 1.8 0', {
    useInnerText: true,
  });
  // The slider leaves the pointer to what is around it.
  const strip = page.getByRole('slider', { name: 'Ilvara Dawnwhisper: 0:05, 0:05' }).locator('..');
  const reading = page.getByText('0:05 Arcane Intellect on Morthan Duskweaver and 1 more');
  const nextLink = page.getByRole('link', { name: 'Morthan Duskweaver' });
  /** In whole pixels. */
  const boxOf = (locator: Locator) =>
    locator.evaluate((element) => {
      const { top, bottom, left } = element.getBoundingClientRect();
      return { top: Math.round(top), bottom: Math.round(bottom), left: Math.round(left) };
    });
  for (const [width, isSingleLine] of [
    [1280, true],
    [320, false],
  ] as const) {
    await page.setViewportSize({ width, height: 800 });
    await strip.hover();
    const { top, bottom, left } = await boxOf(reading);
    expect(bottom - top === 15).toBe(isSingleLine);
    expect(left).toBeGreaterThanOrEqual((await boxOf(strip)).left);
    // The next row moves down if it has to. The text never covers it.
    expect(bottom).toBeLessThanOrEqual((await boxOf(nextLink)).top);
    await page.mouse.move(0, 0);
    await expect(reading).toBeHidden();
  }
});

test('shows what led to a death, also after a refresh', async ({ page }) => {
  const recap = page.getByRole('table', { name: 'The last 10 seconds of Morthan Duskweaver' });
  await openKill(page);
  await page.getByRole('link', { name: 'Deaths' }).click();
  // Anywhere on its row.
  await page.getByRole('listitem').filter({ hasText: 'Melee from Frost Warden' }).click();
  await expect(recap.getByRole('row')).toHaveText(
    [
      'Before death Ability Change Health',
      '2.0 s Frostbolt from Frost Warden −660 240 24.0%',
      '0.0 s Melee from Frost Warden 160 overkill −240 0 0.0%',
    ],
    { useInnerText: true },
  );
  await page.reload();
  await expect(recap).toBeVisible();
});

test('has a tab for each player, or a list of them on a narrow screen', async ({ page }) => {
  const [name, tabs] = [
    page.getByRole('heading', { level: 3 }),
    page.getByRole('navigation', { name: 'Players' }),
  ];
  const list = page.getByRole('combobox', { name: 'Player' });
  await openKill(page);
  await page.getByRole('link', { name: 'Player analysis' }).click();
  await expect(name).toHaveText('Ilvara Dawnwhisper');
  await expect(list).toBeHidden();
  await tabs.getByRole('link', { name: 'Morthan' }).click();
  await expect(name).toHaveText('Morthan Duskweaver');
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(tabs).toBeHidden();
  // The warlock died after 20 of 65 seconds.
  await page.getByRole('slider', { name: 'Staying alive: dead 0:20 to 1:05' }).press('End');
  await expect(page.getByText('0:20 to 1:05 dead')).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await list.selectOption('Ilvara Dawnwhisper');
  await expect(name).toHaveText('Ilvara Dawnwhisper');
  await page.reload();
  await expect(name).toHaveText('Ilvara Dawnwhisper');
});

test('plays a try in the room of all tries, also on a narrow screen', async ({ page }) => {
  const drawing = page.getByRole('img', { name: 'The room of Frost Warden, 64 by 25 yards' });
  const scale = page.locator('.sizes > .bar');
  const mage = page.locator('app-unit-marks .player').first();
  const time = page.getByRole('slider', { name: 'Time' });
  /** Where something is, in pixels. */
  const boxOf = (locator: Locator) =>
    locator.evaluate((element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      return { left, top, width, height };
    });
  await openKill(page);
  await page.getByRole('link', { name: 'Replay' }).click();
  await expect(drawing).toBeVisible();
  // The drawing has 5 yards more on each side.
  const [west = 0, north = 0, width = 0, height = 0] =
    (await drawing.getAttribute('viewBox'))?.split(' ').map(Number) ?? [];
  expect([width, height]).toEqual([74, 35]);
  for (const screenWidth of [1280, 320]) {
    await page.setViewportSize({ width: screenWidth, height: 800 });
    const room = await boxOf(drawing);
    const pixelsPerYard = room.width / width;
    expect((await boxOf(scale)).width / pixelsPerYard).toBeCloseTo(20);
    // The log has the mage 1 yard to the north and 2 yards to the west.
    const sign = await boxOf(mage);
    const center = [sign.left + sign.width / 2, sign.top + sign.height / 2];
    expect(center[0]).toBeCloseTo(room.left + (-2 - west) * pixelsPerYard, 0);
    expect(center[1]).toBeCloseTo(room.top + (-1 - north) * pixelsPerYard, 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(screenWidth);
  }
  await test.step('play it, pause it, and refresh the page', async () => {
    await page.getByRole('radio', { name: '4×' }).check();
    await page.getByRole('button', { name: 'Play' }).click();
    await expect(page.getByText(/^0:0[1-9] \/ 1:05$/)).toBeVisible();
    await page.getByRole('button', { name: 'Pause' }).click();
    await expect(page).toHaveURL(/\?show=replay&at=[\d.]+$/);
    const value = await time.inputValue();
    await page.reload();
    await expect(time).toHaveValue(value);
  });
});

test('zooms into the room of a replay, and gives it the place of the panels', async ({ page }) => {
  await openKill(page);
  await page.getByRole('link', { name: 'Replay' }).click();
  const drawing = page.getByRole('img', { name: /^The room of/ });
  const view = page.locator('.view');
  const raid = page.getByRole('button', { name: /^(Minimize|Show) the raid$/ });
  const boxOf = async (locator: Locator) => {
    const box = await locator.boundingBox();
    return box ?? { x: 0, y: 0, width: 0, height: 0 };
  };
  /** What the drawing has at this point of the window, as a part of its width and height. */
  const partAt = async (x: number, y: number) => {
    const box = await boxOf(drawing);
    return [(x - box.x) / box.width, (y - box.y) / box.height];
  };
  const middle = async () => {
    const { x, y, width, height } = await boxOf(view);
    return partAt(x + width / 2, y + height / 2);
  };
  const isNear = (part: number[], other: number[]) =>
    part.every((value, index) => Math.abs(value - (other[index] ?? NaN)) < 0.01);
  await expect(drawing).toBeVisible();
  await view.evaluate((element) => {
    element.scrollIntoView();
  });
  const whole = await boxOf(drawing);
  const { x, y, width, height } = await boxOf(view);
  const point = [x + 0.7 * width, y + 0.6 * height] as const;
  await test.step('zoom in where the mouse is', async () => {
    const part = await partAt(...point);
    await page.mouse.move(...point);
    await page.keyboard.down('Control');
    for (let turn = 0; turn < 4; turn += 1) {
      await page.mouse.wheel(0, -100);
    }
    await page.keyboard.up('Control');
    await expect(page.getByRole('button', { name: '272%' })).toBeVisible();
    await expect.poll(async () => isNear(await partAt(...point), part)).toBe(true);
    expect((await boxOf(view)).height).toBeCloseTo(height, 0);
  });
  await test.step('drag the room', async () => {
    const before = await boxOf(drawing);
    await page.mouse.down();
    await page.mouse.move(point[0] - 50, point[1] - 20, { steps: 5 });
    await page.mouse.up();
    const after = await boxOf(drawing);
    expect([after.x - before.x, after.y - before.y].map(Math.round)).toEqual([-50, -20]);
    await expect(page).not.toHaveURL(/player=/);
  });
  await test.step('minimize both panels, with the same place in the middle', async () => {
    await page.getByRole('button', { name: 'Minimize the journal' }).click();
    const before = await middle();
    await raid.click();
    await expect.poll(async () => (await boxOf(view)).width).toBeGreaterThan(width + 100);
    await expect.poll(async () => isNear(await middle(), before)).toBe(true);
  });
  await test.step('zoom in at a corner, and keep that place with the raid', async () => {
    await view.evaluate((element) => {
      element.scrollTo(0, 0);
    });
    const corner = await boxOf(view);
    // The view does not scroll if its very corner stays in place. That corner is round, so no mouse gets there.
    const turn = { ctrlKey: true, deltaY: -100, clientX: corner.x, clientY: corner.y };
    for (let count = 0; count < 3; count += 1) {
      await view.dispatchEvent('wheel', turn);
    }
    await expect(page.getByRole('button', { name: '575%' })).toBeVisible();
    const before = await middle();
    await raid.click();
    await expect.poll(async () => (await boxOf(view)).width).toBeLessThan(corner.width - 100);
    await expect.poll(async () => isNear(await middle(), before)).toBe(true);
    await raid.click();
    await expect.poll(async () => (await boxOf(view)).width).toBeCloseTo(corner.width, 0);
  });
  await test.step('go back to the whole room, which is larger now', async () => {
    await page.getByRole('button', { name: 'show the whole room' }).click();
    await expect
      .poll(async () => (await boxOf(drawing)).width)
      .toBeLessThanOrEqual((await boxOf(view)).width + 1);
    expect((await boxOf(drawing)).width).toBeGreaterThan(whole.width);
  });
});

test('lists what the chosen boss did so far, below the panels or below the room', async ({
  page,
}) => {
  await openKill(page);
  await page.getByRole('link', { name: 'Replay' }).click();
  const list = page.getByRole('table', { name: 'Damage done by Frost Warden' });
  const panels = page.locator('.panels');
  const stage = page.locator('.stage');
  /** Tells whether the list starts right below another box, with the same left edge. */
  const isBelow = async (locator: Locator) => {
    const [box, other] = [
      await page.locator('app-output-list').boundingBox(),
      await locator.boundingBox(),
    ];
    const gap = (box?.y ?? NaN) - (other?.y ?? NaN) - (other?.height ?? NaN);
    return box?.x === other?.x && Math.abs(gap - 16) < 1;
  };
  await page.getByRole('button', { name: /^Frost Warden/ }).click();
  await expect(page.getByText('No damage so far.')).toBeVisible();
  await page.getByRole('slider', { name: 'Time' }).fill('20000');
  await expect(list.getByRole('row')).toHaveText(
    [
      'Ability Damage Per second Share',
      'Frostbolt 660 33.0 62.3%',
      'Melee 400 20.0 37.7%',
      'Total 1,060 53.0',
    ],
    { useInnerText: true },
  );
  expect(await isBelow(panels)).toBe(true);
  await page.getByRole('button', { name: 'Minimize the raid' }).click();
  await page.getByRole('button', { name: 'Minimize the journal' }).click();
  await expect.poll(() => isBelow(stage)).toBe(true);
  await page.setViewportSize({ width: 320, height: 800 });
  await expect.poll(() => isBelow(panels)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
