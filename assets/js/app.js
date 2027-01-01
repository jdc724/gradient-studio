import {
  DEFAULTS,
  MAX_STOPS,
  bestText,
  clean,
  colorAt,
  cssName,
  exportCss,
  fixFor,
  fromHash,
  inOrder,
  lineOf,
  motionOf,
  needsFallback,
  oklch,
  reachOf,
  readColor,
  readCss,
  readability,
  rgbToHex,
  slug,
  toCss,
  toFallbackCss,
  toHash,
  toPixels,
  unreadable,
} from './gradient.js';
import { GALLERY } from './data.js';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const KEY = 'gradient-studio';
const SUPPORTS_BLEND = CSS.supports('background', 'linear-gradient(in oklch, red, blue)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- state ---------- */
let nextId = 1;
const withIds = (g) => ({ ...g, stops: g.stops.map((s) => ({ ...s, id: s.id ?? nextId++ })) });
const pick = (name) => withIds(clean(GALLERY.find((g) => g.name === name).gradient));
const store = {
  saved: [],
  draft: null,
  name: '',
  savedId: null,
  ink: 'auto',
  own: '#1b1b4b',
  behind: '#ffffff',
  show: true,
  mark: false,
  format: 'class',
  fallback: true,
};
let storageWorks = true;
try {
  const old = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  const isHex = (v) => /^#[0-9a-f]{6}$/.test(v);
  if (Array.isArray(old.saved))
    store.saved = old.saved
      .map((s) => ({ id: String(s?.id), name: String(s?.name).slice(0, 60), gradient: clean(s?.gradient) }))
      .filter((s) => s.gradient);
  store.draft = clean(old.draft);
  if (typeof old.name === 'string') store.name = old.name.slice(0, 60);
  if (store.saved.some((s) => s.id === old.savedId)) store.savedId = old.savedId;
  if (['auto', '#ffffff', '#000000', 'own'].includes(old.ink)) store.ink = old.ink;
  if (['class', 'variable', 'value'].includes(old.format)) store.format = old.format;
  for (const k of ['own', 'behind']) if (isHex(old[k])) store[k] = old[k];
  for (const k of ['show', 'mark', 'fallback']) if (typeof old[k] === 'boolean') store[k] = old[k];
} catch {}
let g = store.draft ? withIds(store.draft) : pick('Pool party');
if (!store.draft) store.name = 'Pool party';

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...store, draft: clean(g) }));
    storageWorks = true;
  } catch {
    storageWorks = false;
  }
  return storageWorks;
}

// Undo keeps the gradient, its name and which saved gradient it belongs to.
const past = [];
const future = [];
const snap = () => JSON.stringify({ g, name: store.name, savedId: store.savedId });
let settled = snap();
let timer;
function settle() {
  clearTimeout(timer);
  const now = snap();
  if (now !== settled) {
    past.push(settled);
    if (past.length > 100) past.shift();
    future.length = 0;
    settled = now;
  }
  persist();
  drawHistory();
  drawLive();
}
// Quick changes in a row, such as dragging, become one undo step.
function change(edit, { now = false } = {}) {
  edit?.();
  draw();
  clearTimeout(timer);
  if (now) settle();
  else timer = setTimeout(settle, 400);
}
function step(from, to, word) {
  settle();
  if (!from.length) return;
  to.push(settled);
  settled = from.pop();
  const s = JSON.parse(settled);
  g = s.g;
  store.name = s.name;
  store.savedId = store.saved.some((x) => x.id === s.savedId) ? s.savedId : null;
  settled = snap();
  draw();
  persist();
  drawHistory();
  say(word);
}
function drawHistory() {
  // aria-disabled keeps the button focusable, so focus isn't lost on the last undo.
  $('undo').setAttribute('aria-disabled', !past.length);
  $('redo').setAttribute('aria-disabled', !future.length);
}
function open(gradient, name, savedId = null) {
  settle();
  fadeOut();
  change(
    () => {
      g = withIds(gradient);
      store.name = name;
      store.savedId = savedId;
    },
    { now: true },
  );
}

/* ---------- messages ---------- */
let sayTimer;
function say(message) {
  const box = $('say');
  box.textContent = '';
  clearTimeout(sayTimer);
  requestAnimationFrame(() => {
    box.textContent = message;
    sayTimer = setTimeout(() => (box.textContent = ''), 6000);
  });
}
async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    say(done);
  } catch {
    say('The browser blocked copying. Select the CSS and copy it by hand.');
  }
}
function saveFile(blob, file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  say(`Downloaded ${file}`);
}
const download = (text, file) => saveFile(new Blob([text + '\n'], { type: 'text/css' }), file);

/* ---------- drawing ---------- */
const still = (gradient) =>
  SUPPORTS_BLEND || !needsFallback(gradient) ? toCss(gradient) : toFallbackCss(gradient);
const paintOn = (el, gradient) => (el.style.background = still(gradient));
const setValue = (el, value) => {
  if (document.activeElement !== el || el.type === 'range') el.value = value;
};
const setText = (el, text) => el.textContent !== text && (el.textContent = text);
const inText = () => g.use === 'text';
// The color the gradient is read against: the text on it, or the page around it when the text is the gradient.
const ink = () =>
  inText()
    ? store.behind
    : store.ink === 'auto'
      ? bestText(g, store.behind)
      : store.ink === 'own'
        ? store.own
        : store.ink;
const SPACE_TIP = {
  oklch: 'Blends around the color wheel, so the middle stays vivid.',
  oklab: 'Blends straight across, with even steps in brightness. The middle can be softer.',
  srgb: 'The older way to blend. Works in every browser, but opposite colors can turn gray between them.',
};
const places = (n, d = 1) => String(+n.toFixed(d));
const ratio = (n) => `${(Math.floor(n * 100) / 100).toFixed(2)} to 1`;

const LINE_FIELDS = [
  ['at', 'Position', 0, 100],
  ['alpha', 'Opacity', 0, 100],
];
const MESH_FIELDS = [
  ['x', 'Left', 0, 100],
  ['y', 'Top', 0, 100],
  ['r', 'Reach', 5, 150],
];
const fields = () => (g.type === 'mesh' ? MESH_FIELDS : LINE_FIELDS);
const sortStops = () => {
  if (g.type !== 'mesh') g.stops = inOrder(g.stops);
};

