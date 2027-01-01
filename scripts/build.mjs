// Writes every generated file from assets/js/data.js, scripts/guide.mjs and site.json:
//   gallery/*.html, guide/index.html, sitemap.xml, 404.html, and the marked blocks in index.html.
// "npm run build -- --check" fails if output is out of date.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GALLERY, GROUPS } from '../assets/js/data.js';
import { clean, contrast, exportCss, hexToRgb, readability, slug } from '../assets/js/gradient.js';
import { guide, guideCss } from './guide.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const {
  site: SITE,
  updated: UPDATED,
  connect: CONNECT,
  repository,
} = JSON.parse(readFileSync(join(ROOT, 'site.json'), 'utf8'));
const checking = process.argv.includes('--check');
const NAME = 'Gradient Studio';
const ABOUT =
  'Design linear, radial, conic and mesh gradients, check that text on them is readable, add motion, and copy clean CSS. Free and private.';

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const list = (items, render) => items.map(render).join('\n');
const jsonLd = (data) =>
  `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c')}</script>`;
const items = GALLERY.map((x) => ({ ...x, slug: slug(x.name), gradient: clean(x.gradient) }));

const seo = ({ title, description, path, base, data }) => `<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${path}">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1c1c1c" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${NAME}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}assets/img/social-card.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="The words Gradient Studio in huge letters on a soft turquoise, coral and yellow gradient">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${base}assets/img/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${base}assets/img/apple-touch-icon.png">
${jsonLd(data)}`;

// Floating invitation. It stays hidden unless connect.js runs, so it can always be closed.
const connect = (base) =>
  CONNECT
    ? `
<aside class="connect" id="connect" aria-label="Connect with ${esc(CONNECT.name)}" hidden>
<img src="${base}${CONNECT.photo}" alt="${esc(CONNECT.name)}" width="88" height="88">
<div><p><strong>${esc(CONNECT.message)}</strong>${esc(CONNECT.name)}</p>
<a href="${esc(CONNECT.url)}" target="_blank" rel="noopener"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-7 7-7s7 3 7 7M19 8v6M16 11h6"/></svg>${esc(CONNECT.button)}<span class="vh"> with ${esc(CONNECT.name)} on LinkedIn (opens in a new tab)</span></a></div>
<button type="button" id="connect-close"><span class="vh">Close this message</span><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 3 10 10M13 3 3 13"/></svg></button>
</aside>
<script src="${base}assets/js/connect.js" defer></script>`
    : '';
const footer = (base) => `<footer>
<p>Your gradients stay in this browser. There are no accounts, and nothing you make is sent anywhere.</p>
<p>Updated <time datetime="${UPDATED}">${new Date(UPDATED + 'T12:00:00Z').toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}</time>. Gallery gradients are free to reuse with credit under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. CSS you make in the studio is yours.</p>
<nav aria-label="Footer"><ul><li><a href="${base || './'}">Studio</a></li><li><a href="${repository}">Source code on GitHub</a></li><li><a href="${repository}/issues/new/choose">Report a problem</a></li></ul></nav>
</footer>${connect(base)}`;

function page({ title, description, path, heading, lead, main, css, crumbs, section, script }) {
  const base = '../';
  const trail = [['Home', '', base], ...crumbs];
  const data = {
    '@graph': [
      {
        '@type': 'WebPage',
        name: heading,
        description,
        url: SITE + path,
        inLanguage: 'en',
        dateModified: UPDATED,
        isPartOf: { '@type': 'WebSite', name: NAME, url: SITE },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: trail.map(([name, to], i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name,
          item: SITE + to,
        })),
      },
    ],
  };
  const current = (s) => (s === section ? ` aria-current="${path.endsWith('/') ? 'page' : 'true'}"` : '');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${seo({ title, description, path, base, data })}
