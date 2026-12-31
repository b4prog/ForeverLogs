import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ConsentSetting } from '../analytics/consent-setting';

@Component({
  selector: 'app-guide',
  imports: [ConsentSetting, RouterLink],
  template: `
    <h1>Record a combat log</h1>
    <p class="lead">
      The game can write everything that happens in a raid to a text file, called a combat log. That
      file is what ForeverLogs reads.
    </p>
    <ol>
      <li>
        <h2>Turn on Advanced Combat Logging</h2>
        <p>
          In the game, open <b>Options</b>, then <b>System</b>, then <b>Network</b>, and tick
          <b>Advanced Combat Logging</b>. The setting stays on, so you only do this once. Without
          it, the log does not contain anyone’s health or position.
        </p>
      </li>
      <li>
        <h2>Start recording</h2>
        <p>
          Before the first boss, type <code>/combatlog</code> in the chat. The game answers “Combat
          being logged to Logs/WoWCombatLog”. Type it again to stop.
        </p>
        <p>Recording ends when you log out, so start it again for every raid.</p>
      </li>
      <li>
        <h2>Find the file</h2>
        <p>
          The file is in the <b>Logs</b> folder of the game. Unless you installed the game somewhere
          else, that is:
        </p>
        <dl>
          <dt>Windows</dt>
          <dd><code>C:\\Program Files (x86)\\World of Warcraft\\_forever_\\Logs</code></dd>
          <dt>Mac</dt>
          <dd><code>/Applications/World of Warcraft/_forever_/Logs</code></dd>
        </dl>
        <p>
          Its name gives the date, month first, and the time when the recording started. For
          example, <code>WoWCombatLog-010327_203000.txt</code> started on January 3, 2027 at 20:30.
        </p>
      </li>
      <li>
        <h2>Import the file</h2>
        <p>
          On the <a routerLink="/">home page</a>, choose <b>Import combat logs</b> and select the
          file. You can select several at once.
        </p>
        <p>
          Then open the log to see each wipe and kill, boss by boss. Open one of them to see the
          damage and the healing of each player, what hurt the raid, which buffs and debuffs were
          active, who cast what, and what led to each death. You can also watch a replay of the
          whole fight. If the log has other fights against the same boss, the links next to
          <b>Fights</b> open them in the same view.
        </p>
        <p>
          The <b>Player analysis</b> tells each player what to improve. It opens with the one who
          recorded the log, and has all others too. The log has their talents, so ForeverLogs knows
          what matters for each specialization of every class: to keep attacking, casting or
          healing, to use the strong abilities often enough, to keep the right buffs and debuffs
          active, and to lose no energy or free cast. For everybody, it also looks at deaths,
          avoidable damage, food, flasks, elixirs, potions and enchantments.
        </p>
        <p>
          Below most results is what a good one is. Take it as a rule of thumb: a task for the raid
          or a fight with a lot of movement can be a good reason for less. Point at a strip to read
          when something was missing. ForeverLogs knows some specializations only from guides so
          far. For these, the analysis says so.
        </p>
        <p>
          To compare up to six players, tick them under <b>Compare on the chart</b>. The chart then
          has a line for each of them, and the table stays the same. Point at a name above the chart
          to highlight its line.
        </p>
        <p>
          A cross on a chart marks each death. Point at it to read who died. If many died at once,
          <b>Deaths</b> has all of them. Under <b>Damage taken</b>, the list of abilities starts
          with <b>Avoidable damage</b> if the boss has any: what players do not take if they stand
          and move well, such as a pool on the ground.
        </p>
        <p>
          The <b>Heatmap</b> colors the room by how much time the raid spent in each place, from
          green for less to red for the most. Tick some names under <b>Players</b> to see only where
          those were. To see only a part of the fight, first drag over that part on the chart of the
          damage or the healing.
        </p>
        <p>
          In the replay, click on a player or a boss, on the drawing or on its bars. Below the raid
          and the journal, you then see what it has done so far with each ability: the healing of a
          healer, and the damage of anybody else.
        </p>
        <p>
          The replay also shows what a boss does: the areas that hurt or help, such as pools on the
          ground, who carries something, such as a mark that leaves a pool, which enemy runs after
          whom, and who is hit by what the raid can avoid. The signs are explained below the room,
          and the color of what hurts stands for its kind of damage. Untick
          <b>Show mechanics</b> to see only the raid. If the fight has phases, they are in the band
          below the time slider, and the name of the current one is below the time. All of this
          works for every boss of Barrow Deeps, Hyjal Summit and Onyxia's Lair. ForeverLogs knows
          some of them only from guides so far. For these, the journal says so, and there are
          neither areas nor phases.
        </p>
        <p>
          The <b>Journal</b> of a replay tells what happened in the fight: what the boss did, whom
          it hit, and what killed each player. Click on a line to go to 3 seconds before it in the
          replay, and see how it came to that. Tick <b>Only what cost a life</b> to leave out the
          rest. If ForeverLogs does not know the boss yet, the journal only has the deaths.
        </p>
        <p>
          For a wipe, the journal first sums up what cost lives, and how many. When a try is lost,
          the raid often falls apart: at least half of it dies, each player within 15 seconds of the
          one before. These deaths tell less about the wipe. So the journal only tells when that was
          and what it started with, and then counts what cost lives before. Click on a name to go to
          the first time that it cost a life.
        </p>
        <p>
          The button at the top of the raid or the journal minimizes it, which leaves more room for
          the other one. If you minimize both on a wide screen, the drawing becomes larger.
        </p>
        <p>
          To zoom into the room of a replay or a heatmap, use its buttons, or the wheel of the mouse
          while you hold Ctrl or ⌘. Then drag the room to move it.
        </p>
      </li>
    </ol>
    <h2>Your logs stay on your computer</h2>
    <p>
      ForeverLogs reads and keeps your logs in your browser, without an account or an upload. The
      browser can delete them if you do not visit this site for a while, so keep the files too.
    </p>
    <p>
      The icons of the spells and the classes come from another site, Wowhead. As with any picture
      on the web, Wowhead sees your internet address and which icons your browser loads. For a new
      spell, it also gets the number that the game gave to that spell. It never gets your log, a
      character name or the page that you look at.
    </p>
    <p>
      A combat log contains the character names of everyone in the raid. Keep that in mind if you
      share the file.
    </p>
    <app-consent-setting />
  `,
  styles: `
    p {
      max-width: 44rem;
    }
    /* Two steps next to each other if there is room for them. */
    ol {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 34rem), 1fr));
      gap: 1.75rem 3rem;
      margin-block: 2.5rem 1.75rem;
      padding: 0;
    }
    /* The number of the step is in this margin. */
    li {
      margin-left: 1.75rem;
    }
    li::marker {
      color: var(--accent);
      font-size: 1.25rem;
      font-weight: 700;
    }
    li h2 {
      margin-block: 0 0.5rem;
    }
    li p,
    dl {
      margin-block: 0.75rem;
    }
    dt {
      font-weight: 600;
    }
    dd {
      margin: 0.25rem 0 0.75rem;
    }
  `,
})
export class Guide {}
