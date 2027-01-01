import { expect, type Page, test } from '@playwright/test';
import { PHYSICAL } from '../src/app/combat-log/school';
import {
  at,
  BOSS,
  cast,
  death,
  header,
  hit,
  KILL,
  MAGE,
  meleeLanded,
  shield,
  START,
  unit,
  WARLOCK,
  WIPE,
} from '../src/app/combat-log/testing/invented-log';
import { FILE, importFile } from './invented-file';
import { ICON_HOSTS, openFile, share } from './shared-file';

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

/** The warlock has the attention of the boss in this kill, dies at 20 seconds and comes back. */
const LINES = [
  at(0, header()),
  at(1, 'ZONE_CHANGE,3052,"The Deeps",243'),
  at(60, START),
  at(120, WIPE),
  at(300, START),
  at(301, cast(mage, { health: 1000 })),
  ...Array.from({ length: 12 }, (_, index) =>
    at(302 + index, meleeLanded(boss, warlock, { amount: 50, school: PHYSICAL }, { health: 900 })),
  ),
  // The site does not know this one.
  at(314, `SPELL_AURA_APPLIED,${mage},${warlock},7777,"Invented Blessing",64,BUFF`),
  at(315, shield('APPLIED', mage, warlock, 500)),
  at(318, hit(boss, warlock, { health: 640 }, { amount: 260 })),
  at(319, shield('REMOVED', mage, warlock, 240)),
  at(320, hit(boss, warlock, { health: 0 }, { amount: 900, overkill: 260 })),
  at(320.02, death(warlock)),
  at(330, `SPELL_RESURRECT,${mage},${warlock},20484,"Rebirth",8`),
  at(336, cast(warlock, { health: 400 })),
  at(350, hit(boss, mage, { health: 700 }, { amount: 300 })),
  at(365, KILL),
];

const TANK_FILE = { ...FILE, buffer: Buffer.from(LINES.map((line) => `${line}\r\n`).join('')) };

/** Opens the survivability of the tank in the kill. */
async function openSurvivability(page: Page): Promise<void> {
  await importFile(page, TANK_FILE);
  await page.getByRole('link', { name: 'The Deeps' }).click();
  await page.getByRole('link', { name: 'Kill' }).click();
  await page.getByRole('link', { name: 'Survivability' }).click();
  await expectTank(page);
}

async function expectTank(page: Page): Promise<void> {
  await expect(page.getByRole('combobox', { name: 'Player' }).locator('option:checked')).toHaveText(
    'Morthan Duskweaver',
  );
}

/** Checks which part of the fight the timeline shows. */
async function expectRange(page: Page, range: string): Promise<void> {
  await expect(page.getByRole('img', { name: `The timeline shows ${range}` })).toBeVisible();
}

test('reviews a death in a shared file without a connection', async ({ page, browser }) => {
  await openSurvivability(page);
  const path = await share(page, 'try');
  const shared = await openFile(browser, path);
  const inspector = shared.page.getByRole('complementary', { name: 'Frostbolt' });
  const pinned = shared.page.getByRole('region', { name: 'Pinned' });
  await test.step('find the tank and the death', async () => {
    await shared.page.getByRole('link', { name: 'Survivability' }).click();
    await expectTank(shared.page);
    await shared.page.getByRole('button', { name: 'Death at 0:20' }).click();
    await expectRange(shared.page, '0:10 to 0:24');
    await expect(inspector.getByRole('status')).toHaveText(
      '0:20.000, 900 damage, no protection seen',
    );
    await expect(
      shared.page.getByRole('heading', { name: 'The last seconds before the death at 0:20' }),
    ).toBeVisible();
  });
  await test.step('see a protection of the catalog at the hit before it', async () => {
    await shared.page.getByRole('button', { name: 'Previous hit' }).click();
    await expect(inspector.getByRole('listitem').first()).toContainText('Power Word: Shield');
    await expect(inspector.getByRole('listitem').first()).toContainText('Confirmed in logs');
    await expect(shared.page.getByRole('region', { name: 'From other players' })).toContainText(
      'Power Word: Shield',
    );
  });
  await test.step('zoom', async () => {
    await shared.page.getByRole('button', { name: 'Whole fight' }).click();
    await shared.page.getByRole('button', { name: 'Zoom in' }).click();
    await expectRange(shared.page, '0:02 to 0:35');
    await expect(shared.page).toHaveURL(/from=2&/);
  });
  await test.step('pin a buff that the catalog does not have', async () => {
    await shared.page.getByRole('searchbox').fill('invented');
    await shared.page.getByRole('button', { name: 'Pin Invented Blessing, ID 7777' }).click();
    await expect(pinned).toContainText('Invented Blessing');
  });
  await test.step('choose another player', async () => {
    await shared.page.getByRole('combobox', { name: 'Player' }).selectOption('Ilvara Dawnwhisper');
    await expect(shared.page.getByText('Deaths in this try')).toBeVisible();
    await expect(shared.page.getByRole('button', { name: /^Death/ })).toHaveCount(0);
    await shared.page.goBack();
    await expectTank(shared.page);
  });
  await test.step('reload, which keeps all of that', async () => {
    await shared.page.reload();
    await expectTank(shared.page);
    await expectRange(shared.page, '0:02 to 0:35');
    await expect(pinned).toContainText('Invented Blessing');
    await shared.page.getByRole('button', { name: 'Unpin Invented Blessing, ID 7777' }).click();
    await expect(pinned).toHaveCount(0);
  });
  expect(shared.errors).toEqual([]);
  expect([...shared.contacted].filter((host) => !ICON_HOSTS.includes(host))).toEqual([]);
});

test('zooms with the mouse and the keyboard, and leads to the replay', async ({ page }) => {
  const plot = page.getByRole('img', { name: /^Health: / });
  await openSurvivability(page);
  await test.step('drag over a part of the timeline', async () => {
    const { width = 0, height = 0 } = (await plot.boundingBox()) ?? {};
    await plot.dragTo(plot, {
      sourcePosition: { x: 0.21 * width, y: height / 2 },
      targetPosition: { x: 0.59 * width, y: height / 2 },
    });
    await expectRange(page, '0:13 to 0:39');
  });
  await test.step('open the death with the keyboard', async () => {
    await page.getByRole('button', { name: 'Death at 0:20' }).focus();
    await page.keyboard.press('Enter');
    await expectRange(page, '0:10 to 0:24');
  });
  await test.step('move the start with the keyboard', async () => {
    await page.getByRole('slider', { name: 'Start' }).press('ArrowRight');
    await expectRange(page, '0:11 to 0:24');
    await expect(page).toHaveURL(/from=11&/);
  });
  await test.step('watch the hit in the replay', async () => {
    await page.getByRole('link', { name: 'Watch it in the replay' }).click();
    await expect(page.getByText('0:20 / 1:05')).toBeVisible();
    await page.goBack();
    await expectRange(page, '0:11 to 0:24');
  });
});

test('fits into a narrow window', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openSurvivability(page);
  await page.getByRole('button', { name: 'Death at 0:20' }).click();
  await expectRange(page, '0:10 to 0:24');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});
