import { EmbConstant, EmbPattern, EmbThread } from "@guillaumemmm/tsembroidery";

const STITCH = EmbConstant.STITCH;
const JUMP = EmbConstant.JUMP;
const TRIM = EmbConstant.TRIM;
const COLOR_CHANGE = EmbConstant.COLOR_CHANGE;
const END = EmbConstant.END;

export type Rgb = [number, number, number];

export type Raster = {
  rgba: Uint8ClampedArray;
  w: number;
  h: number;
};

export type DigitizeOptions = {
  sizeMm: number;
  colors: number;
  rowSpacingMm: number;
  stitchLengthMm: number;
  underlay: boolean;
  dropLightBackground: boolean;
};

export const DEFAULT_DIGITIZE: DigitizeOptions = {
  sizeMm: 100,
  colors: 6,
  rowSpacingMm: 0.25,
  stitchLengthMm: 3,
  underlay: true,
  dropLightBackground: true,
};

type Point = { x: number; y: number };

function dist2(a: Rgb | number[], b: Rgb | number[]) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}

function chromaOf(c: number[]) {
  return Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);
}

function lumOf(c: number[]) {
  return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
}

function dropPaperBlends(centers: number[][]) {
  const paper = (c: number[]) => lumOf(c) > 235 && chromaOf(c) < 28;
  const kept: number[][] = [];
  const sorted = [...centers].sort((a, b) => lumOf(a) - lumOf(b));
  for (const color of sorted) {
    if (paper(color)) {
      kept.push(color);
      continue;
    }
    const sameInk = kept.find(
      (other) =>
        !paper(other) &&
        chromaOf(color) < 32 &&
        chromaOf(other) < 32 &&
        Math.abs(lumOf(color) - lumOf(other)) < 80,
    );
    if (!sameInk) kept.push(color);
  }
  const neutrals = kept.filter((c) => chromaOf(c) < 32);
  const lightest = neutrals.reduce<number[] | null>((best, c) => (!best || lumOf(c) > lumOf(best) ? c : best), null);
  const hasDarkInk = kept.some((c) => lumOf(c) < 90 && chromaOf(c) < 32);
  const filtered = hasDarkInk
    ? kept.filter((c) => c === lightest || chromaOf(c) >= 32 || lumOf(c) <= 150)
    : kept;
  if (filtered.length) {
    centers.length = 0;
    centers.push(...filtered);
  }
}

function quantize(raster: Raster, k: number): { labels: Int16Array; palette: Rgb[] } {
  const { rgba, w, h } = raster;
  const labels = new Int16Array(w * h);
  labels.fill(-1);
  const all: Rgb[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (rgba[i + 3] < 128) continue;
      all.push([rgba[i], rgba[i + 1], rgba[i + 2]]);
    }
  }
  if (!all.length) return { labels, palette: [] };

  const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (const p of all) {
    const key = ((p[0] >> 4) << 8) | ((p[1] >> 4) << 4) | (p[2] >> 4);
    const bin = bins.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bin.n += 1;
    bin.r += p[0];
    bin.g += p[1];
    bin.b += p[2];
    bins.set(key, bin);
  }
  const ranked = [...bins.values()].sort((a, b) => b.n - a.n);
  const want = Math.max(1, Math.min(k, 12));
  const centers: number[][] = [];
  for (const bin of ranked) {
    if (centers.length >= want) break;
    if (bin.n < all.length * 0.0015) break;
    const center = [bin.r / bin.n, bin.g / bin.n, bin.b / bin.n];
    if (centers.every((c) => dist2(c, center) > 38 * 38)) centers.push(center);
  }
  if (!centers.length) centers.push([all[0][0], all[0][1], all[0][2]]);
  dropPaperBlends(centers);

  const assign = (p: Rgb | number[]) => {
    let best = 0;
    let bestD = Infinity;
    for (let c = 0; c < centers.length; c++) {
      const d = dist2(p, centers[c]);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  };

  const buckets: Rgb[][] = centers.map(() => []);
  for (const p of all) buckets[assign(p)].push(p);
  for (let c = 0; c < centers.length; c++) {
    const peak = peakColor(inkSamples(buckets[c]));
    if (peak) centers[c] = peak;
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (rgba[i + 3] < 128) continue;
      labels[y * w + x] = assign([rgba[i], rgba[i + 1], rgba[i + 2]]);
    }
  }
  smoothLabels(labels, w, h);
  const palette: Rgb[] = centers.map((c) => [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])]);
  return { labels, palette };
}

function inkSamples(samples: Rgb[]): Rgb[] {
  const dark = samples.filter((p) => lumOf(p) < 70);
  return dark.length > 24 ? dark : samples;
}

