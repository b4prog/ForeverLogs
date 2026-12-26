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

/** In seconds after the start of the log. */
const PULL = 730;
/** When the dragon flies, in seconds after the pull. Whoever has to stand next to it then waits. */
const FLIGHT = { from: 72, to: 112 };
/** When the dragon breathes on everybody, in seconds after the pull. Until then, it is after one of them. */
const DEEP_BREATH_AT = 97;

interface Spell {
  /** The ID, the name and the school, as in the log. */
  fields: string;
  /** In seconds. It is 0 for an instant spell. */
  castTime: number;
  /** How much it hurts or heals, more or less. */
  amount: number;
}

interface Fighter {
  /** Who it is, as in the log. */
  unit: string;
  health: number;
  maxHealth: number;
  /** The place in the room, in yards. As in `UnitState`. */
  x: number;
  y: number;
}

interface Player extends Fighter {
  specializationId: number;
  isHealer: boolean;
  /** Has to stand next to an enemy to hurt it. */
  isClose: boolean;
  /** The player casts these in turn. */
  spells: readonly Spell[];
}

const ONYXIA: Fighter = {
  unit: 'Creature-0-5001-249-41-10184-00004D5E6F,"Onyxia",0xa48,0x80000000',
  health: 520_000,
  maxHealth: 520_000,
  x: -14,
  y: -214,
};
const FLAME_BREATH = '18435,"Flame Breath",4';
const FIREBALL = '18392,"Fireball",4';
const DEEP_BREATH = '17086,"Deep Breath",4';
const TAIL_SWEEP = '15847,"Tail Sweep",1';
const CLEAVE = '19983,"Cleave",1';
const ERUPTION = '17731,"Eruption",4';

/** Adds a player with an invented name. The place is seen from the dragon, to the north and to the west. */
function player(
  name: string,
  specializationId: number,
  maxHealth: number,
  [north, west]: readonly [number, number],
  spells: readonly Spell[],
  { isHealer = false, isClose = false } = {},
): Player {
  // Invented like the name, but always the same.
  const id = name.length * 1_000_000 + specializationId * 1000 + maxHealth;
  return {
    unit: `Player-5001-${id.toString(16).toUpperCase().padStart(8, '0')},"${name}-Normal-EU",0x512,0x80000000`,
    health: maxHealth,
    maxHealth,
    x: ONYXIA.x + north,
    y: ONYXIA.y + west,
    specializationId,
    isHealer,
    isClose,
    spells,
  };
}

function spell(fields: string, castTime: number, amount: number): Spell {
  return { fields, castTime, amount };
}

const TANK = player(
  'Bram-Ironfold',
  1491,
  7400,
  [11, 0],
  [spell('23925,"Shield Slam",1', 0, 330), spell('11597,"Sunder Armor",1', 0, 90)],
  { isClose: true },
);
const ROGUE = player(
  'Pip-Underlane',
  1488,
  4100,
  [-7, -8],
  [spell('11294,"Sinister Strike",1', 0, 440), spell('31016,"Eviscerate",1', 0, 760)],
  { isClose: true },
);
const FIRE_MAGE = player(
  'Odo-Brightember',
  1482,
  3600,
  [-9, 27],
  [spell('25306,"Fireball",4', 3, 1040), spell('10199,"Fire Blast",4', 0, 520)],
);
const RAID: readonly Player[] = [
  TANK,
  ROGUE,
  FIRE_MAGE,
  player(
    'Edric-Stoneward',
    1486,
    4600,
    [17, 16],
    [spell('19943,"Flash of Light",2', 1.5, 460), spell('25292,"Holy Light",2', 2.5, 1250)],
    { isHealer: true },
  ),
  player(
    'Lysa-Candlewick',
    1487,
    3900,
    [3, -29],
    [spell('10917,"Flash Heal",2', 1.5, 780), spell('25314,"Greater Heal",2', 3, 1700)],
    { isHealer: true },
  ),
  player('Ilvara-Dawnwhisper', 1482, 3500, [12, -24], [spell('25304,"Frostbolt",16', 2.5, 890)]),
  player(
    'Morthan-Duskweaver',
    1490,
    4300,
    [-6, -33],
    [spell('25307,"Shadow Bolt",32', 2.5, 930), spell('11713,"Curse of Agony",32', 0, 260)],
  ),
  player(
    'Fenna-Longstride',
    1485,
    4000,
    [2, 33],
    [spell('20904,"Aimed Shot",1', 3, 1010), spell('25294,"Multi-Shot",1', 0, 480)],
  ),
  player(
    'Tessa-Fernhollow',
    1484,
    4200,
    [14, 27],
    [spell('25298,"Starfire",64', 3, 960), spell('9835,"Moonfire",64', 0, 310)],
  ),
  player(
    'Naro-Tidewhistle',
    1489,
    4400,
    [-8, 9],
    [spell('17364,"Stormstrike",1', 0, 430), spell('10414,"Earth Shock",8', 0, 510)],
    { isClose: true },
  ),
];

