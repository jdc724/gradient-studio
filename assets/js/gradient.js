// Color math, CSS writing and reading, and contrast checks. No page code, so Node can use it too.

/* ---------- color ---------- */
const toLinear = (c) =>
  Math.abs(c) <= 0.04045 ? c / 12.92 : Math.sign(c) * ((Math.abs(c) + 0.055) / 1.055) ** 2.4;
const toGamma = (c) =>
  Math.abs(c) <= 0.0031308 ? c * 12.92 : Math.sign(c) * (1.055 * Math.abs(c) ** (1 / 2.4) - 0.055);
const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));
const round = (n, places = 2) => +n.toFixed(places);

export const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export const rgbToHex = (rgb) =>
  '#' +
  rgb
    .slice(0, 3)
    .map((c) =>
      Math.round(clamp(c) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

function rgbToOklab(rgb) {
  const [r, g, b] = rgb.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
function oklabToRgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(toGamma);
}
// Grays have no hue (null), so they take the hue of the color they blend with, as CSS does.
function rgbToOklch(rgb) {
  const [L, a, b] = rgbToOklab(rgb);
  const C = Math.hypot(a, b);
  return [L, C, C < 0.0004 ? null : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360];
}
const oklchToRgb = ([L, C, h]) =>
  oklabToRgb([L, C * Math.cos(((h ?? 0) * Math.PI) / 180), C * Math.sin(((h ?? 0) * Math.PI) / 180)]);
export const oklch = (L, C, h) => rgbToHex(oklchToRgb([L, C, h]));

export const luminance = (rgb) => {
  const [r, g, b] = rgb.map((c) => toLinear(clamp(c)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/* ---------- gradients ---------- */
export const MAX_STOPS = 12;
export const DEFAULTS = {
  type: 'linear',
  angle: 135,
  shape: 'circle',
  size: 'farthest-corner',
  x: 50,
  y: 50,
  repeat: false,
  space: 'oklch',
  hue: 'shorter',
  base: '#ffffff', // the color under a mesh
  use: 'background',
  motion: 'none',
  seconds: 12,
};
// "mesh" is soft spots of color over a base. Each spot is a stop that also has a place and a reach.
export const TYPES = ['linear', 'radial', 'conic', 'mesh'];
export const SHAPES = ['circle', 'ellipse'];
export const SIZES = ['farthest-corner', 'farthest-side', 'closest-corner', 'closest-side'];
export const SPACES = ['oklch', 'oklab', 'srgb'];
export const HUES = ['shorter', 'longer'];
export const USES = ['background', 'text'];
export const MOTIONS = ['none', 'drift', 'turn'];
const CHOICES = {
  type: TYPES,
  shape: SHAPES,
  size: SIZES,
  space: SPACES,
  hue: HUES,
  use: USES,
  motion: MOTIONS,
};
const RANGES = { angle: [0, 360], x: [0, 100], y: [0, 100], seconds: [3, 120] };
const SPOTS = [
  [15, 20, 75],
  [85, 15, 70],
  [75, 85, 75],
  [15, 90, 65],
  [50, 50, 50],
  [50, 5, 50],
];

const isHex = (v) => /^#[0-9a-f]{6}$/.test(v);
const isNumber = (n, low, high) => typeof n === 'number' && n >= low && n <= high;
// Returns a clean copy, or null if the value is not a gradient. Used for anything read from storage or a link.
export function clean(g) {
  if (!g || !Array.isArray(g.stops) || g.stops.length < 2 || g.stops.length > MAX_STOPS) return null;
  const out = { ...DEFAULTS };
  for (const key of Object.keys(DEFAULTS)) if (g[key] !== undefined) out[key] = g[key];
  out.repeat = !!out.repeat;
  out.base = String(out.base).toLowerCase();
  const stops = g.stops.map((s, i) => {
    const stop = { color: String(s?.color).toLowerCase(), alpha: s?.alpha ?? 100, at: s?.at };
    if (out.type !== 'mesh' && s?.x === undefined) return stop;
    const [x, y, r] = SPOTS[i % SPOTS.length];
    return { ...stop, x: s?.x ?? x, y: s?.y ?? y, r: s?.r ?? r };
  });
  const valid =
    isHex(out.base) &&
    Object.entries(CHOICES).every(([k, options]) => options.includes(out[k])) &&
    Object.entries(RANGES).every(([k, range]) => isNumber(out[k], ...range)) &&
    stops.every(
      (s) =>
        isHex(s.color) &&
        isNumber(s.alpha, 0, 100) &&
        isNumber(s.at, 0, 100) &&
        (s.x === undefined || (isNumber(s.x, 0, 100) && isNumber(s.y, 0, 100) && isNumber(s.r, 5, 150))),
    );
  return valid ? { ...out, stops: out.type === 'mesh' ? stops : inOrder(stops) } : null;
}
export const inOrder = (stops) => [...stops].sort((a, b) => a.at - b.at);

// The color between two stops, blended the way browsers blend it. Returns [r, g, b, alpha], each 0 to 1.
function blend(g, from, to, t) {
  const [a1, a2] = [from.alpha / 100, to.alpha / 100];
  const alpha = a1 + (a2 - a1) * t;
  const mix = (p, q) => (alpha ? (p * a1 * (1 - t) + q * a2 * t) / alpha : p + (q - p) * t);
  const [p, q] = [hexToRgb(from.color), hexToRgb(to.color)];
  if (g.space === 'srgb') return [...p.map((c, i) => mix(c, q[i])), alpha];
  if (g.space === 'oklab') {
    const [m, n] = [rgbToOklab(p), rgbToOklab(q)];
    return [...oklabToRgb(m.map((c, i) => mix(c, n[i]))).map((c) => clamp(c)), alpha];
  }
  const [m, n] = [rgbToOklch(p), rgbToOklch(q)];
  const h1 = m[2] ?? n[2] ?? 0;
  const h2 = n[2] ?? h1;
  let turn = h2 - h1;
  if (g.hue === 'shorter') turn = ((((turn + 180) % 360) + 360) % 360) - 180;
  else if (turn > 0 && turn < 180) turn -= 360;
  else if (turn > -180 && turn <= 0) turn += 360;
  return [...oklchToRgb([mix(m[0], n[0]), mix(m[1], n[1]), h1 + turn * t]).map((c) => clamp(c)), alpha];
}
// The color at a position from 0 to 100.
export function colorAt(g, at) {
  const stops = inOrder(g.stops);
  const solid = (s) => [...hexToRgb(s.color), s.alpha / 100];
  if (at <= stops[0].at) return solid(stops[0]);
  for (let i = 1; i < stops.length; i++) {
    const [from, to] = [stops[i - 1], stops[i]];
    if (at <= to.at && to.at > from.at) return blend(g, from, to, (at - from.at) / (to.at - from.at));
  }
  return solid(stops.at(-1));
}

/* ---------- CSS ---------- */
const stopCss = ({ color, alpha, at }) => {
  const value =
    alpha === 100
      ? color
      : `rgb(${hexToRgb(color)
          .map((c) => Math.round(c * 255))
          .join(' ')} / ${round(alpha, 1)}%)`;
  return `${value} ${round(at, 2)}%`;
};
const rgba = (color, alpha) => stopCss({ color, alpha, at: 0 }).replace(/ 0%$/, '');
// How a spot fades, from its center to its edge. An eased fade has no visible tip or rim.
const FADE = [1, 0.844, 0.5, 0.156, 0];
const spotCss = (s) =>
  `radial-gradient(ellipse ${round(s.r)}% ${round(s.r)}% at ${round(s.x)}% ${round(s.y)}%, ${FADE.map(
    (f, i) => `${rgba(s.color, s.alpha * f)} ${i * 25}%`,
  ).join(', ')})`;

export function toCss(g, { space = g.space, stops = g.stops, angle } = {}) {
  if (g.type === 'mesh') return [...stops.map(spotCss), g.base].join(', ');
  const place = `at ${round(g.x)}% ${round(g.y)}%`;
  const turn = angle ?? `${round(g.angle)}deg`;
  const shape = {
    linear: turn,
    radial: `${g.shape} ${g.size} ${place}`,
    conic: `from ${turn} ${place}`,
  }[g.type];
  const method =
    space === 'srgb' ? '' : ` in ${space}${space === 'oklch' && g.hue === 'longer' ? ' longer hue' : ''}`;
  return `${g.repeat ? 'repeating-' : ''}${g.type}-gradient(${shape}${method}, ${inOrder(stops).map(stopCss).join(', ')})`;
}
// A mesh fades each color into itself, so it looks the same in every browser.
export const needsFallback = (g) => g.type !== 'mesh' && g.space !== 'srgb';
// Only linear and conic gradients have an angle to turn.
export const motionOf = (g) =>
  g.motion === 'turn' && !['linear', 'conic'].includes(g.type) ? 'drift' : g.motion;
// The same picture for browsers that can only blend in sRGB. Stops are added only where the real path
// bends away from a straight sRGB blend, so simple gradients stay short.
export function toFallbackCss(g) {
  if (!needsFallback(g)) return toCss(g);
  const stops = inOrder(g.stops);
  const flat = { ...g, space: 'srgb' };
  const over = ([r, gr, b, a]) => [r * a, gr * a, b * a, a];
  const out = [stops[0]];
  for (let i = 1; i < stops.length; i++) {
    const [from, to] = [stops[i - 1], stops[i]];
    const stopAt = (t) => {
      if (t === 0 || t === 1) return t ? to : from;
      const c = blend(g, from, to, t);
      return { color: rgbToHex(c), alpha: c[3] * 100, at: from.at + (to.at - from.at) * t };
    };
    const split = (t1, t2, depth) => {
      const [p, q] = [stopAt(t1), stopAt(t2)];
      const bends = [0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9].some((t) => {
        const real = over(blend(g, from, to, t1 + (t2 - t1) * t));
        return over(blend(flat, p, q, t)).some((c, n) => Math.abs(c - real[n]) > 0.016);
      });
      if (bends && depth) {
        split(t1, (t1 + t2) / 2, depth - 1);
        split((t1 + t2) / 2, t2, depth - 1);
      } else out.push(q);
    };
    if (to.at > from.at) split(0, 1, 6);
    else out.push(to);
  }
  return toCss(g, { space: 'srgb', stops: out });
}
export const slug = (text) =>
  text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
// A name that is safe as a class or custom property. Class names can't start with a digit.
export const cssName = (text) => slug(text).replace(/^(?=\d)/, 'g-') || 'gradient';

// Motion only runs where the visitor hasn't asked for less of it. Everyone else gets the still gradient.
function motionCss(g, id) {
  const kind = motionOf(g);
  const seconds = `${round(g.seconds, 1)}s`;
  if (kind === 'drift')
    return `
@keyframes ${id}-drift {
  from { background-position: 0% 0%; }
  to { background-position: 100% 100%; }
}
@media (prefers-reduced-motion: no-preference) {
  .${id} {
    background-size: 200% 200%;
    animation: ${id}-drift ${seconds} ease-in-out infinite alternate;
  }
}`;
  const start = round(g.angle);
  return `
@property --${id}-angle {
  syntax: "<angle>";
  inherits: false;
  initial-value: ${start}deg;
}
@keyframes ${id}-turn {
  to { --${id}-angle: ${round(start + 360)}deg; }
}
@media (prefers-reduced-motion: no-preference) {
  @supports (background: linear-gradient(${g.space === 'srgb' ? '' : 'in oklch, '}red, blue)) {
    .${id} {
      background-image: ${toCss(g, { angle: `var(--${id}-angle)` })};
      animation: ${id}-turn ${seconds} linear infinite;
    }
  }
}`;
}
export function exportCss(g, { name = '', format = 'class', fallback = true } = {}) {
  const id = cssName(name);
  const both = fallback && needsFallback(g);
  const main = toCss(g);
  if (format === 'value') return main;
  if (format === 'variable')
    // An unsupported value in a custom property is not ignored, so this needs @supports.
    return both
      ? `:root {\n  --${id}: ${toFallbackCss(g)};\n}\n@supports (background: linear-gradient(in oklch, red, blue)) {\n  :root {\n    --${id}: ${main};\n  }\n}`
      : `:root {\n  --${id}: ${main};\n}`;
  const text =
    g.use === 'text'
      ? '\n  -webkit-background-clip: text;\n  background-clip: text;\n  color: transparent;'
      : '';
  const rule = `.${id} {\n${both ? `  background: ${toFallbackCss(g)};\n` : ''}  background: ${main};${text}\n}`;
  return motionOf(g) === 'none' ? rule : rule + motionCss(g, id);
}

/* ---------- reading CSS ---------- */
function splitTop(text, mark = ',') {
  const out = [''];
  let depth = 0;
  for (const c of text) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === mark && !depth) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((s) => s.trim()).filter(Boolean);
}
const fail = (message) => {
  throw new Error(message);
};
const TURN = { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 };
function angleOf(text) {
  const m = /^([+-]?[\d.]+(?:e[+-]?\d+)?)(deg|grad|rad|turn)$/i.exec(text);
  return m ? round((((+m[1] * TURN[m[2].toLowerCase()]) % 360) + 360) % 360) : null;
}
const number = (text, full) => (text.endsWith('%') ? (parseFloat(text) / 100) * full : parseFloat(text));

// Reads hex, rgb() and hsl(). Anything else goes to `resolve`, which the page does with the browser's own parser.
export function readColor(text, resolve) {
  const t = text.trim().toLowerCase();
  let m;
  if (/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(t)) {
    const full = t.length < 6 ? '#' + [...t.slice(1)].map((c) => c + c).join('') : t;
    return {
      color: full.slice(0, 7),
      alpha: full.length > 7 ? round((parseInt(full.slice(7), 16) / 255) * 100, 1) : 100,
    };
  }
  if (t === 'transparent') return { color: '#000000', alpha: 0 };
  if ((m = /^(rgb|hsl)a?\(([^()]*)\)$/.exec(t))) {
    const parts = m[2].split(/[\s,/]+/).filter(Boolean);
    const alpha = parts[3] === undefined ? 100 : round(clamp(number(parts[3], 1)) * 100, 1);
    if (parts.length >= 3 && parts.length <= 4 && parts.every((p) => /^[+-]?[\d.]+(%|deg)?$/.test(p))) {
      if (m[1] === 'rgb')
        return { color: rgbToHex(parts.slice(0, 3).map((p) => number(p, 255) / 255)), alpha };
      const [h, s, l] = [
        parseFloat(parts[0]),
        clamp(parseFloat(parts[1]) / 100),
        clamp(parseFloat(parts[2]) / 100),
      ];
      const f = (n) => {
        const k = (((n + h / 30) % 12) + 12) % 12;
        return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      };
      return { color: rgbToHex([f(0), f(8), f(4)]), alpha };
    }
  }
  return resolve?.(t) ?? null;
}

const SIDES = { top: 0, right: 90, bottom: 180, left: 270 };
const percent = (text) => (/^[+-]?[\d.]+%$/.test(text) ? parseFloat(text) : text === '0' ? 0 : null);
function readPlace(words, g) {
  const X = { left: 0, center: 50, right: 100 };
  const Y = { top: 0, center: 50, bottom: 100 };
  let [a = 'center', b = 'center'] = words;
  if (words.length > 2)
    fail('Positions measured from an edge, such as “right 20px”, are not supported. Use two percentages.');
  if (a in Y && a !== 'center') [a, b] = [b, a];
  else if (b in X && b !== 'center') [a, b] = [b, a];
  g.x = X[a] ?? percent(a);
  g.y = Y[b] ?? percent(b);
  if (g.x === null || g.y === null) fail('The center must use percentages or words such as “top left”.');
  if (!isNumber(g.x, 0, 100) || !isNumber(g.y, 0, 100)) fail('The center must be between 0% and 100%.');
}
function readSetup(text, g) {
  let t = ` ${text.toLowerCase().replace(/\s+/g, ' ')} `;
  const method = / in ([a-z0-9-]+)(?: (shorter|longer|increasing|decreasing) hue)?(?= )/.exec(t);
  g.space = 'srgb';
  if (method) {
    if (!SPACES.includes(method[1]))
      fail(`Blending in ${method[1]} is not supported. Use oklch, oklab or srgb.`);
    if (/creasing/.test(method[2])) fail('Only the shorter and longer hue paths are supported.');
    g.space = method[1];
    g.hue = method[2] ?? 'shorter';
    t = t.replace(method[0], '');
  }
  const words = t.trim().split(' ').filter(Boolean);
  if (g.type === 'linear') {
    if (!words.length) return;
    if (words[0] === 'to') {
      const sides = words.slice(1);
      if (!sides.length || sides.length > 2 || !sides.every((s) => s in SIDES))
        fail('The direction could not be read.');
      const [p, q = p] = sides.map((s) => SIDES[s]);
      // Corners depend on the shape of the box, so the angle for a square box is used.
      g.angle = Math.abs(p - q) === 270 ? 315 : (p + q) / 2;
    } else if (words.length !== 1 || (g.angle = angleOf(words[0])) === null)
      fail('The angle could not be read.');
    return;
  }
  const at = words.indexOf('at');
  if (at >= 0) readPlace(words.splice(at).slice(1), g);
  if (g.type === 'conic') {
    if (!words.length) return;
    if (words.length !== 2 || words[0] !== 'from' || (g.angle = angleOf(words[1])) === null)
      fail('The starting angle could not be read.');
    return;
  }
  g.shape = 'ellipse';
  for (const word of words) {
    if (SHAPES.includes(word)) g.shape = word;
    else if (SIZES.includes(word)) g.size = word;
    else fail('Fixed sizes such as “200px” are not supported. Use a size such as farthest-corner.');
  }
}
// A mesh is a list of soft round layers over a plain color, as toCss writes it.
function readMesh(part, resolve) {
  const layers = splitTop(part.replace(/^[^(]*?:/, ''));
  const base = readColor(layers.pop() ?? '', resolve);
  if (!base || base.alpha < 100 || layers.length < 2 || layers.length > MAX_STOPS) return null;
  const stops = [];
  for (const layer of layers) {
    const m = /^radial-gradient\(\s*ellipse ([\d.]+)% \1% at ([\d.]+)% ([\d.]+)%\s*,(.*)\)$/is.exec(layer);
    const colors = m && splitTop(m[4]);
    if (colors?.length !== FADE.length) return null;
    const color = readColor(colors[0].replace(/\s+0%$/, ''), resolve);
    if (!color) return null;
    stops.push({ ...color, at: 0, x: +m[2], y: +m[3], r: +m[1] });
  }
  stops.forEach((s, i) => (s.at = round((i / (stops.length - 1)) * 100)));
  return { ...DEFAULTS, type: 'mesh', base: base.color, stops };
}
// Reads the last declaration that holds a gradient, which is the one a browser would use. Throws a plain-language Error.
export function readCss(css, resolve) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const pattern = /(repeating-)?(linear|radial|conic)-gradient\(/i;
  const part = text
    .split(/[;{}]/)
    // Skips @supports tests, and the moving copy of a gradient, whose angle is a variable.
    .filter((p) => pattern.test(p) && !/@supports|var\(/i.test(p))
    .at(-1);
  if (!part)
    fail('No gradient found. Paste CSS that includes linear-gradient, radial-gradient or conic-gradient.');
  const mesh = readMesh(part, resolve);
  if (mesh) return { gradient: mesh, layered: false };
  const m = pattern.exec(part);
  const start = m.index + m[0].length;
  let depth = 1;
  let end = start;
  while (end < part.length && depth) {
    if (part[end] === '(') depth++;
    if (part[end] === ')') depth--;
    end++;
  }
  if (depth) fail('The gradient is missing a closing bracket.');
  const layered = pattern.test(part.slice(end));
  const args = splitTop(part.slice(start, end - 1));
  const g = {
    ...DEFAULTS,
    angle: m[2].toLowerCase() === 'linear' ? 180 : 0,
    type: m[2].toLowerCase(),
    repeat: !!m[1],
  };
  const setup =
    /^(to|at|from|in|circle|ellipse|closest|farthest)\b|^[+-]?[\d.]+(e[+-]?\d+)?[a-z]*(\s|$)/i.test(
      args[0] ?? '',
    );
  readSetup(setup ? args.shift() : '', g);
  if (!setup && g.type === 'radial') g.shape = 'ellipse';

  const stops = [];
  for (const arg of args) {
    const words = splitTop(arg, ' ');
    const places = [];
    while (words.length > 1 && /^[+-]?[\d.]/.test(words.at(-1))) places.unshift(words.pop());
    if (/^[+-]?[\d.]+%$/.test(words[0])) fail('Midpoint hints between colors are not supported.');
    const color =
      readColor(words.join(' '), resolve) ?? fail(`“${words.join(' ')}” is not a color this tool can read.`);
    const at = places.map((p) => {
      const turned = g.type === 'conic' ? angleOf(p) : null;
      const value =
        percent(p) ??
        (turned === null ? null : (parseFloat(p) * TURN[/[a-z]+$/i.exec(p)[0].toLowerCase()]) / 3.6);
      if (value === null) fail(`“${p}” is not supported. Use percentages for color positions.`);
      if (!isNumber(value, 0, 100)) fail('Color positions must be between 0% and 100%.');
      return round(value);
    });
    if (at.length > 2) fail('A color has more than two positions.');
    for (const value of at.length ? at : [null]) stops.push({ ...color, at: value });
  }
  if (stops.length < 2) fail('A gradient needs at least two colors.');
  if (stops.length > MAX_STOPS)
    fail(`This gradient has ${stops.length} colors. The most this tool can edit is ${MAX_STOPS}.`);
  // Fill in missing positions as CSS does.
  stops[0].at ??= 0;
  stops.at(-1).at ??= 100;
  let highest = 0;
  for (const s of stops) if (s.at !== null) s.at = highest = Math.max(highest, s.at);
  for (let i = 1; i < stops.length; i++) {
    if (stops[i].at !== null) continue;
    let j = i;
    while (stops[j].at === null) j++;
    const from = stops[i - 1].at;
    for (let k = i; k < j; k++)
      stops[k].at = round(from + ((stops[j].at - from) * (k - i + 1)) / (j - i + 1));
  }
  return { gradient: { ...g, stops }, layered };
}

/* ---------- share links ---------- */
export const toHash = (g, name = '') =>
  new URLSearchParams({
    ...(name && { name }),
    ...Object.fromEntries(
      Object.keys(DEFAULTS)
        .filter((k) => g[k] !== DEFAULTS[k])
        .map((k) => [k, k === 'repeat' ? 1 : String(g[k]).replace('#', '')]),
    ),
    c: (g.type === 'mesh' ? g.stops : inOrder(g.stops))
      .map((s) => {
        const parts = [s.color.slice(1), round(s.at)];
        if (g.type === 'mesh') parts.push(round(s.alpha, 1), round(s.x), round(s.y), round(s.r));
        else if (s.alpha !== 100) parts.push(round(s.alpha, 1));
        return parts.join('-');
      })
      .join('_'),
  }).toString();
export function fromHash(hash) {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  if (!p.has('c')) return null;
  const g = {
    stops: p
      .get('c')
      .split('_')
      .map((s) => {
        const [color, at, alpha = 100, x, y, r] = s.split('-');
        return { color: `#${color}`, at: parseFloat(at), alpha: +alpha, ...(r && { x: +x, y: +y, r: +r }) };
      }),
  };
  for (const k of Object.keys(DEFAULTS)) {
    const v = p.get(k);
    if (v === null) continue;
    g[k] = k in RANGES ? parseFloat(v) : k === 'repeat' ? /^(1|true)$/.test(v) : k === 'base' ? `#${v}` : v;
  }
  const gradient = clean(g);
  return gradient && { gradient, name: (p.get('name') ?? '').slice(0, 60) };
}

/* ---------- pixels ---------- */
// Everything below works on a box of w by h, with px and py measured from its top left corner.

// Where the 0% to 100% line of a linear gradient runs: its center, direction and length.
export function lineOf(g, w, h) {
  const a = (g.angle * Math.PI) / 180;
  const [dx, dy] = [Math.sin(a), -Math.cos(a)];
  return { dx, dy, length: Math.abs(w * dx) + Math.abs(h * dy) };
}
// How far 100% reaches from the center of a radial gradient, across and down.
export function reachOf(g, w, h) {
  const [cx, cy] = [(g.x / 100) * w, (g.y / 100) * h];
  const pick = g.size.startsWith('closest') ? Math.min : Math.max;
  const [sx, sy] = [pick(cx, w - cx), pick(cy, h - cy)];
  const corner = g.size.endsWith('corner');
  if (g.shape === 'ellipse') return [sx, sy].map((n) => Math.max(n * (corner ? Math.SQRT2 : 1), 1e-3));
  const r = corner ? Math.hypot(sx, sy) : pick(sx, sy);
  return [Math.max(r, 1e-3), Math.max(r, 1e-3)];
}
// Returns a function that gives the position, 0 to 1, of a pixel along the gradient.
function positions(g, w, h) {
  const [cx, cy] = [(g.x / 100) * w, (g.y / 100) * h];
  let at;
  if (g.type === 'linear') {
    const { dx, dy, length } = lineOf(g, w, h);
    at = (px, py) => ((px - w / 2) * dx + (py - h / 2) * dy) / length + 0.5;
  } else if (g.type === 'radial') {
    const [rx, ry] = reachOf(g, w, h);
    at = (px, py) => Math.hypot((px - cx) / rx, (py - cy) / ry);
  } else {
    at = (px, py) => (((Math.atan2(px - cx, cy - py) / (2 * Math.PI) - g.angle / 360) % 1) + 1) % 1;
  }
  if (!g.repeat) return at;
  const stops = inOrder(g.stops);
  const first = stops[0].at / 100;
  const span = stops.at(-1).at / 100 - first;
  if (span < 1e-4) return () => 1;
  return (px, py) => first + ((((at(px, py) - first) % span) + span) % span);
}
function fadeAt(d) {
  if (d >= 1) return 0;
  const i = Math.floor(d * 4);
  return FADE[i] + (FADE[i + 1] - FADE[i]) * (d * 4 - i);
}
// The color of a mesh at u, v, each 0 to 1. It doesn't depend on the shape of the box.
function meshColors(g) {
  const base = hexToRgb(g.base);
  const spots = g.stops.map((s) => ({
    c: hexToRgb(s.color),
    a: s.alpha / 100,
    x: s.x / 100,
    y: s.y / 100,
    r: s.r / 100,
  }));
  spots.reverse(); // the first spot is on top, so it is painted last
  return (u, v) => {
    let [r, gr, b] = base;
    for (const s of spots) {
      const a = s.a * fadeAt(Math.hypot((u - s.x) / s.r, (v - s.y) / s.r));
      if (!a) continue;
      r += (s.c[0] - r) * a;
      gr += (s.c[1] - gr) * a;
      b += (s.c[2] - b) * a;
    }
    return [r, gr, b, 1];
  };
}
// Calls paint(index, [r, g, b, alpha]) for every pixel.
function eachPixel(g, w, h, paint) {
  if (g.type === 'mesh') {
    const color = meshColors(g);
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) paint(i, color((x + 0.5) / w, (y + 0.5) / h));
    return;
  }
  const SIZE = 4096;
  const table = Array.from({ length: SIZE + 1 }, (_, i) => colorAt(g, (i / SIZE) * 100));
  const at = positions(g, w, h);
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) paint(i, table[Math.round(clamp(at(x + 0.5, y + 0.5)) * SIZE)]);
}
// The gradient as image data, for a canvas.
export function toPixels(g, w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  eachPixel(g, w, h, (i, [r, gr, b, a]) => {
    data[i * 4] = r * 255;
    data[i * 4 + 1] = gr * 255;
    data[i * 4 + 2] = b * 255;
    data[i * 4 + 3] = a * 255;
  });
  return data;
}
// Which pixels are too close to `text` to read: 1 for each one under `need`.
export function unreadable(g, text, behind, w, h, need = 4.5) {
  const out = new Uint8Array(w * h);
  const ink = luminance(hexToRgb(text));
  const page = hexToRgb(behind);
  const seen = new Map();
  eachPixel(g, w, h, (i, c) => {
    const rgb = [0, 1, 2].map((n) => Math.round((c[n] * c[3] + page[n] * (1 - c[3])) * 255));
    const key = (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
    let bad = seen.get(key);
    if (bad === undefined) {
      const l = luminance(rgb.map((n) => n / 255));
      bad = (Math.max(l, ink) + 0.05) / (Math.min(l, ink) + 0.05) < need ? 1 : 0;
      seen.set(key, bad);
    }
    out[i] = bad;
  });
  return out;
}

/* ---------- text contrast ---------- */
// Checks text against the whole gradient. See-through colors are checked over `behind`.
// For gradient text, pass the page color as both: the contrast of two colors is the same either way round.
export function readability(g, text, behind = '#ffffff', steps = 400) {
  const ink = hexToRgb(text);
  const page = hexToRgb(behind);
  const score = ([r, gr, b, a]) =>
    contrast(
      ink,
      [r, gr, b].map((c, i) => Math.round((c * a + page[i] * (1 - a)) * 255) / 255),
    );
  let line;
  let extra;
  if (g.type === 'mesh') {
    const color = meshColors(g);
    const side = Math.min(64, steps);
    line = Array.from({ length: (side + 1) ** 2 }, (_, i) =>
      color((i % (side + 1)) / side, Math.floor(i / (side + 1)) / side),
    );
    extra = g.stops.map((s) => color(s.x / 100, s.y / 100));
  } else {
    line = Array.from({ length: steps + 1 }, (_, i) => colorAt(g, (i / steps) * 100));
    extra = g.stops.map((s) => [...hexToRgb(s.color), s.alpha / 100]);
  }
  line = line.map(score);
  const share = (need) => line.filter((c) => c >= need).length / line.length;
  return { lowest: Math.min(...line, ...extra.map(score)), line, body: share(4.5), large: share(3) };
}
export const bestText = (g, behind) =>
  readability(g, '#ffffff', behind, 100).lowest >= readability(g, '#000000', behind, 100).lowest
    ? '#ffffff'
    : '#000000';

// Moves every color lighter or darker, by the same share, until the text reads at 4.5 to 1. Null if it can't.
export function fixFor(g, text, behind, steps) {
  const darker = luminance(hexToRgb(text)) > 0.18;
  const move = (color, k) => {
    const [L, C, h] = rgbToOklch(hexToRgb(color));
    return oklch(darker ? L * (1 - k) : L + (1 - L) * k, C * (1 - k * 0.6), h);
  };
  for (let k = 0; k < 1.001; k += 0.02) {
    const next = k
      ? { ...g, base: move(g.base, k), stops: g.stops.map((s) => ({ ...s, color: move(s.color, k) })) }
      : g;
    if (readability(next, text, behind, steps).lowest >= 4.5) return next;
  }
  return null;
}
