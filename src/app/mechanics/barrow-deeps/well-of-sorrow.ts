import type { KnownBoss } from '../mechanic';

export const WELL_OF_SORROW: KnownBoss = {
  name: 'Well of Sorrow',
  mechanics: [
    // It gets worse until the player who carries it goes into the puddle of a dead Tear.
    {
      name: 'Power Overwhelming',
      signal: { kind: 'aura', on: 'player', spells: [1293537] },
      hits: [1293537],
      areas: [{ kind: 'circle', radius: 9.5 }],
    },
    // Three of them.
    { name: 'Summon Tears', signal: { kind: 'cast', spells: [1293400] } },
    // The puddle of a dead Tear.
    { name: 'Fel Drenched', signal: { kind: 'cast', spells: [1311670] } },
    // On the tank.
    { name: 'Hydraulic Press', signal: { kind: 'cast', spells: [1293599] }, hits: [1293599] },
    // On the whole raid.
    { name: 'Merciless Flood', signal: { kind: 'cast', spells: [1293569] }, hits: [1293569] },
    // Again and again on the whole raid, as long as nobody is in melee range.
    { name: 'Violent Swell', signal: { kind: 'cast', spells: [1293604] }, hits: [1293604] },
  ],
};
