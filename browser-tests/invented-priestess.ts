import { cast } from '../src/app/combat-log/testing/invented-log';
import {
  DRUID,
  type Fighter,
  FIRE_MAGE,
  FROST_MAGE,
  guidOf,
  HUNTER,
  InventedFight,
  PALADIN,
  type Player,
  type Point,
  PRIEST,
  ROGUE,
  SHAMAN,
  TANK,
  WARLOCK,
  writeFile,
} from './invented-raid';

/** The middle of the room, in yards. */
const MIDDLE: Point = { x: -5317, y: 5009 };

const PRIESTESS: Fighter = {
  unit: 'Creature-0-5001-2981-41-249787-00004D5E6F,"Anara Chillwind",0xa48,0x80000000',
  health: 330_000,
  maxHealth: 330_000,
  power: 'mana',
  x: MIDDLE.x + 14,
  y: MIDDLE.y,
};

/** Where everybody stands while she is in the north. When she moves, they turn around the middle with her. */
const PLACES = new Map<Player, readonly [north: number, west: number]>([
  [TANK, [-3, 4]],
  [ROGUE, [3, -2]],
  [FIRE_MAGE, [-23, 11]],
  [PALADIN, [-15, -7]],
  [PRIEST, [-27, 3]],
  [FROST_MAGE, [-26, -7]],
  [WARLOCK, [-30, -3]],
  [HUNTER, [-21, 5]],
  [DRUID, [-29, 9]],
  [SHAMAN, [1, -5]],
]);

/** In yards per second. */
const SPEED = 7;

/** What a phase of the fight has. The spells are as in the log. */
interface Phase {
  /** On the tank. It hurts everybody near her every 4 seconds, and everybody near the tank at its end. */
  fire: { aura: string; pulse: string; burst: string };
  /** On two players. It leaves something on the ground where the priest dispels it. */
  mark: string;
  pool: { aura: string; hit: string; radius: number };
}

const MOON: Phase = {
  fire: {
    aura: '1270650,"Lunar Fire",64',
    pulse: '1271100,"Lunar Venting",64',
    burst: '1270830,"Lunar Expulsion",64',
  },
  mark: '1271351,"Lunar Mark",64',
  pool: {
    aura: '1271357,"Collapsing Star",64',
    hit: '1271414,"Collapsing Star",64',
    radius: 9,
  },
};
const VOID: Phase = {
  fire: {
    aura: '1270651,"Umbral Fire",32',
    pulse: '1271047,"Umbral Venting",32',
    burst: '1271008,"Umbral Expulsion",32',
  },
  mark: '1271352,"Umbral Mark",32',
  pool: {
    aura: '1271567,"Umbral Collapse",32',
    hit: '1294914,"Umbral Collapse",32',
    radius: 10,
  },
};

/** Her shield between the two phases, and from when to when she has it. */
const BULWARK = { aura: '1271632,"Astral Bulwark",64', from: 64, to: 76.6 };

/** Who has to bring a mark to the edge of the room, when, and in which direction. */
const MARKS: readonly [second: number, phase: Phase, carrier: Player, degrees: number][] = [
  [14, MOON, HUNTER, 150],
  [14, MOON, DRUID, 186],
  [36, MOON, WARLOCK, 222],
  [36, MOON, FROST_MAGE, 257],
  [58, MOON, PRIEST, 293],
  [58, MOON, FIRE_MAGE, 328],
  [82, VOID, DRUID, 4],
  [82, VOID, WARLOCK, 45],
  [103, VOID, HUNTER, 84],
  [103, VOID, SHAMAN, 121],
];

/** When the tank gets the fire, and for how many seconds. */
const FIRES: readonly [second: number, phase: Phase, lasts: number][] = [
  [10, MOON, 8.5],
  [41, MOON, 8.5],
  [93, VOID, 4.5],
  [102.7, VOID, 8.5],
  [135, VOID, 8.5],
];

class PriestessFight extends InventedFight {
  /** How far she is around the middle, in degrees from the north to the west. */
  private turn = 0;
  /** Those who are on their way to the edge of the room, or who stay there, and where that is. */
  private readonly away = new Map<Fighter, Point>();
  /** When each of them moved the last time. */
  private readonly moved = new Map<Fighter, number>();
  private readonly pools: { unit: string; hit: string; radius: number; place: Point }[] = [];

  constructor() {
    super(PRIESTESS, PLACES);
  }

