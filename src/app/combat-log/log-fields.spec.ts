import { LogFields, LogFormatError } from './log-fields';

describe('LogFields', () => {
  it('reads the fields from left to right', () => {
    const fields = new LogFields('SPELL_HEAL,-12,0x80000000,218.5,nil,1');
    expect(fields.next()).toBe('SPELL_HEAL');
    expect(fields.number()).toBe(-12);
    expect(fields.number()).toBe(2_147_483_648);
    expect(fields.number()).toBe(218.5);
    expect(fields.flag()).toBe(false);
    expect(fields.flag()).toBe(true);
    expect(fields.isAtEnd).toBe(true);
  });

  it('keeps the commas of a text in quotation marks', () => {
    const fields = new LogFields('"Armor +16, Stamina +2",7');
    expect(fields.text()).toBe('Armor +16, Stamina +2');
    expect(fields.number()).toBe(7);
  });

  it('keeps the quotation marks inside of a text', () => {
    expect(new LogFields('""Cold Eye" Warden",7').text()).toBe('"Cold Eye" Warden');
  });

  it('reads both ways to write no', () => {
    const fields = new LogFields('nil,0');
    expect(fields.flag()).toBe(false);
    expect(fields.flag()).toBe(false);
  });

  it('reads a list as one field', () => {
    const fields = new LogFields('[(1,2,(3)),(4,5,())],[6,7],(0,0),[],8');
    expect(fields.next()).toBe('[(1,2,(3)),(4,5,())]');
    const list = fields.list();
    expect(list.number()).toBe(6);
    expect(list.number()).toBe(7);
    expect(list.isAtEnd).toBe(true);
    expect(fields.skip(1).list().isAtEnd).toBe(true);
    expect(fields.number()).toBe(8);
  });

  it('reads a group, which can contain others', () => {
    const fields = new LogFields('(1,(2,()),3),(),4');
    const group = fields.group();
    expect(group.number()).toBe(1);
    expect(group.group().number()).toBe(2);
    expect(group.number()).toBe(3);
    expect(group.isAtEnd).toBe(true);
    expect(fields.group().isAtEnd).toBe(true);
    expect(fields.number()).toBe(4);
  });

  it('reads several numbers in one field', () => {
    const fields = new LogFields('3|4,-1|0x10|2.5,7');
    expect([fields.numbers(), fields.numbers(), fields.numbers()]).toEqual([
      [3, 4],
      [-1, 16, 2.5],
      [7],
    ]);
  });

  it('tells how the next field starts, without reading it', () => {
    const fields = new LogFields('133,Player-1');
    expect(fields.peek()).toBe('1');
    expect(fields.next()).toBe('133');
    expect(fields.peek()).toBe('P');
  });

  it.each(['nil', '', ' ', 'Infinity', '12 yards'])('refuses "%s" as a number', (field) => {
    expect(() => new LogFields(`${field},1`).number()).toThrow(LogFormatError);
  });

  it.each(['nil', '"Frostbolt', '"Frostbolt"16', 'Frostbolt"'])('refuses %s as a text', (field) => {
    expect(() => new LogFields(`${field},1`).text()).toThrow(LogFormatError);
  });

  it.each(['0', '(6,7)', '[6,7', '[6,7]8'])('refuses %s as a list', (field) => {
    expect(() => new LogFields(`${field},1`).list()).toThrow(LogFormatError);
  });

  it.each(['0', '[6,7]', '(6,7', '(6,(7)', '(6,7)8'])('refuses %s as a group', (field) => {
    expect(() => new LogFields(`${field},1`).group()).toThrow(LogFormatError);
  });

  it.each(['nil', '', '3|', '|3', '3|nil'])('refuses "%s" as several numbers', (field) => {
    expect(() => new LogFields(`${field},1`).numbers()).toThrow(LogFormatError);
  });

  it('refuses an unknown flag', () => {
    expect(() => new LogFields('2').flag()).toThrow(LogFormatError);
  });

  it('refuses a line with too few fields', () => {
    expect(() => new LogFields('1,2').skip(3)).toThrow(LogFormatError);
  });

  it.each(['1,2,3', '1,2,'])('refuses %s when two fields are expected', (line) => {
    const fields = new LogFields(line).skip(2);
    expect(() => {
      fields.end();
    }).toThrow(LogFormatError);
  });
});
