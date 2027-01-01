// Gallery gradients. Run "npm run build" after editing.
// Each stop is 'hex at' or 'hex at opacity'. Each group says which text color must read on every part of it:
// "npm run validate" fails if a gradient in the group does not reach 4.5 to 1.

export const GROUPS = [
  {
    id: 'white-text',
    name: 'For white text',
    text: '#ffffff',
    summary: 'Dark enough for white text of any size, anywhere on the gradient.',
  },
  {
    id: 'black-text',
    name: 'For black text',
    text: '#000000',
    summary: 'Light enough for black text of any size, anywhere on the gradient.',
  },
  {
    id: 'decoration',
    name: 'For decoration',
    text: null,
    summary: 'Wide color ranges, hard edges and repeats. Put text beside these, not on them.',
  },
];

// [group, name, summary, settings, stops]
export const GALLERY = [
  [
    'white-text',
    'Deep harbor',
    'Blue-green water that darkens toward the bottom.',
    { angle: 180 },
    ['0b7285 0', '0a4d68 50', '071e3d 100'],
  ],
  [
    'white-text',
    'Mulberry',
    'Berry red into violet, with no gray in the middle.',
    { angle: 120 },
    ['a61e4d 0', '5f3dc4 100'],
  ],
  [
    'white-text',
    'Pine shade',
    'A quiet two-color green for headers and footers.',
    { angle: 160 },
    ['2b6b3f 0', '0d2b2a 100'],
  ],
  [
    'white-text',
    'Banked fire',
    'A glow in one corner that fades to dark brown.',
    { type: 'radial', x: 15, y: 100 },
    ['b83a0a 0', '7a1f12 40', '24100c 100'],
  ],
  [
    'white-text',
    'Night train',
    'Indigo and plum, darkest where the two meet.',
    { angle: 100 },
    ['364fc7 0', '1b1b4b 55', '862e9c 100'],
  ],
  [
    'white-text',
    'Slate roof',
    'A nearly neutral blue-gray that stays out of the way.',
    { angle: 145 },
    ['56677a 0', '2c3742 100'],
  ],
  [
    'white-text',
    'Spotlight',
    'A lit circle above the center, for a hero or a slide.',
    { type: 'radial', shape: 'ellipse', x: 50, y: 20 },
    ['1864ab 0', '0f2f57 60', '081a33 100'],
  ],
  [
    'white-text',
    'Oxblood fold',
    'A slow turn through dark reds, like folded cloth.',
    { type: 'conic', angle: 210, x: 50, y: 50 },
    ['7d1128 0', '4a0d1d 30', '9b2335 60', '7d1128 100'],
  ],

  ['black-text', 'Lemon ice', 'Pale yellow into mint.', { angle: 120 }, ['fff3a3 0', 'b2f2d0 100']],
  ['black-text', 'Apricot', 'Warm and even, from peach to gold.', { angle: 90 }, ['ffc9a3 0', 'ffd866 100']],
  [
    'black-text',
    'Early sky',
    'Light blue that warms at the horizon.',
    { angle: 180 },
    ['a5d8ff 0', 'd9e8ff 55', 'ffdcc2 100'],
  ],
  [
    'black-text',
    'Lilac paper',
    'A faint wash for cards and page backgrounds.',
    { angle: 150 },
    ['f3e8ff 0', 'e0e7ff 50', 'ffe9f3 100'],
  ],
  [
    'black-text',
    'Pistachio',
    'Soft greens with a light center.',
    { type: 'radial', shape: 'ellipse' },
    ['f4fce3 0', 'c0eb75 100'],
  ],
  [
    'black-text',
    'Coral reef',
    'Bright coral into pink, still light enough for black text.',
    { angle: 45 },
    ['ff8a70 0', 'ffa8d5 100'],
  ],
  [
    'black-text',
    'Sea glass',
    'Aqua and sky blue with a pale band between them.',
    { angle: 110 },
    ['7be3d0 0', 'e3fafc 50', '91c8ff 100'],
  ],
  [
    'black-text',
    'Sherbet stripes',
    'Repeating diagonal stripes with hard edges.',
    { angle: 45, repeat: true, space: 'srgb' },
    ['ffe3ec 0', 'ffe3ec 5', 'ffd0b5 5', 'ffd0b5 10'],
  ],

  [
    'decoration',
    'Full spectrum',
    'Every hue at an even brightness, the long way round the color wheel.',
    { angle: 90, hue: 'longer' },
    ['ff6b6b 0', 'ff6b6b 100'],
  ],
  [
    'decoration',
    'Last light',
    'A sunset in five steps, from violet to yellow.',
    { angle: 180 },
    ['3b2a78 0', '9c3d8f 30', 'f0566b 58', 'ff9a52 80', 'ffe08a 100'],
  ],
  [
    'decoration',
    'Color wheel',
    'The classic hue circle.',
    { type: 'conic', angle: 0, hue: 'longer' },
    ['f03e3e 0', 'f03e3e 100'],
  ],
  [
    'decoration',
    'Ripple',
    'Rings that repeat from the center.',
    { type: 'radial', size: 'farthest-side', repeat: true },
    ['0c8599 0', '99e9f2 9', '0c8599 18'],
  ],
  [
    'decoration',
    'Sunburst',
    'Rays with hard edges around a low center.',
    { type: 'conic', x: 50, y: 100, repeat: true, space: 'srgb' },
    ['ffd43b 0', 'ffd43b 2.5', 'ff922b 2.5', 'ff922b 5'],
  ],
  [
    'decoration',
    'Brushed metal',
    'Alternating grays around a point, like a dial.',
    { type: 'conic', angle: 30 },
    ['e9ecef 0', '868e96 14', 'f8f9fa 28', '868e96 46', 'e9ecef 60', '6c757d 78', 'e9ecef 100'],
  ],
  [
    'decoration',
    'Signal flare',
    'Hot pink, orange and a pale tip.',
    { type: 'radial', x: 80, y: 15 },
    ['fff3bf 0', 'ff922b 22', 'e6276f 55', '4c1d95 100'],
  ],
  [
    'decoration',
    'Photo fade',
    'Clear at the top and dark at the bottom, to lay over a photo.',
    { angle: 180, space: 'oklab' },
    ['0b0b0b 30 0', '0b0b0b 100 85'],
  ],
].map(([group, name, summary, settings, stops]) => ({
  group,
  name,
  summary,
  gradient: {
    ...settings,
    stops: stops.map((s) => {
      const [hex, at, alpha = 100] = s.split(' ');
      return { color: `#${hex}`, at: +at, alpha: +alpha };
    }),
  },
}));