  protected override plan(): void {
    this.repeat(2, () => {
      this.strike(TANK, 640);
    });
    this.repeat(1, () => {
      this.hurtInPools();
    });
    this.repeat(1, () => {
      this.turn += 1.5;
    });
    this.later(BULWARK.from, () => {
      this.log(changeAura('APPLIED', PRIESTESS.unit, PRIESTESS.unit, BULWARK.aura, 'BUFF'));
    });
    this.later(BULWARK.to, () => {
      this.log(changeAura('REMOVED', PRIESTESS.unit, PRIESTESS.unit, BULWARK.aura, 'BUFF'));
    });
    for (const [second, phase, carrier, degrees] of MARKS) {
      this.later(second, () => {
        this.mark(phase, carrier, turnAround({ x: 36, y: 0 }, degrees));
      });
    }
    for (const [second, { fire }, lasts] of FIRES) {
      this.later(second, () => {
        this.burn(fire, lasts);
      });
    }
  }

  protected override stateOf(fighter: Fighter) {
    this.walk(fighter);
    return super.stateOf(fighter);
  }

  private walk(fighter: Fighter): void {
    const goal = this.away.get(fighter) ?? this.placeOf(fighter);
    const distance = measure(fighter, goal);
    const steps = SPEED * (this.now - (this.moved.get(fighter) ?? 0));
    const part = distance > steps ? steps / distance : 1;
    fighter.x += part * (goal.x - fighter.x);
    fighter.y += part * (goal.y - fighter.y);
    this.moved.set(fighter, this.now);
  }

  /** Where somebody wants to be who has nothing else to do. */
  private placeOf(fighter: Fighter): Point {
    const [north, west] = PLACES.get(fighter as Player) ?? [0, 0];
    return turnAround({ x: 14 + north, y: west }, this.turn);
  }

  private mark({ mark, pool }: Phase, carrier: Player, edge: Point): void {
    const lasts = this.random(7, 9);
    this.stateOf(carrier);
    this.away.set(carrier, edge);
    this.log(changeAura('APPLIED', PRIESTESS.unit, carrier.unit, mark));
    for (let second = 1; second < lasts; second++) {
      this.later(second, () => {
        this.strike(carrier, 190, mark);
      });
    }
    this.later(lasts, () => {
      this.log(changeAura('REMOVED', PRIESTESS.unit, carrier.unit, mark));
      this.leave(pool, carrier);
      // One of them does not walk away.
      if (carrier !== FIRE_MAGE) {
        this.away.delete(carrier);
      }
    });
  }

  /** Something is on the ground now, where the player stands. */
  private leave({ aura, hit, radius }: Phase['pool'], carrier: Player): void {
    const { x, y } = this.stateOf(carrier);
    const spawn = (this.pools.length + 10).toString();
    const unit = `Creature-0-5001-2981-41-265464-00004D5E${spawn},"Anara Chillwind",0xa48,0x80000000`;
    this.log(changeAura('APPLIED', unit, unit, aura));
    this.log(cast(unit, { owner: guidOf(carrier.unit), x, y }, { spell: aura }));
    this.pools.push({ unit, hit, radius, place: { x, y } });
  }

  private hurtInPools(): void {
    for (const { unit, hit, radius, place } of this.pools) {
      for (const member of this.raid.filter((one) => measure(one, place) < radius)) {
        this.strike(member, member === FIRE_MAGE ? 1500 : 420, hit, unit);
      }
    }
  }

  private burn({ aura, pulse, burst }: Phase['fire'], lasts: number): void {
    this.log(changeAura('APPLIED', PRIESTESS.unit, TANK.unit, aura));
    for (let second = 4; second < lasts; second += 4) {
      this.later(second, () => {
        this.hurtAround(PRIESTESS, 19, pulse, 520);
      });
    }
    this.later(lasts, () => {
      this.log(changeAura('REMOVED', PRIESTESS.unit, TANK.unit, aura));
      this.hurtAround(TANK, 9.5, burst, 700);
    });
  }

  private hurtAround(middle: Fighter, radius: number, fields: string, amount: number): void {
    for (const member of this.raid.filter((one) => measure(one, middle) < radius)) {
      this.strike(member, amount, fields);
    }
  }
}

function measure(one: Point, other: Point): number {
  return Math.hypot(one.x - other.x, one.y - other.y);
}

/** Turns a place around the middle of the room, by a number of degrees from the north to the west. */
function turnAround({ x: north, y: west }: Point, degrees: number): Point {
  const angle = (degrees * Math.PI) / 180;
  return {
    x: MIDDLE.x + north * Math.cos(angle) - west * Math.sin(angle),
    y: MIDDLE.y + north * Math.sin(angle) + west * Math.cos(angle),
  };
}

function changeAura(
  change: string,
  source: string,
  target: string,
  fields: string,
  type = 'DEBUFF',
): string {
  return `SPELL_AURA_${change},${source},${target},${fields},${type}`;
}

export const PRIESTESS_FILE = writeFile(
  'WoWCombatLog-122426_210000.txt',
  'ZONE_CHANGE,2981,"Hyjal Summit",242',
  new PriestessFight().write('3341,"Priestess of the Eclipse",242,20', 2981),
);
