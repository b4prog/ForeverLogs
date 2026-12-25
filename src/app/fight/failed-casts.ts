import { Component, computed, input } from '@angular/core';
import type { Fight } from '../combat-log/fight';
import { type FailedCast, findFailedCasts } from '../combat-log/find-casts';
import { formatWhole } from './format-number';
import { collect, type Grouping } from './group-hits';
import type { MeterChoices } from './meter-choices';
import { type MeterColumn, type MeterRow, MeterTable } from './meter-table';
import { namePlayer } from './name-player';
import { isInRange } from './time-range';
import { MarkTimeline } from './timeline';

type ReasonRow = MeterRow & { count: number };

/**
 * Tells why casts of a player failed. The log only knows that about the player who recorded it, so this
 * shows nothing if the visitor chose another one.
 */
@Component({
  selector: 'app-failed-casts',
  imports: [MeterTable],
  template: `
    @if (rows().length > 0) {
      <h3>Failed casts of {{ name() }}</h3>
      <p>
        The log only has the failed casts of the player who recorded it, with the reasons that the
        game gave.
      </p>
      <app-meter-table
        [label]="'Failed casts of ' + name()"
        nameLabel="Reason"
        [columns]="columns"
        [rows]="rows()"
        [range]="choices().range()"
      />
    }
  `,
  styles: `
    h3 {
      margin-block: 2.5rem 0.25rem;
    }
    p {
      max-width: 44rem;
      margin-block: 0 0.75rem;
      color: var(--text-muted);
      font-size: 0.875rem;
    }
  `,
})
export class FailedCasts {
  readonly fight = input.required<Fight>();
  readonly choices = input.required<MeterChoices>();

  protected readonly columns: readonly MeterColumn<ReasonRow>[] = [
    { label: 'Failed casts', value: ({ count }) => count, format: formatWhole },
  ];

  private readonly allCasts = computed(() => findFailedCasts(this.fight()));
  private readonly player = computed(() => {
    const guid = this.allCasts()[0]?.source?.guid;
    return this.fight().players.find((player) => player.guid === guid);
  });
  protected readonly name = computed(() => namePlayer(this.player()?.name));

  /** What the visitor chose of the whole fight. The log does not tell on whom a cast failed. */
  private readonly groups = computed(() => {
    const [player, ability, target] = (['player', 'ability', 'target'] as const).map((grouping) =>
      this.findChoice(grouping),
    );
    const isShown = !target && (!player || player === this.player()?.guid);
    const casts = this.allCasts().filter(({ spell }) => !ability || ability === spell.name);
    return collect(isShown ? casts : [], ({ reason }) => ({ id: reason, name: reason })).map(
      ({ name, things }) => ({
        ...name,
        casts: things,
        timeline: new MarkTimeline(things.map(toMark), '', this.choices().duration()),
      }),
    );
  });
  /** What the visitor chose of a part of the fight. */
  protected readonly rows = computed(() => {
    const [range, duration] = [this.choices().range(), this.choices().duration()];
    return this.groups()
      .map(({ id, name, casts, timeline }): ReasonRow => {
        const count = casts.filter(({ time }) => isInRange(time, range, duration)).length;
        return { id, name, timeline, count };
      })
      .filter(({ count }) => count > 0);
  });

  private findChoice(grouping: Grouping): string | undefined {
    return this.choices()
      .filters()
      .find((filter) => filter.grouping === grouping)?.choice?.id;
  }
}

function toMark({ time, spell }: FailedCast) {
  return { time, from: time, isDone: true, text: spell.name };
}
