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
  oklch,
  readColor,
  readCss,
  readability,
  rgbToHex,
  slug,
  toCss,
  toHash,
} from './gradient.js';
import { GALLERY } from './data.js';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const KEY = 'gradient-studio';
const SUPPORTS_BLEND = CSS.supports('background', 'linear-gradient(in oklch, red, blue)');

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
  for (const k of ['show', 'fallback']) if (typeof old[k] === 'boolean') store[k] = old[k];
} catch {}
let g = store.draft ? withIds(store.draft) : pick('Mulberry');
if (!store.draft) store.name = 'Mulberry';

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
function download(text, file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text + '\n'], { type: 'text/css' }));
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  say(`Downloaded ${file}`);
}

/* ---------- drawing ---------- */
const paintCss = (gradient) => exportCss(gradient, { format: 'value' });
const paintOn = (el, gradient) => {
  // Without oklch support, use the same fallback the exported CSS has.
  el.style.backgroundImage = SUPPORTS_BLEND
    ? paintCss(gradient)
    : /background: (.*?);/.exec(exportCss(gradient))[1];
};
const setValue = (el, value) => {
  if (document.activeElement !== el || el.type === 'range') el.value = value;
};
const ink = () =>
  store.ink === 'auto' ? bestText(g, store.behind) : store.ink === 'own' ? store.own : store.ink;
const SPACE_TIP = {
  oklch: 'Blends around the color wheel, so the middle stays vivid.',
  oklab: 'Blends straight across, with even steps in brightness. The middle can be softer.',
  srgb: 'The older way to blend. Works in every browser, but opposite colors can turn gray between them.',
};
const places = (n, d = 1) => String(+n.toFixed(d));
const ratio = (n) => `${(Math.floor(n * 100) / 100).toFixed(2)} to 1`;

