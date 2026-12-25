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

  get isAtEnd(): boolean {
    return this.position >= this.line.length;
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
    const field = this.next();
    const value = Number(field);
    if (field === '' || Number.isNaN(value)) {
      throw new LogFormatError(`Expected a number instead of ${field}`);
    }
    return value;
  }

  /** A text in quotation marks. */
  text(): string {
    const field = this.next();
    if (!field.startsWith('"')) {
      throw new LogFormatError(`Expected a text in quotation marks instead of ${field}`);
    }
    return field.slice(1, -1);
  }

  oneOf<T extends string>(values: readonly T[]): T {
    const field = this.next();
    const value = values.find((candidate) => candidate === field);
    if (value === undefined) {
      throw new LogFormatError(`Expected ${values.join(' or ')} instead of ${field}`);
    }
    return value;
  }

  /** The log writes 1 for yes and nil for no. */
  flag(): boolean {
    return this.oneOf(['1', 'nil']) === '1';
  }

  /** The fields of a list, which is in brackets. */
  list(): LogFields {
    return new LogFields(this.next().slice(1, -1));
  }

  /** Checks that every field was read. A field that nobody expects means that the format changed. */
  end(): void {
    if (!this.isAtEnd) {
      throw new LogFormatError(`Unexpected fields: ${this.line.slice(this.position)}`);
    }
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
    const end = this.line.indexOf(closing, this.position + 1);
    if (end === -1) {
      throw new LogFormatError(`Expected a closing ${closing}`);
    }
    return end;
  }
}
