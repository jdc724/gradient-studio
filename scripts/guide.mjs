// The guide page. Run "npm run build" after editing.
import { GALLERY } from './../assets/js/data.js';
import { clean, exportCss } from '../assets/js/gradient.js';

const blend = (space) =>
  exportCss(
    clean({
      angle: 90,
      space,
      stops: [
        { color: '#1c5fd4', at: 0 },
        { color: '#f5c518', at: 100 },
      ],
    }),
    { name: space },
  );
const shape = (id, name) => exportCss(clean(GALLERY.find((x) => x.name === name).gradient), { name: id });
export const guideCss = [
  ...['srgb', 'oklab', 'oklch'].map(blend),
  shape('is-linear', 'Last light'),
  shape('is-radial', 'Signal flare'),
  shape('is-conic', 'Color wheel'),
  shape('is-mesh', 'Fruit salad'),
].join('\n');

const prose = (html) => `<div class="body"><div class="prose">\n${html}\n</div></div>`;
export const guide = `<div class="shapes">
<figure class="is-linear"><figcaption><b>Linear</b> Runs along an angle</figcaption></figure>
<figure class="is-radial"><figcaption><b>Radial</b> Spreads from a center</figcaption></figure>
<figure class="is-conic"><figcaption><b>Conic</b> Turns around a center</figcaption></figure>
<figure class="is-mesh"><figcaption><b>Mesh</b> Melts spots of color together</figcaption></figure>
</div>
${prose(`<h2 id="start">Make a gradient</h2>
<ol>
<li>Pick a gallery gradient from the strip under the preview, or choose a type and start from there.</li>
<li>Drag the colors on the preview. Select one to open its color picker, or type a value such as <code>#0b7285</code>, <code>teal</code> or <code>rgb(11 114 133)</code> in the panel.</li>
<li>Open the Text tab to check the contrast if words will sit on the gradient.</li>
<li>Choose Copy CSS and paste it into your stylesheet.</li>
</ol>
<h2 id="mesh">Mix a mesh</h2>
<p>A mesh is a set of soft spots over one plain color. Each spot has a place and a reach, and the first in the list is on top. Double-click the preview to add a spot. The CSS is a list of ordinary radial gradients, so it works in every browser and stretches to fit any box.</p>
<h2 id="blend">Choose how colors blend</h2>
<p>The same two colors can look quite different in the middle. These bars all run from the same blue to the same yellow.</p>`)}
<div class="compare">
<figure class="srgb"><figcaption>sRGB goes through gray</figcaption></figure>
<figure class="oklab"><figcaption>OKLab keeps the brightness even</figcaption></figure>
<figure class="oklch"><figcaption>OKLCH goes around the color wheel</figcaption></figure>
</div>
${prose(`<p>OKLCH can also take the long way round the wheel. Two reds blended the long way make a full rainbow.</p>
<h2 id="contrast">Keep text readable</h2>
<p>A gradient has many colors, so text can be clear in one place and lost in another. The studio checks the whole gradient and reports the lowest contrast it finds.</p>
<ul>
<li><strong>Body text needs 4.5 to 1.</strong></li>
<li><strong>Large text needs 3 to 1.</strong> Large means at least 24 pixels, or about 19 pixels if it’s bold.</li>
</ul>
<p>These are the WCAG 2.1 AA levels. Turn on “Mark where body text fails” to see the trouble spots striped on the preview, or let the studio adjust the colors until the text passes.</p>
<p>The check covers every color in the gradient, including any that fall outside your box, so it can be stricter than you need. It can’t see a photo behind a see-through gradient. Check that by eye, or make the gradient more solid.</p>
<h2 id="text">Put a gradient inside text</h2>
<p>In the Text tab, choose “Inside the text” and set the page color. The same contrast levels apply, because the letters are read against the page. Thin letters are harder to read than the numbers suggest, so save this for big, heavy words.</p>
<h2 id="motion">Add motion</h2>
<p>Drift slides the gradient slowly back and forth. Turn spins the angle of a linear or conic gradient. Both stay still for anyone whose device asks for less motion.</p>
<p>WCAG also asks for a way to pause anything that moves on its own for more than five seconds beside other content. Add a pause button to your page that sets <code>animation-play-state: paused</code>.</p>
<h2 id="browsers">Support older browsers</h2>
<p>Blending in OKLab or OKLCH works in Chrome and Edge 111, Safari 16.2 and Firefox 127, and anything newer. With the fallback on, the CSS has two gradients. Older browsers use the first, which has extra colors where needed, so that it looks nearly the same. Newer browsers use the second.</p>
<h2 id="import">Open CSS you already have</h2>
<p>In the CSS tab, choose Open CSS and paste a rule or just the gradient. If there are several, the studio reads the last declaration, and the top layer in it. It opens its own meshes too. It doesn’t read midpoint hints, lengths in pixels, or blending in other color spaces, and tells you when it meets one.</p>
<p>Directions to a corner, such as <code>to top right</code>, depend on the shape of the box. They open as 45 degree angles, which match only in a square.</p>
<h2 id="keys">Use the keyboard</h2>
<p>Everything you can drag is also in the panel. On the color bar, Tab to a marker, then press the arrow keys to move it by 1%, or hold Shift to move it by 10%. The strip of gallery gradients is one Tab stop, and arrow keys move along it. Ctrl+Z or ⌘Z undoes a change, and adding Shift redoes it. Escape brings back hidden controls.</p>
<h2 id="saving">Save and share</h2>
<p>Saved gradients stay in your browser and are lost if its data is cleared, so download the CSS for anything you want to keep. Copy link puts the whole gradient in the link itself, after the #, which browsers don’t send to the server. Download PNG makes a still image, up to 4K, for wallpaper, slides and posts.</p>`)}`;
