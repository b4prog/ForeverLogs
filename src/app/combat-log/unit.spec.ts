import {
  creatureId,
  isControlledByPlayer,
  isCreature,
  isHostile,
  isPet,
  isPlayer,
  isRaidMember,
  isRecorder,
} from './unit';

// Every name and every identifier of a player or a creature in this file is invented.
describe('unit', () => {
  it.each([
    ['Player-5001-0A1B2C3D', [true, false, false]],
    ['Pet-0-5001-3052-41-165001-0100000001', [false, true, false]],
    ['Creature-0-5001-3052-41-250001-00004D5E6F', [false, false, true]],
    ['Vehicle-0-5001-3052-41-250002-00004D5E70', [false, false, true]],
    ['GameObject-0-5001-3052-41-180001-00004D5E71', [false, false, false]],
  ])('tells the type of %s', (guid, expected) => {
    expect([isPlayer(guid), isPet(guid), isCreature(guid)]).toEqual(expected);
  });

  it('gives the same ID to creatures of the same kind', () => {
    expect(creatureId('Creature-0-5001-3052-41-250001-00004D5E6F')).toBe('250001');
    expect(creatureId('Vehicle-0-5001-3052-41-250001-00014D5E70')).toBe('250001');
  });

  it.each([
    ['the player who records', 'Player-5001-0A1B2C3D', 0x511, true, true],
    ['a player of the same party', 'Player-5001-0A1B2C3D', 0x512, true, false],
    ['a player of another party', 'Player-5001-0A1B2C3D', 0x514, true, false],
    ['a player who is not in the raid', 'Player-5001-0A1B2C3D', 0x518, false, false],
    ['a pet of the raid', 'Pet-0-5001-3052-41-165001-0100000001', 0x1114, false, false],
    [
      'the pet of the player who records',
      'Pet-0-5001-3052-41-165001-0100000001',
      0x1111,
      false,
      false,
    ],
  ])('tells whether %s is in the raid, and records it', (_, guid, flags, inRaid, records) => {
    const unit = { guid, name: '', flags, raidFlags: 0 };
    expect([isRaidMember(unit), isRecorder(unit)]).toEqual([inRaid, records]);
  });

  it.each([
    ['a player', 0x512, true, false],
    ['a pet', 0x1112, true, false],
    ['a totem', 0x2112, true, false],
    ['a totem that is gone', 0xa28, false, false],
    ['an enemy that a player controls', 0x1112, true, false],
    ['an enemy', 0xa48, false, true],
    ['a player that an enemy controls', 0x1240, false, true],
  ])('tells who controls %s, and whether it is hostile', (_, flags, controlled, hostile) => {
    const unit = { guid: 'Creature-0-5001-3052-41-250001-00004D5E6F', name: '', raidFlags: 0 };
    expect(isControlledByPlayer({ ...unit, flags })).toBe(controlled);
    expect(isHostile({ ...unit, flags })).toBe(hostile);
  });
});