let rowKey = '';
function drawStops() {
  const mesh = g.type === 'mesh';
  const key = mesh + g.stops.map((s) => s.id).join();
  if (key !== rowKey) {
    rowKey = key;
    const active = document.activeElement?.id;
    $('stops').classList.toggle('mesh', mesh);
    $('stops-h').classList.toggle('mesh', mesh);
    $('stops-h').innerHTML = `<span>Color</span>${fields()
      .map(([, label]) => `<span>${label} %</span>`)
      .join('')}`;
    $('stops').innerHTML = g.stops
      .map(
        ({ id }, i) =>
          `<li data-stop="${id}"><input type="color" id="c-${id}" aria-label="Color ${i + 1}"><input type="text" id="h-${id}" class="hex" aria-label="Color ${i + 1} value" spellcheck="false" autocomplete="off" autocapitalize="off">${fields()
            .map(
              ([k, label, min, max]) =>
                `<input type="number" id="${k}-${id}" data-key="${k}" min="${min}" max="${max}" step="any" aria-label="Color ${i + 1} ${label.toLowerCase()}, percent">`,
            )
            .join(
              '',
            )}<button type="button" id="del-${id}"><span class="vh">Remove color ${i + 1}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></li>`,
      )
      .join('');
    $('pins').innerHTML = g.stops
      .map(
        ({ id }, i) =>
          `<span class="pin" role="slider" tabindex="0" id="p-${id}" data-stop="${id}" aria-label="Color ${i + 1} position" aria-valuemin="0" aria-valuemax="100"></span>`,
      )
      .join('');
    if (active && active !== document.activeElement?.id) $(active)?.focus();
  }
  for (const s of g.stops) {
    setValue($(`c-${s.id}`), s.color);
    setValue($(`h-${s.id}`), s.color);
    for (const [k] of fields()) setValue($(`${k}-${s.id}`), places(s[k], 2));
    const pin = $(`p-${s.id}`);
    pin.style.left = `${s.at}%`;
    pin.style.setProperty('--c', s.color);
    pin.setAttribute('aria-valuenow', places(s.at, 2));
    pin.setAttribute('aria-valuetext', `${places(s.at)}%, ${s.color}`);
    $(`del-${s.id}`).hidden = g.stops.length < 3;
  }
  $('add').setAttribute('aria-disabled', g.stops.length >= MAX_STOPS);
}
function drawContrast() {
  const text = ink();
  const r = readability(g, text, store.behind);
  const word = inText() ? 'Gradient' : ({ '#ffffff': 'White', '#000000': 'Black' }[text] ?? 'This');
  const pct = (share) => `${share > 0.99 ? 99 : Math.max(1, Math.round(share * 100))}%`;
  const line = (need, share, label) => {
    const pass = r.lowest >= need;
    return `<li class="${pass ? 'pass' : 'miss'}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${pass ? 'm4 10.500 4 4 8-9' : 'm5 5 10 10M15 5 5 15'}"/></svg><span><b>${label}: ${pass ? 'passes everywhere' : share ? `passes on ${pct(share)} of the gradient` : 'fails everywhere'}</b> Needs ${need} to 1.</span></li>`;
  };
  $('verdict').innerHTML =
    `<p class="score"><b>${(Math.floor(r.lowest * 100) / 100).toFixed(2)}</b> <span>to 1 is the lowest contrast for ${inText() ? 'gradient text on this page color' : `${word === 'This' ? 'this' : word.toLowerCase()} text`}</span></p><ul>${line(4.5, r.body, 'Body text')}${line(3, r.large, 'Large text')}</ul>`;

  if (g.type !== 'mesh') {
    let bands = '';
    for (let i = 0; i < r.line.length;) {
      let j = i;
      const ok = r.line[i] >= 4.5;
      while (j < r.line.length && r.line[j] >= 4.5 === ok) j++;
      bands += `<rect class="${ok ? 'ok' : 'no'}" x="${i}" width="${j - i}" height="10"/>`;
      i = j;
    }
    $('bands').innerHTML = bands;
  }
  const all = r.lowest >= 4.5;
  const where =
    g.type === 'mesh'
      ? `${word} body text is readable on ${pct(r.body)} of the gradient.`
      : `${word} body text is readable where the line is solid, and too faint where it is striped.`;
  setText(
    $('key'),
    all
      ? `${word} body text is readable across the whole gradient.`
      : r.body
        ? where
        : `${word} body text is too faint across the whole gradient.`,
  );
  $('fix').hidden = all;
  $('fix').textContent = `Adjust the colors until ${inText() ? 'the' : word.toLowerCase()} text passes`;

  for (const el of document.getElementsByName('ink')) el.checked = el.value === store.ink;
  for (const el of document.getElementsByName('use')) el.checked = el.value === g.use;
  $('ink-set').hidden = inText();
  $('ink-f').hidden = inText() || store.ink !== 'own';
  $('behind-f').hidden = !inText() && (g.type === 'mesh' || g.stops.every((s) => s.alpha === 100));
  $('behind-tip').textContent = inText()
    ? 'The color around the text. It isn’t part of the CSS.'
    : 'Shows through see-through colors. It isn’t part of the CSS.';
  $('mark-f').hidden = $('show-f').hidden = inText();
  setValue($('ink-own'), store.own);
  setValue($('behind'), store.behind);
  $('show').checked = store.show;
  $('mark').checked = store.mark;
}
const options = () => ({ name: store.name, format: store.format, fallback: store.fallback });

