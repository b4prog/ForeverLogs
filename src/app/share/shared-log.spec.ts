import { packFight } from '../combat-log/pack-fight';
import { at, BOSS, hit, KILL, MAGE, START, unit, WIPE } from '../combat-log/testing/invented-log';
import { readFight } from '../combat-log/testing/read-fight';
import { summarize } from '../library/stored-log';
import { openSharedFight, readSharedLog, writeSharedLog } from './shared-log';

describe('the log in a shared file', () => {
  const wipe = readFight(at(60, START), at(120, WIPE));
  const kill = readFight(at(300, START), at(365, KILL));
  const fights = [wipe, kill].map(({ fight }) => summarize(fight));
  const log = { startTime: 1, fileSize: 2, fights };

  /** Reads a page with these elements, as the browser does when somebody opens the file. */
  function openPage(...elements: string[]): Document {
    const page = `<!doctype html><body>${elements.join('')}<p>The end</p></body>`;
    return new DOMParser().parseFromString(page, 'text/html');
  }

  it('is the same as in the browser that shared it', async () => {
    const page = openPage(...writeSharedLog(log, await Promise.all([wipe, kill].map(packFight))));
    expect(readSharedLog(page)).toEqual(log);
    expect(await openSharedFight(page, 0)).toEqual(wipe.fight);
    expect(await openSharedFight(page, 1)).toEqual(kill.fight);
  });

  it('has each byte of a long fight', async () => {
    const hits = Array.from({ length: 8000 }, (_, index) => {
      const amount = (index * 7919) % 10_007;
      return at(60 + index / 200, hit(unit(MAGE), unit(BOSS), { health: amount * 3 }, { amount }));
    });
    const long = readFight(at(60, START), ...hits, at(120, WIPE));
    const packed = await packFight(long);
    // So it does not fit into a single piece.
    expect(packed.byteLength).toBeGreaterThan(70_000);
    expect(await openSharedFight(openPage(...writeSharedLog(log, [packed])), 0)).toEqual(
      long.fight,
    );
  });

  it('cannot add anything to the page, whatever its names are', () => {
    const name = '</script><script>alert(1)</script><!-- <script> \u2028 &lt; "Ilvará"';
    const page = openPage(
      ...writeSharedLog({ ...log, fights: [{ ...summarize(wipe.fight), name }] }, []),
    );
    expect(readSharedLog(page).fights[0]?.name).toBe(name);
    expect(page.scripts).toHaveLength(1);
    expect(page.querySelector('p')?.textContent).toBe('The end');
  });

  it('is missing in any other page', async () => {
    expect(() => readSharedLog(openPage())).toThrow('This page does not have a log');
    const page = openPage(...writeSharedLog(log, []));
    await expect(openSharedFight(page, 0)).rejects.toThrow('This page does not have this fight');
  });
});
