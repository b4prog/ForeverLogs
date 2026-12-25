import { Component } from '@angular/core';
import { ImportPanel } from '../library/import-panel';
import { LogList } from '../library/log-list';

@Component({
  selector: 'app-home',
  imports: [ImportPanel, LogList],
  template: `
    <h1>See what happened on every boss try</h1>
    <p class="lead">
      ForeverLogs analyzes World of Warcraft Forever raid logs entirely in your browser. There is no
      account and no upload: the log you open never leaves your computer.
    </p>
    <app-import-panel #importPanel />
    <app-log-list (noneLeft)="importPanel.focus()" />
    <h2>What comes next</h2>
    <p>
      This site is still being built. It already lists every wipe and kill of your raids, and shows
      the damage, the healing, the buffs, the debuffs and the deaths in each.
    </p>
    <ul>
      <li>
        <h3>See every cast</h3>
        <p>Show who cast what and when, with interrupts and dispels.</p>
      </li>
      <li>
        <h3>Replay a try</h3>
        <p>Watch the raid move, with health, deaths and raid markers.</p>
      </li>
    </ul>
  `,
  styles: `
    h2 {
      margin-top: 2.5rem;
    }
    p,
    ul {
      max-width: 44rem;
    }
    ul {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
      gap: 1.5rem 2.5rem;
      padding: 0;
      list-style: none;
    }
    h3 {
      margin-block: 0 0.25rem;
    }
    li p {
      margin-block: 0;
      color: var(--text-muted);
    }
  `,
})
export class Home {}