/* The preview runs the same CSS that the studio exports, including its motion. */
function average(gradient) {
  const pixels = toPixels(gradient, 12, 12);
  const sum = [0, 0, 0];
  pixels.forEach((v, i) => i % 4 < 3 && (sum[i % 4] += v));
  return rgbToHex(sum.map((v) => v / 144 / 255));
}
let trying = false;
let playing = true;
const sheet = document.head.appendChild(document.createElement('style'));
function drawView() {
  const css = exportCss(g, { name: 'on-show' });
  if (sheet.textContent !== css) sheet.textContent = css;
  const text = ink();
  // A plain color under the gradient: its average, so that nothing shows or measures as white on white.
  const clear = g.type !== 'mesh' && g.stops.some((s) => s.alpha < 100);
  $('view').style.backgroundColor = clear || inText() ? store.behind : average(g);
  const target = inText() ? $('poster-name') : trying ? $('mock-hero') : $('paint');
  for (const el of [$('poster-name'), $('mock-hero'), $('paint')])
    el.classList.toggle('on-show', el === target);
  const mock = trying && !inText();
  $('mock').hidden = !mock;
  $('paint').hidden = mock || inText();
  $('poster').hidden = mock || (!inText() && !store.show);
  $('view').style.setProperty(
    '--ink-on',
    inText()
      ? bestText({
          ...g,
          type: 'linear',
          stops: [
            { color: store.behind, alpha: 100, at: 0 },
            { color: store.behind, alpha: 100, at: 100 },
          ],
        })
      : text,
  );
  $('view').classList.toggle('paused', !playing);
  $('try').hidden = inText();
  $('try').setAttribute('aria-pressed', mock);
  if (mock) g.stops.slice(0, 3).forEach((s, i) => ($(`mock-${'abc'[i]}`).style.background = s.color));
  if (mock && g.stops.length < 3) $('mock-c').style.background = g.stops[0].color;
  const moves = motionOf(g) !== 'none' && !calm.matches;
  $('play').hidden = !moves;
  $('play-t').textContent = playing ? 'Pause motion' : 'Play motion';
  $('play-i').setAttribute('d', playing ? 'M8 5v14M16 5v14' : 'M7 4v16l13-8z');
  $('aim').style.display = mock || inText() || (moves && playing) ? 'none' : '';
  drawAim();
  fitName();
  markSoon();
}
// Stretches the name to fill the preview, using the width axis of the typeface first and its size second.
const ruler = document.createElement('span');
ruler.className = 'ruler';
{
  const box = document.createElement('div');
  box.className = 'ruler-box';
  box.setAttribute('aria-hidden', 'true');
  box.append(ruler);
  document.body.append(box);
}
let fitted = '';
function fitName() {
  const name = title(store.name);
  const box = $('view');
  const pad = parseFloat(getComputedStyle($('poster')).paddingLeft) || 24;
  const [w, h] = [box.clientWidth - pad * 2, box.clientHeight];
  const key = `${name}|${w}|${h}`;
  if (key === fitted || w < 1) return;
  fitted = key;
  const el = $('poster-name');
  el.textContent = ruler.textContent = name;
  const width = (stretch) => {
    ruler.style.fontStretch = `${stretch}%`;
    return ruler.getBoundingClientRect().width / 100; // for each pixel of font size
  };
  let size = Math.min(h * 0.34, w * 0.26);
  let [low, high] = [50, 150];
  if (width(50) * size > w) {
    size = w / width(50);
    high = 50;
  } else if (width(150) * size < w) {
    size = Math.min(h * 0.44, w / width(150));
    low = 150;
  } else
    for (let i = 0; i < 8; i++) {
      const mid = (low + high) / 2;
      if (width(mid) * size > w) high = mid;
      else low = mid;
    }
  el.style.fontStretch = `${low}%`;
  el.style.fontSize = `${Math.max(20, size * 0.99)}px`;
}
document.fonts.load('800 100px Anybody').then(() => {
  fitted = '';
  fitName();
});

// Stripes over the parts where body text can't be read.
let markTimer;
function markSoon() {
  clearTimeout(markTimer);
  const on = store.mark && !trying && !inText() && !(motionOf(g) !== 'none' && playing && !calm.matches);
  if (!on) return ($('fails').hidden = true);
  markTimer = setTimeout(() => {
    const canvas = $('fails');
    const [w, h] = [Math.ceil($('view').clientWidth / 2), Math.ceil($('view').clientHeight / 2)];
    if (!w || !h) return;
    Object.assign(canvas, { width: w, height: h, hidden: false });
    const bad = unreadable(g, ink(), store.behind, w, h);
    const image = new ImageData(w, h);
    for (let i = 0; i < bad.length; i++) {
      const band = ((i % w) + Math.floor(i / w)) % 9;
      if (!bad[i] || band > 2) continue;
      const tone = band < 1.5 ? 0 : 255;
      image.data.set([tone, tone, tone, 255], i * 4);
    }
    canvas.getContext('2d').putImageData(image, 0, 0);
  }, 60);
}
// Lets the last gradient fade away over the new one.
function fadeOut() {
  if (calm.matches || inText() || trying || !document.startViewTransition) return;
  const old = $('paint').cloneNode();
  old.removeAttribute('id');
  old.classList.remove('on-show');
  paintOn(old, g);
  $('paint').after(old);
  old
    .animate({ opacity: [1, 0] }, { duration: 600, easing: 'ease-out' })
    .finished.finally(() => old.remove());
}
// The main button wears the gradient, adjusted so its label always passes.
function drawLive() {
  const flat = {
    ...g,
    type: 'linear',
    angle: 100,
    repeat: false,
    stops: g.type === 'mesh' ? g.stops.map((s) => ({ ...s, alpha: 100 })) : g.stops,
  };
  const text = bestText(flat, '#ffffff');
  const live = fixFor(flat, text, '#ffffff', 80) ?? flat;
  document.documentElement.style.setProperty('--live', still(live));
  document.documentElement.style.setProperty('--live-ink', text);
}

