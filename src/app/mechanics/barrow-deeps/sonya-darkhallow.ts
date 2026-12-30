import type { KnownBoss } from '../mechanic';

export const SONYA_DARKHALLOW: KnownBoss = {
  name: 'Sonya Darkhallow',
  mechanics: [
    // On the tank, right before a Shadow Strike.
    { name: 'Forceful Kick', signal: { kind: 'cast', spells: [1292753] }, hits: [1292753] },
    // On the tank, who has hardly any armor for 14 seconds.
    {
      name: 'Shadow Strike',
      signal: { kind: 'aura', on: 'player', spells: [1292387] },
      hits: [1292387],
    },
    // Right after she appears next to a random player. The wounds hurt for another 15 seconds.
    {
      name: 'Fan of Knives',
      signal: { kind: 'cast', spells: [1292396] },
      hits: [1292396],
      areas: [{ kind: 'circle', radius: 10 }],
    },
    // On the whole raid, for 22 seconds.
    {
      name: 'Enveloping Shadows',
      signal: { kind: 'cast', spells: [1292989], lasts: 22_000 },
      hits: [1293002],
    },
    // Around her, three times during Enveloping Shadows. Each one leaves a Shadow Pool until the end of the fight.
    {
      name: 'Shadow Barrage',
      signal: { kind: 'cast', spells: [1305053] },
      hits: [1305053],
      avoidableBy: 'all',
      areas: [{ kind: 'circle', radius: 10.5 }],
    },
    // Where a Shadow Barrage was.
    {
      name: 'Shadow Pool',
      signal: { kind: 'pool', leftBy: 'cast', spells: [1305053], delay: 1000 },
      hits: [1305343],
      avoidableBy: 'all',
      areas: [{ kind: 'circle', radius: 5 }],
    },
    // On a player who stepped on a trap, and on whoever is near them.
    { name: 'Trap of Night', signal: { kind: 'aura', on: 'player', spells: [1305350] } },
    // On whoever is in the beam of a Guardian Effigy. One stands in the west of the room, and one in the east.
    {
      name: 'Mark of the Raven',
      signal: { kind: 'aura', on: 'player', spells: [1310753] },
      hits: [1310753],
      avoidableBy: 'all',
      hasLink: true,
    },
    // Hardly anything hurts her until the raid kills the Avatar.
    { name: 'Avatar of Vengeance', signal: { kind: 'aura', on: 'enemy', spells: [1292836] } },
    // Of the spirits that come with the Avatar.
    { name: 'Shadow Sphere', signal: { kind: 'cast', spells: [1292604] }, hits: [1292604] },
    // After the death of the Avatar. For 10 seconds, she does nothing and everything hurts her more.
    { name: 'Assimilate', signal: { kind: 'aura', on: 'enemy', spells: [1292832] } },
  ],
  phases: [
    { name: 'Sonya' },
    { name: 'Enveloping Shadows', start: { kind: 'cast', spell: 1292989 } },
    // The end of what Enveloping Shadows does to the raid.
    { name: 'Sonya', start: { kind: 'auraEnd', on: 'player', spell: 1293002 } },
    { name: 'Avatar of Vengeance', start: { kind: 'auraStart', spell: 1292836 } },
    { name: 'Sonya', start: { kind: 'auraEnd', spell: 1292836 } },
  ],
};
