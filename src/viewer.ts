// Starts in a shared file, and shows the log that is in its page: see `src/app/share/make-file.ts`.
import { bootstrapApplication } from '@angular/platform-browser';
import { Viewer } from './app/viewer/viewer';
import { configureViewer } from './app/viewer/viewer.config';

// If the page does not have a log, this fails, and the page keeps the text that tells what to do.
bootstrapApplication(Viewer, configureViewer(document)).catch((error: unknown) => {
  console.error(error);
});
