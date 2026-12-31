import { Component, computed, input, viewChildren } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import { ClassIcon } from '../class-icon/class-icon';
import type { Player } from '../combat-log/fight';
import { findTimes, toPercent } from '../fight/chart-scale';
import { classColor, namePlayer } from '../fight/name-player';
import { StripGroup } from '../fight/strip-group';
import { formatTime, lastSecond, measureFight } from '../fight/time-range';
import { TimeStrip } from '../fight/time-strip';
import { analyzePlayer, findAbility } from '../player-analysis/analyze-player';
import type { CheckKind } from '../player-analysis/check';
import type { FightRecord } from '../player-analysis/fight-record';
import { findSpec } from '../player-analysis/find-spec';
import type { Finding } from '../player-analysis/finding';
import { NO_SPELL } from '../spell-icon/no-spell';
import { SpellIcon } from '../spell-icon/spell-icon';
import { describeFinding } from './describe-finding';
import { describeSpec, listFacts } from './describe-player';
import { drawFinding } from './draw-finding';
import { RatingSign } from './rating-sign';

/** In milliseconds. In a shorter try, a single mistake changes the results a lot. */
const SHORT_TRY = 60_000;

/** A finding is about the whole try, whatever part of it the other views show. */
const WHOLE_TRY: Params = { from: null, to: null };

/** The views that tell more about a finding, if there is anything to see. */
const MORE: Readonly<Partial<Record<CheckKind, { name: string; choices: Params }>>> = {
  dead: { name: 'Show the deaths', choices: { show: 'deaths', ...WHOLE_TRY } },
  avoidable: {
    name: 'Show the avoidable damage',
    choices: { show: 'damage-taken', ability: 'avoidable', by: 'ability', ...WHOLE_TRY },
  },
};

/** Shows what a player did well in a try, and what the player can do better. */
@Component({
  selector: 'app-player-report',
  imports: [ClassIcon, RatingSign, RouterLink, SpellIcon, TimeStrip],
  template: `
    <header>
      <span class="mark" [style.background]="color()"></span>
      <div>
        <h3>
          @if (player().playerClass; as playerClass) {
            <app-class-icon [playerClass]="playerClass" />
          }
          {{ name() }}
        </h3>
        <p>{{ specName() }}</p>
      </div>
      <dl>
        @for (fact of facts(); track fact.label) {
          <div>
            <dt>{{ fact.label }}</dt>
            <dd>{{ fact.value }}</dd>
          </div>
        }
      </dl>
    </header>
    @for (note of notes(); track note) {
      <p class="note">{{ note }}</p>
    }
    <p class="note">
      Each strip shows the whole try. It is high <span class="key"></span> while all was as it
      should be, and low <span class="lost key"></span> while something was lost. Where it is empty,
      the time does not count, such as while the player was dead or no enemy was there.
    </p>
    @for (section of sections(); track section.id) {
      <section [class]="section.id" [attr.aria-labelledby]="section.id">
        <h4 [id]="section.id">{{ section.name }}</h4>
        @if (section.text) {
          <p class="note">{{ section.text }}</p>
        }
        @if (section.rows.length > 0) {
          <div class="box">
            @if (section.hasStrips) {
              <div class="times" aria-hidden="true">
                @for (time of times(); track time) {
                  <span [style.left.%]="toPercent(time, duration())">{{ formatTime(time) }}</span>
                }
              </div>
            }
            <ul>
              @for (row of section.rows; track row.id) {
                <li>
                  <div class="what">
                    <app-spell-icon [spellId]="row.spellId" />
                    <div>
                      <b>{{ row.title }}</b>
                      @if (row.measure) {
                        &ngsp;<span class="detail">{{ row.measure }}</span>
                      }
                      <br />{{ row.result }}
                      @if (row.goal) {
                        <br /><span class="detail">Good: {{ row.goal }}</span>
                      }
                      @if (section.id === 'improve' && row.rating) {
                        <br /><app-rating-sign [rating]="row.rating" />
                      }
                    </div>
                  </div>
                  <div>
                    @if (row.timeline; as timeline) {
                      <app-time-strip
                        #strip
                        [name]="row.title"
                        [timeline]="timeline"
                        [color]="row.rating ? 'var(--gain)' : 'var(--text-muted)'"
                        [second]="group.place()?.second"
                        [isRead]="group.place()?.id === row.id"
                        [isTabStop]="group.tabStop() === row.id"
                        (pointed)="group.point(row.id, $event)"
                        (focused)="group.focus(row.id, $event)"
                        (moved)="group.goOn(strips(), strip, $event)"
                      />
                    }
                    <p>
                      {{ row.advice }}
                      @if (row.more; as more) {
                        <a
                          [routerLink]="[]"
                          [queryParams]="more.choices"
                          queryParamsHandling="merge"
                          scroll="manual"
                          >{{ more.name }}</a
                        >
                      }
                    </p>
                  </div>
                </li>
              }
            </ul>
          </div>
        }
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
      --what: 20rem;
      --side: 1.25rem;
      --gap: 1.5rem;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem 1rem;
      align-items: center;
      margin-block: 1.75rem 1rem;
    }
    .mark {
      align-self: stretch;
      width: 0.25rem;
      border-radius: 0.125rem;
      background: var(--accent);
      /* The high contrast mode of Windows would remove the color. */
      forced-color-adjust: none;
    }
    h3 {
      margin: 0;
      font-size: 1.375rem;
    }
    h4 {
      margin: 2rem 0 0;
      font-size: 1.125rem;
    }
    p,
    dl,
    dd,
    ul {
      margin: 0;
    }
    dl {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 2rem;
      margin-left: 1rem;
    }
    dt,
    header p,
    .detail,
    .note {
      color: var(--text-muted);
    }
    dt,
    .detail {
      font-size: 0.875rem;
    }
    dd {
      font-weight: 700;
    }
    .note,
    li p {
      max-width: 44rem;
    }
    .box {
      margin-top: 0.75rem;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      background: var(--surface);
      font-variant-numeric: tabular-nums;
    }
    .times {
      position: relative;
      height: 1.75rem;
      margin-inline: calc(var(--side) + var(--what) + var(--gap)) var(--side);
      color: var(--text-muted);
      font-size: 0.8125rem;
    }
    .times span {
      position: absolute;
      bottom: 0;
      translate: -50%;
    }
    ul {
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: var(--what) minmax(0, 1fr);
      gap: 0.75rem var(--gap);
      padding: 0.75rem var(--side);
      overflow-wrap: anywhere;
    }
    li + li {
      border-top: 1px solid var(--border);
    }
    .what {
      display: flex;
      gap: 0.625rem;
    }
    .what app-spell-icon {
      width: 1.75rem;
      height: 1.75rem;
    }
    /* What was lost only stands out where it was too much. */
    app-time-strip {
      padding: 0.5rem 0 1rem;
      --lost: var(--text-muted);
    }
    .improve app-time-strip {
      --lost: var(--loss);
    }
    /* As a strip draws it. */
    .key {
      display: inline-block;
      width: 1.25rem;
      height: 0.625rem;
      background: var(--gain);
      forced-color-adjust: none;
    }
    .lost {
      height: 0.25rem;
      background: var(--loss);
    }
    /* One below the other if there is no room for both columns. */
    @media (max-width: 56rem) {
      :host {
        --what: 0rem;
        --gap: 0rem;
        --side: 1rem;
      }
      li {
        grid-template-columns: minmax(0, 1fr);
      }
      dl {
        margin-left: 0;
      }
    }
  `,
})
export class PlayerReport {
  protected readonly strips = viewChildren(TimeStrip);

