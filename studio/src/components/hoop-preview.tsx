import { useMemo } from "react";
import { EmbConstant, type EmbPattern } from "@guillaumemmm/tsembroidery";

type Props = {
  pattern: EmbPattern | null;
  hoopMm: number;
  revision: number;
};

type Run = { color: string; d: string };

function previewRuns(pattern: EmbPattern): { runs: Run[]; minX: number; minY: number; maxX: number; maxY: number } {
  const box = pattern.extents();
  const threads = [...pattern.getAsColorblocks()].map((entry) => entry[1].hexColor());
  let color = threads[0] ?? "#1c1915";
  let threadIndex = 0;
  let drawing = false;
  let d = "";
  const runs: Run[] = [];
  const flush = () => {
    if (d) runs.push({ color, d });
    d = "";
    drawing = false;
  };
  for (const stitch of pattern.stitches) {
    const cmd = stitch[2] & 255;
    const x = stitch[0].toFixed(1);
    const y = (-stitch[1]).toFixed(1);
    if (cmd === EmbConstant.COLOR_CHANGE || cmd === EmbConstant.COLOR_BREAK) {
      flush();
      threadIndex += 1;
      color = threads[threadIndex] ?? color;
      continue;
    }
    if (cmd === EmbConstant.JUMP || cmd === EmbConstant.TRIM || cmd === EmbConstant.STOP) {
      flush();
      continue;
    }
    if (cmd !== EmbConstant.STITCH) continue;
    d += drawing ? `L${x} ${y}` : `M${x} ${y}`;
    drawing = true;
  }
  flush();
  return {
    runs,
    minX: box.minX,
    minY: -box.maxY,
    maxX: box.maxX,
    maxY: -box.minY,
  };
}

export function HoopPreview({ pattern, hoopMm, revision }: Props) {
  const scene = useMemo(() => {
    if (!pattern || pattern.stitches.length < 2) return null;
    return previewRuns(pattern);
  }, [pattern, revision]);

  const hoop = hoopMm * 10;
  const bounds = scene
    ? {
        minX: Math.min(scene.minX, -hoop / 2),
        minY: Math.min(scene.minY, -hoop / 2),
        maxX: Math.max(scene.maxX, hoop / 2),
        maxY: Math.max(scene.maxY, hoop / 2),
      }
    : { minX: -hoop / 2, minY: -hoop / 2, maxX: hoop / 2, maxY: hoop / 2 };
  const pad = hoop * 0.08;
  const view = [
    bounds.minX - pad,
    bounds.minY - pad,
    bounds.maxX - bounds.minX + pad * 2,
    bounds.maxY - bounds.minY + pad * 2,
  ].join(" ");

  return (
    <div className="relative overflow-hidden rounded-card border border-line bg-card">
      <svg
        viewBox={view}
        className="h-[min(68vw,420px)] w-full md:h-[520px]"
        role="img"
        aria-label="Anteprima dei punti nel telaio"
      >
        <rect x={bounds.minX - pad} y={bounds.minY - pad} width="100%" height="100%" fill="#f7f1e6" />
        <rect
          x={-hoop / 2}
          y={-hoop / 2}
          width={hoop}
          height={hoop}
          fill="none"
          stroke="#1c1915"
          strokeOpacity="0.45"
          strokeDasharray="40 28"
          strokeWidth={hoop * 0.008}
        />
        {scene?.runs.map((run, index) => (
          <path
            key={index}
            d={run.d}
            fill="none"
            stroke={run.color}
            strokeWidth={Math.max(6, hoop * 0.012)}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
      </svg>
      <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-xs text-muted">
        Telaio {hoopMm} mm
      </p>
      {!scene && (
        <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted">
          Il disegno compare qui
        </p>
      )}
    </div>
  );
}
