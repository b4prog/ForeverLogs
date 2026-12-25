import { assertNever } from './assert-never';

describe('assertNever', () => {
  it('throws for a value that the compiler did not expect', () => {
    expect(() => assertNever('surprise' as never)).toThrow('Unexpected value: surprise');
  });
});