<link rel="stylesheet" href="${base}assets/css/app.css">
<link rel="stylesheet" href="${base}assets/css/pages.css">
<style>
${css}
</style>
</head>
<body>
<a class="skip" href="#main">Skip to main content</a>
<header>
<a class="brand" href="${base}">Gradient Studio</a>
<nav aria-label="Main"><ul>
<li><a href="${base}#studio">Studio</a></li><li><a href="${base}#saved">Saved</a></li><li><a href="${base}gallery/"${current('gallery')}>Gallery</a></li><li><a href="${base}guide/"${current('guide')}>Guide</a></li>
</ul></nav>
</header>
<main id="main" tabindex="-1">
${main({ crumbs: `<nav class="crumbs" aria-label="Breadcrumb"><ol>${trail.map(([name, , href], k) => `<li>${k < trail.length - 1 ? `<a href="${href}">${esc(name)}</a>` : `<span aria-current="page">${esc(name)}</span>`}</li>`).join('')}</ol></nav>` })}
</main>
${footer(base)}${
    script
      ? `
<script src="${base}assets/js/${script}" defer></script>`
      : ''
  }
</body>
</html>
`;
}

/* ---------- pages ---------- */
const out = new Map();
const cssOf = (x) => exportCss(x.gradient, { name: x.name });
const ratio = (n) => (Math.floor(n * 10) / 10).toFixed(1);
// Spreads the meshes through a group, so that soft and sharp gradients take turns.
function inGroup(id) {
  const all = items.filter((x) => x.group === id);
  const soft = all.filter((x) => x.gradient.type === 'mesh');
  const rest = all.filter((x) => x.gradient.type !== 'mesh');
  return all.map((_, i) => (i % 3 === 0 && soft.length ? soft : rest.length ? rest : soft).shift());
}
// Column spans for each row of the gallery, out of 12.
const ROWS = [
  [7, 5],
  [4, 4, 4],
  [5, 7],
  [4, 4, 4],
];
function spans(count) {
  const list = [];
  for (let i = 0; list.length < count; i++) {
    const left = count - list.length;
    list.push(...(left === 1 ? [12] : left === 2 ? [7, 5] : left === 4 ? [5, 7, 7, 5] : ROWS[i % 4]));
  }
  return list;
}
const tile = (x, span) => {
  const { text } = GROUPS.find((k) => k.id === x.group);
  const words = `<h3><a href="${x.slug}.html">${esc(x.name)}</a></h3>\n<p>${esc(x.summary)}</p>`;
  return `<li class="${x.slug}" style="grid-column:span ${span}${text ? `;--on:${text}` : ''}">${text ? words : `<div class="label">${words}</div>`}</li>`;
};

out.set(
  'gallery/index.html',
  page({
    title: `Gradient Gallery: ${items.length} CSS Gradients With Checked Contrast | Gradient Studio`,
    description: `${items.length} CSS gradients and mesh gradients to copy or edit, sorted by the text color that stays readable on them.`,
    path: 'gallery/',
    heading: 'Gradient gallery',
    section: 'gallery',
    crumbs: [['Gallery', 'gallery/']],
    css: items.map(cssOf).join('\n'),
    main: ({ crumbs }) => `<div class="intro">