function peakColor(samples: Rgb[]): Rgb | null {
  if (!samples.length) return null;
  const bins = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (const [r, g, b] of samples) {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const bin = bins.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bin.n += 1;
    bin.r += r;
    bin.g += g;
    bin.b += b;
    bins.set(key, bin);
  }
  let best: { n: number; r: number; g: number; b: number } | null = null;
  for (const bin of bins.values()) if (!best || bin.n > best.n) best = bin;
  if (!best) return null;
  return [Math.round(best.r / best.n), Math.round(best.g / best.n), Math.round(best.b / best.n)];
}

function smoothLabels(labels: Int16Array, w: number, h: number) {
  const copy = new Int16Array(labels);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (copy[i] < 0) continue;
      const counts = new Map<number, number>();
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const v = copy[(y + dy) * w + (x + dx)];
          if (v < 0) continue;
          counts.set(v, (counts.get(v) ?? 0) + 1);
        }
      }
      let best = copy[i];
      let n = 0;
      for (const [v, c] of counts) {
        if (c > n) {
          n = c;
          best = v;
        }
      }
      const own = counts.get(copy[i]) ?? 0;
      if (own <= 1 && best !== copy[i] && n >= 5) labels[i] = best;
    }
  }
}

function dropLightBackground(labels: Int16Array, w: number, h: number, palette: Rgb[]) {
  const border = new Map<number, number>();
  const bump = (i: number) => {
    const v = labels[i];
    if (v < 0) return;
    border.set(v, (border.get(v) ?? 0) + 1);
  };
  for (let x = 0; x < w; x++) {
    bump(x);
    bump((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    bump(y * w);
    bump(y * w + w - 1);
  }
  let bg = -1;
  let n = 0;
  for (const [c, count] of border) {
    if (count > n) {
      bg = c;
      n = count;
    }
  }
  if (bg < 0) return;
  const [r, g, b] = palette[bg] ?? [0, 0, 0];
  const light = r + g + b > 540 && Math.max(r, g, b) - Math.min(r, g, b) < 36;
  if (!light) return;
  let cover = 0;
  for (let i = 0; i < labels.length; i++) if (labels[i] === bg) cover++;
  if (cover / labels.length < 0.12) return;
  for (let i = 0; i < labels.length; i++) if (labels[i] === bg) labels[i] = -1;
}

function runsOnMask(mask: Uint8Array, w: number, y: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let x = 0;
  while (x < w) {
    if (!mask[y * w + x]) {
      x++;
      continue;
    }
    const x0 = x;
    while (x < w && mask[y * w + x]) x++;
    out.push([x0, x - 1]);
  }
  return out;
}

function transposeMask(mask: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) if (mask[y * w + x]) out[x * h + (h - 1 - y)] = 1;
  }
  return out;
}

export function emitFill(
  pattern: EmbPattern,
  mask: Uint8Array,
  w: number,
  h: number,
  rowStep: number,
  stitchLen: number,
  toPoint: (x: number, y: number) => Point,
  axis: "row" | "col",
) {
  const grid = axis === "row" ? mask : transposeMask(mask, w, h);
  const gw = axis === "row" ? w : h;
  const limit = axis === "row" ? h : w;
  let reverse = false;
  let pen: Point | null = null;
  for (let major = 0; major < limit; major += rowStep) {
    const runs = runsOnMask(grid, gw, major);
    if (!runs.length) continue;
    const ordered = reverse ? [...runs].reverse().map(([a, b]) => [b, a] as [number, number]) : runs;
    for (const [a, b] of ordered) {
      const start = axis === "row" ? toPoint(a, major) : toPoint(major, h - 1 - a);
      const end = axis === "row" ? toPoint(b, major) : toPoint(major, h - 1 - b);
      const hop = pen ? Math.hypot(start.x - pen.x, start.y - pen.y) : Infinity;
      if (hop > 15) pattern.addStitchAbsolute(JUMP, start.x, start.y);
      const dist = Math.hypot(end.x - start.x, end.y - start.y);
      const steps = Math.max(1, Math.round(dist / stitchLen));
      for (let i = 0; i <= steps; i++) {
        const x = start.x + ((end.x - start.x) * i) / steps;
        const y = start.y + ((end.y - start.y) * i) / steps;
        pattern.addStitchAbsolute(STITCH, x, y);
        pen = { x, y };
      }
    }
    reverse = !reverse;
  }
  return pen;
}

export type ColorMask = { rgb: Rgb; mask: Uint8Array };

export function segmentRaster(
  raster: Raster,
  colors: number,
  dropPaper: boolean,
): { w: number; h: number; layers: ColorMask[] } {
  const { w, h } = raster;
  const { labels, palette } = quantize(raster, colors);
  if (!palette.length) return { w, h, layers: [] };
  if (dropPaper) dropLightBackground(labels, w, h, palette);
  const layers: ColorMask[] = [];
  for (let color = 0; color < palette.length; color++) {
    const mask = new Uint8Array(w * h);
    let count = 0;
    for (let i = 0; i < labels.length; i++) {
      if (labels[i] === color) {
        mask[i] = 1;
        count++;
      }
    }
    if (count < 12) continue;
    layers.push({ rgb: palette[color], mask });
  }
  return { w, h, layers };
}

