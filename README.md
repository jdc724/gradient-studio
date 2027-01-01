# Gradient Studio

[![Checks](https://github.com/jdc724/gradient-studio/actions/workflows/checks.yml/badge.svg)](https://github.com/jdc724/gradient-studio/actions/workflows/checks.yml)
[![Code: MIT](https://img.shields.io/badge/code-MIT-1a1a1a)](LICENSE)
[![Gallery: CC BY 4.0](https://img.shields.io/badge/gallery-CC%20BY%204.0-1a1a1a)](LICENSE-CONTENT)

Design linear, radial, conic and mesh gradients, and copy CSS that keeps text on them readable.

**[Open Gradient Studio](https://jdc724.github.io/gradient-studio/)** · [Browse the gallery](https://jdc724.github.io/gradient-studio/gallery/) · [Guide](https://jdc724.github.io/gradient-studio/guide/)

[![The studio. A soft turquoise, coral, yellow and pink gradient fills the screen behind its name, Pool party, in huge letters. Its colors are handles that can be dragged, with settings on the right.](assets/img/screenshot-studio.png)](https://jdc724.github.io/gradient-studio/)

## What it does

- **Puts you inside the gradient.** It fills the screen, and you drag its colors right on it.
- **Mixes meshes.** Melt soft spots of color together, or make linear, radial and conic gradients with up to 12 colors.
- **Checks text contrast.** See the lowest contrast anywhere and stripes where text fails, then adjust the colors until it passes.
- **Works inside text, too.** Fill words with a gradient and check them against the page color.
- **Moves, politely.** Add a slow drift or turn that stays still for anyone who asks for less motion.
- **Writes clean CSS.** Copy a class, a custom property or the value, with a close match for older browsers. Or download a PNG up to 4K.
- **Opens CSS you already have.** Paste a gradient to edit it.
- **Keeps your work private.** There are no accounts or analytics, and gradients stay in the browser.

| Text contrast | Gallery |
| --- | --- |
| ![A sunset gradient with black text. Stripes cover the dark half, where the text is too faint, and a button offers to adjust the colors.](assets/img/screenshot-contrast.png) | ![The gallery, with large gradients edge to edge, each with its name in heavy type](assets/img/screenshot-gallery.png) |

## Use it

**As it is:** open the [live site](https://jdc724.github.io/gradient-studio/). There is nothing to install.

**On your own site:** fork this repository, then

1. put your site address in [`site.json`](site.json), and replace or remove the `connect` message there;
2. run `npm install` and `npm run build`, then commit;
3. turn on GitHub Pages for the `main` branch, or copy the files to any web server.

## The CSS it writes

```css
.mulberry {
  background: linear-gradient(120deg, #a61e4d 0%, #902792 50%, #7c31af 75%, #5f3dc4 100%);
  background: linear-gradient(120deg in oklch, #a61e4d 0%, #5f3dc4 100%);
}
```

Older browsers use the first line, which has extra colors where they are needed to match the second. Browsers from Chrome 111, Safari 16.2 and Firefox 127 on use the second.

## Development

The site is plain HTML, CSS and JavaScript with no framework. A small Node script generates the gallery and guide pages.

```sh
npm install
npm start          # http://127.0.0.1:8080/
npm run build      # refresh generated pages after editing content, styles or scripts
npm run validate   # gallery contrast, CSS writing and reading, internal links
npm test           # features, color accuracy and accessibility, in a real browser
```

```text
index.html             The app
assets/js/gradient.js  Color math, CSS writing and reading, contrast checks, pixels
assets/js/data.js      Gallery gradients
assets/js/app.js       The studio and saved gradients
scripts/guide.mjs      Guide
gallery/, guide/       Generated pages
scripts/               Build, checks and tests
site.json              Site address and last-updated date
```

`npm run validate` writes 2,000 made-up gradients as CSS and reads them back. It also fails if a gallery gradient doesn't reach 4.5 to 1 with its text color. `npm test` compares the contrast math and the PNG export with what Chromium paints.

## Accessibility

The target is WCAG 2.1 AA. Everything that can be done by dragging can also be done with form controls and a keyboard. Motion can be paused, and never starts for people who ask for less of it. Every change is tested with [axe-core](https://github.com/dequelabs/axe-core) at desktop and phone widths, in light and dark themes. Automated tests can't find every barrier, so please [report any you meet](https://github.com/jdc724/gradient-studio/issues/new/choose).

The sample text on the preview can be hard to read on purpose, because it shows how a gradient performs. The same result is always given in words beside it.

## Privacy

Gradients are saved in the browser's local storage. They aren't sent anywhere, don't follow you to another device, and are lost if browser data is cleared. Shared links hold the gradient after the `#`, which browsers don't send to the server. Fonts load from the same site.

## Contributing

Corrections and new gradients are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License and credits

Code is under the [MIT License](LICENSE). Gallery and guide content, meaning `assets/js/data.js`, `scripts/guide.mjs` and the pages generated from them, is under [CC BY 4.0](LICENSE-CONTENT). To credit it: "Gradient Studio by jdc724, CC BY 4.0", with a link to this repository. CSS you make in the studio is yours.

The OKLab color space is by [Björn Ottosson](https://bottosson.github.io/posts/oklab/). The typefaces are [Anybody](https://github.com/Etcetera-Type-Co/Anybody) and [Public Sans](https://public-sans.digital.gov/) (SIL Open Font License). The photo of John Corbin isn't covered by either license.
