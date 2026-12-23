import {
  EmbConstant,
  EmbPattern,
  EmbThread,
  readDst,
  readExp,
  readJef,
  readPes,
  readVp3,
  readXxx,
  writeDst,
  writeExp,
  writeJef,
  writePes,
  writeVp3,
  writeXxx,
} from "@guillaumemmm/tsembroidery";

const COLOR_CHANGE = EmbConstant.COLOR_CHANGE;
const END = EmbConstant.END;
const COLOR_BREAK = EmbConstant.COLOR_BREAK;

export type ExportFormat = "pes" | "dst" | "jef" | "exp" | "vp3" | "xxx";

export const EXPORTS: Array<{ id: ExportFormat; label: string; hint: string }> = [
  { id: "pes", label: "PES", hint: "Brother, Baby Lock" },
  { id: "dst", label: "DST", hint: "Tajima e multi-ago" },
  { id: "jef", label: "JEF", hint: "Janome, Elna" },
  { id: "exp", label: "EXP", hint: "Bernina, Melco" },
  { id: "vp3", label: "VP3", hint: "Pfaff, Husqvarna" },
  { id: "xxx", label: "XXX", hint: "Singer" },
];

export type ThreadRow = {
  index: number;
  hex: string;
  name: string;
  stitches: number;
};

export function threadRows(pattern: EmbPattern): ThreadRow[] {
  const rows: ThreadRow[] = [];
  let index = 0;
  for (const [stitches, thread] of pattern.getAsColorblocks()) {
    let n = 0;
    for (const s of stitches) if ((s[2] & 255) === EmbConstant.STITCH) n++;
    if (!n) continue;
    rows.push({
      index,
      hex: thread.hexColor(),
      name: thread.description || `Filo ${index + 1}`,
      stitches: n,
    });
    index++;
  }
  return rows;
}

export function patternStats(pattern: EmbPattern) {
  const box = pattern.extents();
  const width = Math.max(0, box.maxX - box.minX) / 10;
  const height = Math.max(0, box.maxY - box.minY) / 10;
  return {
    stitches: pattern.countStitches(),
    width,
    height,
    colors: threadRows(pattern).length,
  };
}

function cloneThread(thread: EmbThread): EmbThread {
  const next = new EmbThread();
  next.setColor(thread.getRed(), thread.getGreen(), thread.getBlue());
  next.description = thread.description;
  next.catalog_number = thread.catalog_number;
  next.brand = thread.brand;
  return next;
}

function rebuild(blocks: Array<[EmbPattern["stitches"], EmbThread]>): EmbPattern {
  const next = new EmbPattern();
  blocks.forEach((entry, i) => {
    const [stitches, thread] = entry;
    next.addThread(cloneThread(thread));
    for (const s of stitches) {
      const cmd = s[2] & 255;
      if (cmd === COLOR_CHANGE || cmd === COLOR_BREAK || cmd === END) continue;
      next.addStitchAbsolute(cmd, s[0], s[1]);
    }
    if (i < blocks.length - 1) {
      const last = next.stitches[next.stitches.length - 1];
      next.addStitchAbsolute(COLOR_CHANGE, last?.[0] ?? 0, last?.[1] ?? 0);
    }
  });
  const last = next.stitches[next.stitches.length - 1];
  next.addStitchAbsolute(END, last?.[0] ?? 0, last?.[1] ?? 0);
  next.fixColorCount();
  return next;
}

export function blocksOf(pattern: EmbPattern) {
  const blocks = [...pattern.getAsColorblocks()].filter(([stitches]) =>
    stitches.some((s) => (s[2] & 255) === EmbConstant.STITCH),
  );
  return blocks;
}

export function recolor(pattern: EmbPattern, index: number, hex: string): EmbPattern {
  const blocks = blocksOf(pattern);
  const thread = blocks[index]?.[1];
  if (!thread) return pattern;
  thread.setHexColor(hex);
  return pattern;
}

export function deleteColor(pattern: EmbPattern, index: number): EmbPattern {
  const blocks = blocksOf(pattern);
  if (blocks.length < 2 || !blocks[index]) return pattern;
  blocks.splice(index, 1);
  return rebuild(blocks);
}

export function transformPattern(
  pattern: EmbPattern,
  map: (x: number, y: number) => [number, number],
): EmbPattern {
  for (const s of pattern.stitches) {
    const [x, y] = map(s[0], s[1]);
    s[0] = x;
    s[1] = y;
  }
  return pattern;
}

export function scalePattern(pattern: EmbPattern, factor: number) {
  return transformPattern(pattern, (x, y) => [x * factor, y * factor]);
}

export function rotatePattern(pattern: EmbPattern) {
  return transformPattern(pattern, (x, y) => [y, -x]);
}

export function flipPattern(pattern: EmbPattern) {
  return transformPattern(pattern, (x, y) => [-x, y]);
}

export function readEmbroidery(name: string, bytes: Uint8Array): EmbPattern {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const head = new TextDecoder().decode(bytes.slice(0, 8));
  const tryOrder: Array<[string, (b: Uint8Array) => EmbPattern]> = [];
  const push = (id: string, fn: (b: Uint8Array) => EmbPattern) => {
    if (!tryOrder.some(([k]) => k === id)) tryOrder.push([id, fn]);
  };
  if (ext === "pes" || ext === "pec" || head.startsWith("#PES") || head.startsWith("#PEC")) push("pes", readPes);
  if (ext === "dst") push("dst", readDst);
  if (ext === "jef") push("jef", readJef);
  if (ext === "exp") push("exp", readExp);
  if (ext === "vp3" || head.startsWith("%vsm%")) push("vp3", readVp3);
  if (ext === "xxx") push("xxx", readXxx);
  push("pes", readPes);
  push("dst", readDst);
  push("jef", readJef);
  push("vp3", readVp3);
  push("xxx", readXxx);
  push("exp", readExp);

  let last = "Formato non letto.";
  for (const [, fn] of tryOrder) {
    try {
      const pattern = fn(bytes);
      if (pattern.stitches.length > 1) return pattern;
    } catch (error) {
      last = error instanceof Error ? error.message : last;
    }
  }
  throw new Error(last);
}

export function writeEmbroidery(pattern: EmbPattern, format: ExportFormat): Uint8Array {
  switch (format) {
    case "pes":
      return writePes(pattern, { version: 6 });
    case "dst":
      return writeDst(pattern, { extendedHeader: true });
    case "jef":
      return writeJef(pattern);
    case "exp":
      return writeExp(pattern);
    case "vp3":
      return writeVp3(pattern);
    case "xxx":
      return writeXxx(pattern);
  }
}
