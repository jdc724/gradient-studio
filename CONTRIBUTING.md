# Contributing

You don't need to write code to help: [open an issue](https://github.com/jdc724/gradient-studio/issues/new/choose) to report a problem or suggest a gradient.

## Add a gradient to the gallery

Gallery gradients are in [`assets/js/data.js`](assets/js/data.js). Each one is a list:

```js
['white-text', 'Mulberry', 'Berry red into violet, with no gray in the middle.',  // group, name, summary
  { angle: 120 },                                                                 // anything that isn't the default
  ['a61e4d 0', '5f3dc4 100']],                                                    // color, position, optional opacity
```

For a mesh, set `type: 'mesh'` and a `base` color. Each color is then `'hex x y reach'`, in percent, with an optional opacity.

- Gradients for white or black text must reach 4.5 to 1 everywhere. `npm run validate` checks this.
- **Keep names the same once published.** Page addresses and links depend on them.
- Describe what the gradient looks like, in plain language.

## Build and test

You need [Node.js](https://nodejs.org/) 20 or later.

```sh
npm install
npx playwright install chromium   # once, for the browser tests
npm run build                     # refresh generated pages after editing content
npm run validate                  # gallery, CSS and internal links
npm test                          # features, color accuracy and accessibility
npm start                         # http://127.0.0.1:8080/
```

Don't edit files in `gallery/` or `guide/`, `sitemap.xml`, `404.html`, or the marked blocks in `index.html`. The build overwrites them. Change `scripts/build.mjs` or `scripts/guide.mjs` instead, and update the date in `site.json` when content changes.

## Accessibility

Changes must meet WCAG 2.1 AA. The tests catch common failures, but please also try your change with only a keyboard, at 200% zoom, and with a screen reader if you can.

## Licensing

By contributing, you agree that code is shared under the [MIT License](LICENSE) and gallery and guide content under [CC BY 4.0](LICENSE-CONTENT).
