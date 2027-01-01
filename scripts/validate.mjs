// Checks the gallery, the CSS the studio writes and reads, and every internal link in the built pages.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GALLERY, GROUPS } from '../assets/js/data.js';
import {
  HUES,
  MOTIONS,
  USES,
  SHAPES,
  SIZES,
  SPACES,
  TYPES,
  clean,
  contrast,
  cssName,
  exportCss,
  fixFor,
  fromHash,
  hexToRgb,
  readCss,
  readability,
  slug,
  toCss,
  toHash,
} from '../assets/js/gradient.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const errors = [];
const need = (ok, message) => ok || errors.push(message);

/* gallery */
const slugs = new Set();
for (const x of GALLERY) {
  const g = clean(x.gradient);
  need(g, `${x.name}: not a valid gradient`);
  need(!slugs.has(slug(x.name)), `${x.name}: name is used twice`);
  slugs.add(slug(x.name));
  const group = GROUPS.find((k) => k.id === x.group);
  need(group, `${x.name}: unknown group ${x.group}`);
  if (g && group?.text) {
    const { lowest } = readability(g, group.text);
    need(lowest >= 4.5, `${x.name}: ${group.text} text only reaches ${lowest.toFixed(2)} to 1`);
  }
}

/* contrast, against known WCAG values */
const near = (a, b) => Math.abs(a - b) < 0.01;
need(near(contrast([1, 1, 1], [0, 0, 0]), 21), 'White on black should be 21 to 1');
need(near(contrast(hexToRgb('#767676'), [1, 1, 1]), 4.54), '#767676 on white should be 4.54 to 1');

/* whatever the studio writes, it must read back unchanged */
let seed = 7;
const random = (n) => (seed = (seed * 16807) % 2147483647) % n;
const from = (items) => items[random(items.length)];
let made = 0;
for (; made < 2000; made++) {
  const g = clean({
    type: from(TYPES),
    angle: random(361),
    shape: from(SHAPES),
    size: from(SIZES),
    x: random(101),
    y: random(101),
    repeat: !random(3),
    space: from(SPACES),
    hue: from(HUES),
    base: `#${random(16777216).toString(16).padStart(6, '0')}`,
    use: from(USES),
    motion: from(MOTIONS),
    seconds: 3 + random(40),
    stops: Array.from({ length: 2 + random(7) }, () => ({
      color: `#${random(16777216).toString(16).padStart(6, '0')}`,
      at: random(101),
      x: random(101),
      y: random(101),
      r: 5 + random(146),
      alpha: random(3) ? 100 : random(101),
    })),
  });
  const css = toCss(g);
  for (const format of ['class', 'variable', 'value']) {
    const back = toCss(clean(readCss(exportCss(g, { name: 'Test 1', format })).gradient));
    // 360 and 0 degrees are the same direction
    need(back === css.replace('360deg', '0deg'), `Read back differently as ${format}:\n  ${css}\n  ${back}`);
  }
  need(toCss(fromHash(toHash(g, 'A & B')).gradient) === css, `Link changed the gradient: ${css}`);
  const fixed = fixFor(g, '#ffffff', '#000000');
  need(
    fixed && readability(fixed, '#ffffff', '#000000').lowest >= 4.5,
    `White text could not be fixed: ${css}`,
  );
  if (errors.length) break;
}

