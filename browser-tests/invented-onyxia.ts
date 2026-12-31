import {
  DRUID,
  type Fighter,
  FIRE_MAGE,
  FROST_MAGE,
  HUNTER,
  InventedFight,
  PALADIN,
  type Player,
  PRIEST,
  ROGUE,
  SHAMAN,
  spell,
  TANK,
  WARLOCK,
  writeFile,
} from './invented-raid';

/** When the dragon flies, in seconds after the pull. Whoever has to stand next to it then waits. */
const FLIGHT = { from: 72, to: 112 };
/** When the dragon breathes on everybody, in seconds after the pull. Until then, it is after one of them. */
const DEEP_BREATH_AT = 97;

const ONYXIA: Fighter = {
  unit: 'Creature-0-5001-249-41-10184-00004D5E6F,"Onyxia",0xa48,0x80000000',
  health: 520_000,
  maxHealth: 520_000,
  power: 'none',
  x: -14,
  y: -214,
};
const FLAME_BREATH = '18435,"Flame Breath",4';
const FIREBALL = '18392,"Fireball",4';
const DEEP_BREATH = '17086,"Deep Breath",4';
const TAIL_SWEEP = '15847,"Tail Sweep",1';
const CLEAVE = '19983,"Cleave",1';
const ERUPTION = '17731,"Eruption",4';

/** The picture of the player analysis shows this one, who renews two of the debuffs too late. */
const LATE_WARLOCK: Player = {
  ...WARLOCK,
  spells: [
    spell('1311680,"Curse of the Elements",32', 0, 0, { lasts: 300 }),
    spell('11713,"Bane of Agony",32', 0, 1040, { lasts: 24 }),
    spell('25311,"Corruption",32', 0, 820, { lasts: 18, delay: 3 }),
    spell('18881,"Siphon Life",32', 0, 450, { lasts: 30, delay: 17 }),
    spell('25307,"Shadow Bolt",32', 2.5, 930),
  ],
};

class OnyxiaFight extends InventedFight {
  constructor() {
    super(
      ONYXIA,
      new Map([
        [TANK, [11, 0]],
        [ROGUE, [-7, -8]],
        [FIRE_MAGE, [-9, 27]],
        [PALADIN, [17, 16]],
        [PRIEST, [3, -29]],
        [FROST_MAGE, [12, -24]],
        [LATE_WARLOCK, [-6, -33]],
        [HUNTER, [2, 33]],
        [DRUID, [14, 27]],
        [SHAMAN, [-8, 9]],
      ]),
    );
  }

  protected override plan(): void {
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
      this.castAsBoss(DEEP_BREATH, 3, () => {
        for (const target of this.raid) {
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
  }

  protected override isInReach(): boolean {
    return this.now < FLIGHT.from || this.now >= FLIGHT.to;
  }

  /** The dragon bites the tank, or hurts somebody else from the air. */
  private attack(): void {
    if (this.isInReach()) {
      this.strike(TANK, 780);
      return;
    }
    const others = this.raid.filter(({ health, isClose }) => health > 0 && !isClose);
    const isAfterMage = this.now > DEEP_BREATH_AT - 10 && this.now < DEEP_BREATH_AT;
    const target = isAfterMage ? FIRE_MAGE : others[Math.floor(this.random(0, others.length))];
    this.castAsBoss(FIREBALL, 1.5, () => {
      this.strike(target ?? TANK, 1100, FIREBALL);
    });
  }

  private breathe(): void {
    if (this.isInReach()) {
      this.castAsBoss(FLAME_BREATH, 2, () => {
        this.strike(TANK, 1700, FLAME_BREATH);
      });
    }
  }

  /** Hurts about half of the raid, once the dragon is back on the ground. */
  private burnFloor(): void {
    if (this.now > FLIGHT.to) {
      for (const target of this.raid.filter(() => this.random(0, 1) < 0.5)) {
        this.strike(target, 560, ERUPTION);
      }
    }
  }
}

export const ONYXIA_FILE = writeFile(
  'WoWCombatLog-122426_200000.txt',
  'ZONE_CHANGE,249,"Onyxia\'s Lair",243',
  new OnyxiaFight().write('1084,"Onyxia",243,10', 249),
);
