import { computed, inject, Service, signal } from '@angular/core';
import type { FilterOption } from '../shared/filter-select';
import { countKills, nameRaids, UNKNOWN_RAID } from './describe-log';
import { LogLibrary } from './log-library';
import type { StoredLog } from './stored-log';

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
  private readonly orderId = signal<string | undefined>(undefined);

  readonly orders: readonly FilterOption[] = ORDERS;
  readonly raids = computed(() => listRaids(this.library.logs()));

  /** Missing for all raids, also once the last log of the chosen one is gone. */
  readonly raid = computed(() => this.raids().find(({ id }) => id === this.raidId()));
  /** Missing for the newest first. */
  readonly order = computed(() => ORDERS.find(({ id }) => id === this.orderId()));

  readonly logs = computed(() => {
    const [raid, order] = [this.raid(), this.order()];
    const logs = this.library.logs().filter((log) => !raid || hasRaid(log, raid));
    return order ? logs.sort(order.compare) : logs;
  });

  /** Only shows the logs of a raid, or all of them if there is no ID. */
  chooseRaid(id: string | undefined): void {
    this.raidId.set(id);
  }

  /** Sorts the logs, with the newest first if there is no ID. */
  chooseOrder(id: string | undefined): void {
    this.orderId.set(id);
  }
}

function hasRaid({ fights }: StoredLog, raid: FilterOption): boolean {
  return fights.some(({ instanceId }) => instanceId.toString() === raid.id);
}

/** The raids of these logs, in the order of the alphabet. The first log that names a raid tells its name. */
function listRaids(logs: readonly StoredLog[]): FilterOption[] {
  const names = new Map<number, string | undefined>();
  for (const { instanceId, instanceName } of logs.flatMap(({ fights }) => fights)) {
    names.set(instanceId, names.get(instanceId) ?? instanceName);
  }
  return [...names]
    .map(([id, name]) => ({ id: id.toString(), name: name ?? UNKNOWN_RAID }))
    .sort((one, other) => one.name.localeCompare(other.name));
}
