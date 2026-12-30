import type { KnownBoss } from '../mechanic';

export const NYTHUS: KnownBoss = {
  name: 'Nythus the Dreambound',
  isFromGuides: true,
  mechanics: [
    {
      name: 'Breath of Decay',
      signal: { kind: 'cast', spells: [1315237] },
      hits: [1315237],
      avoidableBy: 'others',
    },
    // On the player who is the farthest away from him. It jumps from player to player.
    { name: 'Emerald Lightning', signal: { kind: 'cast', spells: [1296416] }, hits: [1270262] },
    // On five random players, until the raid kills the brambles.
    {
      name: 'Crushing Brambles',
      signal: { kind: 'aura', on: 'player', spells: [1271000] },
      hits: [1271000],
    },
    // Of the brambles, on whom they still hold at the end of a cast of 25 seconds. These players die. No log has told
    // the ID of that cast yet.
    { name: 'Crushing Embrace', signal: { kind: 'aura', on: 'player', spells: [1334278] } },
    // On the whole raid. No guide tells when it comes.
    { name: 'Anguished Outburst', hits: [1271091] },
    // Once he has all of his mana. For 30 seconds, the raid gets mana much faster, and he gets none.
    { name: 'Unstable Dream', signal: { kind: 'cast', spells: [1270643] } },
    // Right after the Unstable Dream. For 10 seconds, he does nothing and everything hurts him more.
    { name: 'Dreamless Waking', signal: { kind: 'aura', on: 'enemy', spells: [1270648] } },
  ],
};
