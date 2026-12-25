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

  it('tells how the next field starts, without reading it', () => {
    const fields = new LogFields('133,Player-1');
    expect(fields.peek()).toBe('1');
    expect(fields.next()).toBe('133');
    expect(fields.peek()).toBe('P');
  });

  it('refuses what it does not expect', () => {
    expect(() => new LogFields('nil').number()).toThrow(LogFormatError);
    expect(() => new LogFields(',1').number()).toThrow(LogFormatError);
    expect(() => new LogFields('nil').text()).toThrow(LogFormatError);
    expect(() => new LogFields('2').flag()).toThrow(LogFormatError);
    expect(() => new LogFields('"Frostbolt').text()).toThrow(LogFormatError);
  });

  it('refuses a line with too few or too many fields', () => {
    const fields = new LogFields('1,2');
    expect(() => {
      fields.end();
    }).toThrow(LogFormatError);
    expect(() => fields.skip(3)).toThrow(LogFormatError);
  });
});
