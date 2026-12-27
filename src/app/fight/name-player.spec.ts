import { namePlayer, shortenNames } from './name-player';

describe('shortenNames', () => {
  function shorten(...names: (string | undefined)[]): string[] {
    const players = names.map((name, index) => ({ guid: `Player-${index.toString()}`, name }));
    return shortenNames(players).map(({ name }) => namePlayer(name));
  }

  it('leaves only the first name of a player', () => {
    const names = ['Ilvara-Dawnwhisper-Normal-EU', 'Bram-Larkspur-Normal-EU'];
    expect(shorten(...names)).toEqual(['Ilvara', 'Bram']);
  });

  it('keeps the whole name of players with the same first name', () => {
    const names = ['Ilvara-Dawnwhisper-Normal-EU', 'Bram-Larkspur-Normal-EU'];
    expect(shorten(...names, 'Ilvara-Thornwell-Normal-EU')).toEqual([
      'Ilvara Dawnwhisper',
      'Bram',
      'Ilvara Thornwell',
    ]);
  });

  it('does not invent a name for a player without one', () => {
    expect(shorten(undefined, 'Bram-Larkspur-Normal-EU')).toEqual(['Unknown player', 'Bram']);
  });
});
