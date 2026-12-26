import { Component } from '@angular/core';
import { ImportPanel } from '../library/import-panel';
import { LogList } from '../library/log-list';

@Component({
  selector: 'app-home',
  imports: [ImportPanel, LogList],
  template: `
    <!-- For screen readers, which look for a title. Others see at once what this page is for. -->
    <h1 class="visually-hidden">Raid logs</h1>
    <app-import-panel #importPanel />
    <app-log-list (noneLeft)="importPanel.focus()" />
  `,
})
export class Home {}
