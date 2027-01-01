import { computed, inject, type Signal } from '@angular/core';
import type { Params } from '@angular/router';
import type { Fight, Player } from '../combat-log/fight';
import type { Death } from '../combat-log/find-deaths';
import { findRecorder } from '../combat-log/find-recorder';
import { collect, type GroupName, nameGroup, nameOption } from '../fight/group-hits';
import { listPlayers } from '../fight/name-player';
import { PageAddress } from '../fight/page-address';
import { SavedRange } from '../fight/saved-range';
import {
  isInRange,
  isSameRange,
  lastSecond,
  limitsOf,
  measureFight,
  wholeFight,
} from '../fight/time-range';
import type { FilterOption } from '../shared/filter-select';
import type { Cover } from '../survival-analysis/find-covers';
import { findTanks } from '../survival-analysis/find-tanks';
import { openSurvival } from '../survival-analysis/survival-record';
import { centerRange, rangeAroundDeath, scaleRange, shiftRange } from './time-window';

/** In seconds. The time windows that the visitor can choose for the damage per second. 0 stands for none. */
export const WINDOWS: readonly number[] = [0, 0.5, 1, 3, 5, 10];
const USUAL_WINDOW = 3;

/** How the timeline shows the health. */
export type HealthUnit = 'points' | 'percent' | 'hidden';
const HEALTH_UNITS: readonly HealthUnit[] = ['points', 'percent', 'hidden'];

/** A death of the player. */
export interface ChosenDeath {
  /** Its position among all deaths of the fight, as in `DeathList`. */
  id: string;
  /** Its position among those of the player, from 1. */
  number: number;
  death: Death;
}

/**
 * What the visitor chose to see of how a player survived. The address of the page has all of it.
 *
 * It injects that address, so a component has to create it together with its own fields.
 */
export class SurvivalChoices {
  private readonly address = inject(PageAddress);
  private readonly fight: Signal<Fight>;

  readonly record = computed(() => openSurvival(this.fight()));
  /** In milliseconds. */
  readonly duration = computed(() => measureFight(this.fight()));
  private readonly saved = new SavedRange(this.duration);
  readonly range = this.saved.range;
  /** As in `SavedRange`. */
  readonly rangeChoices = this.saved.choices;

  /** By GUID. */
  readonly players = computed(
    () => new Map(this.fight().players.map((player) => [player.guid, player])),
  );
  readonly options = computed(() => listPlayers(this.fight()));
  readonly tanks = computed(() => findTanks(this.record().record));
  private readonly wanted = computed(() => this.address.choices().get('player'));
  /** Whether the address has a player who was not in this try. Nobody else takes the place of that player. */
  readonly isMissing = computed(() => this.wanted() !== null && !this.player());
  /** Without a choice, this is who recorded the log, if that player is a tank, or else the first tank. */
  readonly player = computed<Player | undefined>(() => {
    const [players, wanted] = [this.players(), this.wanted()];
    return wanted === null ? players.get(this.findUsual()) : players.get(wanted);
  });

  readonly survival = computed(() => this.record().findPlayer(this.player()?.guid ?? ''));
  /** All deaths of the player, whatever else the visitor chose. */
  readonly deaths = computed<ChosenDeath[]>(() => {
    const all = this.record().deaths;
    return this.survival().deaths.map((death, index) => ({
      id: all.findIndex((other) => other.index === death.index).toString(),
      number: index + 1,
      death,
    }));
  });
  readonly death = computed(() => {
    const chosen = this.address.choices().get('death');
    return this.deaths().find(({ id }) => id === chosen);
  });

  /** The abilities and the enemies that hit the player, with the most damage first. */
  readonly abilities = computed(() => this.listGroups('ability'));
  readonly sources = computed(() => this.listGroups('source'));
  readonly ability = computed(() => this.findChoice('ability', this.abilities()));
  readonly source = computed(() => this.findChoice('source', this.sources()));
  /** The attacks that the visitor chose, of the whole fight. */
  readonly covers = computed(() =>
    this.survival().covers.filter(
      (cover) =>
        isChosen(this.ability(), this.nameCover(cover, 'ability')) &&
        isChosen(this.source(), this.nameCover(cover, 'source')),
    ),
  );

