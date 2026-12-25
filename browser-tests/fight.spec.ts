import { expect, test } from '@playwright/test';
import { importFile } from './invented-file';

const COLUMNS = 'Damage Share Per second Hits Average hit Critical';

test('shows the damage of a try, and of a part of it', async ({ page }) => {
  const chart = page.getByRole('img', { name: /^Damage per second/ });
  const expectRows = (...rows: string[]) =>
    expect(page.getByRole('row')).toHaveText(rows, { useInnerText: true });
  await test.step('open a try from its log', async () => {
    await importFile(page);
    await page.getByRole('link', { name: 'The Deeps' }).click();
    // Anywhere on its row.
    await page.getByRole('listitem').filter({ hasText: 'Kill' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Frost Warden, try 2');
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
