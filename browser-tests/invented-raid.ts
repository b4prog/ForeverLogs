import {
  at,
  cast,
  castStart,
  combatantInfo,
  death,
  header,
  heal,
  hit,
  meleeLanded,
} from '../src/app/combat-log/testing/invented-log';
import { assertNever } from '../src/app/shared/assert-never';

/** In seconds after the start of the log. */
const PULL = 730;

/** A place in a room, in yards. As in `UnitState`. */
export interface Point {
  x: number;
  y: number;
}

interface Spell {
  /** The ID, the name and the school, as in the log. */
  fields: string;
  /** In seconds. It is 0 for an instant spell. */
  castTime: number;
  /** How much it hurts or heals, more or less. */
  amount: number;
}

export interface Fighter extends Point {
  /** Who it is, as in the log. */
  unit: string;
  health: number;
  maxHealth: number;
  power: 'mana' | 'rage' | 'energy' | 'none';
}

export interface Player extends Fighter {
  specializationId: number;
  isHealer: boolean;
  /** Has to stand next to an enemy to hurt it. */
  isClose: boolean;
  /** The player casts these in turn. */
  spells: readonly Spell[];
}

/** Adds a player with an invented name. A fight tells where the place of the player is. */
function player(
  name: string,
  specializationId: number,
  maxHealth: number,
  spells: readonly Spell[],
  {
    isHealer = false,
    isClose = false,
    power = 'mana',
  }: Partial<Pick<Player, 'isHealer' | 'isClose' | 'power'>> = {},
): Player {
  // Invented like the name, but always the same.
  const id = name.length * 1_000_000 + specializationId * 1000 + maxHealth;
  return {
    unit: `Player-5001-${id.toString(16).toUpperCase().padStart(8, '0')},"${name}-Normal-EU",0x512,0x80000000`,
    health: maxHealth,
    maxHealth,
    ...{ x: 0, y: 0 },
    ...{ specializationId, spells, isHealer, isClose, power },
  };
}

function spell(fields: string, castTime: number, amount: number): Spell {
  return { fields, castTime, amount };
}

export const TANK = player(
  'Bram-Ironfold',
  1491,
  7400,
  [spell('23925,"Shield Slam",1', 0, 330), spell('11597,"Sunder Armor",1', 0, 90)],
  { isClose: true, power: 'rage' },
);
export const ROGUE = player(
  'Pip-Underlane',
  1488,
  4100,
  [spell('11294,"Sinister Strike",1', 0, 440), spell('31016,"Eviscerate",1', 0, 760)],
  { isClose: true, power: 'energy' },
);
export const FIRE_MAGE = player('Odo-Brightember', 1482, 3600, [
  spell('25306,"Fireball",4', 3, 1040),
  spell('10199,"Fire Blast",4', 0, 520),
]);
export const PALADIN = player(
  'Edric-Stoneward',
  1486,
  4600,
  [spell('19943,"Flash of Light",2', 1.5, 460), spell('25292,"Holy Light",2', 2.5, 1250)],
  { isHealer: true },
);
export const PRIEST = player(
  'Lysa-Candlewick',
  1487,
  3900,
  [spell('10917,"Flash Heal",2', 1.5, 780), spell('25314,"Greater Heal",2', 3, 1700)],
  { isHealer: true },
);
export const FROST_MAGE = player('Ilvara-Dawnwhisper', 1482, 3500, [
  spell('25304,"Frostbolt",16', 2.5, 890),
]);
export const WARLOCK = player('Morthan-Duskweaver', 1490, 4300, [
  spell('25307,"Shadow Bolt",32', 2.5, 930),
  spell('11713,"Curse of Agony",32', 0, 260),
]);
export const HUNTER = player('Fenna-Longstride', 1485, 4000, [
  spell('20904,"Aimed Shot",1', 3, 1010),
  spell('25294,"Multi-Shot",1', 0, 480),
]);
export const DRUID = player('Tessa-Fernhollow', 1484, 4200, [
  spell('25298,"Starfire",64', 3, 960),
  spell('9835,"Moonfire",64', 0, 310),
]);
export const SHAMAN = player(
  'Naro-Tidewhistle',
  1489,
  4400,
  [spell('17364,"Stormstrike",1', 0, 430), spell('10414,"Earth Shock",8', 0, 510)],
  { isClose: true },
);

/** Plays a fight between the raid and a boss, and writes the log of it. */
export abstract class InventedFight {
  /** In seconds after the pull. */
  protected now = 0;
  protected readonly boss: Fighter;
  protected readonly raid: readonly Player[];
  private readonly lines: string[] = [];
  private readonly agenda: { time: number; act: () => void }[] = [];
  private seed = 193;

  /** Heals the raid from an earlier fight. The places are seen from the boss. */
  constructor(boss: Fighter, places: ReadonlyMap<Player, readonly [north: number, west: number]>) {
    this.boss = boss;
    this.raid = [...places.keys()];
    for (const [member, [north, west]] of places) {
      Object.assign(member, { health: member.maxHealth, x: boss.x + north, y: boss.y + west });
    }
  }

  /** The encounter has its ID, its name, its difficulty and the size of its raid, as in the log. */
  write(encounter: string, mapId: number): string[] {
    this.log(`ENCOUNTER_START,${encounter},${mapId.toString()}`);
    for (const { unit, specializationId } of this.raid) {
      this.log(combatantInfo(guidOf(unit), specializationId));
    }
    for (const member of this.raid) {
      this.later(this.random(0.3, 1.8), () => {
        this.castNext(member, 0);
      });
    }
    this.plan();
    while (this.boss.health > 0 && this.agenda.length > 0) {
      this.agenda.sort((one, other) => one.time - other.time);
      const [next] = this.agenda.splice(0, 1);
      this.now = next?.time ?? this.now;
      next?.act();
    }
    this.log(death(this.boss.unit));
    this.log(`ENCOUNTER_END,${encounter},1,${Math.round(1000 * this.now).toString()}`);
    return this.lines;
  }

