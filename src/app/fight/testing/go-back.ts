import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';

/** Goes back as the button of the browser does, and waits until the router is there. */
export async function goBack(): Promise<void> {
  const router = TestBed.inject(Router);
  // The site does this when it starts.
  router.setUpLocationChangeListener();
  const back = firstValueFrom(
    router.events.pipe(filter((event) => event instanceof NavigationEnd)),
  );
  TestBed.inject(Location).back();
  await back;
}
