// Puts the viewer into a single page, which shows a log without any other file. When a visitor shares a log, the site
// adds the log to this page. Run it with `make viewer`, which first lets Angular build the viewer.
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'esbuild';

const PROJECT = join(import.meta.dirname, '..');

/** Where Angular puts the viewer, and where the site gets the page from: see `angular.json`. */
const FOLDER = join(PROJECT, 'dist-viewer');

const page = await readFile(join(PROJECT, 'src/viewer.html'), 'utf8');
const files = [
  ['<link rel="stylesheet" href="styles.css" />', await readStyles()],
  ['<script type="module" src="main.js"></script>', await readScript()],
  ['href="favicon.svg"', await readIcon()],
  ['<app-root>', await readLicenses()],
];
const whole = files.reduce((text, [place, content]) => putInto(text, place, content), page);
await writeFile(join(FOLDER, 'viewer.html'), whole);
console.log(`viewer.html has ${Math.round(Buffer.byteLength(whole) / 1000)} kB`);

async function readStyles() {
  return `<style>${await readFile(join(FOLDER, 'styles.css'), 'utf8')}</style>`;
}

/** Angular puts what the viewer loads later into files of their own. This puts everything into one script. */
async function readScript() {
  const { outputFiles } = await build({
    entryPoints: [join(FOLDER, 'main.js')],
    bundle: true,
    format: 'esm',
    legalComments: 'none',
    minify: true,
    write: false,
  });
  // These would confuse the browser about where the script ends. In the script, they can only be in a text.
  const script = outputFiles[0].text.replaceAll(/<(?=!--|\/?script)/gi, '\\x3C');
  return `<script type="module">${script}</script>`;
}

async function readIcon() {
  const icon = await readFile(join(PROJECT, 'public/favicon.svg'), 'utf8');
  return `href="data:image/svg+xml,${encodeURIComponent(icon)}"`;
}

/** The licenses of the packages in the script ask for their text in each copy. */
async function readLicenses() {
  const licenses = await readFile(join(FOLDER, '3rdpartylicenses.txt'), 'utf8');
  // Two hyphens could end the comment.
  return `<!--\n${licenses.replaceAll('--', '==')}\n-->\n<app-root>`;
}

/** Puts something into the only place of a text that has room for it. */
function putInto(text, place, content) {
  const [start, end, ...others] = text.split(place);
  if (end === undefined || others.length > 0) {
    throw new Error(`Expected src/viewer.html to have this once: ${place}`);
  }
  return start + content + end;
}
