import { isControlledByPlayer, isCreature, isPlayer } from './unit';

// Every name and every identifier of a player or a creature in this file is invented.
describe('unit', () => {
  it.each([
    ['Player-5001-0A1B2C3D', true, false],
    ['Creature-0-5001-3052-41-250001-00004D5E6F', false, true],
    ['Vehicle-0-5001-3052-41-250002-00004D5E70', false, true],
    ['Pet-0-5001-3052-41-165001-0100000001', false, false],
    ['GameObject-0-5001-3052-41-180001-00004D5E71', false, false],
  ])('tells the type of %s', (guid, player, creature) => {
    expect(isPlayer(guid)).toBe(player);
    expect(isCreature(guid)).toBe(creature);
  });

  it.each([
    ['a player', 0x512, true],
    ['a pet', 0x1112, true],
    ['a totem', 0x2112, true],
    ['an enemy that a player controls', 0x1112, true],
    ['an enemy', 0xa48, false],
    ['a player that an enemy controls', 0x1240, false],
  ])('tells whether a player controls %s', (_, flags, expected) => {
    const unit = { guid: 'Creature-0-5001-3052-41-250001-00004D5E6F', name: '', raidFlags: 0 };
    expect(isControlledByPlayer({ ...unit, flags })).toBe(expected);
  });
});
