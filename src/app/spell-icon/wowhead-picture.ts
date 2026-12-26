import { Component, computed, input, signal } from '@angular/core';
import { addressOfIcon } from './wowhead';

/**
 * Covers its parent with the picture of an icon from Wowhead. Shows nothing without a name, or if the
 * picture does not load, so the parent has to show a sign of our own under it.
 */
@Component({
  selector: 'app-wowhead-picture',
  template: `
    @if (address(); as address) {
      <!-- Wowhead gets no cookie, and not the address of this page. -->
      <img
        alt=""
        crossorigin="anonymous"
        referrerpolicy="no-referrer"
        loading="lazy"
        [src]="address"
        (error)="missing.set(address)"
      />
    }
  `,
  styles: `
    img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }
  `,
})
export class WowheadPicture {
  /** The name of the icon. Missing if nobody knows it yet. */
  readonly icon = input.required<string | undefined>();

  /** The address of a picture that did not load. */
  protected readonly missing = signal<string | undefined>(undefined);
  protected readonly address = computed(() => {
    const icon = this.icon();
    const address = icon && addressOfIcon(icon);
    return address === this.missing() ? undefined : address;
  });
}
