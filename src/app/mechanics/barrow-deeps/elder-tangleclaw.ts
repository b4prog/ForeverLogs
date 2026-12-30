import type { KnownBoss } from '../mechanic';

export const ELDER_TANGLECLAW: KnownBoss = {
  name: 'Elder Tangleclaw',
  mechanics: [
    // It jumps from player to player.
    { name: 'Chain Lightning', signal: { kind: 'cast', spells: [1302131] }, hits: [1302131] },
    // Two of his four totems.
    { name: 'Summon Totem', signal: { kind: 'cast', spells: [1298801] } },
    // All four totems, at 30% health.
    { name: 'Totemic Resurgence', signal: { kind: 'cast', spells: [1302496] } },
    // Of the Water Totem, until the raid destroys the bubble around the player.
    {
      name: 'Crushing Waters',
      signal: { kind: 'aura', on: 'player', spells: [1301177] },
      hits: [1301177],
    },
    // Of the Fire Totem, on the whole raid as long as the totem lives.
    { name: 'Flame Nova', hits: [1298920] },
    // He attacks faster and faster as long as the Wind Totem lives.
    { name: 'Furious Assault', signal: { kind: 'aura', on: 'enemy', spells: [1298962] } },
    // It brings more enemies as long as the Earth Totem lives.
    { name: 'Call of the Earth', signal: { kind: 'aura', on: 'enemy', spells: [1299020] } },
  ],
};
