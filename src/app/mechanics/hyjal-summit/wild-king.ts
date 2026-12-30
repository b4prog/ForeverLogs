import type { KnownBoss } from '../mechanic';

/** Until 45% health, he is a raven, a lizard or a spider for 30 seconds each, and himself in between. */
export const WILD_KING: KnownBoss = {
  name: 'The Wild King',
  isFromGuides: true,
  mechanics: [
    // Those of the raven. On the tank.
    {
      name: 'Dire Laceration',
      signal: { kind: 'aura', on: 'player', spells: [1269603] },
      hits: [1269603],
    },
    // On five random players, who run away in fear until somebody dispels it.
    {
      name: 'Dreadful Screech',
      signal: { kind: 'aura', on: 'player', spells: [1269585] },
      hits: [1269585],
    },
    // Those of the lizard. On the tank. It jumps from player to player.
    { name: 'Chain Lightning', signal: { kind: 'cast', spells: [1269904] }, hits: [1269904] },
    // Where he lands after he charged at a random player.
    {
      name: 'Savage Slam',
      signal: { kind: 'cast', spells: [1269868] },
      hits: [1269877],
      avoidableBy: 'all',
    },
    // Those of the spider. On five random players, until somebody dispels it.
    {
      name: 'Malignancy',
      signal: { kind: 'aura', on: 'player', spells: [1269624] },
      hits: [1269624],
    },
    // On five random players, until the raid destroys the web around them.
    { name: 'Silken Tomb', signal: { kind: 'aura', on: 'player', spells: [1269767] } },
    // On the whole raid, from 85% health until the end of the fight.
    {
      name: 'Dreamfall',
      signal: { kind: 'aura', on: 'enemy', spells: [1269045] },
      hits: [1269045, 1269185, 1327341],
    },
    // It brings Wild Spirits, from 65% health until the end of the fight.
    { name: 'Convoke the Spirits', signal: { kind: 'aura', on: 'enemy', spells: [1269047] } },
    // A Wild Spirit runs after the player who carries it.
    {
      name: 'Fixate',
      signal: { kind: 'aura', on: 'player', spells: [1327369] },
      hasLink: true,
    },
    // Of a Wild Spirit that reached its player.
    { name: 'Detonate', hits: [1269508], avoidableBy: 'all' },
    // At 45% health. From then on, he does what all three animals do.
    { name: 'Wild Form', signal: { kind: 'cast', spells: [1269150], castTime: 15_000 } },
    // After the Wild Form, on whoever stands in one of his pools. It also heals him.
    {
      name: 'Assimilation',
      signal: { kind: 'aura', on: 'player', spells: [1269532] },
      hits: [1269532, 1269048],
      avoidableBy: 'all',
    },
  ],
};
