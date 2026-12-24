import { EmbConstant, EmbPattern, EmbThread } from "@guillaumemmm/tsembroidery";
import kit, { type KitAnalysis, type KitBlock } from "./stitch-kit.js";
import { emitFill, type DigitizeOptions, type Raster, type Rgb } from "./digitize";
import { blocksOf } from "./edit";

const STITCH = EmbConstant.STITCH;
const JUMP = EmbConstant.JUMP;
const TRIM = EmbConstant.TRIM;
const COLOR_CHANGE = EmbConstant.COLOR_CHANGE;
const END = EmbConstant.END;

export type StitchMode = "fill" | "satin" | "step" | "skip";

export type Mat = { a: number; b: number; c: number; d: number };

export const IDENTITY: Mat = { a: 1, b: 0, c: 0, d: 1 };

export type SewLayer = {
  rgb: Rgb;
  name: string;
  mode: StitchMode;
  mask: Uint8Array;
  source: Array<[number, number, number]> | null;
  /** Index inside the StitchKit label map. Null for an opened embroidery file. */
  labelId: number | null;
  /** True after the user picks Riempi, Satin, Step or Skip. */
  touched: boolean;
  area: number;
};

export type SewDesign = {
  w: number;
  h: number;
  unitPerPx: number;
  originX: number;
  originY: number;
  mat: Mat;
  layers: SewLayer[];
  /** Pixel labels from StitchKit.analyze. Null when the design came from a file. */
  labels: Int16Array | null;
  /** Line drawings: sew the thin parts as a bean/run, same switch as the original. */
  thinRun: boolean;
};

type Point = { x: number; y: number };

export function scaleMat(factor: number): Mat {
  return { a: factor, b: 0, c: 0, d: factor };
}

export const ROTATE_90: Mat = { a: 0, b: -1, c: 1, d: 0 };
export const FLIP_X: Mat = { a: -1, b: 0, c: 0, d: 1 };

export function compose(op: Mat, mat: Mat): Mat {
  return {
    a: op.a * mat.a + op.c * mat.b,
    b: op.b * mat.a + op.d * mat.b,
    c: op.a * mat.c + op.c * mat.d,
    d: op.b * mat.c + op.d * mat.d,
  };
}

export function mapMat(x: number, y: number, mat: Mat): [number, number] {
  return [mat.a * x + mat.c * y, mat.b * x + mat.d * y];
}

function hexToRgb(hex: string): Rgb {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16) || 0,
    parseInt(h.slice(2, 4), 16) || 0,
    parseInt(h.slice(4, 6), 16) || 0,
  ];
}

function meanRunWidth(mask: Uint8Array, w: number, h: number) {
  let edge = 0;
  let n = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mask[i]) continue;
      n++;
      if (
        x === 0 ||
        y === 0 ||
        x === w - 1 ||
        y === h - 1 ||
        !mask[i - 1] ||
        !mask[i + 1] ||
        !mask[i - w] ||
        !mask[i + w]
      ) {
        edge++;
      }
    }
  }
  return { n, edgeRatio: n ? edge / n : 0 };
}

function dilate(mask: Uint8Array, w: number, h: number, radius: number) {
  const out = new Uint8Array(w * h);
  const r = Math.ceil(radius);
  const r2 = radius * radius;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      for (let dy = -r; dy <= r; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r2) continue;
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          out[yy * w + xx] = 1;
        }
      }
    }
  }
  return out;
}

function sewableLayer(mask: Uint8Array, w: number, h: number, unitPerPx: number) {
  const stats = meanRunWidth(mask, w, h);
  const thin = stats.n > 20 && stats.n / (w * h) < 0.4 && stats.edgeRatio > 0.5;
  if (!thin) return { mask, mode: "fill" as const };
  const thickness = Math.max(1, 2 / Math.max(stats.edgeRatio, 0.2));
  const targetPx = (1.6 * 10) / unitPerPx;
  const grow = Math.max(0, (targetPx - thickness) / 2);
  return { mask: grow > 0.35 ? dilate(mask, w, h, grow) : mask, mode: "satin" as const };
}

