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
    <h2>What you can see</h2>
    <p>Open a log to find every wipe and kill of your raid, boss by boss. Each of them has:</p>
    <ul>
      <li>
        <h3>Damage and healing</h3>
        <p>Who did how much, what hurt the raid, and what shields absorbed.</p>
      </li>
      <li>
        <h3>Buffs and debuffs</h3>
        <p>When each was active, and for how much of the fight.</p>
      </li>
      <li>
        <h3>Casts</h3>
        <p>Who cast what and when, with the interrupts and dispels.</p>
      </li>
      <li>
        <h3>Deaths</h3>
        <p>What hurt and healed each player in the 10 seconds before.</p>
      </li>
      <li>
        <h3>Replay</h3>
        <p>How the raid moved through the room, with health, casts, deaths and raid markers.</p>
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
