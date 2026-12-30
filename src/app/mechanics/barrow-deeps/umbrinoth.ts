import type { KnownBoss } from '../mechanic';

export const UMBRINOTH: KnownBoss = {
  name: 'Umbrinoth',
  mechanics: [
    // In front of him. All players whom it hits share the damage.
    {
      name: 'Infernal Slash',
      signal: { kind: 'cast', spells: [1295903] },
      hits: [1295687],
      areas: [{ kind: 'cone', angle: 28, reach: 32 }],
    },
    // On the closest player, who dies after 10 seconds. If somebody dispels it, it explodes.
    {
      name: 'Mark of Doom',
      signal: { kind: 'aura', on: 'player', spells: [1295704] },
      hits: [1295713, 1296053],
    },
    // On a random player. An Infernal appears where it ends. Until then, the tank leaves flames on the ground.
    {
      name: 'Mark of Chaos',
      signal: { kind: 'aura', on: 'player', spells: [1295767] },
      hits: [1295809],
      avoidableBy: 'others',
    },
    // Around an Infernal, until the end of the fight.
    { name: 'Hellfire', hits: [1295875], avoidableBy: 'all' },
    // On the whole raid, for 6 seconds.
    {
      name: 'Rain of Chaos',
      signal: { kind: 'aura', on: 'enemy', spells: [1295719] },
      hits: [1295722],
    },
    // It opens a portal for more enemies, at 80%, 60%, 40% and 20% health.
    { name: 'Nether Tear', signal: { kind: 'cast', spells: [1295984] } },
    // Around an imp with little health left, unless somebody interrupts it.
    {
      name: 'Phase Explosion',
      signal: { kind: 'cast', spells: [1296425] },
      hits: [1296425],
      avoidableBy: 'all',
      areas: [{ kind: 'circle', radius: 10 }],
    },
    // Of a Felhunter. It heals and protects him until somebody stuns the Felhunter.
    { name: 'Fel Infusion', signal: { kind: 'cast', spells: [1296695] } },
    // At 20% health.
    { name: 'Might of the Legion', signal: { kind: 'aura', on: 'enemy', spells: [1295981] } },
    { name: 'Cave In', signal: { kind: 'cast', spells: [1295983] } },
    { name: 'Berserk', signal: { kind: 'aura', on: 'enemy', spells: [1289125] } },
  ],
};