  /** The ability whose attacks stand out. The others stay in sight, unlike with a filter. */
  readonly marked = computed(() => this.findChoice('mark', this.abilities()));
  /** The attacks that the visitor can go through: those of the marked ability, or all of them. */
  readonly stops = computed(() => this.findCovers(this.marked()?.id));
  readonly hit = computed(() => {
    const chosen = Number(this.address.choices().get('hit') ?? NaN);
    return this.survival().covers.find(({ impact }) => impact.index === chosen);
  });

  /** The attacks before and after the open one. Without an open one, they are those next to what the timeline shows. */
  readonly nextHit = computed(() => {
    const open = this.hit()?.impact.index;
    const { start } = limitsOf(this.range(), this.duration());
    return this.stops().find(({ impact }) =>
      open === undefined ? impact.time >= start : impact.index > open,
    );
  });
  readonly previousHit = computed(() => {
    const open = this.hit()?.impact.index;
    const { start } = limitsOf(this.range(), this.duration());
    return this.stops()
      .filter(({ impact }) => (open === undefined ? impact.time < start : impact.index < open))
      .at(-1);
  });
  /** As `nextHit` and `previousHit`. */
  readonly nextDeath = computed(() => {
    const open = this.death()?.number;
    const { start } = limitsOf(this.range(), this.duration());
    return this.deaths().find(({ number, death }) =>
      open === undefined ? death.time >= start : number > open,
    );
  });
  readonly previousDeath = computed(() => {
    const open = this.death()?.number;
    const { start } = limitsOf(this.range(), this.duration());
    return this.deaths()
      .filter(({ number, death }) => (open === undefined ? death.time < start : number < open))
      .at(-1);
  });
  /** The open death, as long as the timeline still shows the seconds around it. */
  readonly reviewed = computed(() => {
    const open = this.death();
    return open && isSameRange(this.range(), rangeAroundDeath(open.death.time, this.duration()))
      ? open
      : undefined;
  });

  /** In seconds. 0 stands for no line. */
  readonly window = computed(() => {
    const chosen = Number(this.address.choices().get('window') ?? USUAL_WINDOW);
    return WINDOWS.includes(chosen) ? chosen : USUAL_WINDOW;
  });
  readonly healthUnit = computed(() => {
    const chosen = this.address.choices().get('health');
    return HEALTH_UNITS.find((unit) => unit === chosen) ?? 'points';
  });
  /** Whether the chart of the health also has what is left in shields. */
  readonly hasShields = computed(() => this.address.choices().get('shields') !== 'no');
  /** The IDs of the spells that the visitor keeps in sight. */
  readonly pins = computed(() => {
    const ids = this.address.choices().getAll('pin').map(Number);
    return [...new Set(ids.filter((id) => Number.isInteger(id) && id > 0))];
  });

  constructor(fight: Signal<Fight>) {
    this.fight = fight;
  }

  /** As in `SavedRange`. */
  forgetRange(): void {
    this.saved.forget();
  }

  /** The filters and the part of the fight stay, to compare what the same attack did to several players. */
  openPlayer(player?: string): Params {
    return { player, by: null, hit: null, death: null };
  }

  choosePlayer(player?: string): void {
    this.address.change(this.openPlayer(player));
  }

  chooseAbility(ability?: string): void {
    this.address.change({ ability });
  }

  chooseSource(source?: string): void {
    this.address.change({ source });
  }

  /** Finds the attacks of an ability among those that the visitor chose. Without an ability, these are all of them. */
  findCovers(ability?: string): Cover[] {
    return this.covers().filter(
      (cover) => ability === undefined || this.nameCover(cover, 'ability').id === ability,
    );
  }

  /** Lets the attacks of an ability stand out, or those of all again if they already do. */
  mark(ability: string): void {
    const mark = this.marked()?.id === ability ? null : ability;
    this.address.change({ mark }, { replaceUrl: true });
  }

  isMarked(cover: Cover): boolean {
    return this.marked()?.id === this.nameCover(cover, 'ability').id;
  }

  markAbilityOf(cover: Cover): void {
    this.mark(this.nameCover(cover, 'ability').id);
  }

