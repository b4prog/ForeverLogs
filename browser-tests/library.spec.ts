import { expect, test } from '@playwright/test';
import { importFile } from './invented-file';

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
