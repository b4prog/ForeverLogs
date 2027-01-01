/** In milliseconds. Long enough for any browser to read the file, also if it first asks the visitor where to save it. */
const TIME_TO_SAVE = 60_000;

/** Lets the browser save a file, as if the visitor clicked on a link to it. */
export function saveFile(file: File): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  // Without this, the browser would keep the file in its memory until the visitor leaves the site.
  setTimeout(() => {
    URL.revokeObjectURL(link.href);
  }, TIME_TO_SAVE);
}