/* Handles on the preview, for pointers. The color bar and the panel do the same for keyboards. */
let held = null;
function aimShape() {
  const { clientWidth: w, clientHeight: h } = $('view');
  const edge = { left: 26, top: 84, right: w - 26, bottom: h - 26 };
  const keep = (x, y) => [
    Math.min(edge.right, Math.max(edge.left, x)),
    Math.min(edge.bottom, Math.max(edge.top, y)),
  ];
  if (g.type === 'linear') {
    const c = [w / 2, (edge.top + h) / 2];
    const { dx, dy, length } = lineOf(g, w, h);
    const room = Math.min(
      Math.abs(dx) > 1e-6 ? (edge.right - c[0]) / Math.abs(dx) : Infinity,
      Math.abs(dy) > 1e-6 ? (edge.bottom - c[1]) / Math.abs(dy) : Infinity,
    );
    const L = Math.min(length, 2 * (room - 48));
    return {
      w,
      h,
      c,
      at: (t) => [c[0] + (t - 0.5) * L * dx, c[1] + (t - 0.5) * L * dy],
      read: (x, y) => ((x - c[0]) * dx + (y - c[1]) * dy) / L + 0.5,
      knob: [c[0] + (L / 2 + 40) * dx, c[1] + (L / 2 + 40) * dy],
    };
  }
  const c = keep((g.x / 100) * w, (g.y / 100) * h);
  if (g.type === 'radial') {
    const side = c[0] <= w / 2 ? 1 : -1;
    const R = Math.min(reachOf(g, w, h)[0], side > 0 ? edge.right - c[0] : c[0] - edge.left);
    return {
      w,
      h,
      c,
      center: true,
      at: (t) => [c[0] + side * (30 + t * (R - 30)), c[1]],
      read: (x) => ((x - c[0]) * side - 30) / (R - 30),
    };
  }
  if (g.type === 'conic') {
    const R = Math.min(w, h - 60) * 0.26;
    const spin = (t) => ((g.angle + t * 345) * Math.PI) / 180;
    return {
      w,
      h,
      c,
      center: true,
      ring: R,
      at: (t) => [c[0] + Math.sin(spin(t)) * R, c[1] - Math.cos(spin(t)) * R],
      read: (x, y) => {
        const turn = (((Math.atan2(x - c[0], c[1] - y) * 180) / Math.PI - g.angle + 720) % 360) / 345;
        return turn > 1.02 ? 0 : turn;
      },
      knob: [c[0] + Math.sin(spin(0)) * (R + 40), c[1] - Math.cos(spin(0)) * (R + 40)],
    };
  }
  return { w, h, spot: (s) => keep((s.x / 100) * w, (s.y / 100) * h) };
}
const twice = (tag, attrs) => `<${tag} class="o" ${attrs}/><${tag} class="i" ${attrs}/>`;
function drawAim() {
  const a = aimShape();
  if (!a.w) return;
  let out = '';
  const line = ([x1, y1], [x2, y2]) => twice('line', `x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"`);
  if (a.ring) out += twice('circle', `cx="${a.c[0]}" cy="${a.c[1]}" r="${a.ring}"`);
  else if (a.at) out += line(a.center ? a.c : a.at(0), a.at(1));
  if (a.knob) {
    out += line(a.at(a.ring ? 0 : 1), a.knob);
    out += `<g data-aim="angle"><circle class="hit" cx="${a.knob[0]}" cy="${a.knob[1]}" r="24"/><circle class="knob" cx="${a.knob[0]}" cy="${a.knob[1]}" r="9"/></g>`;
  }
  if (a.center)
    out += `<g data-aim="center"><circle class="hit" cx="${a.c[0]}" cy="${a.c[1]}" r="24"/><circle class="knob" cx="${a.c[0]}" cy="${a.c[1]}" r="9"/></g>`;
  const moving = held?.stop && g.type === 'mesh' ? g.stops.find((s) => s.id === held.stop) : null;
  if (moving) {
    const [x, y] = a.spot(moving);
    out += twice(
      'ellipse',
      `cx="${x}" cy="${y}" rx="${(moving.r / 200) * a.w}" ry="${(moving.r / 200) * a.h}"`,
    );
  }
  for (const s of g.stops) {
    const [x, y] = a.spot ? a.spot(s) : a.at(s.at / 100);
    out += `<g data-aim="stop" data-stop="${s.id}"><circle class="hit" cx="${x}" cy="${y}" r="22"/><circle class="o" cx="${x}" cy="${y}" r="14"/><circle class="dot" cx="${x}" cy="${y}" r="14" fill="${s.color}"/></g>`;
  }
  $('aim').innerHTML = out;
}

const MOTION_TIP = {
  none: 'The gradient stays as it is.',
  drift: 'Slides slowly back and forth across a larger version of the gradient.',
  turn: 'Turns the angle through a full circle.',
};
function draw() {
  const mesh = g.type === 'mesh';
  document.documentElement.style.setProperty('--behind', store.behind);
  if (!mesh) paintOn($('bar'), { ...g, type: 'linear', angle: 90, repeat: false });
  for (const el of document.getElementsByName('type')) el.checked = el.value === g.type;
  for (const el of document.querySelectorAll('[data-for]'))
    el.hidden = !el.dataset.for.split(' ').includes(g.type);
  for (const k of ['angle', 'x', 'y', 'seconds']) {
    setValue($(k), places(g[k], 2));
    $(`${k}-r`).value = g[k];
  }
  for (const k of ['shape', 'size', 'space', 'hue']) $(k).value = g[k];
  setValue($('base'), g.base);
  $('repeat').checked = g.repeat;
  $('line-tools').hidden = mesh;
  $('flip').hidden = $('even').hidden = mesh;
  $('hue-f').hidden = g.space !== 'oklch';
  setText(
    $('space-tip'),
    mesh ? 'Drag the spots on the preview, or double-click it to add one.' : SPACE_TIP[g.space],
  );
  drawStops();
  drawContrast();
  drawView();

  const motion = motionOf(g);
  for (const el of document.getElementsByName('motion')) el.checked = el.value === motion;
  $('turn-l').hidden = !['linear', 'conic'].includes(g.type);
  $('seconds-f').hidden = motion === 'none';
  setText($('motion-tip'), MOTION_TIP[motion]);
  $('calm').hidden = motion === 'none';
  setText(
    $('calm'),
    (calm.matches ? 'Your device asks for less motion, so the preview stays still. ' : '') +
      'The CSS keeps the gradient still for anyone who asks for less motion. Your page also needs a way to pause it, because it moves for more than five seconds.',
  );

  setValue($('name'), store.name);
  $('format').value = store.format;
  $('fall-f').hidden = !needsFallback(g) || store.format === 'value';
  $('fallback').checked = store.fallback;
  const lost = [motion !== 'none' && 'motion', inText() && 'text styles'].filter(Boolean).join(' and ');
  setText(
    $('fall-tip'),
    store.format !== 'class' && lost
      ? `Only a class can include ${lost}. This is the still gradient${inText() ? ' as a background' : ''}.`
      : !needsFallback(g)
        ? 'This gradient works in every browser, so no fallback is needed.'
        : store.format === 'value'
          ? 'The value alone has no room for a fallback. Browsers from before 2023 or 2024 will ignore it.'
          : 'Adds a second gradient that looks nearly the same where OKLab and OKLCH blending isn’t supported.',
  );
  setText($('code'), exportCss(g, options()));
  $('save').textContent = store.savedId ? 'Save changes' : 'Save';
  $('save-new').hidden = !store.savedId;
}
// Meshes come first, because they show the most at a small size.
const FILM = [...GALLERY].sort((a, b) => (b.gradient.type === 'mesh') - (a.gradient.type === 'mesh'));
function drawFilm() {
  $('film').innerHTML = FILM.map(
    (x, i) =>
      `<button type="button" tabindex="${i ? -1 : 0}" data-i="${i}"><span class="vh">${esc(x.name)}</span></button>`,
  ).join('');
  [...$('film').children].forEach((b, i) => paintOn(b, clean(FILM[i].gradient)));
}

