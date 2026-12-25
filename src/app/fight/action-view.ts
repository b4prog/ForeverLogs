import type { Fight } from '../combat-log/fight';
import { type FailedCast, findFailedCasts } from '../combat-log/find-casts';
import { type Action, listCasts, listDispels, listInterrupts } from './action';
import { formatDecimal } from './format-number';
import type { ActionSums } from './group-actions';
import type { Grouping } from './group-hits';
import type { MeterColumn } from './meter-table';
import { ENEMIES, RAID, type Side } from './side';

type Column = MeterColumn<ActionSums>;

/** Those that nobody did, such as the casts that were not finished. */
interface Undone {
  /** The title of the column that counts them. */
  label: string;
  /** What a timeline tells about one of them. */
  text: string;
  /** What the log does not tell about them. They have no place in a table that is about it. */
  unknown: Grouping;
  /** Explains the column. */
  note: string;
}

export interface ActionSide extends Side {
  /** What the visitor can group the actions by, and choose one of. */
  groupings: readonly Grouping[];
  /** The groupings that tell who did something and to whom. */
  who: Grouping;
  whom: Grouping;
  /** What the rows of the table are until the visitor chooses something else. */
  rows: Grouping;
  list: (fight: Fight) => Action[];
  /** Lists what the game did not let a player cast. Missing for all the other views. */
  listFailed?: (fight: Fight) => FailedCast[];
  /** Missing if the site only knows what was done. */
  undone?: Undone;
  /** What the table has after the number of actions, for a part of the fight with that many seconds. */
  columns: (seconds: number) => Column[];
  /** Explains the other columns if they alone could mislead. */
  note?: string;
}

/** A view of the casts, the interrupts or the dispels of a fight. */
export interface ActionView {
  /** What the address of the page has. */
  id: string;
  /** Also the title of the column that counts them. */
  name: string;
  /** What the visitor answers with one of the sides. */
  question: string;
  /** Those of the raid come first. */
  sides: readonly [ActionSide, ActionSide];
  /** For `The raid did not interrupt Shriek` and `The raid interrupted nothing`. */
  verb: { did: string; didNot: string };
  /** Comes before the name of the target. */
  preposition: 'on' | 'from';
}

const BY_RAID = {
  ...RAID,
  groupings: ['player', 'ability', 'target'],
  who: 'player',
  whom: 'target',
} as const;

const BY_ENEMIES = {
  ...ENEMIES,
  groupings: ['ability', 'player', 'source'],
  who: 'source',
  whom: 'player',
} as const;

export const CASTS: ActionView = {
  id: 'casts',
  name: 'Casts',
  question: 'Who casts',
  sides: [
    {
      ...BY_RAID,
      rows: 'player',
      list: (fight) => listCasts(fight, false),
      listFailed: findFailedCasts,
      undone: {
        label: 'Unfinished',
        text: 'not finished',
        unknown: 'target',
        note: 'A cast is unfinished if the player moved, died, was interrupted or cast something else.',
      },
      columns: countPerMinute,
      note: 'Pets and totems are left out.',
    },
    {
      ...BY_ENEMIES,
      rows: 'ability',
      list: (fight) => listCasts(fight, true),
      undone: {
        label: 'Unfinished',
        text: 'not finished',
        unknown: 'player',
        note: 'A cast is unfinished if the enemy died, was interrupted or cast something else.',
      },
      columns: countPerMinute,
    },
  ],
  verb: { did: 'cast', didNot: 'cast' },
  preposition: 'on',
};

export const INTERRUPTS: ActionView = {
  id: 'interrupts',
  name: 'Interrupts',
  question: 'Who interrupts',
  sides: [
    {
      ...BY_RAID,
      rows: 'ability',
      list: (fight) => listInterrupts(fight, false),
      undone: {
        label: 'Not interrupted',
        text: 'not interrupted',
        unknown: 'player',
        note: 'The log does not tell which spells the raid can interrupt, so “Not interrupted” only counts those that it interrupted at least once in this try.',
      },
      columns: () => [],
    },
    {
      ...BY_ENEMIES,
      rows: 'player',
      list: (fight) => listInterrupts(fight, true),
      columns: () => [],
    },
  ],
  verb: { did: 'interrupted', didNot: 'interrupt' },
  preposition: 'from',
};

export const DISPELS: ActionView = {
  id: 'dispels',
  name: 'Dispels',
  question: 'Who dispels',
  sides: [
    {
      ...BY_RAID,
      rows: 'ability',
      list: (fight) => listDispels(fight, false),
      undone: {
        label: 'Not dispelled',
        text: 'not dispelled',
        unknown: 'player',
        note: 'The log does not tell what the raid can dispel, so “Not dispelled” only counts what it dispelled at least once in this try.',
      },
      columns: () => [
        {
          label: 'Average time',
          value: ({ averageTime }) => averageTime,
          format: (value) => (value > 0 ? `${formatDecimal(value)} s` : ''),
        },
      ],
      note: 'The average time is how long it took to dispel something.',
    },
    {
      ...BY_ENEMIES,
      rows: 'ability',
      list: (fight) => listDispels(fight, true),
      columns: () => [],
    },
  ],
  verb: { did: 'dispelled', didNot: 'dispel' },
  preposition: 'from',
};

/** In the order in which the page of a try links to them. */
export const ACTION_VIEWS: readonly ActionView[] = [CASTS, INTERRUPTS, DISPELS];

function countPerMinute(seconds: number): Column[] {
  return [
    {
      label: 'Per minute',
      value: ({ count }) => (60 * count) / seconds,
      format: formatDecimal,
    },
  ];
}