  chooseWindow(window: number): void {
    this.address.change({ window: window === USUAL_WINDOW ? null : window }, { replaceUrl: true });
  }

  chooseHealthUnit(unit: HealthUnit): void {
    this.address.change({ health: unit === 'points' ? null : unit }, { replaceUrl: true });
  }

  toggleShields(): void {
    this.address.change({ shields: this.hasShields() ? 'no' : null }, { replaceUrl: true });
  }

  /** Opens what the log has about an attack, or closes it again. The timeline stays where it is. */
  openHit(cover?: Cover): void {
    this.address.change({ hit: cover?.impact.index ?? null }, { replaceUrl: true });
  }

  /** Opens an attack, and brings it into the middle of the timeline. */
  showHit(cover: Cover): void {
    this.showTime(cover.impact.time);
    this.openHit(cover);
  }

  /** Brings a time into the middle of the timeline. It is in milliseconds. */
  showTime(time: number): void {
    this.range.update((range) => centerRange(range, time, this.last()));
  }

  /** Shows the seconds around a death, with the hit that killed if the log knows it. */
  showDeath({ id, death }: ChosenDeath): void {
    const { killingBlow } = death;
    const cover = this.survival().covers.find(({ impact }) => impact.index === killingBlow.index);
    this.range.set(rangeAroundDeath(death.time, this.duration()));
    this.address.change(
      { death: id, hit: cover?.impact.index ?? null, ...this.rangeChoices() },
      { replaceUrl: true },
    );
  }

  /** Shows more of the fight with a factor above 1, or less with one below 1. An open attack stays in sight. */
  zoom(factor: number): void {
    const time = this.hit()?.impact.time;
    this.range.update((range) => {
      const isThere = time !== undefined && isInRange(time, range, this.duration());
      const middle = isThere ? time / 1000 : (range.from + range.to) / 2;
      return scaleRange(range, factor, middle, this.last());
    });
  }

  /** Moves the timeline by this part of what it shows. */
  move(part: number): void {
    this.range.update((range) => shiftRange(range, part, this.last()));
  }

  showWholeFight(): void {
    this.range.set(wholeFight(this.duration()));
  }

  /** Keeps a spell in sight, or no longer does. */
  togglePin(id: number): void {
    const pins = this.pins();
    const pin = pins.includes(id) ? pins.filter((other) => other !== id) : [...pins, id];
    this.address.change({ pin }, { replaceUrl: true });
  }

  /** What opens a moment in the replay. Forgets what only this view has. */
  openReplay(time: number): Params {
    const at = Math.max(0, time) / 1000;
    return { show: 'replay', player: this.player()?.guid, at, by: null, ...NO_SURVIVAL };
  }

  private last(): number {
    return lastSecond(this.duration());
  }

  private findUsual(): string {
    const [first] = this.fight().players;
    const [tank] = this.tanks();
    const recorder = findRecorder(this.fight());
    const isTank = recorder !== undefined && this.tanks().includes(recorder);
    return (isTank ? recorder : (tank ?? recorder)) ?? first?.guid ?? '';
  }

  private findChoice(name: string, options: readonly FilterOption[]): FilterOption | undefined {
    const chosen = this.address.choices().get(name);
    return options.find(({ id }) => id === chosen);
  }

  private listGroups(grouping: 'ability' | 'source'): FilterOption[] {
    return collect(this.survival().covers, (cover) => this.nameCover(cover, grouping))
      .map(({ name, things }) => ({
        id: name.id,
        name: nameOption(name),
        amount: things.reduce((sum, { impact }) => sum + impact.amount, 0),
      }))
      .sort((one, other) => other.amount - one.amount);
  }

  private nameCover({ impact }: Cover, grouping: 'ability' | 'source'): GroupName {
    return nameGroup(impact, grouping, this.players());
  }
}

/** What the address no longer needs when the visitor leaves the view. */
export const NO_SURVIVAL = {
  death: null,
  hit: null,
  mark: null,
  window: null,
  health: null,
  shields: null,
  pin: null,
} as const;

function isChosen(choice: FilterOption | undefined, { id }: GroupName): boolean {
  return choice === undefined || choice.id === id;
}
