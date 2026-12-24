import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EmbConstant } from "@guillaumemmm/tsembroidery";
import {
  designFromRaster,
  moveLayer,
  patternFromDesign,
  setLayerMode,
} from "./design.ts";
import { DEFAULT_DIGITIZE, type Raster, type Rgb } from "./digitize.ts";

function solid(w: number, h: number, paint: (x: number, y: number) => Rgb | null): Raster {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const color = paint(x, y);
      const i = (y * w + x) * 4;
      if (!color) continue;
      rgba[i] = color[0];
      rgba[i + 1] = color[1];
      rgba[i + 2] = color[2];
      rgba[i + 3] = 255;
    }
  }
  return { rgba, w, h };
}

const opts = { ...DEFAULT_DIGITIZE, colors: 4, sizeMm: 80, underlay: false, dropLightBackground: true };

describe("colori e modi di cucitura", () => {
  it("tiene i colori piatti dell'immagine, senza mescolarli", () => {
    const raster = solid(80, 40, (x) => (x < 40 ? [196, 30, 58] : [28, 61, 110]));
    const design = designFromRaster(raster, opts);
    const found = design.layers.map((layer) => layer.rgb.join(",")).sort();
    assert.deepEqual(found, ["196,30,58", "28,61,110"]);
  });

  it("toglie lo sfondo bianco e lascia il rosso vero", () => {
    const raster = solid(60, 60, (x, y) => (x > 18 && x < 42 && y > 18 && y < 42 ? [157, 44, 44] : [255, 255, 255]));
    const design = designFromRaster(raster, opts);
    assert.equal(design.layers.length, 1);
    assert.deepEqual(design.layers[0].rgb, [157, 44, 44]);
  });

  it("sposta l'ordine dei fili", () => {
    const raster = solid(80, 40, (x) => (x < 40 ? [196, 30, 58] : [28, 61, 110]));
    const design = designFromRaster(raster, opts);
    const before = patternFromDesign(design, opts);
    const moved = patternFromDesign(moveLayer(design, 0, 1), opts);
    const first = (pattern: typeof before) => [...pattern.getAsColorblocks()][0][1].hexColor().toLowerCase();
    assert.notEqual(first(before), first(moved));
    assert.equal(first(moved), [...before.getAsColorblocks()][1][1].hexColor().toLowerCase());
  });

  it("satin, step e skip non sono lo stesso ricamo", () => {
    const raster = solid(80, 48, (x, y) =>
      x > 10 && x < 70 && y > 10 && y < 38 ? ([20, 90, 160] as Rgb) : [255, 255, 255],
    );
    const base = designFromRaster(raster, opts);
    const fill = patternFromDesign(base, opts).countStitchCommands(EmbConstant.STITCH);
    const satin = patternFromDesign(setLayerMode(base, 0, "satin"), opts).countStitchCommands(EmbConstant.STITCH);
    const step = patternFromDesign(setLayerMode(base, 0, "step"), opts).countStitchCommands(EmbConstant.STITCH);
    const skipped = patternFromDesign(setLayerMode(base, 0, "skip"), opts).countStitchCommands(EmbConstant.STITCH);
    assert.ok(fill > 50);
    assert.ok(satin > 20);
    assert.ok(step > 8);
    assert.ok(step < fill / 2);
    assert.equal(skipped, 0);
  });

  it("cuce un disegno a linee nere invece di buttare il tratto", () => {
    const raster = solid(90, 40, (x, y) => {
      const line = (y >= 12 && y <= 14) || (x >= 20 && x <= 22);
      return line ? [0, 0, 0] : [255, 255, 255];
    });
    const design = designFromRaster(raster, opts);
    assert.equal(design.layers.length, 1);
    assert.ok(design.layers[0].rgb.every((channel) => channel < 40));
    assert.equal(design.layers[0].mode, "satin");
    const stitches = patternFromDesign(design, opts).countStitchCommands(EmbConstant.STITCH);
    assert.ok(stitches > 40);
  });
});
