/** Thrown for a line that does not have the expected format. */
export class LogFormatError extends Error {}

/** What ends a field that can contain commas, by the character that starts it. */
const CLOSING = new Map([
  ['"', '"'],
  ['[', ']'],
  ['(', ')'],
]);

/** Reads the fields of a line one after the other. Commas separate them. */
export class LogFields {
  private readonly line: string;
  private position: number;

  constructor(line: string, position = 0) {
    this.line = line;
    this.position = position;
  }

  /**
   * Whether every field was read. After a comma there is always one more field, even if it is empty.
   * An empty list does not have any.
   */
  get isAtEnd(): boolean {
    return this.line === '' || this.position > this.line.length;
  }

  /** The first character of the next field, which stays the next one. */
  peek(): string {
    return this.line.charAt(this.position);
  }

  /** The next field, exactly as the log has it. */
  next(): string {
    const start = this.position;
    const end = this.findEnd();
    this.position = end + 1;
    return this.line.slice(start, end);
  }

  skip(count: number): this {
    for (let skipped = 0; skipped < count; skipped++) {
      this.position = this.findEnd() + 1;
    }
    return this;
  }

  /** A number, either decimal or hexadecimal. */
  number(): number {
    return parseNumber(this.next());
  }

  /** Several numbers, such as `3|4`. Most fields only have one. */
  numbers(): [number, ...number[]] {
    const [first = '', ...others] = this.next().split('|');
    return [parseNumber(first), ...others.map(parseNumber)];
  }

  /** A text in quotation marks. It can contain more of them, as the names of some creatures do. */
  text(): string {
    return this.inside('"', '"');
  }

  oneOf<T extends string>(values: readonly T[]): T {
    const field = this.next();
    const value = values.find((candidate) => candidate === field);
    if (value === undefined) {
      throw new LogFormatError(`Expected ${values.join(' or ')} instead of ${field}`);
    }
    return value;
  }

  /** The log writes 1 for yes, and nil or 0 for no. */
  flag(): boolean {
    return this.oneOf(['1', 'nil', '0']) === '1';
  }

  /** The fields of a list, which is in brackets. */
  list(): LogFields {
    return new LogFields(this.inside('[', ']'));
  }

  /** The fields of a group, which is in parentheses. */
  group(): LogFields {
    return new LogFields(this.inside('(', ')'));
  }

  /** Checks that every field was read. A field that nobody expects means that the format changed. */
  end(): void {
    if (!this.isAtEnd) {
      throw new LogFormatError(`Unexpected fields: ${this.line.slice(this.position)}`);
    }
  }

  /** The next field without the characters around it. */
  private inside(opening: string, closing: string): string {
    const field = this.next();
    if (!field.startsWith(opening) || !field.endsWith(closing)) {
      throw new LogFormatError(`Expected ${opening} and ${closing} around ${field}`);
    }
    return field.slice(1, -1);
  }

  private findEnd(): number {
    if (this.isAtEnd) {
      throw new LogFormatError('A field is missing');
    }
    const comma = this.line.indexOf(',', this.findComma());
    return comma === -1 ? this.line.length : comma;
  }

  /** Where to look for the comma that ends the field: a quoted text or a list can contain others. */
  private findComma(): number {
    const closing = CLOSING.get(this.line.charAt(this.position));
    if (closing === undefined) {
      return this.position;
    }
    const end =
      closing === ')' ? this.findGroupEnd() : this.line.indexOf(closing, this.position + 1);
    if (end === -1) {
      throw new LogFormatError(`Expected a closing ${closing}`);
    }
    return end;
  }

  /** Where the group ends that starts here. Unlike a text or a list, it can contain others. */
  private findGroupEnd(): number {
    let depth = 0;
    for (let position = this.position; position < this.line.length; position++) {
      const character = this.line.charAt(position);
      if (character === '(') {
        depth++;
      } else if (character === ')') {
        depth--;
      }
      if (depth === 0) {
        return position;
      }
    }
    return -1;
  }
}

function parseNumber(field: string): number {
  // A blank field would count as 0.
  const value = field.trim() === '' ? NaN : Number(field);
  if (!Number.isFinite(value)) {
    throw new LogFormatError(`Expected a number instead of ${field}`);
  }
  return value;
}
