import { expect, type Page } from '@playwright/test';
import {
  at,
  BOSS,
  cast,
  castStart,
  combatantInfo,
  death,
  debuff,
  header,
  hit,
  KILL,
  MAGE,
  meleeLanded,
  START,
  unit,
  WARLOCK,
  WIPE,
} from '../src/app/combat-log/testing/invented-log';

const [mage, warlock, boss] = [unit(MAGE), unit(WARLOCK), unit(BOSS)];

/**
 * A wipe, then a kill that takes 65 seconds. The warlock dies in it, the boss has a debuff, and both players
 * cast something. The mage is at the other end of the room in the wipe.
 */
const LINES = [
  at(0, header()),
  at(1, 'ZONE_CHANGE,3052,"The Deeps",243'),
  at(60, START),
  at(80, cast(mage, { x: 20, y: 60 })),
  at(90, hit(mage, boss, { health: 420 })),
  at(120, WIPE),
  at(300, START),
  at(300, combatantInfo(MAGE, 1482)),
  at(300, combatantInfo(WARLOCK, 1490)),
  at(305, cast(mage, {}, { target: warlock })),
  at(305, cast(mage, {}, { target: mage })),
  at(306, castStart(warlock)),
  at(310, hit(warlock, boss, { health: 700 }, { amount: 300, spell: '17483,"Shadow Bolt",32' })),
  at(318, hit(boss, warlock, { health: 240 }, { amount: 660 })),
  at(319.5, debuff('APPLIED', mage, boss)),
  at(320, meleeLanded(boss, warlock, { amount: 400, overkill: 160 }, { health: 0 })),
  at(320, death(warlock)),
  at(330, hit(mage, boss, { health: 0 }, { amount: 700 })),
  at(345, debuff('REMOVED', mage, boss)),
  at(365, KILL),
];

export const FILE = {
  name: 'WoWCombatLog-122426_200000.txt',
  mimeType: 'text/plain',
  buffer: Buffer.from(LINES.map((line) => `${line}\r\n`).join('')),
};

/** Opens the site and imports the file. */
export async function importFile(page: Page, file = FILE): Promise<void> {
  await page.goto('');
  await page.getByLabel('Import combat logs').setInputFiles(file);
  const status = page.getByRole('status').filter({ hasText: file.name });
  await expect(status).toContainText('Imported: 2 tries, 1 kill.');
}
