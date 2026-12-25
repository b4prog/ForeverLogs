// Imports a log in the background. It receives the file, and sends the state of the import each time
// that it changes.
import { importLog } from './import-log';
import type { ImportState } from './import-state';

addEventListener('message', ({ data: file }: MessageEvent<File>) => {
  void importLog(file, (progress) => {
    send({ kind: 'reading', progress });
  }).then(send);
});

function send(state: ImportState): void {
  postMessage(state);
}
