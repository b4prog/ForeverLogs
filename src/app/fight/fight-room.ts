import { Component, computed, input, resource } from '@angular/core';
import type { Fight } from '../combat-log/fight';
import { HeatmapStage } from '../heatmap/heatmap-stage';
import type { StoredLog } from '../library/stored-log';
import { openRoom } from '../room/open-room';
import { ReplayStage } from '../replay/replay-stage';

/** A view of a fight that needs its room. */
export interface RoomAnalysis {
  /** What the address of the page has. */
  id: 'replay' | 'heatmap';
  name: string;
}

/** In the order in which the page of a try links to them. */
export const ROOM_VIEWS: readonly RoomAnalysis[] = [
  { id: 'replay', name: 'Replay' },
  { id: 'heatmap', name: 'Heatmap' },
];

/** Opens the room of a fight, and shows in it what happened there. */
@Component({
  selector: 'app-fight-room',
  imports: [HeatmapStage, ReplayStage],
  template: `
    <h2 class="visually-hidden">{{ view().name }}</h2>
    @if (room.hasValue()) {
      @let id = view().id;
      @switch (id) {
        @case ('replay') {
          <app-replay-stage [fight]="fight()" [room]="room.value()" />
        }
        @case ('heatmap') {
          <app-heatmap-stage [fight]="fight()" [room]="room.value()" />
        }
        @default never;
      }
      @if (!room.value().frame) {
        <p>
          ForeverLogs does not know this room yet, so the drawing shows the ground that the raid
          covered at this boss, in all the tries of this log. Places where nobody went are missing,
          and so are small obstacles.
        </p>
      }
    }
    <p role="status" [class.loading]="room.isLoading()">{{ message() }}</p>
  `,
  styles: `
    p {
      margin: 0.75rem 0 0;
      color: var(--text-muted);
      font-size: 0.875rem;
    }
    /* Most rooms open so fast that this would only flicker. */
    .loading {
      animation: appear 0s 0.5s backwards;
    }
  `,
})
export class FightRoom {
  readonly fight = input.required<Fight>();
  /** The log that has the fight. */
  readonly log = input.required<StoredLog>();
  readonly view = input.required<RoomAnalysis>();

  protected readonly room = resource({
    params: () => ({ log: this.log(), encounterId: this.fight().encounterId }),
    loader: ({ params }) => openRoom(params.log, params.encounterId),
  });

  /** Tells why there is nothing to see. */
  protected readonly message = computed(() => {
    if (this.room.isLoading()) {
      return 'Drawing the room…';
    }
    if (this.room.error()) {
      return 'The room could not be opened. Reload this page to try again.';
    }
    return this.room.hasValue() ? '' : 'The log does not tell where anybody was in this room.';
  });
}
