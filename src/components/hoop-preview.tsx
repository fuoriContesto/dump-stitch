import { useEffect, useMemo, useRef, useState } from "react";
import { EmbConstant, type EmbPattern } from "@guillaumemmm/tsembroidery";

type Props = {
  pattern: EmbPattern | null;
  hoopMm: number;
};

type Run = { color: string; d: string };

type Scene = {
  runs: Run[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  needle: { x: number; y: number; color: string } | null;
  threadIndex: number;
  shown: number;
  total: number;
};

function previewScene(pattern: EmbPattern, progress: number): Scene {
  const box = pattern.extents();
  const threads = [...pattern.getAsColorblocks()].map((entry) => entry[1].hexColor());
  let total = 0;
  for (const stitch of pattern.stitches) if ((stitch[2] & 255) === EmbConstant.STITCH) total++;
  const limit = Math.max(0, Math.round(total * Math.min(1, Math.max(0, progress))));
  let color = threads[0] ?? "#1c1915";
  let threadIndex = 0;
  let drawing = false;
  let d = "";
  let seen = 0;
  let needle: Scene["needle"] = null;
  const runs: Run[] = [];
  const flush = () => {
    if (d) runs.push({ color, d });
    d = "";
    drawing = false;
  };
  for (const stitch of pattern.stitches) {
    if (seen >= limit) break;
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
    seen += 1;
    needle = { x: stitch[0], y: -stitch[1], color };
  }
  flush();
  return {
    runs,
    minX: box.minX,
    minY: -box.maxY,
    maxX: box.maxX,
    maxY: -box.minY,
    needle,
    threadIndex,
    shown: seen,
    total,
  };
}

export function HoopPreview({ pattern, hoopMm }: Props) {
  const [progress, setProgress] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const progressRef = useRef(1);

  useEffect(() => {
    progressRef.current = 1;
    setProgress(1);
    setPlaying(false);
  }, [pattern]);

  useEffect(() => {
    if (!playing || !pattern) return;
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const total = Math.max(1, pattern.countStitches());
      const next = progressRef.current + (dt * 900 * speed) / total;
      if (next >= 1) {
        progressRef.current = 1;
        setProgress(1);
        setPlaying(false);
        return;
      }
      progressRef.current = next;
      setProgress(next);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, pattern]);

  const scene = useMemo(() => {
    if (!pattern || pattern.stitches.length < 2) return null;
    return previewScene(pattern, progress);
  }, [pattern, progress]);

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
  const done = !scene || progress >= 0.999;

  function togglePlay() {
    if (!pattern) return;
    if (playing) {
      setPlaying(false);
      return;
    }
    if (progressRef.current >= 0.999) {
      progressRef.current = 0;
      setProgress(0);
    }
    setPlaying(true);
  }

  return (
    <div className="overflow-hidden rounded-card border border-line bg-card">
      <div className="flex items-center justify-between gap-3 px-4 pt-3">
        <h2 className="font-display text-xl font-semibold">Anteprima ricamo</h2>
        <p className="text-xs text-muted">{done ? "Ricamo intero" : `Filo ${ (scene?.threadIndex ?? 0) + 1}`}</p>
      </div>
      <div className="relative">
        <svg
          viewBox={view}
          className="h-[min(68vw,420px)] w-full md:h-[520px]"
          role="img"
          aria-label="Anteprima ricamo nel telaio"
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
            strokeWidth={4}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {scene?.needle && !done && (
          <circle cx={scene.needle.x} cy={scene.needle.y} r={7} fill={scene.needle.color} stroke="#1c1915" strokeWidth={1.5} />
        )}
        </svg>
        {!scene && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted">
            Il disegno compare qui
          </p>
        )}
      </div>
      <div className="space-y-2 px-4 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="min-h-11 rounded-full bg-ink px-4 text-sm font-medium text-paper disabled:opacity-40"
            onClick={togglePlay}
            disabled={!pattern}
          >
            {playing ? "Pausa" : "Guarda come cuce"}
          </button>
          <label className="text-sm text-muted">
            Velocità
            <select
              className="ml-2 min-h-11 rounded-full border border-line bg-paper px-3 text-ink"
              value={speed}
              aria-label="Velocità del ricamo"
              onChange={(event) => setSpeed(Number(event.target.value))}
            >
              {[0.25, 0.5, 1, 2, 4].map((value) => (
                <option key={value} value={value}>
                  {value}×
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block text-sm text-muted">
          Quanto è già cucito
          <input
            className="mt-1 w-full accent-thread"
            type="range"
            min={0}
            max={1000}
            value={Math.round(progress * 1000)}
            aria-label="Quanto del ricamo è già cucito"
            disabled={!pattern}
            onChange={(event) => {
              const value = Number(event.target.value) / 1000;
              progressRef.current = value;
              setProgress(value);
              setPlaying(false);
            }}
          />
        </label>
        <p className="text-center text-xs text-muted">
          Telaio {hoopMm} mm
          {scene ? ` · ${scene.shown.toLocaleString("it-IT")} / ${scene.total.toLocaleString("it-IT")} punti` : ""}
        </p>
      </div>
    </div>
  );
}