export function digitizeRaster(raster: Raster, opts: DigitizeOptions): EmbPattern {
  const { w, h } = raster;
  if (w < 2 || h < 2) throw new Error("Immagine troppo piccola.");
  const segmented = segmentRaster(raster, opts.colors, opts.dropLightBackground);
  if (!segmented.layers.length) {
    throw new Error("Nessun colore trovato. Lo sfondo deve essere trasparente o l'immagine vuota.");
  }

  const long = Math.max(w, h);
  const unitPerPx = (opts.sizeMm * 10) / long;
  const designW = w * unitPerPx;
  const designH = h * unitPerPx;
  const originX = -designW / 2;
  const originY = -designH / 2;
  const toPoint = (x: number, y: number): Point => ({
    x: originX + x * unitPerPx,
    y: originY + (h - 1 - y) * unitPerPx,
  });
  const stitchLen = Math.max(6, opts.stitchLengthMm * 10);
  const rowPx = Math.max(1, Math.round((opts.rowSpacingMm * 10) / unitPerPx));
  const underPx = Math.max(rowPx * 3, rowPx + 2);

  const pattern = new EmbPattern();
  let used = 0;
  for (const layer of segmented.layers) {
    const [r, g, b] = layer.rgb;
    const thread = new EmbThread();
    thread.setColor(r, g, b);
    thread.description = `Filo ${used + 1}`;
    pattern.addThread(thread);
    if (opts.underlay) emitFill(pattern, layer.mask, w, h, underPx, stitchLen * 1.4, toPoint, "col");
    const pen = emitFill(pattern, layer.mask, w, h, rowPx, stitchLen, toPoint, "row");
    if (pen) pattern.addStitchAbsolute(TRIM, pen.x, pen.y);
    pattern.addStitchAbsolute(COLOR_CHANGE, pen?.x ?? 0, pen?.y ?? 0);
    used++;
  }
  if (!used) throw new Error("Troppo poco contrasto. Prova con un logo a colori pieni.");
  const last = pattern.stitches[pattern.stitches.length - 1];
  pattern.addStitchAbsolute(END, last?.[0] ?? 0, last?.[1] ?? 0);
  pattern.fixColorCount();
  return pattern;
}

export function drawTextRaster(text: string, font: string): Raster {
  const lines = text
    .split(/\n/)
    .map((l) => l.trimEnd())
    .filter((l, i, all) => l.length || i < all.length - 1);
  const clean = lines.join("\n").trim();
  if (!clean) throw new Error("Scrivi almeno una parola.");
  const canvas = document.createElement("canvas");
  const measure = canvas.getContext("2d");
  if (!measure) throw new Error("Canvas non disponibile.");
  const size = 96;
  measure.font = `600 ${size}px ${font}`;
  const parts = clean.split("\n");
  const widths = parts.map((line) => measure.measureText(line || " ").width);
  const width = Math.min(1400, Math.max(64, Math.ceil(Math.max(...widths)) + 48));
  const height = Math.min(1400, Math.ceil(parts.length * size * 1.15 + 48));
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas non disponibile.");
  ctx.clearRect(0, 0, width, height);
  ctx.font = `600 ${size}px ${font}`;
  ctx.fillStyle = "#1c1915";
  ctx.textBaseline = "top";
  ctx.fillText = ctx.fillText.bind(ctx);
  parts.forEach((line, i) => ctx.fillText(line, 24, 24 + i * size * 1.15));
  const img = ctx.getImageData(0, 0, width, height);
  return { rgba: img.data, w: width, h: height };
}

export function imageToRaster(img: CanvasImageSource, sw: number, sh: number): Raster {
  const maxPx = 360;
  const scale = Math.min(1, maxPx / Math.max(sw, sh));
  const w = Math.max(8, Math.round(sw * scale));
  const h = Math.max(8, Math.round(sh * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas non disponibile.");
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  return { rgba: data.data, w, h };
}

export function sampleMarkRaster(): Raster {
  const w = 280;
  const h = 180;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas non disponibile.");
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#9d2c2c";
  ctx.beginPath();
  ctx.arc(78, 90, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1c3d6e";
  ctx.fillRect(150, 48, 92, 84);
  ctx.fillStyle = "#f3efe6";
  ctx.font = "700 54px Georgia";
  ctx.textBaseline = "middle";
  ctx.fillText("D", 168, 92);
  const img = ctx.getImageData(0, 0, w, h);
  return { rgba: img.data, w, h };
}
