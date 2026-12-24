declare module "*.js?raw" {
  const source: string;
  export default source;
}

export type KitAnalysis = {
  labels: Int16Array;
  palette: number[][];
  bg: number;
  area: number[];
  err: number;
  n: number;
  widths: number[];
  edges: number;
  pairs: number;
  order: number[] | null;
  lineFrac?: number;
  lineArt?: boolean;
};

export type KitStitch = { x: number; y: number; type: string };

export type KitBlock = {
  color?: number[];
  label?: number;
  type?: string;
  stitches: KitStitch[];
};

export interface StitchKit {
  analyze(input: Record<string, unknown>): KitAnalysis;
  digitize(input: Record<string, unknown>): KitBlock[];
  fillSpacing(density: number): number;
  typicalWidth(labels: Int16Array, w: number, h: number, label: number, pxmm: number, key?: string): number;
  LINE: { upTo: number; fineTo: number };
}

declare const kit: StitchKit;
export default kit;