/** Plays a fight between the raid and the dragon, and writes the log of it. */
class InventedFight {
  private readonly lines: string[] = [];
  private readonly agenda: { time: number; act: () => void }[] = [];
  /** In seconds after the pull. */
  private now = 0;
  private seed = 193;

  write(): string[] {
    this.log('ENCOUNTER_START,1084,"Onyxia",243,10,249');
    for (const { unit, specializationId } of RAID) {
      this.log(combatantInfo(unit.split(',', 1).join(), specializationId));
    }
    for (const member of RAID) {
      this.later(this.random(0.3, 1.8), () => {
        this.castNext(member, 0);
      });
    }
    this.fight();
    this.log(death(ONYXIA.unit));
    this.log(`ENCOUNTER_END,1084,"Onyxia",243,10,1,${Math.round(1000 * this.now).toString()}`);
    return this.lines;
  }

  private fight(): void {
    this.repeat(2, () => {
      this.attack();
    });
    this.repeat(13, () => {
      this.breathe();
    });
    this.repeat(5, () => {
      this.burnFloor();
    });
    this.later(DEEP_BREATH_AT - 3, () => {
      this.castAsDragon(DEEP_BREATH, 3, () => {
        for (const target of RAID) {
          this.strike(target, target === FIRE_MAGE ? 1.25 * target.health : 1300, DEEP_BREATH);
        }
      });
    });
    this.later(163, () => {
      this.strike(ROGUE, 1500, TAIL_SWEEP);
    });
    this.later(165.2, () => {
      this.strike(ROGUE, 1600, FLAME_BREATH);
    });
    this.later(166.1, () => {
      this.strike(ROGUE, 1.25 * ROGUE.health, CLEAVE);
    });
    while (ONYXIA.health > 0 && this.agenda.length > 0) {
      this.agenda.sort((one, other) => one.time - other.time);
      const [next] = this.agenda.splice(0, 1);
      this.now = next?.time ?? this.now;
      next?.act();
    }
  }

  private log(fields: string): void {
    this.lines.push(at(PULL + this.now, fields));
  }

  private later(delay: number, act: () => void): void {
    this.agenda.push({ time: this.now + delay, act });
  }

  private repeat(delay: number, act: () => void): void {
    this.later(delay * this.random(0.9, 1.1), () => {
      act();
      this.repeat(delay, act);
    });
  }

  /** These are the same each time, so that the pictures only change if the site does. */
  private random(from: number, to: number): number {
    this.seed = (this.seed * 16_807) % 2_147_483_647;
    return from + ((to - from) * this.seed) / 2_147_483_647;
  }

  private get isFlying(): boolean {
    return this.now >= FLIGHT.from && this.now < FLIGHT.to;
  }

