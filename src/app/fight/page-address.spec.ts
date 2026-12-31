import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PageAddress } from './page-address';

/** Stays on the page for each try, as a view does until the next try is open. */
@Component({ selector: 'app-invented-view', providers: [PageAddress], template: '' })
class InventedView {
  readonly address = inject(PageAddress);
}

describe('PageAddress', () => {
  async function open(path: string) {
    const providers = [provideRouter([{ path: 'tries/:position', component: InventedView }])];
    TestBed.configureTestingModule({ providers });
    const harness = await RouterTestingHarness.create();
    const { address } = await harness.navigateByUrl(path, InventedView);
    return {
      url: () => TestBed.inject(Router).url,
      player: () => address.choices().get('player'),
      goTo: (other: string) => harness.navigateByUrl(other),
      change: async (choices: Record<string, string | null>) => {
        address.change(choices);
        await harness.fixture.whenStable();
      },
    };
  }

  it('changes some choices and keeps the others', async () => {
    const page = await open('/tries/1?player=Ilvara&from=5');
    expect(page.player()).toBe('Ilvara');
    await page.change({ player: 'Morthan', by: 'target' });
    expect(page.url()).toBe('/tries/1?player=Morthan&from=5&by=target');
    expect(page.player()).toBe('Morthan');
    await page.change({ player: null });
    expect(page.url()).toBe('/tries/1?from=5&by=target');
    expect(page.player()).toBeNull();
  });

  it('neither follows nor changes the address of another try', async () => {
    const page = await open('/tries/1?player=Ilvara');
    await page.goTo('/tries/2?player=Morthan');
    expect(page.player()).toBe('Ilvara');
    await page.change({ from: '5' });
    expect(page.url()).toBe('/tries/2?player=Morthan');
  });

  it('stays out of the address when the visitor comes back to the same try', async () => {
    const page = await open('/tries/1?player=Ilvara');
    // Only the path tells that this is another try.
    await page.goTo('/tries/2?player=Ilvara');
    await page.goTo('/tries/1?player=Morthan');
    expect(page.player()).toBe('Ilvara');
    await page.change({ from: '5' });
    expect(page.url()).toBe('/tries/1?player=Morthan');
  });
});
