import type { FoundFight } from '../build-fight';
import { FightFinder } from '../fight-finder';
import { LogReader } from '../log-reader';

/** Reads the only fight of a log. */
export function readFight(...lines: string[]): FoundFight {
  const finder = new FightFinder();
  const reader = new LogReader();
  const fights = lines.map((line) => finder.add(line, reader.read(line)));
  const [fight, ...others] = [...fights, finder.finish()].filter((found) => found !== undefined);
  if (!fight || others.length > 0) {
    throw new Error('Expected a single fight');
  }
  return fight;
}
