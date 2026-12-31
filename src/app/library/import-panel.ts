import { Component, type ElementRef, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { count, countTries } from './describe-log';
import type { ImportProblem } from './import-state';
import { LogImporter } from './log-importer';
import { LogLibrary } from './log-library';
import type { StoredLog } from './stored-log';

const PROBLEMS: Readonly<Record<ImportProblem, string>> = {
  notALog:
    'This is not a combat log of World of Warcraft Forever. The game names them WoWCombatLog, followed by the date and the time.',
  basicLogging:
    'Advanced Combat Logging was off, so this log lacks what ForeverLogs needs. Turn it on before your next raid: the guide shows where.',
  noFights: 'There is no boss fight in this log.',
  folder: 'This is a folder. Open it, select the logs in it, then drop them here.',
  unreadableFile:
    'Your browser could not read this file. If the game is still recording, type /combatlog to stop it. Then choose the file again.',
  storageFull: 'There is not enough free space on this device to store this log.',
  storageBlocked:
    'Your browser does not let this site store anything. This can happen in a private window, or when you block cookies.',
  unexpected: 'Something went wrong. Reload this page, then choose the file again.',
};

@Component({
  selector: 'app-import-panel',
  imports: [RouterLink],
  host: {
    class: 'glass',
    '(document:dragover)': 'allowDrop($event)',
    '(document:drop)': 'importDropped($event)',
  },
  template: `
    <div class="line">
      <div class="choose">
        <label class="button">
          <!-- The empty title prevents a tooltip that says that no file is chosen. -->
          <input
            #input
            type="file"
            accept=".txt"
            multiple
            title=""
            (change)="importChosen(input)"
          />
          Import combat logs
        </label>
        <span>or drop them anywhere on this page</span>
      </div>
      <p class="hint">
        The game writes them to its <b>Logs</b> folder.
        <a routerLink="/guide">See how to record and find them</a>
      </p>
    </div>
    <ul>
      @for (item of importer.imports(); track item.file) {
        @let state = item.state;
        @let name = item.file.name;
        <li>
          <p role="status">
            <b>{{ name }}</b>
            <span>
              @switch (state.kind) {
                @case ('waiting') {
                  Waiting
                }
                @case ('reading') {
                  Reading
                }
                @case ('stored') {
                  Imported: {{ countTries(state.log) }}.
                  @if (state.skippedFights > 0) {
                    {{ count(state.skippedFights, 'more try was', 'more tries were') }} recorded
                    without Advanced Combat Logging and left out.
                  }
                }
                @case ('known') {
                  You already have this log: {{ countTries(state.log) }}.
                }
                @case ('failed') {
                  {{ problems[state.problem] }}
                }
                @default never(state);
              }
            </span>
          </p>
          @if (state.kind === 'reading') {
            <progress [value]="state.progress" [attr.aria-label]="'Reading ' + name"></progress>
          }
          @if (state.kind === 'waiting' || state.kind === 'reading') {
            <button type="button" (click)="cancel(item.file)">
              Cancel<span class="visually-hidden"> the import of {{ name }}</span>
            </button>
          }
          @if ((state.kind === 'stored' || state.kind === 'known') && isStored(state.log)) {
            <a [routerLink]="['/logs', state.log.startTime]">
              Open<span class="visually-hidden"> {{ name }}</span>
            </a>
          }
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
      margin-block: 0 2.5rem;
      padding: 1.25rem;
      border: 2px dashed color-mix(in srgb, var(--accent) 45%, transparent);
      box-shadow: 0 0.5rem 1.75rem var(--shade);
    }
    .line,
    .choose {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem 1rem;
      align-items: center;
    }
    .line {
      justify-content: space-between;
    }
    label {
      position: relative;
    }
    label:has(:focus-visible) {
      outline: 2px solid var(--link);
      outline-offset: 2px;
    }
    /* Covers the button, so that a click anywhere on it opens the list of files. */
    input {
      position: absolute;
      inset: 0;
      width: 100%;
      opacity: 0;
      cursor: pointer;
    }
    .hint {
      margin: 0;
      color: var(--text-muted);
    }
    /* As many columns as there is room for, so that several files do not push the list of logs away. */
    ul {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
      gap: 0 2rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 0.25rem 1rem;
      align-items: center;
      margin-top: 1rem;
      padding-top: 1rem;
      border-top: 1px solid var(--border);
    }
    li p {
      margin: 0;
    }
    li b {
      display: block;
      overflow-wrap: anywhere;
    }
    progress {
      grid-row: 2;
      width: 100%;
      accent-color: var(--accent);
    }
    li button,
    li a {
      grid-area: 1 / 2 / span 2;
    }
  `,
})
export class ImportPanel {
  private readonly library = inject(LogLibrary);
  private readonly input = viewChild.required<ElementRef<HTMLElement>>('input');
  protected readonly importer = inject(LogImporter);
  protected readonly problems = PROBLEMS;
  protected readonly count = count;
  protected readonly countTries = countTries;

  /** Moves the focus to the button that imports logs. */
  focus(): void {
    this.input().nativeElement.focus();
  }

  protected importChosen(input: HTMLInputElement): void {
    this.importer.add([...(input.files ?? [])]);
    // The visitor can choose the same file again, for example once the raid is over.
    input.value = '';
  }

  /** The visitor may have deleted a log since its import. */
  protected isStored({ startTime }: StoredLog): boolean {
    return this.library.find(startTime) !== undefined;
  }

  /** Without this, the browser would leave the site to show the file. */
  protected allowDrop(event: DragEvent): void {
    if (event.dataTransfer?.types.includes('Files')) {
      event.preventDefault();
    }
  }

  protected importDropped(event: DragEvent): void {
    const files = [...(event.dataTransfer?.files ?? [])];
    if (event.dataTransfer && files.length > 0) {
      event.preventDefault();
      this.importer.add(files, findFolders(event.dataTransfer));
    }
  }

  /** Moves the focus, because the button that had it disappears. */
  protected cancel(file: File): void {
    this.importer.cancel(file);
    this.focus();
  }
}

/** The dropped files that are folders. Only the items tell, and they are in the order of the files. */
function findFolders({ files, items }: DataTransfer): File[] {
  const entries = [...items]
    .filter(({ kind }) => kind === 'file')
    .map((item) => item.webkitGetAsEntry());
  return [...files].filter((_, index) => entries[index]?.isDirectory);
}
