import { rgb } from './colours';
import type { DesignId, Palette } from './colours';

/*
 * The pictures on certificates are painted here, not downloaded. So any colour can be used,
 * they are sharp at any size, and they cost no data. Places are in hundredths of the width; the height is 70.7.
 */
const TALL = 210 / 297;
type Blob = [colour: number, x: number, y: number, wide: number, high: number, strength: number, turn: number];
const COLS = 100; const ROWS = 72;

/** Soft pools of colour, worked out on a small grid and stretched: that is what makes them soft, and quick */
const pools = (base: string, art: string[], blobs: Blob[]) => {
  const grid = new Float32Array(COLS * ROWS * 3);
  const start = rgb(base);
  const inks = art.map(rgb);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const at = (j * COLS + i) * 3;
    const x = (i / (COLS - 1)) * 100; const y = (j / (ROWS - 1)) * 100 * TALL;
    const wx = x + 5 * Math.sin(y * 0.09 + 1) + 3 * Math.sin(x * 0.07 + y * 0.05); const wy = y + 5 * Math.sin(x * 0.08 + 2) + 3 * Math.sin(y * 0.1 - x * 0.04);
    let [r, g, b] = start;
    for (const [c, cx, cy, w, h, p, turn] of blobs) {
      const u = wx - cx; const v = wy - cy; const co = Math.cos(turn); const si = Math.sin(turn);
      const k = Math.exp(-((((u * co + v * si) / w) ** 2 + ((v * co - u * si) / h) ** 2) ** 1.15)) * p;
      r += (inks[c][0] - r) * k; g += (inks[c][1] - g) * k; b += (inks[c][2] - b) * k;
    }
    grid[at] = r; grid[at + 1] = g; grid[at + 2] = b;
  }
  return grid;
};

/** Paper grain: the same 256 squares every time, so a certificate always looks the same */
let speck: Int8Array | null = null;
const grain = () => {
  if (speck) return speck;
  speck = new Int8Array(65536);
  let seed = 7;
  const next = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 65536; i++) speck[i] = Math.round((next() + next() + next() - 1.5) * 42);
  return speck;
};

/** Every dot of the picture from left to right. `paint` writes one into `out`. */
const fill = (pen: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, rough: number, paint: (x: number, y: number, out: Float32Array) => void) => {
  const image = pen.createImageData(w, h);
  const { data } = image;
  const out = new Float32Array(3);
  const dust = grain();
  for (let y = 0, at = 0; y < h; y++) for (let x = 0; x < w; x++, at += 4) {
    paint(x + x0, y + y0, out);
    const d = (dust[((y & 255) << 8) | (x & 255)] * rough) / 10;
    data[at] = out[0] + d; data[at + 1] = out[1] + d; data[at + 2] = out[2] + d; data[at + 3] = 255;
  }
  pen.putImageData(image, x0, y0);
};
const sample = (grid: Float32Array, x: number, y: number, out: Float32Array) => {
  const u = Math.min(COLS - 1.001, Math.max(0, x)); const v = Math.min(ROWS - 1.001, Math.max(0, y));
  const i = u | 0; const j = v | 0; const a = u - i; const b = v - j;
  const p = (j * COLS + i) * 3; const q = p + COLS * 3;
  for (let k = 0; k < 3; k++) out[k] = (grid[p + k] * (1 - a) + grid[p + 3 + k] * a) * (1 - b) + (grid[q + k] * (1 - a) + grid[q + 3 + k] * a) * b;
};