let rowKey = '';
function drawStops() {
  const key = g.stops.map((s) => s.id).join();
  if (key !== rowKey) {
    rowKey = key;
    const active = document.activeElement?.id;
    $('stops').innerHTML = g.stops
      .map(
        ({ id }, i) =>
          `<li data-stop="${id}"><input type="color" id="c-${id}" aria-label="Color ${i + 1}"><input type="text" id="h-${id}" class="hex" aria-label="Color ${i + 1} value" spellcheck="false" autocomplete="off" autocapitalize="off"><input type="number" id="a-${id}" min="0" max="100" step="any" aria-label="Color ${i + 1} position, percent"><input type="number" id="o-${id}" min="0" max="100" step="any" aria-label="Color ${i + 1} opacity, percent"><button type="button" id="r-${id}"><span class="vh">Remove color ${i + 1}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></li>`,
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
    setValue($(`a-${s.id}`), places(s.at, 2));
    setValue($(`o-${s.id}`), places(s.alpha));
    const pin = $(`p-${s.id}`);
    pin.style.left = `${s.at}%`;
    pin.style.setProperty('--c', s.color);
    pin.setAttribute('aria-valuenow', places(s.at, 2));
    pin.setAttribute('aria-valuetext', `${places(s.at)}%, ${s.color}`);
    $(`r-${s.id}`).hidden = g.stops.length < 3;
  }
  $('add').setAttribute('aria-disabled', g.stops.length >= MAX_STOPS);
}
function drawContrast() {
  const text = ink();
  const r = readability(g, text, store.behind);
  const word = { '#ffffff': 'White', '#000000': 'Black' }[text] ?? 'This';
  const pct = (share) => `${share > 0.99 ? 99 : Math.round(share * 100)}%`;
  const line = (need, share, label) => {
    const pass = r.lowest >= need;
    return `<li class="${pass ? 'pass' : 'miss'}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${pass ? 'm4 10.500 4 4 8-9' : 'm5 5 10 10M15 5 5 15'}"/></svg><span><b>${label}: ${pass ? 'passes everywhere' : share ? `passes on ${pct(share)} of the gradient` : 'fails everywhere'}</b> Needs ${need} to 1.</span></li>`;
  };
  $('verdict').innerHTML =
    `<p>${word} text has a lowest contrast of <b>${ratio(r.lowest)}</b>.</p><ul>${line(4.5, r.body, 'Body text')}${line(3, r.large, 'Large text')}</ul>`;

  let bands = '';
  for (let i = 0; i < r.line.length;) {
    let j = i;
    const ok = r.line[i] >= 4.5;
    while (j < r.line.length && r.line[j] >= 4.5 === ok) j++;
    bands += `<rect class="${ok ? 'ok' : 'no'}" x="${i}" width="${j - i}" height="10"/>`;
    i = j;
  }
  $('bands').innerHTML = bands;
  const all = r.lowest >= 4.5;
  $('key').textContent = all
    ? `${word} body text is readable across the whole gradient.`
    : r.body
      ? `${word} body text is readable where the line is solid, and too faint where it is striped.`
      : `${word} body text is too faint across the whole gradient.`;
  $('fix').hidden = all;
  $('fix').textContent = `Adjust the colors until ${word.toLowerCase()} text passes`;

  $('sample').hidden = !store.show;
  $('sample').style.color = text;
  for (const el of document.getElementsByName('ink')) el.checked = el.value === store.ink;
  $('ink-f').hidden = store.ink !== 'own';
  $('behind-f').hidden = g.stops.every((s) => s.alpha === 100);
  setValue($('ink-own'), store.own);
  setValue($('behind'), store.behind);
  $('show').checked = store.show;
}
const options = () => ({ name: store.name, format: store.format, fallback: store.fallback });
function drawAim() {
  const { clientWidth: w, clientHeight: h } = $('view');
  const center = g.type === 'linear' ? [w / 2, h / 2] : [(w * g.x) / 100, (h * g.y) / 100];
  const reach = Math.min(w, h) * 0.32;
  const a = (g.angle * Math.PI) / 180;
  const tip = [center[0] + Math.sin(a) * reach, center[1] - Math.cos(a) * reach];
  const grip = g.type === 'linear' ? tip : center;
  const edge = [tip[0] - Math.sin(a) * 13, tip[1] + Math.cos(a) * 13]; // the line stops at the ring
  for (const c of $('aim').querySelectorAll('circle')) {
    c.setAttribute('cx', grip[0]);
    c.setAttribute('cy', grip[1]);
  }
  for (const l of $('aim').querySelectorAll('line')) {
    l.style.display = g.type === 'linear' ? '' : 'none';
    ['x1', 'y1', 'x2', 'y2'].forEach((k, i) => l.setAttribute(k, [...center, ...edge][i]));
  }
}
function draw() {
  document.documentElement.style.setProperty('--behind', store.behind);
  paintOn($('paint'), g);
  paintOn($('bar'), { ...g, type: 'linear', angle: 90, repeat: false });
  for (const el of document.getElementsByName('type')) el.checked = el.value === g.type;
  for (const el of document.querySelectorAll('[data-for]'))
    el.hidden = !el.dataset.for.split(' ').includes(g.type);
  for (const k of ['angle', 'x', 'y']) {
    setValue($(k), places(g[k], 2));
    $(`${k}-r`).value = g[k];
  }
  for (const k of ['shape', 'size', 'space', 'hue']) $(k).value = g[k];
  $('repeat').checked = g.repeat;
  $('hue-f').hidden = g.space !== 'oklch';
  $('space-tip').textContent = SPACE_TIP[g.space];
  drawStops();
  drawContrast();
  drawAim();

  setValue($('name'), store.name);
  $('format').value = store.format;
  const plain = g.space === 'srgb' || store.format === 'value';
  $('fall-f').hidden = plain;
  $('fallback').checked = store.fallback;
  $('fall-tip').textContent =
    g.space === 'srgb'
      ? 'sRGB gradients work in every browser, so no fallback is needed.'
      : store.format === 'value'
        ? 'The value alone has no room for a fallback. Browsers from before 2023 or 2024 will ignore it.'
        : 'Adds a second gradient with extra colors that looks nearly the same where OKLab and OKLCH blending isn’t supported.';
  $('code').textContent = exportCss(g, options());
  $('save').textContent = store.savedId ? 'Save changes' : 'Save gradient';
  $('save-new').hidden = !store.savedId;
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
        `<li data-id="${esc(s.id)}"><div class="chip"><div></div></div><h2>${esc(s.name)}</h2><div class="row"><button type="button" data-do="open">Open<span class="vh"> ${esc(s.name)}</span></button><button type="button" data-do="copy">Copy CSS<span class="vh"> for ${esc(s.name)}</span></button><button type="button" data-do="delete">Delete<span class="vh"> ${esc(s.name)}</span></button></div></li>`,
    )
    .join('');
  [...$('saved-list').children].forEach((li, i) =>
    paintOn(li.querySelector('.chip div'), store.saved[i].gradient),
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
    $(`v-${v}`).hidden = v !== view;
    const link = document.querySelector(`header a[href="#${v}"]`);
    if (v === view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = view === 'saved' ? 'Saved gradients | Gradient Studio' : pageTitle;
  if (view === 'saved') drawSaved();
  else drawAim();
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
for (const el of document.getElementsByName('type'))
  el.addEventListener('change', () => change(() => (g.type = el.value), { now: true }));
for (const k of ['angle', 'x', 'y']) {
  on(`${k}-r`, 'input', (e) => change(() => (g[k] = +e.target.value)));
  on(
    k,
    'input',
    (e) => e.target.value !== '' && e.target.validity.valid && change(() => (g[k] = +e.target.value)),
  );
  on(k, 'change', (e) => {
    const n = parseFloat(e.target.value);
    if (!Number.isNaN(n)) change(() => (g[k] = Math.min(+e.target.max, Math.max(0, n))));
    e.target.value = places(g[k], 2);
  });
}
for (const k of ['shape', 'size', 'space', 'hue'])
  on(k, 'change', (e) => change(() => (g[k] = e.target.value), { now: true }));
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
    change(() => (s[target.id[0] === 'a' ? 'at' : 'alpha'] = +target.value));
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
    const key = target.id[0] === 'a' ? 'at' : 'alpha';
    const n = parseFloat(target.value);
    change(
      () => {
        if (!Number.isNaN(n)) s[key] = Math.min(100, Math.max(0, n));
        g.stops = inOrder(g.stops);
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
  (g.stops.length > 2 ? $(`r-${near.id}`) : $('h-colors')).focus();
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
on('add', 'click', () => {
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
  change(() => (g.stops = inOrder(g.stops)), { now: true });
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
    g.stops = inOrder(g.stops);
  });
});

// Dragging on the preview sets the angle, or moves the center. The panel has the same controls for the keyboard.
let aiming = false;
function aim(e) {
  const box = $('view').getBoundingClientRect();
  const [px, py] = [e.clientX - box.left, e.clientY - box.top];
  change(() => {
    if (g.type === 'linear')
      g.angle = Math.round((Math.atan2(px - box.width / 2, box.height / 2 - py) * 180) / Math.PI + 360) % 360;
    else {
      g.x = Math.round(Math.min(100, Math.max(0, (px / box.width) * 100)));
      g.y = Math.round(Math.min(100, Math.max(0, (py / box.height) * 100)));
    }
  });
}
on('aim', 'pointerdown', (e) => {
  if (e.button || e.target.tagName !== 'circle') return;
  aiming = true;
  $('aim').setPointerCapture(e.pointerId);
  e.preventDefault();
});
on('aim', 'pointermove', (e) => aiming && aim(e));
for (const type of ['pointerup', 'pointercancel'])
  on('aim', type, () => {
    if (aiming) settle();
    aiming = false;
  });
new ResizeObserver(drawAim).observe($('view'));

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
on(
  'show',
  'change',
  toggle((el) => (store.show = el.checked)),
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
  $('h-text').tabIndex = -1;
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
  if (!(e.ctrlKey || e.metaKey) || e.altKey || $('v-studio').hidden || document.querySelector('dialog[open]'))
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
  const count = Math.random() < 0.6 ? 2 : 3;
  const hue = r(0, 360);
  const turn = r(35, 130) * (Math.random() < 0.5 ? -1 : 1);
  const [from, to] = Math.random() < 0.5 ? [r(0.75, 0.9), r(0.5, 0.7)] : [r(0.25, 0.4), r(0.45, 0.65)];
  const stops = Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    return {
      color: oklch(from + (to - from) * t, r(0.09, 0.17), (hue + turn * t + 360) % 360),
      alpha: 100,
      at: t * 100,
    };
  });
  const type = ['linear', 'linear', 'linear', 'radial', 'conic'][Math.floor(r(0, 5))];
  if (type === 'conic')
    (stops.push({ ...stops[0], at: 100 }), stops.forEach((s, i) => (s.at = Math.round((i / count) * 100))));
  open(
    {
      ...DEFAULTS,
      type,
      angle: Math.round(r(0, 24)) * 15,
      x: Math.round(r(2, 8)) * 10,
      y: Math.round(r(0, 10)) * 10,
      stops,
    },
    'Surprise',
  );
  say('Made a new gradient. Undo brings back the last one.');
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
load();
