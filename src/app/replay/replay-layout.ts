import { computed, Service, signal } from '@angular/core';

/** How the visitor arranged the replay. It stays the same for the next try that they open. */
@Service()
export class ReplayLayout {
  readonly isRaidMinimized = signal(false);
  readonly isJournalMinimized = signal(false);
  /** Whether only the headings of the panels are left, so that the drawing can have their place. */
  readonly hasOnlyHeadings = computed(() => this.isRaidMinimized() && this.isJournalMinimized());
  /** Whether the journal leaves out everything that did not cost a life. */
  readonly hasOnlyDeaths = signal(false);
}