/* ---------- saved ---------- */
const title = (name) => name.trim() || 'Untitled gradient';
function drawSaved() {
  const n = store.saved.length;
  $('saved-lead').textContent = n
    ? 'These are kept in this browser only. Download the CSS to keep a copy. You can open it in the studio again later.'
    : 'Nothing saved yet. Design a gradient in the studio, then choose Save gradient.';
  $('all').hidden = !n;
  $('saved-list').innerHTML = store.saved
    .map(
      (s) =>
        `<li data-id="${esc(s.id)}"><div class="tile"></div><h2>${esc(s.name)}</h2><div class="row"><button type="button" data-do="open">Open<span class="vh"> ${esc(s.name)}</span></button><button type="button" data-do="copy">Copy CSS<span class="vh"> for ${esc(s.name)}</span></button><button type="button" data-do="delete">Delete<span class="vh"> ${esc(s.name)}</span></button></div></li>`,
    )
    .join('');
  [...$('saved-list').children].forEach((li, i) =>
    paintOn(li.querySelector('.tile'), store.saved[i].gradient),
  );
}
function save(asNew) {
  const entry = { name: title(store.name), gradient: clean(g) };
  const old = !asNew && store.saved.find((s) => s.id === store.savedId);
  if (old) Object.assign(old, entry);
  else {
    const names = new Set(store.saved.map((s) => s.name));
    const base = entry.name;
    for (let n = 2; names.has(entry.name); n++) entry.name = `${base.slice(0, 56)} ${n}`;
    store.savedId = `${Date.now()}-${nextId++}`;
    store.saved.unshift({ id: store.savedId, ...entry });
  }
  store.name = entry.name;
  draw();
  settle();
  say(
    storageWorks
      ? `Saved ${entry.name}`
      : 'This browser is blocking storage, so the gradient was not saved. Download the CSS instead.',
  );
}

