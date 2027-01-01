import { Component } from '@angular/core';
import { Layout } from '../layout/layout';

/** What a shared file shows around its pages. It has nothing of the site that the log does not need. */
@Component({
  selector: 'app-root',
  imports: [Layout],
  template: `
    <app-layout>
      <nav aria-label="Main">
        <a href="https://b4prog.github.io/ForeverLogs/">Analyze your own logs</a>
      </nav>
    </app-layout>
  `,
})
export class Viewer {}
