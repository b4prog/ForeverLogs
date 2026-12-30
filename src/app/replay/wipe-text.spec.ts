import { TestBed } from '@angular/core/testing';
import { inventSpell } from '../combat-log/testing/invented-spell';
import type { JournalLine } from '../mechanics/find-journal';
import type { WipeSummary } from '../mechanics/summarize-wipe';
import { WipeText } from './wipe-text';

describe('WipeText', () => {
  /** The line of a mechanic, a number of seconds after the pull. */
  function cast(name: string, second: number): JournalLine {
    return {
      ...{ kind: 'mechanic', time: 1000 * second, mechanic: { name }, spell: inventSpell(name) },
      ...{ carriers: [], hit: [], interruptedBy: [], killed: [], diedWithIt: [] },
    };
  }

  const [BOMB, BREATH] = [cast('Frost Bomb', 61), cast('Frost Breath', 95)];
  const COLLAPSE = { from: 100_000, to: 120_000, players: 5, start: BREATH };

  async function render(summary: WipeSummary) {
    const fixture = TestBed.createComponent(WipeText);
    fixture.componentRef.setInput('summary', summary);
    fixture.componentRef.setInput('players', new Map());
    const clicks: number[] = [];
    fixture.componentInstance.clicked.subscribe((time) => clicks.push(time));
    await fixture.whenStable();
    const text = fixture.nativeElement as HTMLElement;
    const buttons = [...text.querySelectorAll('button')];
    return {
      ...{ clicks, buttons },
      names: buttons.map(({ textContent }) => textContent.trim()),
      sentences: [...text.querySelectorAll('p')].map(readSentence),
    };
  }

  /** Reads a sentence as the visitor sees it. A space at the end of a button does not show. */
  function readSentence(sentence: HTMLElement): string {
    const copy = sentence.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('button').forEach((button) => {
      button.textContent = button.textContent.trim();
    });
    return copy.textContent.replace(/\s+/g, ' ').trim();
  }

  it('writes sentences, with a button for each name and its number', async () => {
    const causes = [
      { line: BOMB, lives: 3 },
      { line: BREATH, lives: 1 },
    ];
    const { sentences, names } = await render({ collapse: COLLAPSE, causes });
    expect(sentences).toEqual([
      'From 1:40 on, the raid fell apart: 5 players died within 20 seconds. It started with Frost Breath.',
      'Before that, these cost 4 lives: Frost Bomb 3, Frost Breath 1.',
    ]);
    expect(names).toEqual(['Frost Breath.', 'Frost Bomb 3,', 'Frost Breath 1.']);
  });

  it('has no name if nothing cost a life before the raid fell apart', async () => {
    const { sentences } = await render({ collapse: COLLAPSE, causes: [] });
    expect(sentences[1]).toBe('Nobody died before that.');
  });

  it('tells where a button goes, and when somebody clicks on it', async () => {
    const { clicks, buttons } = await render({ causes: [{ line: BOMB, lives: 1 }] });
    expect(buttons.map(({ title }) => title)).toEqual(['Go to 1:01']);
    buttons[0]?.click();
    expect(clicks).toEqual([61_000]);
  });
});