/* ---------- views ---------- */
function load() {
  const hash = location.hash.slice(1);
  const used = hash.startsWith('use-') && GALLERY.find((x) => slug(x.name) === hash.slice(4));
  const shared = used ? { gradient: clean(used.gradient), name: used.name } : fromHash(hash);
  if (shared) {
    open(shared.gradient, shared.name);
    history.replaceState(null, '', '#studio');
    say(shared.name ? `Opened ${shared.name}` : 'Opened the gradient from the link');
  } else if (/(^|&)c=/.test(hash)) say('That link doesn’t hold a gradient this tool can read.');
  route(!!hash && !shared);
}
function route(moveFocus) {
  const hash = location.hash.slice(1);
  const view = hash === 'saved' ? 'saved' : 'studio';
  for (const v of ['studio', 'saved']) {
    $(v).hidden = v !== view;
    const link = document.querySelector(`header a[href="#${v}"]`);
    if (v === view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.body.classList.toggle('app', view === 'studio');
  if (view !== 'studio') setSolo(false);
  document.title = view === 'saved' ? 'Saved gradients | Gradient Studio' : pageTitle;
  if (view === 'saved') drawSaved();
  else drawView();
  if (moveFocus && ['saved', 'studio'].includes(hash)) {
    scrollTo(0, 0);
    $(`h-${view}`).focus({ preventScroll: true });
  }
}
const pageTitle = document.title;

/* ---------- events ---------- */
const on = (id, type, fn) => $(id).addEventListener(type, fn);
const toggle = (edit) => (e) => {
  edit(e.target);
  draw();
  persist();
};
const TABS = ['color', 'text', 'motion', 'css'];
function setTab(name, focus) {
  for (const t of TABS) {
    $(`tab-${t}`).setAttribute('aria-selected', t === name);
    $(`tab-${t}`).tabIndex = t === name ? 0 : -1;
    $(`p-${t}`).hidden = t !== name;
  }
  if (focus) $(`tab-${name}`).focus();
}
for (const t of TABS) {
  on(`tab-${t}`, 'click', () => setTab(t));
  on(`tab-${t}`, 'keydown', (e) => {
    const i = TABS.indexOf(t);
    const to = { ArrowRight: (i + 1) % 4, ArrowLeft: (i + 3) % 4, Home: 0, End: 3 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setTab(TABS[to], true);
  });
}
// The strip of gallery gradients is one tab stop. Arrow keys move along it.
on('film', 'click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  rove(b);
  const x = FILM[+b.dataset.i];
  open(clean(x.gradient), x.name);
  say(`Opened ${x.name}`);
});
function rove(b) {
  for (const other of $('film').children) other.tabIndex = other === b ? 0 : -1;
}
on('film', 'keydown', (e) => {
  const all = [...$('film').children];
  const i = all.indexOf(e.target);
  const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: all.length - 1 }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  const b = all[(to + all.length) % all.length];
  rove(b);
  b.focus();
});
// Shows the name of an icon button. It stays while the pointer is on it, and Escape hides it.
{
  const tip = $('tip');
  let shown = null;
  const hide = () => {
    shown = null;
    tip.hidden = true;
  };
  const place = () => {
    if (!shown) return;
    const at = shown.getBoundingClientRect();
    const below = shown.closest('.tools');
    tip.style.left = `${Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, at.left + at.width / 2 - tip.offsetWidth / 2))}px`;
    tip.style.top = `${below ? at.bottom : at.top - tip.offsetHeight}px`;
  };
  const show = (e) => {
    const button = e.target.closest?.('.tools button, .film button');
    const name = button?.querySelector('.vh')?.textContent;
    if (!name || (e.type === 'focusin' && !button.matches(':focus-visible'))) return;
    shown = button;
    tip.textContent = name;
    tip.hidden = false;
    place();
  };
  const leave = (e) => shown && !shown.contains(e.relatedTarget) && !tip.contains(e.relatedTarget) && hide();
  addEventListener('pointerover', show);
  addEventListener('focusin', show);
  addEventListener('pointerout', leave);
  addEventListener('focusout', hide);
  addEventListener('click', hide);
  addEventListener('scroll', place, true);
  addEventListener('keydown', (e) => e.key === 'Escape' && hide());
}
on('try', 'click', () => {
  trying = !trying;
  drawView();
});
on('play', 'click', () => {
  playing = !playing;
  drawView();
});
calm.addEventListener('change', draw);
function setSolo(yes) {
  if (document.body.classList.contains('solo') === yes) return;
  document.body.classList.toggle('solo', yes);
  $('unsolo').hidden = !yes;
  $(yes ? 'unsolo' : 'solo').focus();
}
on('solo', 'click', () => setSolo(true));
on('unsolo', 'click', () => setSolo(false));
addEventListener('keydown', (e) => e.key === 'Escape' && setSolo(false));

for (const el of document.getElementsByName('type'))
  el.addEventListener('change', () => {
    fadeOut();
    // clean() gives each color a place when it first joins a mesh.
    change(() => (g = withIds(clean({ ...g, type: el.value }))), { now: true });
  });
for (const k of ['use', 'motion'])
  for (const el of document.getElementsByName(k))
    el.addEventListener('change', () => {
      playing = true;
      change(() => (g[k] = el.value), { now: true });
    });
for (const k of ['angle', 'x', 'y', 'seconds']) {
  on(`${k}-r`, 'input', (e) => change(() => (g[k] = +e.target.value)));
  on(
    k,
    'input',
    (e) => e.target.value !== '' && e.target.validity.valid && change(() => (g[k] = +e.target.value)),
  );
  on(k, 'change', (e) => {
    const n = parseFloat(e.target.value);
    if (!Number.isNaN(n)) change(() => (g[k] = Math.min(+e.target.max, Math.max(+e.target.min, n))));
    e.target.value = places(g[k], 2);
  });
}
for (const k of ['shape', 'size', 'space', 'hue'])
  on(k, 'change', (e) => change(() => (g[k] = e.target.value), { now: true }));
on('base', 'input', (e) => change(() => (g.base = e.target.value)));
on('repeat', 'change', (e) => change(() => (g.repeat = e.target.checked), { now: true }));

const stopOf = (el) => g.stops.find((s) => s.id === +el.closest('[data-stop]')?.dataset.stop);
// The browser reads names such as "teal", and any newer color syntax it knows.
function resolve(text) {
  if (
    !CSS.supports('color', text) ||
    /^(currentcolor|inherit|initial|unset|revert(-layer)?)$|var\(/i.test(text)
  )
    return null;
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  c.fillStyle = text;
  c.fillRect(0, 0, 1, 1);
  const [r, gr, b, a] = c.getImageData(0, 0, 1, 1).data;
  return { color: rgbToHex([r / 255, gr / 255, b / 255]), alpha: Math.round((a / 255) * 1000) / 10 };
}
const bareHex = (text) => (/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(text.trim()) ? `#${text.trim()}` : text);
function stopError(input, message) {
  $('stop-err').textContent = message;
  for (const el of document.querySelectorAll('.stops [aria-invalid]')) {
    el.removeAttribute('aria-invalid');
    el.removeAttribute('aria-describedby');
  }
  if (!message) return;
  input.setAttribute('aria-invalid', 'true');
  input.setAttribute('aria-describedby', 'stop-err');
}
on('stops', 'input', ({ target }) => {
  const s = stopOf(target);
  if (target.type === 'color') change(() => (s.color = target.value));
  if (target.type === 'number' && target.value !== '' && target.validity.valid)
    change(() => (s[target.dataset.key] = +target.value));
});
on('stops', 'change', ({ target }) => {
  const s = stopOf(target);
  if (target.classList.contains('hex')) {
    const found = target.value.trim() && readColor(bareHex(target.value), resolve);
    if (!found)
      return stopError(
        target,
        `“${target.value}” isn’t a color. Try a value such as #0b7285, teal or rgb(11 114 133).`,
      );
    stopError();
    change(
      () => {
        s.color = found.color;
        if (found.alpha < 100) s.alpha = found.alpha;
      },
      { now: true },
    );
    target.value = s.color;
  }
  if (target.type === 'number') {
    const key = target.dataset.key;
    const n = parseFloat(target.value);
    change(
      () => {
        if (!Number.isNaN(n)) s[key] = Math.min(+target.max, Math.max(+target.min, n));
        sortStops();
      },
      { now: true },
    );
    $(target.id).value = places(s[key], 2);
  }
});
on('stops', 'click', ({ target }) => {
  if (!target.closest('button')) return;
  const i = g.stops.indexOf(stopOf(target));
  stopError();
  change(() => g.stops.splice(i, 1), { now: true });
  // Keep the keyboard nearby: the next remove button, or the heading once none are left.
  const near = g.stops[Math.min(i, g.stops.length - 1)];
  (g.stops.length > 2 ? $(`del-${near.id}`) : $('h-colors')).focus();
  say(`Removed color ${i + 1}`);
});
function addAt(at) {
  if (g.stops.length >= MAX_STOPS) return say(`A gradient can have up to ${MAX_STOPS} colors.`);
  const [r, gr, b, alpha] = colorAt(g, at);
  const stop = {
    color: rgbToHex([r, gr, b]),
    alpha: Math.round(alpha * 1000) / 10,
    at: Math.round(at * 10) / 10,
    id: nextId++,
  };
  change(() => (g.stops = inOrder([...g.stops, stop])), { now: true });
  return stop;
}
// A new spot goes on top, in a color that is already in the mesh but shifted, so it can be seen.
function addSpot(x, y) {
  if (g.stops.length >= MAX_STOPS) return say(`A gradient can have up to ${MAX_STOPS} colors.`);
  const [L, C, h] = [0.5 + Math.random() * 0.35, 0.14, Math.random() * 360];
  const stop = { color: oklch(L, C, h), alpha: 100, at: 50, x, y, r: 45, id: nextId++ };
  change(() => (g.stops = [stop, ...g.stops]), { now: true });
  return stop;
}
on('add', 'click', () => {
  if (g.type === 'mesh') {
    const spot = addSpot(50, 50);
    if (!spot) return;
    $(`h-${spot.id}`).focus();
    return say('Added color 1 in the center');
  }
  const ends = [{ at: 0 }, ...g.stops, { at: 100 }];
  let best = 1;
  for (let i = 1; i < ends.length; i++)
    if (ends[i].at - ends[i - 1].at > ends[best].at - ends[best - 1].at) best = i;
  const stop = addAt((ends[best].at + ends[best - 1].at) / 2);
  if (!stop) return;
  $(`h-${stop.id}`).focus();
  say(`Added color ${g.stops.indexOf(stop) + 1} at ${stop.at}%`);
});
on('flip', 'click', () => {
  change(() => (g.stops = g.stops.map((s) => ({ ...s, at: 100 - s.at })).reverse()), { now: true });
  say('Reversed the colors');
});
on('even', 'click', () => {
  change(() => g.stops.forEach((s, i) => (s.at = Math.round((i / (g.stops.length - 1)) * 10000) / 100)), {
    now: true,
  });
  say('Spaced the colors evenly');
});

// Position markers: drag, or use the arrow keys. Clicking the bar adds a color.
const atPointer = (e) => {
  const box = $('bar').getBoundingClientRect();
  return Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100));
};
let dragged = null;
on('track', 'pointerdown', (e) => {
  if (e.button) return;
  const pin = e.target.closest('.pin');
  if (pin) {
    dragged = stopOf(pin);
    pin.setPointerCapture(e.pointerId);
    pin.focus({ focusVisible: false });
    e.preventDefault();
  }
});
on('track', 'pointermove', (e) => {
  if (dragged) change(() => (dragged.at = Math.round(atPointer(e))));
});
const drop = () => {
  if (!dragged) return;
  dragged = null;
  change(sortStops, { now: true });
};
on('track', 'pointerup', drop);
on('track', 'pointercancel', drop);
on('bar', 'click', (e) => {
  const stop = addAt(atPointer(e));
  if (stop) $(`p-${stop.id}`).focus({ focusVisible: false });
});
on('pins', 'keydown', (e) => {
  const s = stopOf(e.target);
  const big = e.shiftKey ? 10 : 1;
  const to = {
    ArrowLeft: s.at - big,
    ArrowDown: s.at - big,
    ArrowRight: s.at + big,
    ArrowUp: s.at + big,
    PageDown: s.at - 10,
    PageUp: s.at + 10,
    Home: 0,
    End: 100,
  }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  change(() => {
    s.at = Math.min(100, Math.max(0, to));
    sortStops();
  });
});

