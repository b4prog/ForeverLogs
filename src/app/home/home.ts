import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  template: `
    <h1>See what happened on every boss try</h1>
    <p class="lead">
      ForeverLogs analyzes World of Warcraft Forever raid logs entirely in your browser. There is no
      account and no upload: the log you open never leaves your computer.
    </p>
    <section class="notice">
      <h2>You cannot open a log yet</h2>
      <p>
        This site is still being built. In the meantime,
        <a routerLink="/guide">learn how to record a log</a>, so that your next raid is ready for
        it.
      </p>
    </section>
    <h2>What it will do</h2>
    <ul>
      <li>
        <h3>Split the raid into tries</h3>
        <p>Find every boss encounter, and list each wipe and kill separately.</p>
      </li>
      <li>
        <h3>Keep your logs</h3>
        <p>Store them in your browser, where you can open them again or delete them.</p>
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
    .notice,
    ul {
      max-width: 44rem;
    }
    .notice {
      box-sizing: border-box;
      margin-block: 2rem 2.5rem;
      padding: 1rem 1.25rem;
      border: 1px solid var(--border);
      border-left: 4px solid var(--accent);
      border-radius: 0.5rem;
      background: var(--surface);
    }
    .notice h2 {
      font-size: 1.125rem;
    }
    ul {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
      gap: 1.5rem 2.5rem;
      padding: 0;
      list-style: none;
    }
    .notice h2,
    h3 {
      margin-block: 0 0.25rem;
    }
    .notice p,
    li p {
      margin-block: 0;
    }
    li p {
      color: var(--text-muted);
    }
  `,
})
export class Home {}
