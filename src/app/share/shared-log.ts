import type { Fight } from '../combat-log/fight';
import { unpackFight } from '../combat-log/pack-fight';
import type { StoredLog } from '../library/stored-log';

/** The classes of the elements that have the log in the page of a shared file. */
const LOG = 'foreverlogs-log';
const FIGHT = 'foreverlogs-fight';

/** In bytes. Base64 has 4 characters for 3 bytes, so the pieces of this size fit together without a gap. */
const PIECE_SIZE = 30_000;

/**
 * Writes the elements for the page of a shared file: one with the log, then one for what `packFight` made of each of
 * its fights. Their type keeps the browser from running or showing what is in them.
 */
export function writeSharedLog(log: StoredLog, packedFights: readonly ArrayBuffer[]): string[] {
  // Without any `<`, no name in the log can end its element. JSON reads the same from this.
  const json = JSON.stringify(log).replaceAll('<', '\\u003c');
  return [
    `<script type="application/json" class="${LOG}">${json}</script>\n`,
    ...packedFights.map(
      (fight) => `<script type="text/plain" class="${FIGHT}">${toBase64(fight)}</script>\n`,
    ),
  ];
}

/** Reads the log from the page of a shared file. Fails if the page does not have any. */
export function readSharedLog(page: ParentNode): StoredLog {
  const json = page.querySelector(`.${LOG}`)?.textContent;
  if (json === undefined) {
    throw new Error('This page does not have a log');
  }
  return JSON.parse(json) as StoredLog;
}

/** Reads a fight of the log in the page of a shared file. The position is the one in `StoredLog.fights`. */
export async function openSharedFight(page: ParentNode, position: number): Promise<Fight> {
  const text = page.querySelectorAll(`.${FIGHT}`)[position]?.textContent;
  if (text === undefined) {
    throw new Error('This page does not have this fight');
  }
  return unpackFight(fromBase64(text));
}

function toBase64(buffer: ArrayBuffer): string {
  const pieces: string[] = [];
  for (let start = 0; start < buffer.byteLength; start += PIECE_SIZE) {
    const bytes = new Uint8Array(buffer.slice(start, start + PIECE_SIZE));
    pieces.push(btoa(String.fromCharCode(...bytes)));
  }
  return pieces.join('');
}

function fromBase64(text: string): ArrayBuffer {
  const characters = atob(text);
  const bytes = new Uint8Array(characters.length);
  // A long fight has millions of them, and `Uint8Array.from` needs ten times as long.
  for (let index = 0; index < characters.length; index++) {
    bytes[index] = characters.charCodeAt(index);
  }
  return bytes.buffer;
}
