import { Component, computed, input, output } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import { nameSchools } from '../defenses/describe-defense';
import { formatWhole } from '../fight/format-number';
import type { Players } from '../fight/group-hits';
import { formatExactTime } from '../fight/time-range';
import { SpellIcon } from '../spell-icon/spell-icon';
import { type ActiveInfluence, type Cover, isCounted } from '../survival-analysis/find-covers';
import type { AttackKind, Impact } from '../survival-analysis/find-impacts';
import {
  describeActive,
  describeEvidence,
  describeHealth,
  describeInfluence,
  describeOutcome,
  describeStatus,
  nameAbility,
  nameEffect,
  nameProvider,
  nameSource,
  spellOf,
  UNKNOWN,
} from './describe-survival';
import { EffectList, type EffectText } from './effect-list';

const KINDS: Readonly<Record<AttackKind, string>> = {
  blow: 'Melee attack',
  shot: 'Ranged attack',
  spell: 'Spell or special attack',
  tick: 'Damage over time',
  reflected: 'Damage for an attack on an enemy',
  shared: 'Part of a hit on somebody else',
  environment: 'Environment',
};

/** Effects that have the same meaning for a hit. */
interface EffectGroup {
  title: string;
  effects: EffectText[];
}

/** Tells all that the log has about a single hit, and what was active when it came. */
@Component({
  selector: 'app-hit-inspector',
  imports: [EffectList, RouterLink, SpellIcon],
  template: `
    @let impact = cover().impact;
    <aside class="glass" aria-labelledby="hit-title">
      <div class="top">
        <h3 id="hit-title"><app-spell-icon [spellId]="spellOf(impact)" /> {{ name() }}</h3>
        <button type="button" (click)="closed.emit()">Close</button>
      </div>
      <p role="status">
        {{ formatExactTime(impact.time) }}, {{ describeOutcome(impact) }},
        {{ status() }}
      </p>
      <dl>
        @for (fact of facts(); track fact.name) {
          <div>
            <dt>{{ fact.name }}</dt>
            <dd>{{ fact.value }}</dd>
          </div>
        }
      </dl>
      @if (impact.shields.length > 0) {
        <h4>Absorbed by</h4>
        <ul>
          @for (shield of shields(); track $index) {
            <li><app-spell-icon [spellId]="shield.spellId" /> {{ shield.text }}</li>
          }
        </ul>
      }
      <h4>Protection against this hit</h4>
      @if (protections().length > 0) {
        <app-effect-list [effects]="protections()" />
      } @else {
        <p>The log shows nothing that counts.</p>
      }
      @for (group of groups(); track group.title) {
        <details>
          <summary>{{ group.title }} ({{ group.effects.length }})</summary>
          <app-effect-list [effects]="group.effects" />
        </details>
      }
      <p class="links">
        <button type="button" [attr.aria-pressed]="isMarked()" (click)="marked.emit()">
          Highlight all {{ name() }}
        </button>
        <a [routerLink]="[]" [queryParams]="replay()" queryParamsHandling="merge"
          >Watch it in the replay</a
        >
      </p>
    </aside>
  `,
  styles: `
    aside {
      padding: 0.875rem 1.125rem 1rem;
      font-size: 0.875rem;
      overflow-wrap: anywhere;
    }
    .top {
      flex-wrap: nowrap;
      align-items: start;
    }
    h3,
    p {
      margin: 0;
    }
    .top button {
      flex: none;
      padding-block: 0.125rem;
    }
    p {
      color: var(--text-muted);
      font-variant-numeric: tabular-nums;
    }
    dl {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
      gap: 0.375rem 1rem;
      margin: 0.75rem 0 0;
    }
    dt {
      color: var(--text-muted);
      font-size: 0.75rem;
    }
    dd {
      margin: 0;
      font-variant-numeric: tabular-nums;
    }
    h4 {
      margin: 0.875rem 0 0.25rem;
      font-size: 0.875rem;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    details {
      margin-top: 0.625rem;
    }
    summary {
      cursor: pointer;
      font-weight: 600;
    }
    details[open] summary {
      margin-bottom: 0.375rem;
    }
    .links {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1rem;
      align-items: center;
      margin-top: 1rem;
    }
    .links button[aria-pressed='true'] {
      border-color: var(--accent);
      box-shadow: inset 0 0 0 1px var(--accent);
    }
  `,
})
export class HitInspector {
  readonly cover = input.required<Cover>();
  readonly players = input.required<Players>();
  /** Opens the replay at the time of the hit. */
  readonly replay = input.required<Params>();
  /** Whether all hits of this ability stand out. */
  readonly isMarked = input(false);

