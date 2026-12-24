import { useMemo, useState } from "react";
import { HoopPreview } from "@/components/hoop-preview";
import {
  FLIP_X,
  ROTATE_90,
  designFromPattern,
  designFromRaster,
  layerHex,
  moveLayer,
  patternFromDesign,
  removeLayer,
  scaleMat,
  setLayerColor,
  setLayerMode,
  transformDesign,
  type SewDesign,
  type StitchMode,
} from "@/lib/embroidery/design";
import {
  DEFAULT_DIGITIZE,
  drawTextRaster,
  imageToRaster,
  sampleMarkRaster,
  type DigitizeOptions,
} from "@/lib/embroidery/digitize";
import {
  EXPORTS,
  patternStats,
  readEmbroidery,
  writeEmbroidery,
  type ExportFormat,
} from "@/lib/embroidery/edit";

type Source = "picture" | "words" | "file";

const FONTS = [
  { id: "Fraunces, serif", label: "Fraunces" },
  { id: "Georgia, serif", label: "Georgia" },
  { id: '"Outfit", sans-serif', label: "Outfit" },
  { id: '"Courier New", monospace', label: "Macchina" },
];

const MODES: Array<[StitchMode, string, string]> = [
  ["fill", "Riempi", "File di punti, per le aree grandi"],
  ["satin", "Satin", "Zigzag lucido, per i tratti sottili"],
  ["step", "Step", "Punto a passo lungo il bordo"],
  ["skip", "Skip", "Non cucire questo colore"],
];

