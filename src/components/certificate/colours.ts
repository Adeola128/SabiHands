import { useEffect, useState } from 'react';

/** Everything a certificate needs to know about its colours. `art` is what the picture is painted with. */
export interface Palette { base: string; art: string[]; ink: string; soft: string; accent: string; side: string; sideInk: string }
export type DesignId = 'glow' | 'night' | 'soft' | 'loud' | 'ticket' | 'pattern';

/** One tap each. Saved as the colour itself, so these can change later without touching old certificates. */
export const COLOURS = [
  { hex: '#0f9d58', name: 'Green' },
  { hex: '#2457f5', name: 'Blue' },
  { hex: '#7a3cf0', name: 'Purple' },
  { hex: '#e6317a', name: 'Pink' },
  { hex: '#f0561d', name: 'Orange' },
] as const;
export const asColour = (value?: string | null) => (value && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : null);

/* Colour maths in OKLCH, where the same lightness looks equally light in every colour */
export const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const curved = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export const lch = (hex: string): [number, number, number] => {
  const [r, g, b] = rgb(hex).map((v) => linear(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(x, y), (Math.atan2(y, x) * 180) / Math.PI];
};
/** The nearest colour a screen can show: it gives up strength, never lightness */
export const fromLch = (light: number, strength: number, hue: number): string => {
  for (let c = strength; ; c -= 0.004) {
    const x = Math.max(c, 0) * Math.cos((hue * Math.PI) / 180);
    const y = Math.max(c, 0) * Math.sin((hue * Math.PI) / 180);
    const l = (light + 0.3963377774 * x + 0.2158037573 * y) ** 3;
    const m = (light - 0.1055613458 * x - 0.0638541728 * y) ** 3;
    const s = (light - 0.0894841775 * x - 1.291485548 * y) ** 3;
    const out = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (c <= 0 || out.every((v) => v > -0.0005 && v < 1.0005)) return `#${out.map((v) => Math.round(Math.min(1, Math.max(0, curved(Math.min(1, Math.max(0, v))))) * 255).toString(16).padStart(2, '0')).join('')}`;
  }
};
const glare = (hex: string) => { const [r, g, b] = rgb(hex).map((v) => linear(v / 255)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (one: string, two: string) => { const [a, b] = [glare(one), glare(two)].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05); };

const NAVY = '#0b1238';
const ORIGINAL: Record<DesignId, Palette> = {
  glow: { base: '#ffffff', art: ['#ffb37a', '#ff5c8a', '#ff7a3c', '#7a3cff', '#2f49ff', '#19c9ff', '#2bffa0', '#ffd84a'], ink: NAVY, soft: '#565d78', accent: NAVY, side: '#ffffff', sideInk: NAVY },
  night: { base: '#05060f', art: ['#4a3cff', '#ff7a4a', '#ff4f9a', '#ffc46b'], ink: '#ffffff', soft: '#a7aec9', accent: '#ffb48a', side: '#05060f', sideInk: '#ffffff' },
  soft: { base: '#d9ccff', art: ['#ffc9e2', '#bccdff', '#ffe0c4'], ink: NAVY, soft: '#514a78', accent: NAVY, side: '#d9ccff', sideInk: NAVY },
  loud: { base: '#2bffa0', art: [], ink: NAVY, soft: '#0b5a3d', accent: NAVY, side: '#2bffa0', sideInk: NAVY },
  ticket: { base: '#dc3318', art: ['#f4581c', '#e0246a', '#d42a18', '#ff8436'], ink: '#ffffff', soft: '#ffffff', accent: '#ffffff', side: '#fff1e2', sideInk: NAVY },
  pattern: { base: '#2a35ff', art: ['#2bffa0'], ink: '#ffffff', soft: '#d3d7ff', accent: '#2bffa0', side: '#2a35ff', sideInk: '#ffffff' },
};

/** The whole look from one colour. Words always stay readable, whatever colour is picked. */
export const paletteFor = (design: DesignId, colour?: string | null): Palette => {
  const picked = asColour(colour);
  if (!picked) return ORIGINAL[design];
  const [light, strength, hue] = lch(picked);
  const grey = Math.min(1, strength / 0.12); // Black, white and grey stay grey instead of turning pink
  const mix = (l: number, c: number, turn = 0) => fromLch(l, c * grey, hue + turn);
  const dark = mix(0.2, 0.06);
  const quiet = mix(0.45, 0.05);
  const bright = light > 0.72; // Yellow, mint and other light colours carry dark words
  switch (design) {
    case 'glow': return { base: '#ffffff', art: [mix(0.82, 0.12, 30), mix(0.7, 0.2, 18), mix(0.72, 0.19, 42), mix(0.5, 0.23, -28), mix(Math.min(0.66, Math.max(0.5, light)), 0.23), mix(0.78, 0.15, -22), mix(0.88, 0.17, -55), mix(0.9, 0.14, 60)], ink: dark, soft: quiet, accent: dark, side: '#ffffff', sideInk: dark };
    case 'night': return { base: mix(0.13, 0.02), art: [mix(0.55, 0.22, -35), mix(0.72, 0.2), mix(0.66, 0.22, -18), mix(0.86, 0.14, 30)], ink: '#ffffff', soft: mix(0.77, 0.03), accent: mix(0.83, 0.13), side: '#000000', sideInk: '#ffffff' };
    case 'soft': return { base: mix(0.9, 0.07), art: [mix(0.92, 0.07, 45), mix(0.87, 0.09, -40), mix(0.95, 0.05, 80)], ink: dark, soft: mix(0.4, 0.06), accent: dark, side: '#ffffff', sideInk: dark };
    case 'loud': {
      // Dark words on light colours, white on deep ones. A colour in the middle moves a little until one of them reads well.
      let l = light;
      const step = contrast(picked, dark) > 4.6 ? 0.01 : -0.01;
      const ink = step > 0 ? dark : '#ffffff';
      let base = mix(l, Math.max(strength, 0));
      if (grey < 1) base = fromLch(l, strength, hue);
      while (contrast(base, ink) < 6.2 && l > 0.05 && l < 0.97) { l += step; base = fromLch(l, strength, hue); }
      return { base, art: [], ink, soft: ink === dark ? mix(0.3, 0.07) : mix(0.94, 0.03), accent: ink, side: base, sideInk: ink };
    }
    case 'ticket': return bright
      ? { base: mix(light, strength), art: [mix(0.9, 0.12, 25), mix(0.8, 0.15, -30), mix(0.86, 0.14, -10), mix(0.92, 0.1, 40)], ink: dark, soft: mix(0.33, 0.07), accent: dark, side: mix(0.975, 0.02), sideInk: dark }
      : { base: mix(Math.min(light, 0.51), 0.2), art: [mix(0.52, 0.19, 24), mix(0.49, 0.21, -32), mix(0.44, 0.19, -8), mix(0.52, 0.18, 34)], ink: '#ffffff', soft: '#ffffff', accent: '#ffffff', side: mix(0.965, 0.025), sideInk: dark };
    default: return bright
      ? { base: mix(light, strength), art: [mix(0.6, 0.2, -30)], ink: dark, soft: mix(0.33, 0.07), accent: dark, side: '#ffffff', sideInk: dark }
      : { base: mix(Math.min(light, 0.46), 0.23), art: [mix(0.86, 0.16, 40)], ink: '#ffffff', soft: mix(0.93, 0.04), accent: mix(0.9, 0.13, 40), side: '#000000', sideInk: '#ffffff' };
  }
};

/** What we can tell from a logo: its main colour, and whether it is white and needs something dark behind it */
export interface LogoLook { colour: string | null; white: boolean }
const known = new Map<string, Promise<LogoLook>>();
export const lookAt = (dots: Uint8ClampedArray): LogoLook => {
  const sums = Array.from({ length: 24 }, () => [0, 0, 0, 0]);
  let solid = 0; let pale = 0; let clear = 0;
  for (let i = 0; i < dots.length; i += 4) {
    if (dots[i + 3] < 128) { clear++; continue; }
    solid++;
    const hex = `#${[0, 1, 2].map((k) => dots[i + k].toString(16).padStart(2, '0')).join('')}`;
    const [l, c, h] = lch(hex);
    if (l > 0.93 && c < 0.04) pale++;
    if (c < 0.06 || l < 0.2 || l > 0.96) continue;
    const box = sums[Math.floor((((h % 360) + 360) % 360) / 15)];
    box[0] += c; box[1] += dots[i] * c; box[2] += dots[i + 1] * c; box[3] += dots[i + 2] * c;
  }
  const most = sums.reduce((a, b) => (b[0] > a[0] ? b : a));
  const enough = most[0] > solid * 0.004;
  return { colour: enough ? `#${[1, 2, 3].map((k) => Math.round(most[k] / most[0]).toString(16).padStart(2, '0')).join('')}` : null, white: solid > 0 && clear > dots.length / 40 && pale / solid > 0.8 };
};
const readLogo = (url: string): Promise<LogoLook> => {
  const had = known.get(url);
  if (had) return had;
  const look = new Promise<LogoLook>((done) => {
    const picture = new Image();
    picture.crossOrigin = 'anonymous';
    picture.onload = () => {
      try {
        const box = document.createElement('canvas');
        box.width = 64; box.height = 64;
        const pen = box.getContext('2d', { willReadFrequently: true })!;
        pen.drawImage(picture, 0, 0, 64, 64);
        done(lookAt(pen.getImageData(0, 0, 64, 64).data));
      } catch { done({ colour: null, white: false }); }
    };
    picture.onerror = () => { known.delete(url); done({ colour: null, white: false }); };
    picture.src = url;
  });
  known.set(url, look);
  return look;
};
export const useLogoLook = (url?: string | null): LogoLook => {
  const [look, setLook] = useState<LogoLook & { url?: string }>({ colour: null, white: false });
  useEffect(() => {
    let old = false;
    if (url) void readLogo(url).then((found) => { if (!old) setLook({ ...found, url }); });
    return () => { old = true; };
  }, [url]);
  return look.url === url ? look : { colour: null, white: false };
};