  readonly closed = output();
  /** The visitor wants all hits of this ability to stand out, or no longer does. */
  readonly marked = output();

  protected readonly formatExactTime = formatExactTime;
  protected readonly describeOutcome = describeOutcome;
  protected readonly spellOf = spellOf;

  protected readonly name = computed(() => nameAbility(this.cover().impact, this.players()));
  protected readonly status = computed(() => describeStatus(this.cover().status));
  protected readonly facts = computed(() => listFacts(this.cover().impact, this.players()));
  protected readonly shields = computed(() =>
    this.cover().impact.shields.map(({ shield, source, amount }) => {
      const provider = nameProvider({ unit: source }, this.players());
      const text = `${shield.name} from ${provider}: ${formatWhole(amount)}`;
      return { spellId: shield.id, text };
    }),
  );
  /** What counts and works against this hit. */
  protected readonly protections = computed(() =>
    this.describe(
      this.cover().active.filter((item) => isAgainst(item) && isCounted(item.influence)),
    ),
  );
  /** All the rest, which the visitor only sees on demand. */
  protected readonly groups = computed<EffectGroup[]>(() =>
    groupOthers(this.cover().active).map(({ title, active }) => ({
      title,
      effects: this.describe(active),
    })),
  );

  private describe(active: readonly ActiveInfluence[]): EffectText[] {
    const { time } = this.cover().impact;
    return active.map((item) => {
      const { span, defense } = item.influence;
      const detail = describeInfluence(item.influence, this.players(), time);
      return {
        spellId: span.spell.id,
        name: nameEffect(span.spell.name, defense),
        text: [
          ...(defense ? [describeActive(item.influence, time)] : []),
          ...(item.fit === 'unsure' ? ['not clear whether it works against this hit'] : []),
        ].join(', '),
        detail: defense ? `${detail}. ${describeEvidence(defense)}` : detail,
      };
    });
  }
}

function listFacts(impact: Impact, players: Players): { name: string; value: string }[] {
  const { source, spell, kind, school, amount, absorbed, blocked, resisted, overkill } = impact;
  const { health } = impact;
  return [
    { name: 'From', value: source ? nameSource(impact, players) : UNKNOWN },
    { name: 'Spell ID', value: spell?.id.toString() ?? 'None' },
    { name: 'Kind', value: KINDS[kind] },
    { name: 'School', value: nameSchools(school) || UNKNOWN },
    ...Object.entries({ Damage: amount, Absorbed: absorbed, Blocked: blocked, Resisted: resisted })
      .concat([['Overkill', overkill]])
      .map(([name, value]) => ({ name, value: formatWhole(value) })),
    { name: 'Health before', value: health ? formatWhole(health.before) : UNKNOWN },
    { name: 'Health after', value: health ? describeHealth(health.after, health.max) : UNKNOWN },
  ];
}

function isAgainst({ fit }: ActiveInfluence): boolean {
  return fit !== 'no';
}

/** Puts together what was active, but is no protection against the hit that counts. */
function groupOthers(
  active: readonly ActiveInfluence[],
): { title: string; active: ActiveInfluence[] }[] {
  const risks = active.filter(({ influence }) => influence.group === 'risk');
  const unknown = active.filter(({ influence }) => !influence.defense);
  const others = active.filter((item) => !risks.includes(item) && !unknown.includes(item));
  return [
    { title: 'Risks', active: risks },
    {
      title: 'Lasting effects against it',
      active: others.filter((item) => isAgainst(item) && !isCounted(item.influence)),
    },
    { title: 'Active, but not against it', active: others.filter((item) => !isAgainst(item)) },
    { title: 'Not in the catalog of the site', active: unknown },
  ].filter((group) => group.active.length > 0);
}
