import { readLines } from './read-lines';

describe('readLines', () => {
  async function read(text: string, pieceSize?: number): Promise<string[]> {
    const lines: string[] = [];
    for await (const piece of readLines(new Blob([text]), pieceSize)) {
      lines.push(...piece);
    }
    return lines;
  }

  it('gives the lines without their endings', async () => {
    expect(await read('first\r\nsecond\r\n')).toEqual(['first', 'second']);
    expect(await read('first\nsecond\n')).toEqual(['first', 'second']);
  });

  it('gives a last line that has no ending', async () => {
    expect(await read('first\r\nsecond')).toEqual(['first', 'second']);
  });

  it('gives nothing for an empty file', async () => {
    expect(await read('')).toEqual([]);
  });

  it('gives the same lines wherever the pieces are cut', async () => {
    const lines = ['Éclair de givre', '한국어', '🔥 Feu', 'end'];
    expect(await read(lines.join('\r\n'), 1)).toEqual(lines);
    expect(await read(lines.join('\r\n'), 7)).toEqual(lines);
  });
});