function download(bytes: Uint8Array, filename: string) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function Studio() {
  const [source, setSource] = useState<Source>("picture");
  const [opts, setOpts] = useState<DigitizeOptions>(DEFAULT_DIGITIZE);
  const [hoopMm, setHoopMm] = useState(100);
  const [text, setText] = useState("Ciao");
  const [font, setFont] = useState(FONTS[0].id);
  const [name, setName] = useState("disegno");
  const [design, setDesign] = useState<SewDesign | null>(null);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const pattern = useMemo(() => (design ? patternFromDesign(design, opts) : null), [design, opts]);
  const stats = useMemo(() => (pattern ? patternStats(pattern) : null), [pattern]);

  function commit(next: SewDesign, message: string) {
    setDesign(next);
    setError("");
    setNote(message);
    setSelected((index) => Math.min(index, Math.max(0, next.layers.length - 1)));
  }

  async function digitizeImage(file: File) {
    setBusy(true);
    setError("");
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      await img.decode();
      const raster = imageToRaster(img, img.naturalWidth, img.naturalHeight);
      URL.revokeObjectURL(url);
      const next = designFromRaster(raster, opts);
      commit(next, "Immagine trasformata in punti. Scegli Riempi, Satin, Step o Skip per ogni colore.");
      setName(file.name.replace(/\.[^.]+$/, "") || "disegno");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossibile leggere l'immagine.");
    } finally {
      setBusy(false);
    }
  }

  function digitizeWords() {
    setBusy(true);
    setError("");
    try {
      const raster = drawTextRaster(text, font);
      const next = designFromRaster(raster, { ...opts, colors: 1, dropLightBackground: false });
      commit(next, "Testo cucito. Cambia il colore del filo prima di scaricare.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossibile cucire il testo.");
    } finally {
      setBusy(false);
    }
  }

  function digitizeSample() {
    try {
      const next = designFromRaster(sampleMarkRaster(), { ...opts, colors: 4, dropLightBackground: false });
      commit(next, "Esempio pronto. Stessi comandi di un file vero: colore, ordine, satin, step, skip.");
      setName("esempio");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Esempio non riuscito.");
    }
  }

  async function openFile(file: File) {
    setBusy(true);
    setError("");
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const opened = readEmbroidery(file.name, bytes);
      const next = designFromPattern(opened);
      commit(next, "File aperto. Riordina i fili, cambia satin / step / skip e risalva.");
      setName(file.name.replace(/\.[^.]+$/, "") || "disegno");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "File non letto.");
    } finally {
      setBusy(false);
    }
  }

  function mutate(next: SewDesign, message: string) {
    if (next === design) return;
    setDesign(next);
    setNote(message);
    setError("");
    setSelected((index) => Math.min(index, Math.max(0, next.layers.length - 1)));
  }

  function exportAs(format: ExportFormat) {
    if (!pattern) return;
    try {
      const bytes = writeEmbroidery(pattern, format);
      download(bytes, `${name || "disegno"}.${format}`);
      setNote(`Scaricato .${format}. Nessun limite e nessun account.`);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Export non riuscito.");
    }
  }

  const tooBig = !!stats && Math.max(stats.width, stats.height) > hoopMm + 0.5;

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-6 md:px-8 md:py-10">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium tracking-wide text-thread uppercase">Senza blocchi</p>
          <h1 className="font-display text-4xl leading-none font-semibold text-ink md:text-5xl">
            Dump Stitch
          </h1>
          <p className="mt-2 max-w-xl text-base text-muted">
            Immagine o parole in file per la macchina, oppure apri un ricamo già fatto e cambialo.
          </p>
        </div>
        <label className="text-sm text-muted">
          Telaio
          <select
            className="mt-1 block min-h-11 rounded-full border border-line bg-card px-4 text-ink"
            value={hoopMm}
            onChange={(event) => setHoopMm(Number(event.target.value))}
          >
            {[100, 130, 180, 200, 300].map((mm) => (
              <option key={mm} value={mm}>
                {mm} mm
              </option>
            ))}
          </select>
        </label>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,340px)_1fr]">
        <section className="rounded-card border border-line bg-card p-4 shadow-sm">
          <div className="grid grid-cols-3 gap-1 rounded-full bg-paper p-1">
            {(
              [
                ["picture", "Immagine"],
                ["words", "Parole"],
                ["file", "File"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={
                  "min-h-11 rounded-full text-sm font-medium " +
                  (source === id ? "bg-ink text-paper" : "text-muted")
                }
                onClick={() => setSource(id)}
              >
                {label}
              </button>
            ))}
          </div>

          {source === "picture" && (
            <div className="mt-4 space-y-3">
              <label className="block min-h-28 cursor-pointer rounded-2xl border border-dashed border-line bg-paper px-4 py-6 text-center text-sm text-muted">
                Trascina o scegli JPG, PNG, WEBP
                <input
                  className="sr-only"
                  type="file"
                  accept="image/*"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void digitizeImage(file);
                  }}
                />
              </label>
              <button
                type="button"
                className="min-h-11 w-full rounded-full border border-line text-sm font-medium"
                onClick={digitizeSample}
              >
                Prova con un segno di esempio
              </button>
            </div>
          )}

          {source === "words" && (
            <div className="mt-4 space-y-3">
              <textarea
                className="min-h-28 w-full rounded-2xl border border-line bg-paper p-3 text-ink"
                value={text}
                maxLength={80}
                onChange={(event) => setText(event.target.value)}
              />
              <label className="block text-sm text-muted">
                Carattere
                <select
                  className="mt-1 min-h-11 w-full rounded-full border border-line bg-paper px-4 text-ink"
                  value={font}
                  onChange={(event) => setFont(event.target.value)}
                >
                  {FONTS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="min-h-11 w-full rounded-full bg-thread text-sm font-semibold text-thread-ink"
                onClick={digitizeWords}
                disabled={busy}
              >
                Cuci il testo
              </button>
            </div>
          )}

          {source === "file" && (
            <label className="mt-4 block min-h-28 cursor-pointer rounded-2xl border border-dashed border-line bg-paper px-4 py-6 text-center text-sm text-muted">
              Apri PES, DST, JEF, EXP, VP3 o XXX
              <input
                className="sr-only"
                type="file"
                accept=".pes,.pec,.dst,.jef,.exp,.vp3,.xxx"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void openFile(file);
                }}
              />
            </label>
          )}

          {source !== "file" && (
            <fieldset className="mt-4 space-y-3 text-sm">
              <legend className="font-medium text-ink">Come cucire</legend>
              <Slider
                label="Lato lungo"
                value={opts.sizeMm}
                min={30}
                max={300}
                unit="mm"
                onChange={(sizeMm) => setOpts({ ...opts, sizeMm })}
              />
              {source === "picture" && (
                <Slider
                  label="Colori max"
                  value={opts.colors}
                  min={0}
                  max={10}
                  unit=""
                  format={(count) => (count === 0 ? "Auto" : String(count))}
                  onChange={(colors) => setOpts({ ...opts, colors })}
                />
              )}
              <Slider
                label="Distanza file"
                value={opts.rowSpacingMm}
                min={0.3}
                max={1.2}
                step={0.05}
                unit="mm"
                onChange={(rowSpacingMm) => setOpts({ ...opts, rowSpacingMm })}
              />
              <label className="flex min-h-11 items-center justify-between gap-3">
                <span>Sottopunto</span>
                <input
                  type="checkbox"
                  checked={opts.underlay}
                  onChange={(event) => setOpts({ ...opts, underlay: event.target.checked })}
                />
              </label>
              {source === "picture" && (
                <label className="flex min-h-11 items-center justify-between gap-3">
                  <span>Togli sfondo chiaro</span>
                  <input
                    type="checkbox"
                    checked={opts.dropLightBackground}
                    onChange={(event) =>
                      setOpts({ ...opts, dropLightBackground: event.target.checked })
                    }
                  />
                </label>
              )}
            </fieldset>
          )}

          {error && <p className="mt-3 text-sm text-thread">{error}</p>}
          {note && !error && <p className="mt-3 text-sm text-ok">{note}</p>}
        </section>

        <section className="space-y-4">
          <HoopPreview pattern={pattern} hoopMm={hoopMm} />
          {stats && (
            <p className="text-sm text-muted">
              {stats.stitches.toLocaleString("it-IT")} punti · {stats.colors} fili ·{" "}
              {stats.width.toFixed(0)} × {stats.height.toFixed(0)} mm
              {tooBig ? " · più grande del telaio scelto" : ""}
            </p>
          )}

          {design && design.layers.length > 0 && (
            <div className="rounded-card border border-line bg-card p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-semibold">Fili, in ordine di cucitura</h2>
                <div className="flex flex-wrap gap-2">
                  <ToolButton onClick={() => mutate(transformDesign(design, scaleMat(0.9)), "Ridotto del 10%.")}>
                    −10%
                  </ToolButton>
                  <ToolButton onClick={() => mutate(transformDesign(design, scaleMat(1.1)), "Ingrandito del 10%.")}>
                    +10%
                  </ToolButton>
                  <ToolButton onClick={() => mutate(transformDesign(design, ROTATE_90), "Ruotato di 90°.")}>
                    Ruota
                  </ToolButton>
                  <ToolButton onClick={() => mutate(transformDesign(design, FLIP_X), "Specchiato in orizzontale.")}>
                    Specchia
                  </ToolButton>
                </div>
              </div>
              <ul className="space-y-3">
                {design.layers.map((layer, index) => (
                  <li
                    key={`${layer.name}-${index}`}
                    className={
                      "rounded-2xl border p-3 " +
                      (selected === index ? "border-ink bg-paper" : "border-line") +
                      (layer.mode === "skip" ? " opacity-60" : "")
                    }
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="min-h-11 flex-1 text-left text-sm"
                        onClick={() => setSelected(index)}
                      >
                        <span className="font-medium">{index + 1}. {layer.name}</span>
                        <span className="mt-0.5 block text-muted">
                          {layer.mode === "skip" ? "Non cucito" : "In coda di cucitura"}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="min-h-11 min-w-11 rounded-full border border-line text-sm"
                        aria-label="Cuci questo colore prima"
                        disabled={index === 0}
                        onClick={() => {
                          mutate(moveLayer(design, index, -1), "Questo filo si cuce prima.");
                          setSelected(index - 1);
                        }}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="min-h-11 min-w-11 rounded-full border border-line text-sm"
                        aria-label="Cuci questo colore dopo"
                        disabled={index === design.layers.length - 1}
                        onClick={() => {
                          mutate(moveLayer(design, index, 1), "Questo filo si cuce dopo.");
                          setSelected(index + 1);
                        }}
                      >
                        ↓
                      </button>
                      <input
                        aria-label={`Colore ${layer.name}`}
                        type="color"
                        value={layerHex(layer)}
                        className="h-11 w-14 cursor-pointer rounded-full border border-line bg-card"
                        onChange={(event) =>
                          mutate(setLayerColor(design, index, event.target.value), "Colore del filo aggiornato.")
                        }
                      />
                    </div>
                    <div className="mt-2 grid grid-cols-4 gap-1" role="group" aria-label="Come si cuce questo colore">
                      {MODES.map(([mode, label, hint]) => (
                        <button
                          key={mode}
                          type="button"
                          title={hint}
                          aria-pressed={layer.mode === mode}
                          className={
                            "min-h-11 rounded-full text-sm font-medium " +
                            (layer.mode === mode ? "bg-ink text-paper" : "border border-line text-ink")
                          }
                          onClick={() => {
                            setSelected(index);
                            mutate(setLayerMode(design, index, mode), `${layer.name}: ${label}.`);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="mt-3 min-h-11 rounded-full border border-line px-4 text-sm"
                onClick={() => mutate(removeLayer(design, selected), "Filo tolto dal disegno.")}
                disabled={design.layers.length < 2}
              >
                Togli il filo selezionato
              </button>
            </div>
          )}

          <div className="rounded-card border border-line bg-card p-4">
            <label className="text-sm text-muted">
              Nome file
              <input
                className="mt-1 min-h-11 w-full rounded-full border border-line bg-paper px-4 text-ink"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {EXPORTS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={!pattern || !stats?.stitches}
                  className="min-h-14 rounded-2xl bg-ink px-3 text-paper disabled:opacity-40"
                  onClick={() => exportAs(item.id)}
                >
                  <span className="block text-sm font-semibold">{item.label}</span>
                  <span className="block text-xs text-paper/80">{item.hint}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  format?: (value: number) => string;
  onChange: (value: number) => void;
}) {
  const shown = format ? format(value) : step < 1 ? value.toFixed(2) : String(value);
  return (
    <label className="block">
      <span className="flex justify-between text-muted">
        <span>{label}</span>
        <span>
          {shown}
          {unit ? ` ${unit}` : ""}
        </span>
      </span>
      <input
        className="mt-1 w-full accent-thread"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function ToolButton({
  children,
  onClick,
}: {
  children: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="min-h-11 rounded-full border border-line px-3 text-sm"
      onClick={onClick}
    >
      {children}
    </button>
  );
}