function photoLike(report: KitAnalysis) {
  if (report.lineArt) return false;
  const avg = report.n ? report.err / report.n / 3 : 0;
  return avg > 12 || (!!report.pairs && report.edges / report.pairs > 0.05);
}

export function designFromRaster(raster: Raster, opts: DigitizeOptions): SewDesign {
  if (raster.w < 2 || raster.h < 2) throw new Error("Immagine troppo piccola.");
  const pxmm = opts.sizeMm / Math.max(raster.w, raster.h);
  const report = kit.analyze({
    rgba: raster.rgba,
    w: raster.w,
    h: raster.h,
    k: opts.colors > 0 ? opts.colors : 0,
    pxmm,
    autoOrder: true,
    hi: { rgba: raster.rgba, w: raster.w, h: raster.h, f: 1 },
    noBg: !opts.dropLightBackground,
    lines: true,
    faint: 0,
  });
  const { w, h } = raster;
  const dropBg = opts.dropLightBackground && report.bg >= 0;
  const rank = new Map((report.order || []).map((label, index) => [label, index]));
  const layers = report.palette
    .map((color, label) => ({ color, label, area: report.area[label] || 0, width: report.widths[label] || 0 }))
    .filter((layer) => layer.area > 0 && !(dropBg && layer.label === report.bg))
    .sort(
      (a, b) =>
        (rank.get(a.label) ?? 1e9) - (rank.get(b.label) ?? 1e9) || b.area - a.area,
    );
  if (!layers.length) {
    throw new Error("Nessun colore trovato. Lo sfondo deve essere trasparente o l'immagine vuota.");
  }
  const satinUpTo = 5;
  return {
    w,
    h,
    unitPerPx: pxmm * 10,
    originX: -(w * pxmm * 10) / 2,
    originY: -(h * pxmm * 10) / 2,
    mat: IDENTITY,
    labels: report.labels,
    thinRun: !!report.lineArt || (!photoLike(report) && (report.lineFrac || 0) >= 0.5),
    layers: layers.map((layer, index) => {
      const satin = layer.width <= satinUpTo;
      const mask = new Uint8Array(w * h);
      for (let i = 0; i < report.labels.length; i++) if (report.labels[i] === layer.label) mask[i] = 1;
      return {
        rgb: [Math.round(layer.color[0]), Math.round(layer.color[1]), Math.round(layer.color[2])] as Rgb,
        name: `Filo ${index + 1}`,
        mode: satin ? "satin" : "fill",
        mask,
        source: null,
        labelId: layer.label,
        touched: false,
        area: layer.area,
      };
    }),
  };
}

export function designFromPattern(pattern: EmbPattern): SewDesign {
  const blocks = blocksOf(pattern);
  if (!blocks.length) throw new Error("Il file non ha punti da cucire.");
  const box = pattern.extents();
  const span = Math.max(box.maxX - box.minX, box.maxY - box.minY, 10);
  const unitPerPx = span / 220;
  const pad = 2;
  const w = Math.max(8, Math.ceil((box.maxX - box.minX) / unitPerPx) + pad * 2);
  const h = Math.max(8, Math.ceil((box.maxY - box.minY) / unitPerPx) + pad * 2);
  const originX = box.minX - pad * unitPerPx;
  const originY = box.minY - pad * unitPerPx;
  const radius = Math.max(1.3, 8 / unitPerPx);
  const layers: SewLayer[] = blocks.map(([stitches, thread], index) => {
    const mask = new Uint8Array(w * h);
    const source: Array<[number, number, number]> = [];
    let prev: [number, number] | null = null;
    for (const stitch of stitches) {
      const cmd = stitch[2] & 255;
      if (cmd !== STITCH && cmd !== JUMP && cmd !== TRIM) continue;
      source.push([stitch[0], stitch[1], cmd]);
      if (cmd !== STITCH) {
        prev = null;
        continue;
      }
      const x = (stitch[0] - originX) / unitPerPx;
      const y = h - 1 - (stitch[1] - originY) / unitPerPx;
      if (prev) paintSegment(mask, w, h, prev[0], prev[1], x, y, radius);
      else stamp(mask, w, h, x, y, radius);
      prev = [x, y];
    }
    return {
      rgb: [thread.getRed(), thread.getGreen(), thread.getBlue()],
      name: thread.description || `Filo ${index + 1}`,
      mode: "fill" as const,
      mask,
      source,
      labelId: null,
      touched: true,
      area: stitches.length,
    };
  });
  return { w, h, unitPerPx, originX, originY, mat: IDENTITY, layers, labels: null, thinRun: false };
}

