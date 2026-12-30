import { inject, Service, signal } from '@angular/core';
import { assertNever } from '../shared/assert-never';
import type { ImportState } from './import-state';
import { LogChoices } from './log-choices';
import { LogLibrary } from './log-library';

/** A file that the visitor chose, and how far its import is. */
export interface LogImport {
  readonly file: File;
  readonly state: ImportState;
}

/** Imports files one after the other, in the background. */
@Service()
export class LogImporter {
  private readonly library = inject(LogLibrary);
  private readonly choices = inject(LogChoices);
  private readonly queue = signal<readonly LogImport[]>([]);
  private running?: { file: File; worker: Worker };
  private hasAskedToKeepLogs = false;

  readonly imports = this.queue.asReadonly();

  /** Adds files to the queue. They take the place of the imports that are over. */
  add(files: readonly File[], folders: readonly File[] = []): void {
    const added = files.map((file): LogImport => ({
      file,
      state: folders.includes(file) ? { kind: 'failed', problem: 'folder' } : { kind: 'waiting' },
    }));
    this.queue.update((imports) => [...imports.filter(({ state }) => !isOver(state)), ...added]);
    // The list of logs could leave out the new ones.
    this.choices.chooseRaid(undefined);
    this.choices.chooseBoss(undefined);
    this.askToKeepLogs();
    this.startNext();
  }

  /** Forgets a file. If its import is running, nothing of it is stored. */
  cancel(file: File): void {
    this.queue.update((imports) => imports.filter((item) => item.file !== file));
    if (this.running?.file === file) {
      this.stop();
      this.startNext();
    }
  }

  private startNext(): void {
    const next = this.queue().find(({ state }) => state.kind === 'waiting');
    if (!next || this.running) {
      return;
    }
    const { file } = next;
    // Each import has its own worker. Stopping it also gives back the memory that it needed.
    const worker = new Worker(new URL('./import.worker', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<ImportState>) => {
      this.setState(file, data);
    };
    // The worker did not load, for example because a new version of the site replaced it.
    worker.onerror = () => {
      this.setState(file, { kind: 'failed', problem: 'unexpected' });
    };
    worker.postMessage(file);
    this.running = { file, worker };
    this.setState(file, { kind: 'reading', progress: 0 });
  }

  private setState(file: File, state: ImportState): void {
    this.queue.update((imports) =>
      imports.map((item) => (item.file === file ? { file, state } : item)),
    );
    if (isOver(state)) {
      this.stop();
      this.startNext();
    }
  }

  private stop(): void {
    this.running?.worker.terminate();
    this.running = undefined;
    // Even an import that the visitor cancels may just have stored its log.
    this.library.reload();
  }

  /**
   * Asks the browser to keep the logs. Otherwise it can remove them when the disk is full, and Safari
   * does after a week without a visit. Browsers want this question when the visitor does something,
   * because Firefox then asks the visitor.
   */
  private askToKeepLogs(): void {
    // Browsers only have this at a secure address.
    if (this.hasAskedToKeepLogs || !('storage' in navigator)) {
      return;
    }
    this.hasAskedToKeepLogs = true;
    navigator.storage.persist().catch(() => {
      // The browser blocks storage: the import tells the visitor.
    });
  }
}

function isOver(state: ImportState): boolean {
  switch (state.kind) {
    case 'waiting':
    case 'reading':
      return false;
    case 'stored':
    case 'known':
    case 'failed':
      return true;
    default:
      return assertNever(state);
  }
}