export const paint = (canvas: HTMLCanvasElement, design: DesignId, palette: Palette, width: number) => {
  const W = Math.round(width); const H = Math.round(width * TALL); const P = W / 100;
  canvas.width = W; canvas.height = H;
  const pen = canvas.getContext('2d');
  if (!pen) return;
  const { base, art, side } = palette;
  const rough = Math.min(1, W / 1500);
  pen.fillStyle = base;
  pen.fillRect(0, 0, W, H);

  if (design === 'glow') {
    // Colour seen through ribbed glass
    const x0 = Math.floor(58 * P); const h = Math.ceil(48 * P); const rib = 2.9;
    const grid = pools(art[0], art, [[1, 70, 6, 20, 16, 1, 0.3], [2, 94, 4, 16, 14, 1, 0], [3, 62, 34, 18, 20, 1, -0.4], [4, 84, 26, 16, 17, 1, 0.5], [5, 98, 40, 14, 14, 1, 0], [6, 78, 48, 18, 10, 1, 0], [7, 98, 20, 9, 9, 0.9, 0]]);
    const bend = new Float32Array(W); const shade = new Float32Array(W); const shine = new Float32Array(W);
    for (let x = x0; x < W; x++) {
      const t = (((x / P - 58) % rib) / rib) - 0.5; const edge = Math.max(0, (Math.abs(t) * 2 - 0.72) / 0.28);
      bend[x] = ((x / P + Math.sign(t) * Math.abs(t) ** 1.5 * 2.83 * rib * 2.4) / 100) * (COLS - 1);
      shade[x] = 1 - 0.2 * edge * edge; shine[x] = Math.exp(-(((t + 0.27) / 0.09) ** 2)) * 26;
    }
    fill(pen, x0, 0, W - x0, h, 5 * rough, (x, y, out) => {
      sample(grid, bend[x], (y / H) * (ROWS - 1), out);
      for (let k = 0; k < 3; k++) out[k] = out[k] * shade[x] + shine[x];
    });
    pen.fillStyle = base;
    pen.fillRect(x0 - 1, 48 * P, W, 2 * P);
    pen.beginPath(); pen.moveTo(x0 - 1, 44 * P); pen.lineTo(x0, 44 * P); pen.arcTo(x0, 48 * P, x0 + 4 * P, 48 * P, 4 * P); pen.lineTo(x0 + 4 * P, 49 * P); pen.lineTo(x0 - 1, 49 * P); pen.fill();
  }

  if (design === 'night') {
    // An eclipse
    const cx = 86; const cy = 21; const r = 24; const dark = rgb(base); const inks = art.map(rgb); const ANG = 720; const FAR = 2400;
    const ring = new Float32Array(FAR); const rim = new Float32Array(FAR); const heat = new Float32Array(ANG); const line = new Float32Array(ANG); const col = new Float32Array(ANG * 3);
    for (let i = 0; i < FAR; i++) {
      const d = i / 20; const o = d - r;
      ring[i] = o >= 0 ? 0.95 * Math.exp(-o / 1.5) + 0.5 * Math.exp(-o / 6) + 0.24 * Math.exp(-o / 17) : 0.95 * Math.exp(o / 0.55) + 0.3 * Math.exp(o / 3.2);
      rim[i] = Math.exp(-((o / 0.3) ** 2));
    }
    for (let i = 0; i < ANG; i++) {
      const a = (i / ANG) * 2 * Math.PI - Math.PI; const near = (to: number, w: number) => Math.exp(-((Math.atan2(Math.sin(a - to), Math.cos(a - to)) / w) ** 2));
      heat[i] = 0.3 + 0.7 * near(2.25, 1); line[i] = heat[i] ** 1.3;
      const k = (Math.cos(a - 2.25) + 1) / 2; const p = near(3.35, 0.7); const q = near(1, 0.6);
      for (let c = 0; c < 3; c++) { let v = inks[0][c] * (1 - k) + inks[1][c] * k; v = v * (1 - p) + inks[2][c] * p; col[i * 3 + c] = v * (1 - q) + inks[3][c] * q; }
    }
    fill(pen, 0, 0, W, H, 4.5 * rough, (x, y, out) => {
      const u = x / P - cx; const v = y / P - cy; const far = Math.min(FAR - 1.01, Math.sqrt(u * u + v * v) * 20); const f = far | 0; const e = far - f;
      const an = ((Math.atan2(v, u) + Math.PI) / (2 * Math.PI)) * (ANG - 1) | 0; const g = (ring[f] * (1 - e) + ring[f + 1] * e) * heat[an]; const w = Math.min(1, (rim[f] * (1 - e) + rim[f + 1] * e) * line[an]);
      for (let c = 0; c < 3; c++) { const lit = (dark[c] + col[an * 3 + c] * g) * (1 - w) + 250 * w; out[c] = 285 * (1 - Math.exp(-lit / 190)); }
    });
  }

  if (design === 'soft' || design === 'ticket') {
    const grid = pools(base, art, design === 'soft' ? [[0, 94, 2, 44, 30, 0.95, 0], [1, 10, 64, 44, 30, 0.95, 0], [2, 50, 30, 26, 16, 0.6, 0]] : [[0, 6, 2, 30, 22, 1, 0], [1, 70, 8, 26, 26, 0.95, 0.3], [2, 20, 60, 40, 20, 0.8, 0], [3, 72, 70, 13, 13, 0.85, 0]]);
    fill(pen, 0, 0, W, H, (design === 'soft' ? 2.6 : 4.5) * rough, (x, y, out) => sample(grid, (x / W) * (COLS - 1), (y / H) * (ROWS - 1), out));
  }
  if (design === 'ticket') {
    // The part you could tear off
    pen.fillStyle = side; pen.fillRect(74 * P, 0, 27 * P, H);
    pen.fillStyle = '#ffffff';
    for (let y = 0; y < 72; y += 2.35) { pen.beginPath(); pen.arc(74 * P, y * P, 0.5 * P, 0, 7); pen.fill(); }
  }

  if (design === 'loud' || design === 'pattern') { const flat = rgb(base); fill(pen, 0, 0, W, H, 2.4 * rough, (_x, _y, out) => { out[0] = flat[0]; out[1] = flat[1]; out[2] = flat[2]; }); }
  if (design === 'pattern') {
    // A wave of dots
    pen.fillStyle = art[0];
    const s = 2.75;
    for (let j = -1; j < 32; j++) for (let i = -1; i < 39; i++) {
      const x = (i + 0.5 * Math.abs(j % 2)) * s; const y = j * s * 0.866; const u = x / 100; const v = y / 70.7;
      const size = (1 / (1 + Math.exp(-((u - 0.8) * 10 + 1.15 * Math.sin(v * 5.6 + 0.9) + 0.35 * Math.sin(u * 14 + v * 10))))) * Math.min(1, Math.max(0, (0.78 - v) / 0.14)) * s * 0.56;
      if (size > 0.06) { pen.beginPath(); pen.arc(x * P, y * P, size * P, 0, 7); pen.fill(); }
    }
  }
};