function stamp(mask: Uint8Array, w: number, h: number, x: number, y: number, radius: number) {
  const r2 = radius * radius;
  const x0 = Math.max(0, Math.floor(x - radius));
  const x1 = Math.min(w - 1, Math.ceil(x + radius));
  const y0 = Math.max(0, Math.floor(y - radius));
  const y1 = Math.min(h - 1, Math.ceil(y + radius));
  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      const dx = xx - x;
      const dy = yy - y;
      if (dx * dx + dy * dy <= r2) mask[yy * w + xx] = 1;
    }
  }
}

function paintSegment(
  mask: Uint8Array,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
  for (let i = 0; i <= steps; i++) {
    stamp(mask, w, h, x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, radius);
  }
}

export function patternFromDesign(design: SewDesign, opts: DigitizeOptions): EmbPattern {
  if (design.labels) return patternFromKit(design, opts);
  return patternFromMasks(design, opts);
}

function patternFromKit(design: SewDesign, opts: DigitizeOptions): EmbPattern {
  const labels = new Int16Array(design.labels as Int16Array);
  const pxmm = opts.sizeMm / Math.max(design.w, design.h);
  const shapeTypes = design.layers
    .filter((layer) => layer.mode === "step" && layer.labelId != null)
    .flatMap((layer) => stepPoints(labels, design.w, design.h, layer.labelId as number));
  const blocks = kit.digitize({
    labels,
    w: design.w,
    h: design.h,
    pxmm,
    layers: design.layers
      .filter((layer) => layer.labelId != null)
      .map((layer) => ({
        label: layer.labelId,
        color: layer.rgb,
        enabled: layer.mode !== "skip",
        type: layer.mode === "satin" ? "satin" : "fill",
        angle: layer.mode === "satin" ? "auto" : "best",
        touched: layer.touched,
        bg: false,
        area: layer.area,
      })),
    settings: {
      spacing: opts.rowSpacingMm > 0 ? opts.rowSpacingMm : kit.fillSpacing(0.4),
      satinSpacing: 0.4,
      stitchLen: opts.stitchLengthMm || 3,
      pullComp: 0.2,
      underlay: opts.underlay,
      ulLevel: opts.underlay ? 2 : 0,
      trimJumps: true,
      maxConnect: 1.5,
      tie: 0.8,
      minStitch: 0.6,
      maxPen: 14,
      maxSatin: 7,
      lines: design.thinRun ? "bean" : null,
      shapeTypes: shapeTypes.length ? shapeTypes : undefined,
      shapeMap: true,
    },
  });
  return blocksToPattern(blocks, design, pxmm);
}

function stepPoints(labels: Int16Array, w: number, h: number, label: number) {
  const seen = new Uint8Array(w * h);
  const points: Array<{ label: number; type: "run"; x: number; y: number }> = [];
  for (let start = 0; start < labels.length; start++) {
    if (labels[start] !== label || seen[start]) continue;
    const stack = [start];
    seen[start] = 1;
    let count = 0;
    const x0 = start % w;
    const y0 = (start / w) | 0;
    while (stack.length) {
      const cur = stack.pop() as number;
      count++;
      const x = cur % w;
      if (x > 0 && labels[cur - 1] === label && !seen[cur - 1]) {
        seen[cur - 1] = 1;
        stack.push(cur - 1);
      }
      if (x + 1 < w && labels[cur + 1] === label && !seen[cur + 1]) {
        seen[cur + 1] = 1;
        stack.push(cur + 1);
      }
      if (cur >= w && labels[cur - w] === label && !seen[cur - w]) {
        seen[cur - w] = 1;
        stack.push(cur - w);
      }
      if (cur + w < labels.length && labels[cur + w] === label && !seen[cur + w]) {
        seen[cur + w] = 1;
        stack.push(cur + w);
      }
    }
    if (count < 4) continue;
    points.push({ label, type: "run", x: (x0 + 0.5) / w, y: (y0 + 0.5) / h });
  }
  return points;
}

