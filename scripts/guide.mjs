// The guide page. Run "npm run build" after editing.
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
export const guideCss = ['srgb', 'oklab', 'oklch'].map(blend).join('\n');

export const guide = `<h2 id="start">Make a gradient</h2>
<ol class="steps prose">
<li>Choose a shape. Linear runs along an angle, radial spreads from a center, and conic turns around one.</li>
<li>Set the colors. Type a value such as <code>#0b7285</code>, <code>teal</code> or <code>rgb(11 114 133)</code>, or use the color picker. Select the color bar to add a color at that spot.</li>
<li>Check the text contrast if words will sit on the gradient.</li>
<li>Choose Copy CSS and paste it into your stylesheet.</li>
</ol>
<h2 id="blend">Choose how colors blend</h2>
<p>The same two colors can look quite different in the middle. These bars all run from the same blue to the same yellow.</p>
<div class="compare">
<figure><figcaption>sRGB goes through gray</figcaption><div class="srgb"></div></figure>
<figure><figcaption>OKLab keeps the brightness even</figcaption><div class="oklab"></div></figure>
<figure><figcaption>OKLCH goes around the color wheel</figcaption><div class="oklch"></div></figure>
</div>
<p>OKLCH can also take the long way round the wheel. Two reds blended the long way make a full rainbow.</p>
<h2 id="contrast">Put text on a gradient</h2>
<p>A gradient has many background colors, so text can be clear at one end and lost at the other. The studio checks the text color against the whole gradient and reports the lowest contrast it finds.</p>
<ul>
<li><strong>Body text needs 4.5 to 1.</strong></li>
<li><strong>Large text needs 3 to 1.</strong> Large means at least 24 pixels, or about 19 pixels if it’s bold.</li>
</ul>
<p>These are the WCAG 2.1 AA levels. Under the color bar, a solid line marks where body text passes and a striped line marks where it doesn’t.</p>
<p>The check covers every color from 0% to 100%, including any that fall outside your box. That makes it stricter than it may need to be, and never more lenient. It can’t see a photo behind a see-through gradient, so check that by eye or make the gradient more solid.</p>
<h2 id="browsers">Support older browsers</h2>
<p>Blending in OKLab or OKLCH works in Chrome and Edge 111, Safari 16.2 and Firefox 127, and anything newer. With the fallback on, the CSS has two gradients. Older browsers use the first, which has extra colors where needed, so that it looks nearly the same. Newer browsers use the second.</p>
<h2 id="import">Open CSS you already have</h2>
<p>Choose Open CSS and paste a rule or just the gradient. If there are several, the studio reads the last declaration, and the top layer in it. It doesn’t read midpoint hints, lengths in pixels, or blending in other color spaces, and tells you when it meets one.</p>
<p>Directions to a corner, such as <code>to top right</code>, depend on the shape of the box. They open as 45 degree angles, which match only in a square.</p>
<h2 id="keys">Use the keyboard</h2>
<p>Each color has a marker on the color bar. Tab to it, then press the arrow keys to move it by 1%, or hold Shift to move it by 10%. Home and End go to the ends. Every control on the preview is also in the panel. Ctrl+Z or ⌘Z undoes a change, and adding Shift redoes it.</p>
<h2 id="saving">Save and share</h2>
<p>Saved gradients stay in your browser and are lost if its data is cleared, so download the CSS for anything you want to keep. Copy link puts the whole gradient in the link itself, after the #, which browsers don’t send to the server.</p>`;
