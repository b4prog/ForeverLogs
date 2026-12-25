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
    <app-import-panel />
    <app-log-list />
    <h2>What comes next</h2>
    <p>
      This site is still being built. It already finds and stores every try of your raids, but it
      cannot show them yet.
    </p>
    <ul>
      <li>
        <h3>Open and delete your logs</h3>
        <p>See each wipe and kill of a raid, boss by boss.</p>
      </li>
      <li>
        <h3>Analyze a try</h3>
        <p>Show damage done, damage taken, healing, buffs, debuffs, deaths and casts.</p>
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
