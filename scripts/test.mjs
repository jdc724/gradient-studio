// Browser tests: main features, keyboard use, color accuracy, page errors, sideways scrolling and axe rules.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
import { GALLERY } from '../assets/js/data.js';
import { clean, colorAt, toCss, toFallbackCss } from '../assets/js/gradient.js';
import { serve } from './serve.mjs';

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const server = await serve(0);
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch();
const problems = [];

async function open(options) {
  const context = await browser.newContext({ reducedMotion: 'reduce', ...options });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`Script error: ${e.message}`));
  return page;
}
async function audit(page, label) {
  if (!(await page.evaluate('!!window.axe'))) await page.evaluate(axe);
  const found = await page.evaluate(
    `axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] }).then((r) => r.violations.map((v) => v.id + ': ' + v.nodes[0].html.slice(0, 140)))`,
  );
  problems.push(...found.map((f) => `${label}: ${f}`));
  if (await page.evaluate('document.documentElement.scrollWidth > innerWidth'))
    problems.push(`${label}: scrolls sideways`);
}

try {
  /* features */
  const page = await open({
    viewport: { width: 1300, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const code = () => page.innerText('#code');
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  const focused = () => page.evaluate(() => document.activeElement.id);
  await page.goto(url);
  await page.focus('#connect-close');
  await page.keyboard.press('Enter');
  assert.ok(await page.isHidden('#connect'), 'the invitation closes from the keyboard');

  await page.fill('#angle', '45');
  assert.match(await code(), /linear-gradient\(45deg in oklch/);
  await page.fill('.hex >> nth=0', 'teal');
  await page.keyboard.press('Tab');
  assert.match(await code(), /#008080 0%/, 'named colors are read');
  await page.fill('.hex >> nth=0', 'nope');
  await page.keyboard.press('Tab');
  assert.match(await page.innerText('#stop-err'), /isn’t a color/);
  assert.match(await code(), /#008080 0%/, 'a bad color changes nothing');
  await page.fill('.hex >> nth=0', '#008080');
  await page.keyboard.press('Tab');
  assert.ok(await page.isHidden('#stop-err'), 'the error clears');

  await page.click('#add');
  assert.equal(await page.locator('.stops li').count(), 3);
  assert.equal(
    await focused(),
    await page.locator('.hex >> nth=1').getAttribute('id'),
    'focus moves to the new color',
  );
  const pin = page.locator('.pin >> nth=1');
  await pin.focus();
  for (const key of ['ArrowRight', 'Shift+ArrowRight']) await page.keyboard.press(key);
  assert.equal(await pin.getAttribute('aria-valuenow'), '61');
  await page.keyboard.press('End');
  await page.keyboard.press('Home');
  assert.match(
    await page.evaluate(() => document.activeElement.className),
    /pin/,
    'focus stays on a marker as the order changes',
  );
  await page.click('.stops button >> nth=0');
  assert.equal(await page.locator('.stops li').count(), 2);
  assert.equal(await page.locator('.stops button:visible').count(), 0, 'the last two colors stay');
  await page.focus('#undo');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.stops li').count(), 3, 'undo brings the color back');
  await page.keyboard.press('Control+Shift+z');
  assert.equal(await page.locator('.stops li').count(), 2, 'redo from the keyboard');

  const bar = await page.locator('#bar').boundingBox();
  await page.mouse.click(bar.x + bar.width * 0.3, bar.y + 8);
  assert.equal(await page.locator('.stops li').count(), 3, 'clicking the bar adds a color');
  const dot = await page.locator('.pin >> nth=1').boundingBox();
  await page.mouse.move(dot.x + 14, dot.y + 14);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width * 0.8, dot.y + 14, { steps: 5 });
  await page.mouse.up();
  assert.equal(
    await page.locator('.pin >> nth=1').getAttribute('aria-valuenow'),
    '80',
    'markers can be dragged',
  );
  const grip = await page.locator('#aim circle >> nth=1').boundingBox();
  const view = await page.locator('#view').boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(view.x + view.width - 40, view.y + view.height / 2, { steps: 5 });
  await page.mouse.up();
  assert.equal(await page.inputValue('#angle'), '90', 'dragging on the preview sets the angle');

  await page.click('#import');
  await page.fill('#paste-t', 'color: red');
  await page.click('#paste-form button');
  assert.match(await page.innerText('#paste-err'), /No gradient found/);
  await page.fill(
    '#paste-t',
    '.my-hero { background: linear-gradient(to right, #ffffff, rebeccapurple 60%, #1971c2) }',
  );
  await page.click('#paste-form button');
  assert.match(await code(), /90deg, #ffffff 0%, #663399 60%, #1971c2 100%/);
  assert.equal(await page.inputValue('#name'), 'My hero');
  assert.equal(await focused(), 'import', 'focus returns after the dialog closes');

  await page.check('input[name=ink][value="#ffffff"]', { force: true });
  assert.match(await page.innerText('#verdict'), /1\.00 to 1/);
  await page.click('#fix');
  assert.match(await page.innerText('#verdict'), /Body text: passes everywhere/);
  assert.ok(await page.isHidden('#fix'));

  await page.selectOption('#space', 'oklch');
  await page.click('#copy');
  assert.equal(await clipboard(), await page.evaluate(() => document.querySelector('#code').textContent));
  await page.selectOption('#format', 'variable');
  assert.match(await code(), /@supports[\s\S]*--my-hero: linear-gradient\(90deg in oklch/);
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
  assert.equal(file.suggestedFilename(), 'my-hero.css');
  await page.click('#save');
  await page.fill('#angle', '10');
  await page.click('#save-new');
  await page.click('#link');
  const link = await clipboard();
  const shared = await code();

  await page.click('header a[href="#saved"]');
  await page.waitForFunction(() => document.activeElement.id === 'h-saved');
  assert.deepEqual(await page.locator('#saved-list h2').allInnerTexts(), ['My hero 2', 'My hero']);
  await page.reload();
  assert.equal(await page.locator('#saved-list li').count(), 2, 'saved gradients survive a reload');
  const [all] = await Promise.all([page.waitForEvent('download'), page.click('#all')]);
  assert.match(readFileSync(await all.path(), 'utf8'), /--my-hero-2[\s\S]*--my-hero:/);
  await page.click('[data-do=delete] >> nth=0');
  await page.click('#ask-yes');
  assert.equal(await page.locator('#saved-list li').count(), 1);
  await page.click('[data-do=open] >> nth=0');
  assert.match(await code(), /90deg/);

  const other = await open({ viewport: { width: 1300, height: 900 } });
  await other.goto(link);
  await other.selectOption('#format', 'variable');
  // The name was saved as "My hero 2" before the link was copied.
  assert.equal(await other.innerText('#code'), shared, 'a shared link opens the same gradient');
  await other.goto(`${url}gallery/deep-harbor.html`);
  await other.click('.cta');
  await other.waitForURL(/#studio$/);
  assert.equal(await other.inputValue('#name'), 'Deep harbor');
  await other.evaluate(() =>
    localStorage.setItem('gradient-studio', '{"saved":[{"gradient":{}}],"draft":{"stops":[1,2]}}'),
  );
  await other.goto('about:blank');
  await other.goto(url);
  for (let i = 0; i < 40; i++) await other.click('#random');
  assert.match(await other.innerText('#code'), /gradient\(/, 'damaged storage is ignored');

  /* The contrast check must match what a browser really paints. The fallback is allowed to drift further,
     because straight sRGB stops cannot follow the sharp corners where a channel leaves zero. */
  const lab = await open({ viewport: { width: 1000, height: 40 } });
  let worst = 0;
  for (const x of GALLERY) {
    const g = { ...clean(x.gradient), type: 'linear', angle: 90, repeat: false };
    for (const [css, limit] of [
      [toCss(g), 4],
      [toFallbackCss(g), 16],
    ]) {
      await lab.setContent(
        `<body style="margin:0;background:#fff"><div style="height:40px;background:${css}">`,
      );
      const shot = (await lab.screenshot()).toString('base64');
      const pixels = await lab.evaluate(async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const c = Object.assign(document.createElement('canvas'), { width: 1000, height: 1 }).getContext(
          '2d',
        );
        c.drawImage(image, 0, 0);
        return [...c.getImageData(0, 0, 1000, 1).data];
      }, shot);
      for (let px = 3; px < 1000; px += 7) {
        const at = (px + 0.5) / 10;
        if (g.stops.some((s) => Math.abs(s.at - at) < 0.2)) continue; // skip hard edges
        const [r, gr, b, a] = colorAt(g, at);
        [r, gr, b].forEach((c, i) => {
          const off = Math.abs((c * a + 1 - a) * 255 - pixels[px * 4 + i]);
          if (css === toCss(g)) worst = Math.max(worst, off);
          if (off > limit)
            problems.push(`${x.name} at ${at}%: off by ${off.toFixed(1)} of 255 in ${css.slice(0, 60)}`);
        });
      }
    }
  }

  /* accessibility */
  const pages = [
    '',
    '#saved',
    '404.html',
    'guide/',
    ...readdirSync(new URL('../gallery', import.meta.url)).map((f) => `gallery/${f}`),
  ];
  for (const [width, colorScheme] of [
    [1300, 'light'],
    [360, 'dark'],
    [320, 'light'],
  ]) {
    const look = await open({ viewport: { width, height: 800 }, colorScheme });
    for (const path of pages) {
      await look.goto('about:blank');
      await look.goto(url + path);
      await audit(look, `${path || 'studio'} at ${width}px`);
    }
    await look.goto('about:blank');
    await look.goto(`${url}#use-photo-fade`);
    await look.check('input[name=type][value=radial]', { force: true });
    await look.check('input[name=ink][value=own]', { force: true });
    await look.click('#save');
    await audit(look, `radial with every control at ${width}px`);
    await look.click('#import');
    await look.click('#paste-form button');
    await audit(look, `dialog at ${width}px`);
    await look.click('#paste-x');
    await look.click('header a[href="#saved"]');
    await audit(look, `saved list at ${width}px`);
  }
  assert.deepEqual(problems, []);
  console.log(
    `Features work, painted colors are within ${worst.toFixed(1)} of 255, and ${pages.length + 3} views have no automated accessibility violations at three widths.`,
  );
} finally {
  await browser.close();
  server.close();
}
