// Fuobe src/components/cinema/color-math.ts (MIT, public/LICENSE-Fuobe.txt).
// JS subset for pixel sampling, clustering and color measurements.
/** Colour helpers for the palette editor (pure): conversions, harmonies and k-means extraction. */



export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]) {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
}

export function rgbToHsl([r, g, b]) {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === rr ? ((gg - bb) / d) % 6 : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4;
  h = (h * 60 + 360) % 360;
  return [h, s, l];
}

export const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Deterministic PRNG (mulberry32) so the same image gives the same palette. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** RGBA pixels → at most `max` RGB samples (evenly strided, transparent pixels skipped). */
export function samplePixels(data, max = 6000) {
  const total = data.length / 4;
  const step = Math.max(1, Math.floor(total / max));
  const out = [];
  for (let i = 0; i < total; i += step) {
    const o = i * 4;
    if (data[o + 3] < 128) continue;
    out.push([data[o], data[o + 1], data[o + 2]]);
  }
  return out;
}

/**
 * k-means++ colour clustering. Returns the centres, dark → light, with the share of pixels each
 * covers; clusters that end up empty are dropped.
 */
export function kmeans(pixels, k, iterations = 14, seed = 7) {
  if (!pixels.length) return [];
  const rand = rng(seed);
  const kk = Math.max(1, Math.min(k, pixels.length));
  const centres = [pixels[Math.floor(rand() * pixels.length)]];
  while (centres.length < kk) {
    const d = pixels.map((p) => Math.min(...centres.map((c) => dist2(p, c))));
    const sum = d.reduce((a, b) => a + b, 0);
    if (!sum) break;
    let r = rand() * sum;
    let idx = 0;
    while (idx < d.length - 1 && r > d[idx]) r -= d[idx++];
    centres.push([...pixels[idx]]);
  }
  const assign = new Array(pixels.length).fill(0);
  for (let it = 0; it < iterations; it++) {
    let moved = false;
    for (let i = 0; i < pixels.length; i++) {
      let best = 0;
      let bd = Infinity;
      for (let c = 0; c < centres.length; c++) {
        const dd = dist2(pixels[i], centres[c]);
        if (dd < bd) {
          bd = dd;
          best = c;
        }
      }
      if (assign[i] !== best) {
        assign[i] = best;
        moved = true;
      }
    }
    const sums = centres.map(() => [0, 0, 0, 0]);
    pixels.forEach((p, i) => {
      const s = sums[assign[i]];
      s[0] += p[0];
      s[1] += p[1];
      s[2] += p[2];
      s[3]++;
    });
    sums.forEach((s, c) => {
      if (s[3]) centres[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    });
    if (!moved && it > 0) break;
  }
  const counts = centres.map((_, c) => assign.filter((a) => a === c).length);
  return centres
    .map((c, i) => ({ rgb: c.map(Math.round), color: rgbToHex(c), share: counts[i] / pixels.length }))
    .filter((c) => c.share > 0)
    .sort((a, b) => luminance(a.rgb) - luminance(b.rgb));
}