function blocksToPattern(blocks: KitBlock[], design: SewDesign, pxmm: number): EmbPattern {
  const pattern = new EmbPattern();
  const cx = (design.w * pxmm) / 2;
  const cy = (design.h * pxmm) / 2;
  const place = (xMm: number, yMm: number) => {
    const [x, y] = mapMat((xMm - cx) * 10, -(yMm - cy) * 10, design.mat);
    return { x, y };
  };
  let pen: Point | null = null;
  for (const block of blocks || []) {
    const sewn = (block.stitches || []).some((stitch) => stitch.type === "stitch");
    if (!sewn) continue;
    const color = block.color || [0, 0, 0];
    const thread = new EmbThread();
    thread.setColor(Math.round(color[0]), Math.round(color[1]), Math.round(color[2]));
    thread.description = block.type || "fill";
    pattern.addThread(thread);
    for (const stitch of block.stitches) {
      const cmd = stitch.type === "stitch" ? STITCH : stitch.type === "trim" ? TRIM : JUMP;
      const at = place(stitch.x, stitch.y);
      pattern.addStitchAbsolute(cmd, at.x, at.y);
      if (cmd === STITCH) pen = at;
    }
    pattern.addStitchAbsolute(COLOR_CHANGE, pen?.x ?? 0, pen?.y ?? 0);
  }
  if (!pattern.stitches.length) {
    pattern.addStitchAbsolute(END, 0, 0);
    return pattern;
  }
  const last = pattern.stitches[pattern.stitches.length - 1];
  pattern.addStitchAbsolute(END, last?.[0] ?? 0, last?.[1] ?? 0);
  pattern.fixColorCount();
  return pattern;
}

function patternFromMasks(design: SewDesign, opts: DigitizeOptions): EmbPattern {
  const pattern = new EmbPattern();
  const stitchLen = Math.max(6, opts.stitchLengthMm * 10);
  const rowPx = Math.max(1, Math.round((opts.rowSpacingMm * 10) / design.unitPerPx));
  const underPx = Math.max(rowPx * 3, rowPx + 2);
  const toPoint = (x: number, y: number): Point => {
    const px = design.originX + x * design.unitPerPx;
    const py = design.originY + (design.h - 1 - y) * design.unitPerPx;
    const [mx, my] = mapMat(px, py, design.mat);
    return { x: mx, y: my };
  };

  for (const layer of design.layers) {
    if (layer.mode === "skip") continue;
    const thread = new EmbThread();
    thread.setColor(layer.rgb[0], layer.rgb[1], layer.rgb[2]);
    thread.description = layer.name;
    pattern.addThread(thread);
    const before = pattern.stitches.length;
    let pen: Point | null = null;
    if (layer.mode === "fill" && layer.source) {
      pen = emitSource(pattern, layer.source, design.mat);
    } else if (layer.mode === "fill") {
      if (opts.underlay) emitFill(pattern, layer.mask, design.w, design.h, underPx, stitchLen * 1.4, toPoint, "col");
      pen = emitFill(pattern, layer.mask, design.w, design.h, rowPx, stitchLen, toPoint, "row");
    } else if (layer.mode === "satin") {
      pen = emitSatin(pattern, layer.mask, design, toPoint);
    } else {
      pen = emitStep(pattern, layer.mask, design, toPoint, stitchLen);
    }
    const sewn = pattern.stitches.some((stitch, index) => index >= before && (stitch[2] & 255) === STITCH);
    if (!sewn) {
      pattern.stitches.length = before;
      pattern.threadlist.pop();
      continue;
    }
    if (pen) pattern.addStitchAbsolute(TRIM, pen.x, pen.y);
    pattern.addStitchAbsolute(COLOR_CHANGE, pen?.x ?? 0, pen?.y ?? 0);
  }

  if (!pattern.stitches.length) {
    pattern.addStitchAbsolute(END, 0, 0);
    return pattern;
  }
  const last = pattern.stitches[pattern.stitches.length - 1];
  pattern.addStitchAbsolute(END, last?.[0] ?? 0, last?.[1] ?? 0);
  pattern.fixColorCount();
  return pattern;
}