  /** Puts everything that the boss does on the agenda. */
  protected abstract plan(): void;

  /** Whether those who have to stand next to the boss can hurt it now. */
  protected isInReach(): boolean {
    return true;
  }

  protected log(fields: string): void {
    this.lines.push(at(PULL + this.now, fields));
  }

  protected later(delay: number, act: () => void): void {
    this.agenda.push({ time: this.now + delay, act });
  }

  protected repeat(delay: number, act: () => void): void {
    this.later(delay * this.random(0.9, 1.1), () => {
      act();
      this.repeat(delay, act);
    });
  }

  /** These are the same each time, so that the pictures only change if the site does. */
  protected random(from: number, to: number): number {
    this.seed = (this.seed * 16_807) % 2_147_483_647;
    return from + ((to - from) * this.seed) / 2_147_483_647;
  }

  /** Nobody stands still for long. */
  protected stateOf(fighter: Fighter) {
    const { health, maxHealth, x, y } = fighter;
    const target = fighter === this.boss ? TANK : this.boss;
    const sway = Math.sin(this.now / 5 + x + y);
    const facing = Math.atan2(target.y - y, target.x - x);
    const place = { x: x + sway, y: y - sway, facing: (facing + 2 * Math.PI) % 6.2831 };
    return { health, maxHealth, ...place, power: this.powerOf(fighter) };
  }

  protected castAsBoss(fields: string, castTime: number, act: () => void): void {
    this.log(castStart(this.boss.unit, fields));
    this.later(castTime, () => {
      this.log(cast(this.boss.unit, this.stateOf(this.boss), { spell: fields }));
      act();
    });
  }

  /** The boss hurts somebody, or something of it. This is a melee hit if there is no spell. */
  protected strike(
    target: Player,
    average: number,
    fields?: string,
    source = this.boss.unit,
  ): void {
    if (target.health === 0) {
      return;
    }
    const amount = Math.round(average * this.random(0.85, 1.15));
    const overkill = amount > target.health ? amount - target.health : -1;
    target.health = Math.max(0, target.health - amount);
    const state = this.stateOf(target);
    this.log(
      fields
        ? hit(source, target.unit, state, { spell: fields, amount, overkill })
        : meleeLanded(source, target.unit, { amount, overkill }, state),
    );
    if (target.health === 0) {
      this.log(death(target.unit));
    }
  }

  /** The rage and the energy go up and down, and the mana only gets less. As in the log. */
  private powerOf({ unit, power }: Fighter): string {
    const wave = 0.5 + 0.4 * Math.sin(this.now * 0.9);
    switch (power) {
      case 'none':
        return '1,0,0,0';
      case 'rage':
        return `1,${Math.round(1000 * wave).toString()},1000,0`;
      case 'energy':
        return `3,${Math.round(100 * wave).toString()},100,0`;
      case 'mana': {
        const left = 1 - (this.now / 400) * (0.6 + (unit.length % 5) / 10);
        return `0,${Math.round(5200 * left).toString()},5200,0`;
      }
      default:
        return assertNever(power);
    }
  }

  private castNext(caster: Player, count: number): void {
    const next = caster.spells[count % caster.spells.length];
    if (caster.health === 0 || !next) {
      return;
    }
    if (caster.isClose && !this.isInReach()) {
      this.later(1, () => {
        this.castNext(caster, count);
      });
      return;
    }
    if (next.castTime > 0) {
      this.log(castStart(caster.unit, next.fields));
    }
    this.later(next.castTime, () => {
      this.finish(caster, next);
    });
    this.later(Math.max(1.5, next.castTime) + this.random(0.05, 0.5), () => {
      this.castNext(caster, count + 1);
    });
  }

  private finish(caster: Player, { fields, amount }: Spell): void {
    if (caster.health === 0) {
      return;
    }
    const target = caster.isHealer ? this.findMostHurt() : this.boss;
    this.log(cast(caster.unit, this.stateOf(caster), { spell: fields, target: target.unit }));
    const critical = this.random(0, 1) < 0.22;
    const value = Math.round(amount * this.random(0.85, 1.15) * (critical ? 1.6 : 1));
    if (caster.isHealer) {
      const overhealing = Math.max(0, target.health + value - target.maxHealth);
      target.health += value - overhealing;
      const healing = { spell: fields, amount: value, overhealing, critical };
      this.log(heal(caster.unit, target.unit, healing, this.stateOf(target)));
    } else {
      target.health = Math.max(0, target.health - value);
      const damage = { spell: fields, amount: value, critical };
      this.log(hit(caster.unit, target.unit, this.stateOf(target), damage));
    }
  }

  /** The one who needs a heal the most. */
  private findMostHurt(): Player {
    const alive = this.raid.filter(({ health }) => health > 0);
    return alive.reduce((one, other) =>
      other.health / other.maxHealth < one.health / one.maxHealth ? other : one,
    );
  }
}

export function guidOf(unit: string): string {
  return unit.split(',', 1).join();
}

/** The file of a log, as Playwright gives it to a page. */
export function writeFile(name: string, zone: string, lines: readonly string[]) {
  const all = [at(0, header()), at(1, zone), ...lines];
  return {
    name,
    mimeType: 'text/plain',
    buffer: Buffer.from(all.map((line) => `${line}\r\n`).join('')),
  };
}
