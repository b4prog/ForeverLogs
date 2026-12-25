import type { FoundFight } from './build-fight';
import type { Fight } from './fight';
import { FightFinder } from './fight-finder';
import { type FightContext, LogHistory } from './log-history';
import { LogReader } from './log-reader';

const FORMAT = 'gzip';

/** The context as JSON, which does not have maps. */
interface ContextJson extends Omit<FightContext, 'owners'> {
  owners: [guid: string, ownerGuid: string][];
}

/**
 * Packs a fight into what the site stores: its context as JSON, then its lines as the log has them,
 * all compressed.
 *
 * The lines still have everything that the site does not read yet. So a later version can read more of
 * the logs that visitors already have, and `unpackFight` has to keep reading what this one stored.
 */
export function packFight({ fight, lines }: FoundFight): Promise<ArrayBuffer> {
  const { instanceId, instanceName, players, owners, auras, markers } = fight;
  const context: ContextJson = {
    instanceId,
    instanceName,
    players,
    owners: [...owners],
    auras,
    markers,
  };
  const text = [JSON.stringify(context), ...lines].join('\n');
  return transform(text, new CompressionStream(FORMAT)).arrayBuffer();
}

export async function unpackFight(bytes: ArrayBuffer): Promise<Fight> {
  const text = await transform(bytes, new DecompressionStream(FORMAT)).text();
  const [context = '', ...lines] = text.split('\n');
  const fight = findFight(readContext(context), lines);
  if (!fight) {
    throw new Error('There is no fight in these bytes');
  }
  return fight;
}

/** Passes something through a stream. The response gives the result as bytes or as text. */
function transform(body: BodyInit, stream: CompressionStream | DecompressionStream): Response {
  return new Response(new Response(body).body?.pipeThrough(stream));
}

function readContext(json: string): FightContext {
  const context = JSON.parse(json) as ContextJson;
  return { ...context, owners: new Map(context.owners) };
}

function findFight(context: FightContext, lines: string[]): Fight | undefined {
  const finder = new FightFinder(new LogHistory(context));
  const reader = new LogReader();
  for (const line of lines) {
    const found = finder.add(line, reader.read(line));
    if (found) {
      return found.fight;
    }
  }
  return finder.finish()?.fight;
}