function emitSource(pattern: EmbPattern, source: Array<[number, number, number]>, mat: Mat): Point | null {
  let pen: Point | null = null;
  for (const stitch of source) {
    const [x, y] = mapMat(stitch[0], stitch[1], mat);
    const cmd = stitch[2] & 255;
    pattern.addStitchAbsolute(cmd, x, y);
    if (cmd === STITCH) pen = { x, y };
  }
  return pen;
}

function emitSatin(
  pattern: EmbPattern,
  mask: Uint8Array,
  design: SewDesign,
  toPoint: (x: number, y: number) => Point,
): Point | null {
  let minX = design.w;
  let maxX = 0;
  let any = false;
  for (let y = 0; y < design.h; y++) {
    for (let x = 0; x < design.w; x++) {
      if (!mask[y * design.w + x]) continue;
      any = true;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
  }
  if (!any) return null;
  const bandPx = Math.max(1, Math.round(70 / design.unitPerPx));
  const spacing = Math.max(1, Math.round(4 / design.unitPerPx));
  let pen: Point | null = null;
  for (let band = minX; band <= maxX; band += bandPx) {
    const bandEnd = Math.min(maxX, band + bandPx - 1);
    let reverse = false;
    for (let y = 0; y < design.h; y += spacing) {
      const segs: Array<[number, number]> = [];
      let x = 0;
      while (x < design.w) {
        if (!mask[y * design.w + x]) {
          x++;
          continue;
        }
        const x0 = x;
        while (x < design.w && mask[y * design.w + x]) x++;
        const c0 = Math.max(x0, band);
        const c1 = Math.min(x - 1, bandEnd);
        if (c1 >= c0) segs.push([c0, c1]);
      }
      if (!segs.length) continue;
      const ordered = reverse ? [...segs].reverse().map(([a, b]) => [b, a] as [number, number]) : segs;
      for (const [a, b] of ordered) {
        const start = toPoint(a, y);
        const end = toPoint(Math.max(b, a + 0.8), y);
        pen = travel(pattern, pen, start);
        pattern.addStitchAbsolute(STITCH, end.x, end.y);
        pen = end;
      }
      reverse = !reverse;
    }
  }
  return pen;
}

function emitStep(
  pattern: EmbPattern,
  mask: Uint8Array,
  design: SewDesign,
  toPoint: (x: number, y: number) => Point,
  stitchLen: number,
): Point | null {
  const stepPx = Math.max(1.2, stitchLen / design.unitPerPx);
  const contours = traceContours(mask, design.w, design.h);
  let pen: Point | null = null;
  for (const contour of contours) {
    const closed = contour.length ? [...contour, contour[0]] : contour;
    const pts = resample(closed, stepPx);
    if (pts.length < 2) continue;
    const first = toPoint(pts[0][0], pts[0][1]);
    pattern.addStitchAbsolute(JUMP, first.x, first.y);
    pattern.addStitchAbsolute(STITCH, first.x, first.y);
    pen = first;
    for (let i = 1; i < pts.length; i++) {
      const next = toPoint(pts[i][0], pts[i][1]);
      pattern.addStitchAbsolute(STITCH, next.x, next.y);
      pen = next;
    }
  }
  return pen;
}

function travel(pattern: EmbPattern, pen: Point | null, next: Point): Point {
  if (!pen || Math.hypot(next.x - pen.x, next.y - pen.y) > 18) {
    pattern.addStitchAbsolute(JUMP, next.x, next.y);
  }
  pattern.addStitchAbsolute(STITCH, next.x, next.y);
  return next;
}

const NEIGHBORS: Array<[number, number]> = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];