const whole = (n, low = 0, high = 100) => Math.round(Math.min(high, Math.max(low, n)));
on('aim', 'pointerdown', (e) => {
  const grip = e.target.closest('[data-aim]');
  if (e.button || !grip) return;
  const stop = grip.dataset.stop && g.stops.find((s) => s.id === +grip.dataset.stop);
  held = {
    kind: grip.dataset.aim,
    stop: stop?.id,
    x: e.clientX,
    y: e.clientY,
    from: stop ? { ...stop } : { x: g.x, y: g.y },
    moved: false,
  };
  $('aim').setPointerCapture(e.pointerId);
  e.preventDefault();
});
on('aim', 'pointermove', (e) => {
  if (!held) return;
  const [dx, dy] = [e.clientX - held.x, e.clientY - held.y];
  if (!held.moved && Math.hypot(dx, dy) < 4) return;
  held.moved = true;
  const box = $('view').getBoundingClientRect();
  const [px, py] = [e.clientX - box.left, e.clientY - box.top];
  const a = aimShape();
  change(() => {
    if (held.kind === 'angle') {
      g.angle = Math.round((Math.atan2(px - a.c[0], a.c[1] - py) * 180) / Math.PI + 360) % 360;
      if (e.shiftKey) g.angle = (Math.round(g.angle / 15) * 15) % 360;
    } else if (held.kind === 'center' || g.type === 'mesh') {
      const s = held.stop ? g.stops.find((x) => x.id === held.stop) : g;
      s.x = whole(held.from.x + (dx / box.width) * 100);
      s.y = whole(held.from.y + (dy / box.height) * 100);
    } else g.stops.find((x) => x.id === held.stop).at = whole(a.read(px, py) * 100);
  });
});
const release = (e) => {
  if (!held) return;
  const { stop, moved } = held;
  held = null;
  if (moved) change(sortStops, { now: true });
  else if (stop && e.type === 'pointerup') {
    // A click without a drag opens the color picker for that color.
    setTab('color');
    $(`c-${stop}`).focus({ focusVisible: false });
    try {
      $(`c-${stop}`).showPicker();
    } catch {}
  }
};
on('aim', 'pointerup', release);
on('aim', 'pointercancel', release);
on('view', 'dblclick', (e) => {
  if (g.type !== 'mesh' || trying || inText() || e.target.closest('button, [data-aim]')) return;
  const box = $('view').getBoundingClientRect();
  addSpot(
    whole(((e.clientX - box.left) / box.width) * 100),
    whole(((e.clientY - box.top) / box.height) * 100),
  );
});
// The invitation sits just above the color bar, which changes height with the type of gradient.
new ResizeObserver(() => document.body.style.setProperty('--dock', `${$('dock').offsetHeight}px`)).observe(
  $('dock'),
);
new ResizeObserver(() => $('studio').hidden || drawView()).observe($('view'));

on('png', 'click', () => {
  const [w, h] = $('pixels').value.split('x').map(Number);
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  canvas.getContext('2d').putImageData(new ImageData(toPixels(g, w, h), w, h), 0, 0);
  canvas.toBlob((blob) =>
    blob
      ? saveFile(blob, `${cssName(store.name)}-${w}x${h}.png`)
      : say('This browser couldn’t make an image that large. Try a smaller size.'),
  );
});

for (const el of document.getElementsByName('ink'))
  el.addEventListener(
    'change',
    toggle(() => (store.ink = el.value)),
  );
on(
  'ink-own',
  'input',
  toggle((el) => (store.own = el.value)),
);
on(
  'behind',
  'input',
  toggle((el) => (store.behind = el.value)),
);
for (const k of ['show', 'mark'])
  on(
    k,
    'change',
    toggle((el) => (store[k] = el.checked)),
  );
on('fix', 'click', () => {
  const fixed = fixFor(g, ink(), store.behind);
  if (!fixed)
    return say(
      'No change to these colors makes that text pass. Try another text color, or raise the opacity.',
    );
  // Hold the text color, because "Best" could switch sides once the colors move.
  if (store.ink === 'auto') store.ink = ink();
  change(() => (g = fixed), { now: true });
  $('h-text').focus({ preventScroll: true });
  say(
    `Adjusted the colors. The lowest contrast is now ${ratio(readability(g, ink(), store.behind).lowest)}.`,
  );
});

