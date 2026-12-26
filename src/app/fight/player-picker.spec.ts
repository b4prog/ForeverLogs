import { TestBed } from '@angular/core/testing';
import type { Player } from '../combat-log/fight';
import { PlayerPicker } from './player-picker';

describe('PlayerPicker', () => {
  const PLAYERS: Player[] = [
    { guid: 'a', name: 'Ilvara-Dawnwhisper-Normal-EU', playerClass: 'Mage' },
    { guid: 'b', name: 'Morthan-Duskweaver-Normal-EU', playerClass: 'Warlock' },
    { guid: 'c', name: 'Sorrel-Reedbrook-Normal-EU' },
  ];

  async function render(selected: string[], max = 2) {
    const fixture = TestBed.createComponent(PlayerPicker);
    fixture.componentRef.setInput('label', 'Compare on the chart');
    fixture.componentRef.setInput('nobody', 'No players');
    fixture.componentRef.setInput('clearLabel', 'Stop comparing');
    fixture.componentRef.setInput('players', PLAYERS);
    fixture.componentRef.setInput('selected', selected);
    fixture.componentRef.setInput('max', max);
    const chosen: string[][] = [];
    fixture.componentInstance.chosen.subscribe((guids) => chosen.push(guids));
    await fixture.whenStable();
    const picker = fixture.nativeElement as HTMLElement;
    document.body.append(picker);
    const details = picker.querySelector('details');
    const boxes = [...picker.querySelectorAll('input')];
    if (!details) {
      throw new Error('The picker does not have a list');
    }
    details.open = true;
    return {
      details,
      boxes,
      chosen,
      summary: picker.querySelector('summary'),
      legend: picker.querySelector('legend')?.textContent.trim(),
      count: picker.querySelector('.field')?.textContent,
      names: [...picker.querySelectorAll('label')].map(({ textContent }) =>
        textContent.replace(/\s+/g, ' ').trim(),
      ),
      stop: picker.querySelector('button'),
    };
  }

  it('lists the players with their class, and tells how many are chosen', async () => {
    const { names, count, boxes, stop } = await render(['b']);
    expect(names).toEqual([
      'Ilvara Dawnwhisper Mage',
      'Morthan Duskweaver Warlock',
      'Sorrel Reedbrook',
    ]);
    expect(count).toBe('1 player');
    expect(boxes.map(({ checked }) => checked)).toEqual([false, true, false]);
    expect(stop).not.toBeNull();
  });

  it('adds a player after the others, and removes one', async () => {
    const { boxes, chosen } = await render(['b']);
    boxes[0]?.click();
    boxes[1]?.click();
    expect(chosen).toEqual([['b', 'a'], []]);
  });

  it('does not let the visitor choose more players than the chart can show', async () => {
    const { boxes } = await render(['a', 'c']);
    expect(boxes.map(({ disabled }) => disabled)).toEqual([false, true, false]);
  });

  it('only tells how many players the visitor can choose if there is a limit', async () => {
    expect((await render(['a', 'c'])).legend).toBe('Up to 2 players');
    const { legend, boxes } = await render(['a', 'c'], Infinity);
    expect(legend).toBe('Players');
    expect(boxes.some(({ disabled }) => disabled)).toBe(false);
  });

  it.each([true, false])(
    'removes all players with the cross, with an open list: %s',
    async (isOpen) => {
      const { stop, chosen, details, summary } = await render(['a', 'c']);
      details.open = isOpen;
      expect(stop?.getAttribute('aria-label')).toBe('Stop comparing');
      stop?.click();
      expect(chosen).toEqual([[]]);
      expect(details.open).toBe(false);
      expect(document.activeElement).toBe(summary);
    },
  );

  it('has no cross as long as nobody is chosen', async () => {
    const { stop } = await render([]);
    expect(stop).toBeNull();
  });

  it('takes the focus when a click in Safari does not focus the checkbox', async () => {
    const { details } = await render([]);
    // Otherwise, the page around it gets the focus, which closes the list before the click.
    expect(details.parentElement?.tabIndex).toBe(-1);
    expect(details.parentElement?.hasAttribute('tabindex')).toBe(true);
  });

  it('closes with the Escape key', async () => {
    const { boxes, details, summary } = await render([]);
    boxes[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(details.open).toBe(false);
    expect(document.activeElement).toBe(summary);
  });

  it('closes when the visitor clicks or goes elsewhere, and only then', async () => {
    const { boxes, details } = await render([]);
    boxes[0]?.click();
    boxes[0]?.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, relatedTarget: boxes[1] ?? null }),
    );
    expect(details.open).toBe(true);
    boxes[0]?.dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body }),
    );
    expect(details.open).toBe(false);
    details.open = true;
    document.body.click();
    expect(details.open).toBe(false);
  });
});
