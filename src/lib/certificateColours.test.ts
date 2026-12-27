import { describe, expect, it } from 'vitest';
import { COLOURS, contrast, fromLch, lch, lookAt, paletteFor } from '../components/certificate/colours';
import type { DesignId } from '../components/certificate/colours';

const designs: DesignId[] = ['glow', 'night', 'soft', 'loud', 'ticket', 'pattern'];
const every = ['#000000', '#ffffff', '#808080', '#ffff00', '#00ff00', '#ff0000', '#0000ff', '#00ffff', '#ff00ff', '#2bffa0', ...COLOURS.map((one) => one.hex), ...Array.from({ length: 300 }, (_, i) => `#${((i * 7919 * 2203) % 16777216).toString(16).padStart(6, '0')}`)];

describe('certificate colours', () => {
  it('goes there and back', () => { for (const hex of every) { const [l, c, h] = lch(hex); expect(contrast(fromLch(l, c, h), hex)).toBeLessThan(1.06); } });
  it('keeps every word readable, whatever colour is picked', () => {
    const bad: string[] = [];
    for (const design of designs) for (const colour of [null, ...every]) {
      const p = paletteFor(design, colour);
      // On Ticket's own colours, only big words and empty space sit on the two orange corners
      const behind = [p.base, ...(design === 'soft' || design === 'ticket' ? (design === 'ticket' && !colour ? p.art.slice(1, 3) : p.art) : [])];
      for (const [what, ink] of [['ink', p.ink], ['soft', p.soft], ['accent', p.accent]]) for (const back of behind) if (contrast(ink, back) < 4.4) bad.push(`${design} ${colour} ${what} ${ink} on ${back} ${contrast(ink, back).toFixed(1)}`);
      if (design === 'ticket' && contrast(p.sideInk, p.side) < 7) bad.push(`${design} ${colour} side`);
    }
    expect(bad).toEqual([]);
  });
  it('finds a logo’s colour, and knows a white logo', () => {
    const dots = (hex: number[], clear = 0) => new Uint8ClampedArray(Array.from({ length: 400 }, (_, i) => (i < clear ? [0, 0, 0, 0] : [...hex, 255])).flat());
    expect(lookAt(dots([10, 122, 90])).colour).toBe('#0a7a5a');
    expect(lookAt(dots([255, 255, 255], 200))).toEqual({ colour: null, white: true });
    expect(lookAt(dots([255, 255, 255])).white).toBe(false);
  });
});