  /** The rage and the energy go up and down, and the mana only gets less. As in the log. */
  private powerOf({ unit }: Fighter): string {
    const wave = 0.5 + 0.4 * Math.sin(this.now * 0.9);
    switch (unit) {
      case ONYXIA.unit:
        return '1,0,0,0';
      case TANK.unit:
        return `1,${Math.round(1000 * wave).toString()},1000,0`;
      case ROGUE.unit:
        return `3,${Math.round(100 * wave).toString()},100,0`;
      default: {
        const left = 1 - (this.now / 400) * (0.6 + (unit.length % 5) / 10);
        return `0,${Math.round(5200 * left).toString()},5200,0`;
      }
    }
  }

  /** Nobody stands still for long. */
  private stateOf(fighter: Fighter) {
    const { health, maxHealth, x, y } = fighter;
    const sway = Math.sin(this.now / 5 + x + y);
    const facing = Math.atan2(ONYXIA.y - y, ONYXIA.x - x);
    const place = { x: x + sway, y: y - sway, facing: (facing + 2 * Math.PI) % 6.2831 };
    return { health, maxHealth, ...place, power: this.powerOf(fighter) };
  }

  private castNext(caster: Player, count: number): void {
    const next = caster.spells[count % caster.spells.length];
    if (caster.health === 0 || !next) {
      return;
    }
    if (caster.isClose && this.isFlying) {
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
    const target = caster.isHealer ? findMostHurt() : ONYXIA;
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

  /** The dragon bites the tank, or hurts somebody else from the air. */
  private attack(): void {
    if (!this.isFlying) {
      this.strike(TANK, 780);
      return;
    }
    const others = RAID.filter(({ health, isClose }) => health > 0 && !isClose);
    const isAfterMage = this.now > DEEP_BREATH_AT - 10 && this.now < DEEP_BREATH_AT;
    const target = isAfterMage ? FIRE_MAGE : others[Math.floor(this.random(0, others.length))];
    this.castAsDragon(FIREBALL, 1.5, () => {
      this.strike(target ?? TANK, 1100, FIREBALL);
    });
  }

  private breathe(): void {
    if (!this.isFlying) {
      this.castAsDragon(FLAME_BREATH, 2, () => {
        this.strike(TANK, 1700, FLAME_BREATH);
      });
    }
  }

  /** Hurts about half of the raid, once the dragon is back on the ground. */
  private burnFloor(): void {
    if (this.now > FLIGHT.to) {
      for (const target of RAID.filter(() => this.random(0, 1) < 0.5)) {
        this.strike(target, 560, ERUPTION);
      }
    }
  }

  private castAsDragon(fields: string, castTime: number, act: () => void): void {
    this.log(castStart(ONYXIA.unit, fields));
    this.later(castTime, () => {
      this.log(cast(ONYXIA.unit, this.stateOf(ONYXIA), { spell: fields }));
      act();
    });
  }

  /** The dragon hurts somebody, without a spell if there is none. */
  private strike(target: Player, average: number, fields?: string): void {
    if (target.health === 0) {
      return;
    }
    const amount = Math.round(average * this.random(0.85, 1.15));
    const overkill = amount > target.health ? amount - target.health : -1;
    target.health = Math.max(0, target.health - amount);
    const state = this.stateOf(target);
    this.log(
      fields
        ? hit(ONYXIA.unit, target.unit, state, { spell: fields, amount, overkill })
        : meleeLanded(ONYXIA.unit, target.unit, { amount, overkill }, state),
    );
    if (target.health === 0) {
      this.log(death(target.unit));
    }
  }
}

/** The one who needs a heal the most. */
function findMostHurt(): Player {
  const alive = RAID.filter(({ health }) => health > 0);
  return alive.reduce((one, other) =>
    other.health / other.maxHealth < one.health / one.maxHealth ? other : one,
  );
}

const LINES = [
  at(0, header()),
  at(1, 'ZONE_CHANGE,249,"Onyxia\'s Lair",243'),
  ...new InventedFight().write(),
];

export const RAID_FILE = {
  name: 'WoWCombatLog-122426_200000.txt',
  mimeType: 'text/plain',
  buffer: Buffer.from(LINES.map((line) => `${line}\r\n`).join('')),
};
