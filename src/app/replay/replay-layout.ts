import { Service, signal } from '@angular/core';

/** What the panel next to the drawing can show. */
export type PanelView = 'raid' | 'journal';

/** How the visitor arranged the replay. It stays the same for the next try that they open. */
@Service()
export class ReplayLayout {
  readonly panelView = signal<PanelView>('raid');
  readonly isPanelMinimized = signal(false);
  /** Whether the journal leaves out everything that did not cost a life. */
  readonly hasOnlyDeaths = signal(false);
}
