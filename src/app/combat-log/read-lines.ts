/**
 * Reads the lines of a text file, without their line endings.
 *
 * It reads the file piece by piece, because a log can be too large for a single string, and gives
 * the lines of each piece together. The size of a piece is in bytes.
 */
export async function* readLines(file: Blob, pieceSize = 1_000_000): AsyncGenerator<string[]> {
  const decoder = new TextDecoder();
  let rest = '';
  for (let start = 0; start < file.size; start += pieceSize) {
    const piece = await file.slice(start, start + pieceSize).arrayBuffer();
    const lines = (rest + decoder.decode(piece, { stream: true })).split(/\r?\n/);
    rest = lines.pop() ?? '';
    yield lines;
  }
  rest += decoder.decode();
  if (rest !== '') {
    yield [rest];
  }
}
