import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Room } from './room';
import { RoomPlan } from './room-plan';

describe('RoomPlan', () => {
  /** A hall of 100 yards from the west to the east, and 60 from the north to the south. */
  const HALL = [0, 0, 0, 100, 60, 100, 60, 0];
  const PILLAR = [20, 20, 20, 30, 30, 30, 30, 20];
  const FRAME = { south: 0, north: 80, east: -10, west: 110 };

  async function render(room: Room) {
    const fixture = TestBed.createComponent(RoomPlan);
    fixture.componentRef.setInput('room', room);
    fixture.componentRef.setInput('name', 'Frost Warden');
    await fixture.whenStable();
    const plan = fixture.nativeElement as HTMLElement;
    const read = (element?: Element | null) => element?.textContent.replace(/\s+/g, ' ').trim();
    const drawing = plan.querySelector('[role=img]');
    return {
      label: drawing?.getAttribute('aria-label'),
      viewBox: drawing?.getAttribute('viewBox'),
      pathOf: (selector: string) => drawing?.querySelector(selector)?.getAttribute('d'),
      isWater: drawing?.querySelector('.water') !== null,
      legend: [...plan.querySelectorAll('li')].map(read),
      /** What the bar of the scale stands for, and the size of the room. */
      sizes: [...plan.querySelectorAll('.scale span')].map(read),
      scaleWidth: plan.querySelector<HTMLElement>('.bar')?.style.width,
      ratio: Number(plan.querySelector<HTMLElement>('.plan')?.style.getPropertyValue('--ratio')),
    };
  }

  it('shows how large the room is', async () => {
    const plan = await render({ floor: [HALL], frame: FRAME });
    expect(plan.sizes).toEqual(['20 yards', '100 × 60 yards, north is up']);
    expect(plan.label).toBe('The room of Frost Warden, 100 by 60 yards');
    expect(plan.viewBox).toBe('-100 -60 100 60');
    expect(plan.scaleWidth).toBe('20%');
    expect(plan.ratio).toBeCloseTo(100 / 60);
  });

  it('has the marks on top of the drawing, and all other content before the legend', async () => {
    @Component({
      imports: [RoomPlan],
      template: `
        <app-room-plan name="Frost Warden" [room]="room">
          <p>Controls</p>
          <p marks>Marks</p>
        </app-room-plan>
      `,
    })
    class Page {
      protected readonly room = { floor: [HALL] };
    }

    const fixture = TestBed.createComponent(Page);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('.drawing svg + p')?.textContent).toBe('Marks');
    expect(page.querySelector('.plan + p:has(+ ul)')?.textContent).toBe('Controls');
  });

  it('draws the walls, the obstacles and the open sides, and explains them', async () => {
    const plan = await render({ floor: [HALL, PILLAR], frame: FRAME });
    expect(plan.pathOf('.floor')).toBe(
      'M0.0 0.0L-100.0 0.0L-100.0 -60.0L0.0 -60.0ZM-20.0 -20.0L-30.0 -20.0L-30.0 -30.0L-20.0 -30.0Z',
    );
    expect(plan.pathOf('.opening')).toBe('M0.0 0.0L-100.0 0.0');
    expect(plan.pathOf('.wall')).toBe(
      'M-100.0 0.0L-100.0 -60.0L0.0 -60.0L0.0 0.0M-20.0 -20.0L-30.0 -20.0L-30.0 -30.0L-20.0 -30.0L-20.0 -20.0',
    );
    expect(plan.legend).toEqual(['Wall or obstacle', 'The place goes on']);
  });

  it('draws steps and an area that stands out, and names it', async () => {
    const plan = await render({
      floor: [HALL],
      frame: FRAME,
      area: { name: 'Hill', outlines: [PILLAR] },
      steps: [
        [40, 40, 40, 50],
        [50, 40, 50, 50],
      ],
    });
    expect(plan.pathOf('.area')).toBe('M-20.0 -20.0L-30.0 -20.0L-30.0 -30.0L-20.0 -30.0Z');
    expect(plan.pathOf('.area + .step')).toBe(
      'M-20.0 -20.0L-30.0 -20.0L-30.0 -30.0L-20.0 -30.0L-20.0 -20.0',
    );
    expect(plan.pathOf('.step + .step')).toBe('M-40.0 -40.0L-50.0 -40.0M-40.0 -50.0L-50.0 -50.0');
    expect(plan.isWater).toBe(false);
    expect(plan.legend).toEqual([
      'Wall or obstacle',
      'The place goes on',
      'Step or low edge',
      'Hill',
    ]);
  });

  it('shows water in another color', async () => {
    const area = { name: 'Water', isWater: true, outlines: [PILLAR] };
    const plan = await render({ floor: [HALL], frame: FRAME, area });
    expect(plan.isWater).toBe(true);
    expect(plan.legend.at(-1)).toBe('Water');
  });

  it('leaves some space around a floor from a log, and knows no wall', async () => {
    const plan = await render({ floor: [HALL] });
    expect(plan.sizes[1]).toBe('100 × 60 yards, north is up');
    expect(plan.viewBox).toBe('-105 -65 110 70');
    expect(plan.legend).toEqual(['Nobody went further']);
  });

  it('has a smaller scale for a small floor', async () => {
    const plan = await render({ floor: [PILLAR] });
    expect(plan.sizes[0]).toBe('5 yards');
    expect(plan.scaleWidth).toBe('25%');
  });

  it('changes the scale with the zoom', async () => {
    const fixture = TestBed.createComponent(RoomPlan);
    fixture.componentRef.setInput('room', { floor: [HALL], frame: FRAME });
    fixture.componentRef.setInput('name', 'Frost Warden');
    await fixture.whenStable();
    const plan = fixture.nativeElement as HTMLElement;
    const scales: unknown[] = [];
    for (let step = 0; step < 2; step += 1) {
      [...plan.querySelectorAll('button')].at(-1)?.click();
      await fixture.whenStable();
      const width = plan.querySelector<HTMLElement>('.bar')?.style.width;
      scales.push([plan.querySelector('.scale span')?.textContent, width]);
    }
    expect(scales).toEqual([
      ['20 yards', '30%'],
      ['5 yards', '10%'],
    ]);
  });

  it('has a scale that fits below the smallest room at the largest zoom', async () => {
    const fixture = TestBed.createComponent(RoomPlan);
    fixture.componentRef.setInput('room', { floor: [PILLAR] });
    fixture.componentRef.setInput('name', 'Frost Warden');
    await fixture.whenStable();
    const plan = fixture.nativeElement as HTMLElement;
    for (let step = 0; step < 6; step += 1) {
      [...plan.querySelectorAll('button')].at(-1)?.click();
      await fixture.whenStable();
    }
    expect(plan.querySelector('.scale span')?.textContent).toBe('1 yard');
    expect(plan.querySelector<HTMLElement>('.bar')?.style.width).toBe('40%');
  });
});