  readonly raid = input.required<FightRecord>();
  readonly player = input.required<Player>();

  protected readonly formatTime = formatTime;
  protected readonly toPercent = toPercent;

  private readonly spec = computed(() => findSpec(this.raid(), this.player().guid));
  protected readonly name = computed(() => namePlayer(this.player().name));
  protected readonly color = computed(() => classColor(this.player().playerClass));
  protected readonly specName = computed(() => describeSpec(this.spec(), this.player()));
  protected readonly facts = computed(() =>
    listFacts(this.raid(), this.player().guid, this.spec()),
  );

  /** In milliseconds. */
  protected readonly duration = computed(() => measureFight(this.raid().fight));
  /** The times above the strips, in seconds. */
  protected readonly times = computed(() => findTimes(lastSecond(this.duration())));

  /** What makes the results less certain. */
  protected readonly notes = computed(() => {
    const spec = this.spec();
    return [
      ...(spec
        ? []
        : [
            `The log does not have the talents of ${this.name()}, so only the checks for everybody are here.`,
          ]),
      ...(spec?.isFromGuides
        ? [
            `ForeverLogs knows ${spec.tree} ${spec.playerClass}s only from guides so far. So some of these checks can be wrong.`,
          ]
        : []),
      ...(this.duration() < SHORT_TRY
        ? ['This try was so short that a single mistake changes the results a lot.']
        : []),
    ];
  });

  private readonly rows = computed(() => {
    const findings = analyzePlayer(this.raid(), this.player().guid, this.spec());
    const flask = findings.find(({ check }) => check.kind === 'flask');
    return findings.map((finding, index) => {
      const { check, value, rating } = finding;
      // Elixirs have no rating, but visitors look for those that the player had next to the flask.
      const isNextToFlask = check.kind === 'elixirs' && value > 0;
      return {
        ...this.describe(finding, index.toString()),
        listedWith: isNextToFlask ? flask?.rating : rating,
      };
    });
  });
  /** Each result is in one of them. In the first one, those with the worst rating come first. */
  protected readonly sections = computed(() => {
    const rows = this.rows();
    const rowsWith = (rating?: string) => rows.filter(({ listedWith }) => listedWith === rating);
    const improvable = [...rowsWith('poor'), ...rowsWith('fair')];
    return [
      {
        id: 'improve',
        name: 'What to improve',
        text: improvable.length > 0 ? '' : 'Nothing: every result with a goal is good.',
        rows: improvable,
      },
      { id: 'good', name: 'What went well', text: '', rows: rowsWith('good') },
      {
        id: 'more',
        name: 'Good to know',
        text: 'What is right here depends on the fight and on the raid, so there is no goal.',
        rows: rowsWith(),
      },
    ]
      .filter(({ id, rows }) => id === 'improve' || rows.length > 0)
      .map((section) => ({ ...section, hasStrips: section.rows.some(({ timeline }) => timeline) }));
  });
  protected readonly group = new StripGroup(
    computed(() =>
      this.sections().flatMap(({ rows }) =>
        rows.flatMap(({ id, timeline }) => (timeline ? id : [])),
      ),
    ),
  );

  /** The ID is the position among all findings of the player. */
  private describe(finding: Finding, id: string) {
    const { check, spell, spells, rating, done = 0 } = finding;
    const more = done > 0 ? MORE[check.kind] : undefined;
    const known = findAbility(check)?.ids.at(-1);
    return {
      ...describeFinding(finding),
      id,
      rating,
      // The log does not have a spell that nobody used.
      spellId: (spell ?? spells?.[0])?.id ?? known ?? NO_SPELL,
      timeline: drawFinding(finding, this.duration()),
      advice: check.advice,
      more: more && { ...more, choices: { ...more.choices, player: this.player().guid } },
    };
  }
}
