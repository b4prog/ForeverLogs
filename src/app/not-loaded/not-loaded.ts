import { Component } from '@angular/core';

/** Takes the place of a page that did not load. The site has it from the start, so it always opens. */
@Component({
  selector: 'app-not-loaded',
  template: `
    <h1>This page could not be loaded</h1>
    <p class="lead">Check your internet connection, then reload this page.</p>
  `,
})
export class NotLoaded {}
