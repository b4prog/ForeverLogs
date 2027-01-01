import { Component } from '@angular/core';
import { ImportPanel } from '../library/import-panel';
import { LogList } from '../library/log-list';

@Component({
  selector: 'app-home',
  imports: [ImportPanel, LogList],
  template: `
    <!-- For screen readers, which look for a title. Others see at once what this page is for. Nothing else on the
      page names the game, which search engines need to know. -->
    <h1 class="visually-hidden">World of Warcraft Forever raid logs</h1>
    <app-import-panel #importPanel />
    <app-log-list (noneLeft)="importPanel.focus()" />
  `,
})
export class Home {}