${crumbs}
<h1>Gallery</h1>
<p class="lead">${items.length} gradients, sorted by the text color that stays readable on every part of them. Open one to copy its CSS or change it.</p>
<nav class="jump" aria-label="Sections">${GROUPS.map((group) => `<a href="#${group.id}">${group.name}</a>`).join('')}</nav>
</div>
${list(GROUPS, (group) => {
  const all = inGroup(group.id);
  const wide = spans(all.length);
  return `<section aria-labelledby="${group.id}">
<div class="band"><h2 id="${group.id}">${group.name}</h2><p>${group.summary}</p></div>
<ul class="mosaic">
${list(all, (x, i) => tile(x, wide[i]))}
</ul>
</section>`;
})}`,
  }),
);
for (const x of items) {
  const group = GROUPS.find((k) => k.id === x.group);
  const near = items.filter((y) => y.group === x.group && y !== x);
  const at = items.filter((y) => y.group === x.group).indexOf(x);
  const more = [0, 3, 6].map((i) => near[(at + i) % near.length]);
  const score = (text) => ratio(readability(x.gradient, text).lowest);
  const clear = x.gradient.type !== 'mesh' && x.gradient.stops.some((s) => s.alpha < 100);
  const kind =
    x.gradient.type === 'mesh' ? 'Mesh' : x.gradient.type[0].toUpperCase() + x.gradient.type.slice(1);
  const top = `<h1 style="--n:${x.name.length}">${esc(x.name)}</h1>\n<p class="lead">${esc(x.summary)}</p>`;
  const colors = [
    ...x.gradient.stops.map((s) => [
      s.color,
      x.gradient.type === 'mesh'
        ? `${s.x}% across, ${s.y}% down`
        : `at ${s.at}%${s.alpha < 100 ? `, ${s.alpha}% opacity` : ''}`,
    ]),
    ...(x.gradient.type === 'mesh' ? [[x.gradient.base, 'underneath']] : []),
  ];
  const on = (color) => (contrast(hexToRgb(color), [1, 1, 1]) >= 4.5 ? '#fff' : '#000');
  out.set(
    `gallery/${x.slug}.html`,
    page({
      title: `${x.name}: CSS ${kind} Gradient | Gradient Studio`,
      description: `${x.summary} Copy the CSS for this ${kind.toLowerCase()} gradient or edit it in the studio.`,
      path: `gallery/${x.slug}.html`,
      heading: x.name,
      section: 'gallery',
      crumbs: [
        ['Gallery', 'gallery/', './'],
        [x.name, `gallery/${x.slug}.html`],
      ],
      css: [x, ...more].map(cssOf).join('\n'),
      script: 'pages.js',
      main: ({ crumbs }) => `<div class="wash ${x.slug}"${group.text ? ` style="--on:${group.text}"` : ''}>
${group.text ? top : `<div class="label">\n${top}\n</div>`}
<div class="row"><a class="cta" href="../#use-${x.slug}">Open in the studio</a><button type="button" class="cta" data-copy="css" hidden>Copy CSS</button></div>
</div>
<div class="body">
${crumbs}
<h2>CSS</h2>
<pre tabindex="0" role="region" aria-label="CSS for ${esc(x.name)}"><code id="css">${esc(cssOf(x))}</code></pre>
<h2>Colors</h2>
<ul class="facts">${list(colors, ([color, note]) => `<li style="--c:${color};--t:${on(color)}"><code>${color}</code><br>${note}</li>`)}</ul>
<h2>Text contrast</h2>
<div class="scores"><p><b>${score('#ffffff')}</b> to 1 for white text</p><p><b>${score('#000000')}</b> to 1 for black text</p></div>
<p>These are the lowest contrasts anywhere on the gradient${clear ? ', over a white page' : ''}. Body text needs 4.5 to 1 and large text needs 3 to 1.${group.text ? '' : ' This one is best kept for decoration.'}</p>
</div>
<section aria-labelledby="more">
<div class="band"><h2 id="more">More ${group.name[0].toLowerCase() + group.name.slice(1)}</h2></div>
<ul class="mosaic">
${list(more, (y) => tile(y, 4))}
</ul>
</section>
<p id="copied" role="status" class="toast"></p>`,
    }),
  );
}
out.set(
  'guide/index.html',
  page({
    title: 'How to Make CSS Gradients With Readable Text | Gradient Studio',
    description:
      'How to make linear, radial, conic and mesh gradients in CSS, blend colors without gray, add motion safely and keep text readable.',
    path: 'guide/',
    heading: 'Guide',
    section: 'guide',
    crumbs: [['Guide', 'guide/']],
    css: guideCss,
    main: ({ crumbs }) => `<div class="intro">
