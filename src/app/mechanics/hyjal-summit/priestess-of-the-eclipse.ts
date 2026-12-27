import type { KnownBoss } from '../mechanic';

export const PRIESTESS_OF_THE_ECLIPSE: KnownBoss = {
  name: 'Priestess of the Eclipse',
  mechanics: [
    { name: 'Collapsing Star', hits: [1271414], avoidableBy: 'all' },
    { name: 'Umbral Collapse', hits: [1294914], avoidableBy: 'all' },
    { name: 'Starfall', hits: [1294728], avoidableBy: 'all' },
    { name: 'Gravity Well', hits: [1294928], avoidableBy: 'all' },
  ],
};