/* CSS written by other people */
const reads = {
  'linear-gradient(red, blue)': null,
  'linear-gradient(#f00, #00f)': 'linear-gradient(180deg, #ff0000 0%, #0000ff 100%)',
  'background: linear-gradient(to top right, #fff 10%, #000)':
    'linear-gradient(45deg, #ffffff 10%, #000000 100%)',
  'linear-gradient(to left top, #fff, #000)': 'linear-gradient(315deg, #ffffff 0%, #000000 100%)',
  'linear-gradient(in oklch 0.25turn, #fff, #888, #000)':
    'linear-gradient(90deg in oklch, #ffffff 0%, #888888 50%, #000000 100%)',
  'linear-gradient(-90deg, #fff 0 50%, #000 50%)':
    'linear-gradient(270deg, #ffffff 0%, #ffffff 50%, #000000 50%)',
  'radial-gradient(#fff, hsl(120, 100%, 25%))':
    'radial-gradient(ellipse farthest-corner at 50% 50%, #ffffff 0%, #008000 100%)',
  'radial-gradient(circle at top, #fff, transparent)':
    'radial-gradient(circle farthest-corner at 50% 0%, #ffffff 0%, rgb(0 0 0 / 0%) 100%)',
  'conic-gradient(#fff 0deg, #000 180deg)': 'conic-gradient(from 0deg at 50% 50%, #ffffff 0%, #000000 50%)',
  'linear-gradient(90deg, rgba(255,0,0,.5), #00f8)':
    'linear-gradient(90deg, rgb(255 0 0 / 50%) 0%, rgb(0 0 255 / 53.3%) 100%)',
  'linear-gradient(90deg, #fff 20px, #000)': null,
  'linear-gradient(90deg, #fff, 30%, #000)': null,
  'linear-gradient(in hsl, #fff, #000)': null,
  'linear-gradient(90deg, #fff': null,
  'color: red': null,
};
for (const [css, expected] of Object.entries(reads)) {
  let got = null;
  try {
    got = toCss(clean(readCss(css).gradient));
  } catch (e) {
    need(e.constructor === Error && !/undefined|null/.test(e.message), `${css}: unhelpful error ${e}`);
  }
  need(got === expected, `${css}\n  expected ${expected}\n  got      ${got}`);
}
need(cssName('24 Hours!') === 'g-24-hours' && cssName('日本') === 'gradient', 'CSS names must be valid');
for (const bad of ['', '#c=zz-1_ff0000-2', '#c=ff0000-0', '#c=ff0000-0_00ff00-400', '#angle=5'])
  need(fromHash(bad) === null, `Broken link accepted: ${bad}`);

/* pages */
const files = [
  'index.html',
  'guide/index.html',
  ...readdirSync(join(ROOT, 'gallery')).map((f) => `gallery/${f}`),
];
const titles = new Set();
for (const file of files) {
  const html = readFileSync(join(ROOT, file), 'utf8');
  const title = html.match(/<title>(.*?)<\/title>/)[1];
  need(!titles.has(title), `${file}: title is used twice`);
  titles.add(title);
  need(
    html.match(/<meta name="description" content="(.*?)"/)[1].length <= 175,
    `${file}: description is too long`,
  );
  // Things WAVE reports that axe does not.
  need(!/<h[1-6][^>]*>\s*<\/h[1-6]>/.test(html), `${file}: empty heading`);
  need(!/<(a|button)[^>]* title=/.test(html), `${file}: a title repeats the name of a control`);
  need(!html.includes('<noscript'), `${file}: noscript`);
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g))
    need(html.includes(`id="${id}"`), `${file}: no target on the page for #${id}`);
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g))
    JSON.parse(json);
  for (const [, href] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^https?:/.test(href)) continue;
    const [address, hash] = href.split('#');
    const path = address.split('?')[0];
    let target = path ? normalize(join(dirname(file), path)) : file;
    if (target.endsWith('/') || target === '.' || target === dirname(file))
      target = join(target, 'index.html');
    need(existsSync(join(ROOT, target)), `${file}: broken link ${href}`);
    if (!hash) continue;
    const known =
      target !== 'index.html'
        ? readFileSync(join(ROOT, target), 'utf8').includes(`id="${hash}"`)
        : hash.startsWith('use-')
          ? slugs.has(hash.slice(4))
          : html.includes(`id="${hash}"`) || ['studio', 'saved'].includes(hash);
    need(known, `${file}: nothing at ${href}`);
  }
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(
  `${GALLERY.length} gallery gradients, ${made} made-up gradients, ${Object.keys(reads).length} CSS samples and ${files.length} pages are valid.`,
);
