import { PHYSICAL } from '../src/app/combat-log/school';
import {
  absorb,
  absorbAll,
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
import { WELL_FED } from '../src/app/player-analysis/consumables';
import { assertNever } from '../src/app/shared/assert-never';

/** In seconds after the start of the log. */
const PULL = 730;

/** What everybody wears, by slot: the ID and the level of each item, and its enchantment. The cloak has none. */
const GEAR = Array.from({ length: 18 }, (_, slot) => [
  19_000 + slot,
  66 + (slot % 3),
  ...(slot === 14 ? [] : [1]),
]);

const FLASK = '17628,"Supreme Power",1';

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
  /** In seconds. How long it stays on the boss as a debuff, which the player then renews. */
  lasts: number;
  /** In seconds. How long the player needs to see that it ended. */
  delay: number;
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
  /** The player casts these in turn. Those that last come first, but only when they have ended. */
  spells: readonly Spell[];
  /** The node of each talent, and how many points the player has in it. */
  talents: readonly (readonly [nodeId: number, rank: number])[];
}

interface Shield {
  /** As in `Spell`. */
  fields: string;
  caster: Player;
  /** How much it can still absorb. */
  left: number;
}

/** Adds a player with an invented name. A fight tells where the place of the player is. */
function player(
  name: string,
  specializationId: number,
  maxHealth: number,
  talents: Player['talents'],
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
    ...{ specializationId, talents, spells, isHealer, isClose, power },
  };
}

export function spell(
  fields: string,
  castTime: number,
  amount: number,
  { lasts = 0, delay = 0 } = {},
): Spell {
  return { fields, castTime, amount, lasts, delay };
}

