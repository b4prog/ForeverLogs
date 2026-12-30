import type { KnownBoss } from '../mechanic';

export const OLD_GLOOMLURKER: KnownBoss = {
  name: 'Old Gloomlurker',
  mechanics: [
    {
      name: 'Gruesome Wail',
      signal: { kind: 'cast', spells: [1271848] },
      hits: [1271848],
      areas: [{ kind: 'circle', radius: 27 }],
    },
    // On the tank.
    { name: 'Mournful Blow', signal: { kind: 'cast', spells: [1306438] }, hits: [1306438] },
    // A Mist-Forgotten Horror appears somewhere in the fog.
    { name: 'Beseech the Mists', signal: { kind: 'cast', spells: [1315307] } },
    // The Horror hurts the whole raid with it until it dies.
    {
      name: 'Writhing Agony',
      signal: { kind: 'aura', on: 'enemy', spells: [1271868] },
      hits: [1271867],
    },
  ],
};
