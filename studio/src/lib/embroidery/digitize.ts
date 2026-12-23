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
  rowSpacingMm: 0.45,
  stitchLengthMm: 3,
  underlay: true,
  dropLightBackground: true,
};

type Point = { x: number; y: number };

function quantize(raster: Raster, k: number): { labels: Int16Array; palette: Rgb[] } {
  const { rgba, w, h } = raster;
  const labels = new Int16Array(w * h);
  labels.fill(-1);
  const samples: Rgb[] = [];
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 9000)));
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const i = (y * w + x) * 4;
      if (rgba[i + 3] < 140) continue;
      samples.push([rgba[i], rgba[i + 1], rgba[i + 2]]);
    }
  }
  if (!samples.length) return { labels, palette: [] };

  const kk = Math.max(1, Math.min(k, samples.length));
  const centers: Rgb[] = Array.from({ length: kk }, (_, i) => {
    const s = samples[Math.min(samples.length - 1, Math.floor((i * samples.length) / kk))];
    return [s[0], s[1], s[2]];
  });

  const assign = (p: Rgb) => {
    let best = 0;
    let bestD = Infinity;
    for (let c = 0; c < centers.length; c++) {
      const d =
        (p[0] - centers[c][0]) ** 2 +
        (p[1] - centers[c][1]) ** 2 +
        (p[2] - centers[c][2]) ** 2;
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  };

  for (let iter = 0; iter < 8; iter++) {
    const sum = centers.map(() => [0, 0, 0, 0]);
    for (const p of samples) {
      const bi = assign(p);
      sum[bi][0] += p[0];
      sum[bi][1] += p[1];
      sum[bi][2] += p[2];
      sum[bi][3] += 1;
    }
    for (let c = 0; c < centers.length; c++) {
      if (!sum[c][3]) continue;
      centers[c] = [
        sum[c][0] / sum[c][3],
        sum[c][1] / sum[c][3],
        sum[c][2] / sum[c][3],
      ];
    }
  }

  const palette: Rgb[] = centers.map((c) => [
    Math.round(c[0]),
    Math.round(c[1]),
    Math.round(c[2]),
  ]);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (rgba[i + 3] < 140) continue;
      labels[y * w + x] = assign([rgba[i], rgba[i + 1], rgba[i + 2]]);
    }
  }
  return { labels, palette };
}

function dropLightBackground(labels: Int16Array, w: number, h: number, palette: Rgb[]) {
  const corners = [
    labels[0],
    labels[w - 1],
    labels[(h - 1) * w],
    labels[h * w - 1],
  ].filter((n) => n >= 0);
  if (!corners.length) return;
  const counts = new Map<number, number>();
  for (const c of corners) counts.set(c, (counts.get(c) ?? 0) + 1);
  let bg = corners[0];
  let n = 0;
  for (const [c, count] of counts) {
    if (count > n) {
      bg = c;
      n = count;
    }
  }
  const [r, g, b] = palette[bg] ?? [0, 0, 0];
  if (r + g + b < 620) return;
  let cover = 0;
  for (let i = 0; i < labels.length; i++) if (labels[i] === bg) cover++;
  if (cover / labels.length < 0.18) return;
  for (let i = 0; i < labels.length; i++) if (labels[i] === bg) labels[i] = -1;
}

function runsOnRow(labels: Int16Array, w: number, y: number, color: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let x = 0;
  while (x < w) {
    if (labels[y * w + x] !== color) {
      x++;
      continue;
    }
    const x0 = x;
    while (x < w && labels[y * w + x] === color) x++;
    out.push([x0, x - 1]);
  }
  return out;
}

function paintRuns(
  pattern: EmbPattern,
  labels: Int16Array,
  w: number,
  h: number,
  color: number,
  rowStep: number,
  stitchLen: number,
  toPoint: (x: number, y: number) => Point,
  axis: "row" | "col",
) {
  let reverse = false;
  let pen: Point | null = null;
  const limit = axis === "row" ? h : w;
  for (let major = 0; major < limit; major += rowStep) {
    const runs =
      axis === "row"
        ? runsOnRow(labels, w, major, color)
        : runsOnRow(transposeView(labels, w, h), h, major, color);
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

function transposeView(labels: Int16Array, w: number, h: number): Int16Array {
  const out = new Int16Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) out[x * h + (h - 1 - y)] = labels[y * w + x];
  }
  return out;
}

export function digitizeRaster(raster: Raster, opts: DigitizeOptions): EmbPattern {
  const { w, h } = raster;
  if (w < 2 || h < 2) throw new Error("Immagine troppo piccola.");
  const { labels, palette } = quantize(raster, opts.colors);
  if (!palette.length) throw new Error("Nessun colore trovato. Lo sfondo deve essere trasparente o l'immagine vuota.");
  if (opts.dropLightBackground) dropLightBackground(labels, w, h, palette);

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
  for (let color = 0; color < palette.length; color++) {
    let count = 0;
    for (let i = 0; i < labels.length; i++) if (labels[i] === color) count++;
    if (count < 12) continue;
    const [r, g, b] = palette[color];
    const thread = new EmbThread();
    thread.setColor(r, g, b);
    thread.description = `Filo ${used + 1}`;
    pattern.addThread(thread);
    if (opts.underlay) {
      paintRuns(pattern, labels, w, h, color, underPx, stitchLen * 1.4, toPoint, "col");
    }
    const pen = paintRuns(pattern, labels, w, h, color, rowPx, stitchLen, toPoint, "row");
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
  const lines = text.split(/\n/).map((l) => l.trimEnd()).filter((l, i, all) => l.length || i < all.length - 1);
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