export const TANK = player(
  'Bram-Ironfold',
  1491,
  7400,
  [[105_959, 5]],
  [spell('23925,"Shield Slam",1', 0, 330), spell('11597,"Sunder Armor",1', 0, 90)],
  { isClose: true, power: 'rage' },
);
export const ROGUE = player(
  'Pip-Underlane',
  1488,
  4100,
  [[105_724, 5]],
  [spell('11294,"Sinister Strike",1', 0, 440), spell('31016,"Eviscerate",1', 0, 760)],
  { isClose: true, power: 'energy' },
);
export const FIRE_MAGE = player(
  'Odo-Brightember',
  1482,
  3600,
  [[105_781, 5]],
  [spell('25306,"Fireball",4', 3, 1040), spell('10199,"Fire Blast",4', 0, 520)],
);
export const PALADIN = player(
  'Edric-Stoneward',
  1486,
  4600,
  [[105_320, 5]],
  [spell('19943,"Flash of Light",2', 1.5, 460), spell('25292,"Holy Light",2', 2.5, 1250)],
  { isHealer: true },
);
export const PRIEST = player(
  'Lysa-Candlewick',
  1487,
  3900,
  [[105_851, 5]],
  [spell('10917,"Flash Heal",2', 1.5, 780), spell('25314,"Greater Heal",2', 3, 1700)],
  { isHealer: true },
);
export const FROST_MAGE = player(
  'Ilvara-Dawnwhisper',
  1482,
  3500,
  [[105_762, 5]],
  [spell('25304,"Frostbolt",16', 2.5, 890)],
);
export const WARLOCK = player(
  'Morthan-Duskweaver',
  1490,
  4300,
  [
    [105_909, 5],
    [105_910, 5],
    [105_911, 5],
    [105_912, 1],
    [105_913, 5],
    [105_915, 5],
    [105_917, 5],
    [105_919, 4],
    [105_890, 5],
    [105_891, 5],
    [105_893, 1],
    [105_874, 5],
  ],
  [spell('25307,"Shadow Bolt",32', 2.5, 930), spell('11713,"Curse of Agony",32', 0, 260)],
);
export const HUNTER = player(
  'Fenna-Longstride',
  1485,
  4000,
  [[104_997, 5]],
  [spell('20904,"Aimed Shot",1', 3, 1010), spell('25294,"Multi-Shot",1', 0, 480)],
);
export const DRUID = player(
  'Tessa-Fernhollow',
  1484,
  4200,
  [[104_923, 5]],
  [spell('25298,"Starfire",64', 3, 960), spell('9835,"Moonfire",64', 0, 310)],
);
export const SHAMAN = player(
  'Naro-Tidewhistle',
  1489,
  4400,
  [[104_740, 5]],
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
  /** When a player wants to cast something again that lasts, in seconds after the pull. */
  private readonly renewals = new Map<Spell, number>();
  private readonly shields = new Map<Fighter, Shield>();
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
    for (const { unit, specializationId, talents } of this.raid) {
      const guid = guidOf(unit);
      const equipment = { talents, gear: GEAR };
      this.log(combatantInfo(guid, specializationId, [WELL_FED], guid, equipment));
      this.log(changeAura('APPLIED', unit, unit, FLASK, 'BUFF'));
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
    const absorb = this.shields.get(fighter)?.left ?? 0;
    return { health, maxHealth, absorb, ...place, power: this.powerOf(fighter) };
  }

  /** Gives somebody a buff for some seconds, or the boss a debuff. What it does is up to the fight. */
  protected affect(target: Fighter, fields: string, caster: Player, lasts: number): void {
    const type = target === this.boss ? 'DEBUFF' : 'BUFF';
    this.log(changeAura('APPLIED', caster.unit, target.unit, fields, type));
    this.later(lasts, () => {
      this.log(changeAura('REMOVED', caster.unit, target.unit, fields, type));
    });
  }

  /** The player has the shield until it is used up. */
  protected shield(target: Player, fields: string, caster: Player, amount: number): void {
    this.shields.set(target, { fields, caster, left: amount });
    this.logShield('APPLIED', target);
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
    const all = Math.round(average * this.random(0.85, 1.15));
    const absorbed = this.absorb(target, all, source, fields);
    const amount = all - absorbed;
    if (amount === 0) {
      this.log(absorbAll(source, target.unit, all, fields));
      return;
    }
    const overkill = amount > target.health ? amount - target.health : -1;
    target.health = Math.max(0, target.health - amount);
    const state = this.stateOf(target);
    const damage = { amount, absorbed, overkill, school: schoolOf(fields) };
    this.log(
      fields
        ? hit(source, target.unit, state, { spell: fields, ...damage })
        : meleeLanded(source, target.unit, damage, state),
    );
    if (target.health === 0) {
      this.log(death(target.unit));
    }
  }

  /** Gives how much of a hit the shield of the player absorbs. */
  private absorb(target: Player, amount: number, source: string, spell?: string): number {
    const shield = this.shields.get(target);
    if (!shield) {
      return 0;
    }
    const absorbed = Math.min(shield.left, amount);
    shield.left -= absorbed;
    const { fields, caster, left } = shield;
    this.log(absorb(source, target.unit, caster.unit, absorbed, { spell, shield: fields }));
    if (left === 0) {
      // The log has the end of a shield after the hit that used it up.
      this.later(0, () => {
        this.logShield('REMOVED', target);
        this.shields.delete(target);
      });
    }
    return absorbed;
  }

  private logShield(change: string, target: Player): void {
    const shield = this.shields.get(target);
    if (shield) {
      const { fields, caster, left } = shield;
      const aura = changeAura(change, caster.unit, target.unit, fields, 'BUFF');
      this.log(`${aura},${left.toString()}`);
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

  /** What the player casts next: a debuff that is no longer there, or one of the other spells. */
  private choose({ spells }: Player, count: number): Spell | undefined {
    const others = spells.filter(({ lasts }) => lasts === 0);
    const ended = spells.find((one) => one.lasts > 0 && (this.renewals.get(one) ?? 0) <= this.now);
    return ended ?? others[count % others.length];
  }

  private castNext(caster: Player, count: number): void {
    const next = this.choose(caster, count);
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

  private finish(caster: Player, spell: Spell): void {
    if (caster.health === 0) {
      return;
    }
    const { fields, amount, lasts } = spell;
    const target = caster.isHealer ? this.findMostHurt() : this.boss;
    this.log(cast(caster.unit, this.stateOf(caster), { spell: fields, target: target.unit }));
    if (lasts > 0) {
      this.leaveDebuff(caster, spell);
    }
    const critical = this.random(0, 1) < 0.22;
    const value = Math.round(amount * this.random(0.85, 1.15) * (critical ? 1.6 : 1));
    if (caster.isHealer) {
      const overhealing = Math.max(0, target.health + value - target.maxHealth);
      target.health += value - overhealing;
      const healing = { spell: fields, amount: value, overhealing, critical };
      this.log(heal(caster.unit, target.unit, healing, this.stateOf(target)));
    } else {
      target.health = Math.max(0, target.health - value);
      const damage = { spell: fields, amount: value, critical, school: schoolOf(fields) };
      this.log(hit(caster.unit, target.unit, this.stateOf(target), damage));
    }
  }

  private leaveDebuff({ unit }: Player, spell: Spell): void {
    const { fields, lasts, delay } = spell;
    this.log(changeAura('APPLIED', unit, this.boss.unit, fields));
    this.later(lasts, () => {
      this.log(changeAura('REMOVED', unit, this.boss.unit, fields));
    });
    this.renewals.set(spell, this.now + lasts + delay);
  }

  /** The one who needs a heal the most. */
  private findMostHurt(): Player {
    const alive = this.raid.filter(({ health }) => health > 0);
    return alive.reduce((one, other) =>
      other.health / other.maxHealth < one.health / one.maxHealth ? other : one,
    );
  }
}

/** A melee hit has no spell, and is physical. */
function schoolOf(spell = ''): number {
  return Number(spell.split(',').at(-1)) || PHYSICAL;
}

export function changeAura(
  change: string,
  source: string,
  target: string,
  fields: string,
  type = 'DEBUFF',
): string {
  return `SPELL_AURA_${change},${source},${target},${fields},${type}`;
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