function traceContours(mask: Uint8Array, w: number, h: number): Array<Array<[number, number]>> {
  const used = new Uint8Array(w * h);
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;
  const contours: Array<Array<[number, number]>> = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!on(x, y) || used[y * w + x] || on(x - 1, y)) continue;
      const pts: Array<[number, number]> = [];
      let cx = x;
      let cy = y;
      let back = 4;
      const startX = x;
      const startY = y;
      let guard = 0;
      do {
        pts.push([cx, cy]);
        used[cy * w + cx] = 1;
        let moved = false;
        for (let k = 1; k <= 8; k++) {
          const dir = (back + k) % 8;
          const nx = cx + NEIGHBORS[dir][0];
          const ny = cy + NEIGHBORS[dir][1];
          if (!on(nx, ny)) continue;
          back = (dir + 4) % 8;
          cx = nx;
          cy = ny;
          moved = true;
          break;
        }
        if (!moved) break;
        guard++;
      } while ((cx !== startX || cy !== startY) && guard < w * h * 4);
      if (pts.length >= 4) contours.push(pts);
    }
  }
  return contours;
}

function resample(pts: Array<[number, number]>, step: number): Array<[number, number]> {
  if (pts.length < 2) return pts;
  const out: Array<[number, number]> = [pts[0]];
  let acc = 0;
  let prev = pts[0];
  for (let i = 1; i < pts.length; i++) {
    let cur = pts[i];
    let dx = cur[0] - prev[0];
    let dy = cur[1] - prev[1];
    let dist = Math.hypot(dx, dy);
    while (dist > 0 && acc + dist >= step) {
      const t = (step - acc) / dist;
      const next: [number, number] = [prev[0] + dx * t, prev[1] + dy * t];
      out.push(next);
      prev = next;
      dx = cur[0] - prev[0];
      dy = cur[1] - prev[1];
      dist = Math.hypot(dx, dy);
      acc = 0;
    }
    acc += dist;
    prev = cur;
  }
  const last = pts[pts.length - 1];
  if (out[out.length - 1][0] !== last[0] || out[out.length - 1][1] !== last[1]) out.push(last);
  return out;
}

function replaceLayer(design: SewDesign, index: number, layer: SewLayer): SewDesign {
  const layers = design.layers.map((item, i) => (i === index ? layer : item));
  return { ...design, layers };
}

export function setLayerMode(design: SewDesign, index: number, mode: StitchMode): SewDesign {
  const layer = design.layers[index];
  if (!layer || layer.mode === mode) return design;
  return replaceLayer(design, index, { ...layer, mode, touched: true });
}

export function setLayerColor(design: SewDesign, index: number, hex: string): SewDesign {
  const layer = design.layers[index];
  if (!layer) return design;
  return replaceLayer(design, index, { ...layer, rgb: hexToRgb(hex) });
}

export function moveLayer(design: SewDesign, index: number, dir: -1 | 1): SewDesign {
  const next = index + dir;
  if (index < 0 || next < 0 || next >= design.layers.length) return design;
  const layers = design.layers.slice();
  const [item] = layers.splice(index, 1);
  layers.splice(next, 0, item);
  return { ...design, layers };
}

export function removeLayer(design: SewDesign, index: number): SewDesign {
  if (design.layers.length < 2 || !design.layers[index]) return design;
  return { ...design, layers: design.layers.filter((_, i) => i !== index) };
}

export function transformDesign(design: SewDesign, op: Mat): SewDesign {
  return { ...design, mat: compose(op, design.mat) };
}

export function layerHex(layer: SewLayer): string {
  const hex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${hex(layer.rgb[0])}${hex(layer.rgb[1])}${hex(layer.rgb[2])}`;
}
