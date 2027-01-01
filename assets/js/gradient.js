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
};
export const TYPES = ['linear', 'radial', 'conic'];
export const SHAPES = ['circle', 'ellipse'];
export const SIZES = ['farthest-corner', 'farthest-side', 'closest-corner', 'closest-side'];
export const SPACES = ['oklch', 'oklab', 'srgb'];
export const HUES = ['shorter', 'longer'];

const isNumber = (n, low, high) => typeof n === 'number' && n >= low && n <= high;
// Returns a clean copy, or null if the value is not a gradient. Used for anything read from storage or a link.
export function clean(g) {
  if (!g || !Array.isArray(g.stops) || g.stops.length < 2 || g.stops.length > MAX_STOPS) return null;
  const stops = g.stops.map((s) => ({
    color: String(s?.color).toLowerCase(),
    alpha: s?.alpha ?? 100,
    at: s?.at,
  }));
  if (
    !stops.every((s) => /^#[0-9a-f]{6}$/.test(s.color) && isNumber(s.alpha, 0, 100) && isNumber(s.at, 0, 100))
  )
    return null;
  const out = { ...DEFAULTS };
  for (const key of Object.keys(DEFAULTS)) if (g[key] !== undefined) out[key] = g[key];
  const valid =
    TYPES.includes(out.type) &&
    SHAPES.includes(out.shape) &&
    SIZES.includes(out.size) &&
    SPACES.includes(out.space) &&
    HUES.includes(out.hue) &&
    isNumber(out.angle, 0, 360) &&
    isNumber(out.x, 0, 100) &&
    isNumber(out.y, 0, 100);
  return valid ? { ...out, repeat: !!out.repeat, stops: inOrder(stops) } : null;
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
export function toCss(g, { space = g.space, stops = g.stops } = {}) {
  const place = `at ${round(g.x)}% ${round(g.y)}%`;
  const shape = {
    linear: `${round(g.angle)}deg`,
    radial: `${g.shape} ${g.size} ${place}`,
    conic: `from ${round(g.angle)}deg ${place}`,
  }[g.type];
  const method =
    space === 'srgb' ? '' : ` in ${space}${space === 'oklch' && g.hue === 'longer' ? ' longer hue' : ''}`;
  return `${g.repeat ? 'repeating-' : ''}${g.type}-gradient(${shape}${method}, ${inOrder(stops).map(stopCss).join(', ')})`;
}
// The same picture for browsers that can only blend in sRGB. Stops are added only where the real path
// bends away from a straight sRGB blend, so simple gradients stay short.
export function toFallbackCss(g) {
  if (g.space === 'srgb') return toCss(g);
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

export function exportCss(g, { name = '', format = 'class', fallback = true } = {}) {
  const id = cssName(name);
  const both = fallback && g.space !== 'srgb';
  const main = toCss(g);
  if (format === 'value') return main;
  if (format === 'variable')
    // An unsupported value in a custom property is not ignored, so this needs @supports.
    return both
      ? `:root {\n  --${id}: ${toFallbackCss(g)};\n}\n@supports (background: linear-gradient(in oklch, red, blue)) {\n  :root {\n    --${id}: ${main};\n  }\n}`
      : `:root {\n  --${id}: ${main};\n}`;
  return `.${id} {\n${both ? `  background: ${toFallbackCss(g)};\n` : ''}  background: ${main};\n}`;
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
// Reads the last declaration that holds a gradient, which is the one a browser would use. Throws a plain-language Error.
export function readCss(css, resolve) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const pattern = /(repeating-)?(linear|radial|conic)-gradient\(/i;
  const part = text
    .split(/[;{}]/)
    .filter((p) => pattern.test(p) && !/@supports/i.test(p))
    .at(-1);
  if (!part)
    fail('No gradient found. Paste CSS that includes linear-gradient, radial-gradient or conic-gradient.');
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
      Object.entries(DEFAULTS)
        .filter(([k, v]) => g[k] !== v)
        .map(([k]) => [k, +g[k] || g[k]]),
    ),
    c: inOrder(g.stops)
      .map((s) => `${s.color.slice(1)}-${round(s.at)}${s.alpha === 100 ? '' : `-${round(s.alpha, 1)}`}`)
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
        const [color, at, alpha = 100] = s.split('-');
        return { color: `#${color}`, at: parseFloat(at), alpha: +alpha };
      }),
  };
  for (const k of Object.keys(DEFAULTS)) {
    if (!p.has(k)) continue;
    g[k] = ['angle', 'x', 'y'].includes(k)
      ? parseFloat(p.get(k))
      : k === 'repeat'
        ? p.get(k) === 'true' || p.get(k) === '1'
        : p.get(k);
  }
  const gradient = clean(g);
  return gradient && { gradient, name: (p.get('name') ?? '').slice(0, 60) };
}

/* ---------- text contrast ---------- */
// Checks text against the whole gradient. See-through colors are checked over `behind`.
export function readability(g, text, behind = '#ffffff', steps = 400) {
  const ink = hexToRgb(text);
  const page = hexToRgb(behind);
  const points = [
    ...Array.from({ length: steps + 1 }, (_, i) => colorAt(g, (i / steps) * 100)),
    ...g.stops.map((s) => [...hexToRgb(s.color), s.alpha / 100]),
  ].map(([r, gr, b, a]) =>
    contrast(
      ink,
      [r, gr, b].map((c, i) => Math.round((c * a + page[i] * (1 - a)) * 255) / 255),
    ),
  );
  const line = points.slice(0, steps + 1);
  const share = (need) => line.filter((c) => c >= need).length / line.length;
  return { lowest: Math.min(...points), line, body: share(4.5), large: share(3) };
}
export const bestText = (g, behind) =>
  readability(g, '#ffffff', behind, 100).lowest >= readability(g, '#000000', behind, 100).lowest
    ? '#ffffff'
    : '#000000';

// Moves every color lighter or darker, by the same share, until the text reads at 4.5 to 1. Null if it can't.
export function fixFor(g, text, behind) {
  const darker = luminance(hexToRgb(text)) > 0.18;
  for (let k = 0.02; k < 1.001; k += 0.02) {
    const next = {
      ...g,
      stops: g.stops.map((s) => {
        const [L, C, h] = rgbToOklch(hexToRgb(s.color));
        return { ...s, color: oklch(darker ? L * (1 - k) : L + (1 - L) * k, C * (1 - k * 0.6), h) };
      }),
    };
    if (readability(next, text, behind).lowest >= 4.5) return next;
  }
  return null;
}
