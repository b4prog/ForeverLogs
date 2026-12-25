import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `
    <h1>Page not found</h1>
    <p class="lead">There is no page at this address. <a routerLink="/">Go to the home page</a></p>
  `,
})
export class NotFound {}
