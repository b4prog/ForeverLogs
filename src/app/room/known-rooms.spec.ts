import { KNOWN_ROOMS } from './known-rooms';
import { pointsOf, type Room } from './room';
import { findFloor } from './testing/find-floor';

describe('KNOWN_ROOMS', () => {
  /** The encounters, with the size of each room from the west to the east and from the north to the south. */
  const SIZES: [string, number, number, number][] = [
    ['Chillhowl', 3491, 191, 127],
    ['Elder Tangleclaw', 3486, 107, 78],
    ['Khalith', 3489, 131, 98],
    ['the Well of Sorrow', 3483, 119, 79],
    ['Amethrax', 3484, 208, 175],
    ['Umbrinoth', 3488, 109, 117],
    ["Del'lynar Songwood", 3487, 114, 106],
    ['the Torment of the Sayaad', 3485, 87, 73],
    ['Sonya Darkhallow', 3490, 112, 105],
    ['Bandalar', 3337, 100, 94],
    ['the Council of Thorns', 3347, 140, 125],
    ['Nythus', 3348, 140, 125],
    ['Old Gloomlurker', 3338, 178, 123],
    ['Gharalis', 3345, 178, 119],
    ['Kathris', 3346, 175, 117],
    ['the Ancient of Decay', 3344, 191, 127],
    ['the Time-Lost Battalion', 3339, 150, 100],
    ['Sylvestris and Stormwraith', 3340, 153, 102],
    ['the Priestess of the Eclipse', 3341, 156, 104],
    ["the Restoration of Ala'ro", 3342, 138, 92],
    ['Tracker Stillwind', 3343, 152, 110],
    ['the Wild King', 3349, 92, 82],
    ['Onyxia', 1084, 130, 177],
  ];

  function find(encounterId: number): Room {
    const room = KNOWN_ROOMS.get(encounterId);
    if (!room) {
      throw new Error('The site does not know this room');
    }
    return room;
  }

  it('has no other room', () => {
    expect([...KNOWN_ROOMS.keys()].sort()).toEqual(SIZES.map(([, id]) => id).sort());
  });

  it.each(SIZES)('has the room of %s', (_, encounterId, width, height) => {
    const corners = find(encounterId).floor.flatMap(pointsOf);
    const measure = (values: number[]) => Math.round(Math.max(...values) - Math.min(...values));
    expect(measure(corners.map(({ y }) => y))).toBe(width);
    expect(measure(corners.map(({ x }) => x))).toBe(height);
  });

  it.each(SIZES)('only draws inside of the frame for %s', (_, encounterId) => {
    const { floor, area, steps = [], frame } = find(encounterId);
    const outlines = [...floor, ...(area?.outlines ?? [])];
    const lines = [...outlines, ...steps];
    const { south = 0, north = 0, east = 0, west = 0 } = frame ?? {};
    const isInside = ({ x, y }: { x: number; y: number }) =>
      south <= x && x <= north && east <= y && y <= west;
    expect(lines.flatMap(pointsOf).filter((corner) => !isInside(corner))).toEqual([]);
    expect(lines.filter(({ length }) => length % 2 !== 0 || length < 4)).toEqual([]);
    expect(outlines.filter(({ length }) => length < 6)).toEqual([]);
  });

  // Each of them would fail if the drawing was mirrored or had another place.
  it.each([
    ['the southern pillar of Amethrax', 3484, { x: 758, y: 8 }, false],
    ['the northern pillar of Amethrax', 3484, { x: 804, y: 44 }, false],
    ['the ground between both pillars', 3484, { x: 781, y: 26 }, true],
    ['the hole in the Well of Sorrow', 3483, { x: 1002, y: 581 }, false],
    ['the edge of that well', 3483, { x: 1009, y: 584 }, true],
    ['the fallen log beside that well', 3483, { x: 982, y: 603 }, true],
    ['the eastern side of the nest of Khalith', 3489, { x: 1222, y: 253 }, true],
    ['the hull of that nest', 3489, { x: 1222, y: 249 }, false],
    ['the edge of the room of Sonya Darkhallow', 3490, { x: 1080, y: -488 }, true],
    ['the wall of that room', 3490, { x: 1084, y: -489 }, false],
    ['a ruin of the Council of Thorns', 3347, { x: -5065, y: 4965 }, false],
    ['the way to Umbrinoth', 3488, { x: 1275, y: -447 }, true],
    ['the wall beside that way', 3488, { x: 1275, y: -480 }, false],
    ['the northern edge of the cave of Onyxia', 1084, { x: 37, y: -212 }, true],
    ['the rock behind it', 1084, { x: 40, y: -212 }, false],
    ['the eastern tunnel of that cave', 1084, { x: -45, y: -270 }, true],
  ])('knows whether players can stand at %s', (_, encounterId, place, isFloor) => {
    expect(findFloor(find(encounterId))(place)).toBe(isFloor);
  });
});
