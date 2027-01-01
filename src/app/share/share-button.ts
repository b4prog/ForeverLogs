import { Component, computed, input, resource, signal } from '@angular/core';
import type { StoredLog, Try } from '../library/stored-log';
import { makeFile } from './make-file';
import { saveFile } from './save-file';

const SIZE = new Intl.NumberFormat('en-US', {
  style: 'unit',
  unit: 'megabyte',
  maximumFractionDigits: 1,
});

/** A button that saves a log as a file for others, or only a try of it. Before that, it tells what they will get. */
@Component({
  selector: 'app-share-button',
  template: `
    <button type="button" (click)="open(dialog)">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 15V4M7.5 8 12 3.5 16.5 8M8 11.5H5.5v9h13v-9H16" />
      </svg>
      Share<span class="visually-hidden"> this {{ what() }}</span>
    </button>
    <dialog
      #dialog
      class="floating"
      aria-labelledby="share-title"
      aria-describedby="share-text"
      (close)="isOpen.set(false)"
    >
      <h2 id="share-title">Share this {{ what() }}</h2>
      <p id="share-text">
        You get a file that shows this {{ what() }} in any browser, even offline. It has what the
        game recorded in {{ only() ? 'this fight' : 'each fight' }}, with the character names of
        everyone in the raid.
      </p>
      @if (hasFailed()) {
        <p role="alert">
          <b>The file could not be made. Check your internet connection, then try again.</b>
        </p>
      } @else {
        <p role="status">{{ progress() }}</p>
      }
      <div class="answers">
        <button type="button" (click)="dialog.close()">Cancel</button>
        <!-- Not disabled until the file is there, because it would lose the focus. -->
        <button
          type="button"
          class="button"
          [attr.aria-disabled]="file.isLoading()"
          (click)="save(dialog)"
        >
          {{ hasFailed() ? 'Try again' : 'Save file' }}
        </button>
      </div>
    </dialog>
  `,
  styles: `
    svg {
      width: 1.125rem;
      margin-right: 0.25rem;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-width: 1.75;
      vertical-align: -0.1875rem;
    }
    [aria-disabled='true'] {
      opacity: 0.5;
      cursor: progress;
    }
  `,
})
export class ShareButton {
  readonly log = input.required<StoredLog>();
  /** The only try to share. Missing for the whole log. */
  readonly only = input<Try>();

  protected readonly isOpen = signal(false);
  protected readonly what = computed(() => (this.only() ? 'try' : 'log'));
  /** Starts as soon as the dialog is open, so that the browser can save the file right after the click. */
  protected readonly file = resource({
    params: () => (this.isOpen() ? { log: this.log(), only: this.only() } : undefined),
    loader: ({ params: { log, only } }) => makeFile(log.startTime, only?.position),
  });
  /** While the browser tries again, the resource still has the old error. */
  protected readonly hasFailed = computed(
    () => !this.file.isLoading() && this.file.error() !== undefined,
  );
  protected readonly progress = computed(() =>
    this.file.hasValue()
      ? `The file is ready: ${SIZE.format(this.file.value().size / 1_000_000)}.`
      : 'Preparing the file…',
  );

  protected open(dialog: HTMLDialogElement): void {
    this.isOpen.set(true);
    dialog.showModal();
  }

  /** Saves the file, or makes it again if that failed. */
  protected save(dialog: HTMLDialogElement): void {
    if (this.hasFailed()) {
      this.file.reload();
    } else if (this.file.hasValue()) {
      saveFile(this.file.value());
      dialog.close();
    }
  }
}
