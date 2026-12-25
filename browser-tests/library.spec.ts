import { expect, test } from '@playwright/test';
import {
  at,
  BOSS,
  header,
  hit,
  KILL,
  MAGE,
  START,
  unit,
  WIPE,
} from '../src/app/combat-log/testing/invented-log';

const LINES = [
  at(0, header()),
  at(1, 'ZONE_CHANGE,3052,"The Deeps",243'),
  at(60, START),
  at(90, hit(unit(MAGE), unit(BOSS), { health: 420 })),
  at(120, WIPE),
  at(300, START),
  at(330, hit(unit(MAGE), unit(BOSS), { health: 0 })),
  at(365, KILL),
];

const FILE = {
  name: 'WoWCombatLog-122426_200000.txt',
  mimeType: 'text/plain',
  buffer: Buffer.from(LINES.map((line) => `${line}\r\n`).join('')),
};

test('imports a log, opens it and deletes it', async ({ page }) => {
  const rows = page.getByRole('listitem');
  const log = rows.filter({ hasText: 'The Deeps' });
  const question = page.getByRole('dialog', { name: 'Delete this log?' });
  await test.step('import a file', async () => {
    await page.goto('');
    await page.getByLabel('Import combat logs').setInputFiles(FILE);
    const status = page.getByRole('status').filter({ hasText: FILE.name });
    await expect(status).toContainText('Imported: 2 tries, 1 kill.');
    await expect(log).toContainText('December 24, 2026 at 20:00');
  });
  await test.step('open the log, which stays in the browser', async () => {
    await log.getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Deeps');
    await page.reload();
    await expect(page).toHaveTitle('The Deeps, December 24, 2026 at 20:00 - ForeverLogs');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText('Frost Warden');
    await expect(rows).toHaveText(
      ['Try 1 20:01 1 min 0 s Wipe 42% left', 'Try 2 20:05 1 min 5 s Kill'],
      { useInnerText: true },
    );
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
