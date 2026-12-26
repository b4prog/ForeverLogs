import { Service, signal } from '@angular/core';

/** How the visitor arranged the replay. It stays the same for the next try that they open. */
@Service()
export class ReplayLayout {
  readonly isRaidMinimized = signal(false);
}
