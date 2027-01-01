// Writes the list of what the site knows about what protects players, from the catalog of defenses. With `--check`, it only
// tells whether that list is up to date. Run it with `make defense-list` or `make defense-list-check`.
import './run-typescript.mjs';
import { writeList } from './write-list.mjs';

const { DEFENSES } = await import('../src/app/defenses/defenses');
const { describeDefenses } = await import('../src/app/defenses/testing/describe-defenses');

await writeList('docs/defenses.md', describeDefenses(DEFENSES), {
  content: `${DEFENSES.length} effects`,
  command: 'make defense-list',
});
