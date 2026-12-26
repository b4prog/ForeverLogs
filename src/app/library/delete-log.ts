import {
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { nameLog } from './describe-log';
import { LogLibrary } from './log-library';
import type { StoredLog } from './stored-log';

/** A button that deletes a log, after asking the visitor. */
@Component({
  selector: 'app-delete-log',
  template: `
    <button #button type="button" class="ask" (click)="ask(dialog)">
      <!-- The tooltip only explains the icon. Screen readers have the text below. -->
      <span class="icon" title="Delete" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13h10l1-13M10 11v5.5M14 11v5.5" />
        </svg>
      </span>
      <span class="visually-hidden">Delete {{ name() }}</span>
    </button>
    <dialog #dialog [attr.aria-labelledby]="questionId()">
      <h2 [id]="questionId()">Delete this log?</h2>
      <p>{{ name() }}</p>
      <p>
        To get it back, you will need its file: <span class="file">{{ log().fileName }}</span>
      </p>
      @if (hasFailed()) {
        <p role="alert">
          <b>Your browser could not delete this log. Reload this page, then try again.</b>
        </p>
      }
      <div>
        <!-- The first button gets the focus, so that pressing Enter twice does not delete the log. -->
        <button type="button" (click)="dialog.close()">Cancel</button>
        <button type="button" class="button" (click)="delete(dialog)">Delete</button>
      </div>
    </dialog>
  `,
  styles: `
    .ask {
      padding: 0;
      border-color: transparent;
      background: none;
      color: var(--loss);
    }
    .ask:hover {
      background: var(--border);
    }
    .icon {
      display: grid;
      place-items: center;
      width: 2.5rem;
      height: 2.5rem;
    }
    svg {
      width: 1.375rem;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-width: 1.75;
    }
    dialog {
      box-sizing: border-box;
      max-width: min(30rem, 100% - 2rem);
      padding: 1.5rem;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      background: var(--surface);
      color: var(--text);
    }
    dialog::backdrop {
      background: rgb(0 0 0 / 50%);
    }
    h2 {
      margin-top: 0;
    }
    /* Goes to the next line as a whole, unless the name is longer than that line. */
    .file {
      display: inline-block;
      overflow-wrap: anywhere;
    }
    div {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      justify-content: flex-end;
      margin-top: 1.5rem;
    }
  `,
})
export class DeleteLog {
  private readonly library = inject(LogLibrary);
  private readonly button = viewChild.required<ElementRef<HTMLElement>>('button');

  readonly log = input.required<StoredLog>();

  /** The log is gone. This component goes away with it. */
  readonly deleted = output();

  protected readonly name = computed(() => nameLog(this.log()));
  protected readonly questionId = computed(() => `delete-${this.log().startTime.toString()}`);
  protected readonly hasFailed = signal(false);

  focus(): void {
    this.button().nativeElement.focus();
  }

  protected ask(dialog: HTMLDialogElement): void {
    this.hasFailed.set(false);
    dialog.showModal();
  }

  protected async delete(dialog: HTMLDialogElement): Promise<void> {
    try {
      await this.library.delete(this.log());
    } catch {
      this.hasFailed.set(true);
      return;
    }
    // The focus cannot go anywhere else while the dialog is open.
    dialog.close();
    this.deleted.emit();
  }
}