on('name', 'input', (e) => change(() => (store.name = e.target.value)));
on(
  'format',
  'change',
  toggle((el) => (store.format = el.value)),
);
on(
  'fallback',
  'change',
  toggle((el) => (store.fallback = el.checked)),
);
on('copy', 'click', () => copy(exportCss(g, options()), 'Copied the CSS'));
on('download', 'click', () => download(exportCss(g, options()), `${cssName(store.name)}.css`));
on('link', 'click', () =>
  copy(`${location.href.split(/[?#]/)[0]}#${toHash(g, store.name.trim())}`, 'Copied a link to this gradient'),
);
on('save', 'click', () => save(false));
on('save-new', 'click', () => save(true));
on('undo', 'click', () => step(past, future, 'Undone'));
on('redo', 'click', () => step(future, past, 'Redone'));
addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || $('studio').hidden || document.querySelector('dialog[open]'))
    return;
  // Text boxes keep their own undo.
  if (e.target.matches('input:not([type=range], [type=radio], [type=checkbox], [type=color]), textarea'))
    return;
  const key = e.key.toLowerCase();
  if (key !== 'z' && key !== 'y') return;
  e.preventDefault();
  if (key === 'y' || e.shiftKey) step(future, past, 'Redone');
  else step(past, future, 'Undone');
});

on('random', 'click', () => {
  const r = (low, high) => low + Math.random() * (high - low);
  const hue = r(0, 360);
  const type = ['linear', 'radial', 'conic', 'mesh', 'mesh', 'mesh'][Math.floor(r(0, 6))];
  const light = Math.random() < 0.5;
  const turn = r(35, 130) * (Math.random() < 0.5 ? -1 : 1);
  const made = {
    ...DEFAULTS,
    type,
    angle: Math.round(r(0, 24)) * 15,
    x: Math.round(r(1, 9)) * 10,
    y: Math.round(r(0, 10)) * 10,
  };
  if (type === 'mesh') {
    const tone = () => (light ? r(0.8, 0.9) : r(0.36, 0.52));
    made.base = oklch(light ? 0.94 : 0.2, 0.05, hue);
    made.stops = [
      [12, 15],
      [88, 12],
      [85, 90],
      [14, 92],
    ].map(([x, y], i) => ({
      color: oklch(tone(), r(0.11, 0.18), (hue + turn * i + 720) % 360),
      alpha: 100,
      at: Math.round((i / 3) * 100),
      x: Math.round(x + r(-10, 10)),
      y: Math.min(100, Math.round(y + r(-10, 10))),
      r: Math.round(r(50, 80)),
    }));
  } else {
    const count = Math.random() < 0.6 ? 2 : 3;
    const [from, to] = light ? [r(0.78, 0.9), r(0.55, 0.72)] : [r(0.25, 0.4), r(0.45, 0.65)];
    made.stops = Array.from({ length: count }, (_, i) => {
      const t = i / (count - 1);
      return {
        color: oklch(from + (to - from) * t, r(0.1, 0.18), (hue + turn * t + 360) % 360),
        alpha: 100,
        at: t * 100,
      };
    });
    if (type === 'conic') {
      made.stops.push({ ...made.stops[0] });
      made.stops.forEach((s, i) => (s.at = Math.round((i / count) * 100)));
    }
  }
  const words = [
    'Afterglow',
    'Kite string',
    'Paper moon',
    'Slow tide',
    'Hothouse',
    'Wild honey',
    'Overpass',
    'Night market',
    'First frost',
    'Static',
    'Jukebox',
    'Long weekend',
    'Sugar beet',
    'Undertow',
    'Marigold',
    'Loud quiet',
  ];
  const names = words.filter((w) => w !== store.name);
  open(made, names[Math.floor(r(0, names.length))]);
  say(`Made ${store.name}. Undo brings back the last one.`);
});
on('import', 'click', () => {
  $('paste-err').textContent = '';
  $('paste-t').removeAttribute('aria-invalid');
  $('paste').showModal();
  $('paste-t').focus();
});
on('paste-x', 'click', () => $('paste').close());
on('paste-form', 'submit', (e) => {
  e.preventDefault();
  try {
    const { gradient, layered } = readCss($('paste-t').value, resolve);
    const name = /(?:\.|--)([a-z][\w-]*)\s*[{:]/i.exec($('paste-t').value)?.[1].replace(/[-_]+/g, ' ') ?? '';
    $('paste').close();
    $('paste-t').value = '';
    open(clean(gradient), name.charAt(0).toUpperCase() + name.slice(1, 60));
    say(layered ? 'Opened the first gradient. The CSS has more than one layer.' : 'Opened the gradient');
  } catch (error) {
    $('paste-err').textContent = error.message;
    $('paste-t').setAttribute('aria-invalid', 'true');
    $('paste-t').focus();
  }
});

let doomed = null;
on('saved-list', 'click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  const s = store.saved.find((x) => x.id === button.closest('li').dataset.id);
  if (button.dataset.do === 'open') {
    open(s.gradient, s.name, s.id);
    location.hash = '#studio';
  }
  if (button.dataset.do === 'copy')
    copy(exportCss(s.gradient, { ...options(), name: s.name }), `Copied the CSS for ${s.name}`);
  if (button.dataset.do === 'delete') {
    doomed = s;
    $('ask-h').textContent = `Delete ${s.name}?`;
    $('ask').showModal();
  }
});
on('ask-no', 'click', () => $('ask').close());
on('ask-yes', 'click', () => {
  store.saved = store.saved.filter((s) => s !== doomed);
  if (store.savedId === doomed.id) store.savedId = null;
  $('ask').close();
  draw();
  settled = snap();
  persist();
  drawSaved();
  $('h-saved').focus();
  say(`Deleted ${doomed.name}`);
});
on('all', 'click', () => {
  // Two names can make the same class, such as "Sky!" and "Sky", so later ones get a number.
  const used = new Set();
  const text = store.saved.map((s) => {
    let name = cssName(s.name);
    for (let n = 2; used.has(name); n++) name = `${cssName(s.name)}-${n}`;
    used.add(name);
    return exportCss(s.gradient, {
      ...options(),
      format: store.format === 'value' ? 'class' : store.format,
      name,
    });
  });
  download(text.join('\n\n'), 'gradients.css');
});

addEventListener('hashchange', load);
addEventListener('pagehide', settle);
draw();
drawHistory();
drawFilm();
drawLive();
setTab('color');
load();
