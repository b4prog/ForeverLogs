import { computed, inject, Service, signal } from '@angular/core';
import type { FilterOption } from '../shared/filter-select';
import { countKills, nameRaids, UNKNOWN_RAID } from './describe-log';
import { LogLibrary } from './log-library';
import type { FightSummary, StoredLog } from './stored-log';

interface Order extends FilterOption {
  compare: (one: StoredLog, other: StoredLog) => number;
}

/** What the visitor can choose instead of the newest first. Among equals, the newest still comes first. */
const ORDERS: readonly Order[] = [
  { id: 'oldest', name: 'Oldest first', compare: (one, other) => one.startTime - other.startTime },
  {
    id: 'raid',
    name: 'Raid name',
    compare: (one, other) => nameRaids(one).localeCompare(nameRaids(other)),
  },
  {
    id: 'tries',
    name: 'Most tries',
    compare: (one, other) => other.fights.length - one.fights.length,
  },
  { id: 'kills', name: 'Most kills', compare: (one, other) => countKills(other) - countKills(one) },
];

/** Which logs the visitor wants to see, and in which order. That stays the same while they open one. */
@Service()
export class LogChoices {
  private readonly library = inject(LogLibrary);
  private readonly raidId = signal<string | undefined>(undefined);
  private readonly bossId = signal<string | undefined>(undefined);
  private readonly orderId = signal<string | undefined>(undefined);
  private readonly fights = computed(() => this.library.logs().flatMap(({ fights }) => fights));

  readonly orders: readonly FilterOption[] = ORDERS;
  readonly raids = computed(() => listRaids(this.fights()));

  /** Missing for all raids, also once the last log of the chosen one is gone. */
  readonly raid = computed(() => this.raids().find(({ id }) => id === this.raidId()));

  /** The bosses of the chosen raid, or of all raids. */
  readonly bosses = computed(() => {
    const raid = this.raid();
    return listBosses(this.fights().filter((fight) => !raid || isInRaid(fight, raid)));
  });
  /** Whether the logs have several bosses, even if the chosen raid only has one of them. */
  readonly hasSeveralBosses = computed(() => listBosses(this.fights()).length > 1);

  /** Missing for all bosses, also once the last log with the chosen one is gone. */
  readonly boss = computed(() => this.bosses().find(({ id }) => id === this.bossId()));

  /** Missing for the newest first. */
  readonly order = computed(() => ORDERS.find(({ id }) => id === this.orderId()));

  readonly logs = computed(() => {
    const [raid, boss, order] = [this.raid(), this.boss(), this.order()];
    const logs = this.library
      .logs()
      .filter(({ fights }) => !raid || fights.some((fight) => isInRaid(fight, raid)))
      .filter(({ fights }) => !boss || fights.some((fight) => isAgainst(fight, boss)));
    return order ? logs.sort(order.compare) : logs;
  });

  /** Only shows the logs of a raid, or all of them if there is no ID. Forgets a boss of another raid. */
  chooseRaid(id: string | undefined): void {
    this.raidId.set(id);
    this.bossId.set(this.boss()?.id);
  }

  /** Only shows the logs with a try at a boss, or all of them if there is no ID. */
  chooseBoss(id: string | undefined): void {
    this.bossId.set(id);
  }

  /** Sorts the logs, with the newest first if there is no ID. */
  chooseOrder(id: string | undefined): void {
    this.orderId.set(id);
  }
}

function isInRaid({ instanceId }: FightSummary, raid: FilterOption): boolean {
  return instanceId.toString() === raid.id;
}

function isAgainst({ encounterId }: FightSummary, boss: FilterOption): boolean {
  return encounterId.toString() === boss.id;
}

/** The raids of these fights, in the order of the alphabet. The first fight that names a raid tells its name. */
function listRaids(fights: readonly FightSummary[]): FilterOption[] {
  const names = new Map<number, string | undefined>();
  for (const { instanceId, instanceName } of fights) {
    names.set(instanceId, names.get(instanceId) ?? instanceName);
  }
  return listOptions([...names].map(([id, name]) => [id, name ?? UNKNOWN_RAID]));
}

/** The bosses of these fights, in the order of the alphabet. The first fight against a boss tells its name. */
function listBosses(fights: readonly FightSummary[]): FilterOption[] {
  const names = new Map<number, string>();
  for (const { encounterId, name } of fights) {
    names.set(encounterId, names.get(encounterId) ?? name);
  }
  return listOptions([...names]);
}

function listOptions(names: readonly [id: number, name: string][]): FilterOption[] {
  return names
    .map(([id, name]) => ({ id: id.toString(), name }))
    .sort((one, other) => one.name.localeCompare(other.name));
}