${crumbs}
<h1>Guide</h1>
<p class="lead">How the studio works, and how to keep text readable on a gradient.</p>
</div>
${guide}`,
  }),
);
out.set(
  '404.html',
  `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Page not found | Gradient Studio</title>
<meta name="robots" content="noindex">
<link rel="icon" href="${SITE}assets/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${SITE}assets/css/app.css">
<link rel="stylesheet" href="${SITE}assets/css/pages.css">
</head>
<body>
<main class="page">
<h1>Page not found</h1>
<p class="lead">The page may have moved. The studio links to everything.</p>
<p><a class="cta" href="${SITE}">Open the studio</a></p>
</main>
</body>
</html>
`,
);
out.set(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${list(['', 'gallery/', 'guide/', ...items.map((x) => `gallery/${x.slug}.html`)], (p) => `<url><loc>${SITE}${p}</loc><lastmod>${UPDATED}</lastmod></url>`)}
</urlset>
`,
);
let index = readFileSync(join(ROOT, 'index.html'), 'utf8');
const fill = (name, html) => {
  index = index.replace(
    new RegExp(`(<!-- ${name}:start -->\\n)[\\s\\S]*?(<!-- ${name}:end -->)`),
    (_, a, b) => `${a}${html}\n${b}`,
  );
};
fill(
  'seo',
  seo({
    title: 'Gradient Studio: CSS and Mesh Gradients With Readable Text',
    description: ABOUT,
    path: '',
    base: '',
    data: {
      '@graph': [
        { '@type': 'WebSite', name: NAME, url: SITE, inLanguage: 'en' },
        {
          '@type': 'WebApplication',
          name: NAME,
          url: SITE,
          description: ABOUT,
          applicationCategory: 'DesignApplication',
          operatingSystem: 'Any',
          browserRequirements: 'Requires JavaScript',
          isAccessibleForFree: true,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          image: `${SITE}assets/img/social-card.png`,
          dateModified: UPDATED,
        },
      ],
    },
  }),
);
fill('footer', footer(''));
out.set('index.html', index);

/* ---------- versions ---------- */
// Adds a fingerprint to each script and stylesheet address, so a page never runs with an old copy from the cache.
const mark = createHash('sha256');
for (const dir of ['assets/css', 'assets/js'])
  for (const f of readdirSync(join(ROOT, dir)).sort())
    mark.update(readFileSync(join(ROOT, dir, f), 'utf8').replace(/\r\n/g, '\n'));
const version = mark.digest('hex').slice(0, 10);
for (const [file, text] of out)
  out.set(
    file,
    text
      .replace(/(assets\/(?:css|js)\/[\w-]+\.(?:css|js))(?:\?v=\w+)?(?=")/g, `$1?v=${version}`)
      // In the import map, the names on the left stay as app.js writes them.
      .replace(/("\.\/assets\/js\/[\w-]+\.js)\?v=\w+(":)/g, '$1$2'),
  );

/* ---------- write or check ---------- */
const stale = [];
for (const [file, text] of out) {
  const path = join(ROOT, file);
  if (existsSync(path) && readFileSync(path, 'utf8') === text) continue;
  stale.push(file);
  if (checking) continue;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}
const extra = existsSync(join(ROOT, 'gallery'))
  ? readdirSync(join(ROOT, 'gallery'))
      .map((f) => `gallery/${f}`)
      .filter((f) => !out.has(f))
  : [];
if (extra.length) console.error(`Not generated any more, delete these: ${extra.join(', ')}`);
if (checking && (stale.length || extra.length)) {
  if (stale.length) console.error(`Out of date, run "npm run build": ${stale.join(', ')}`);
  process.exit(1);
}
console.log(checking ? 'Generated pages are up to date.' : `Wrote ${stale.length} of ${out.size} files.`);
