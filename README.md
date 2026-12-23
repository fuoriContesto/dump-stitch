# DUMP STITCH

Clone focused on the **frontend embroidery digitizer** of [dumbstitch.app](https://dumbstitch.app/).

## What’s here

- `stitchKit.js` — The complete self-contained engine extracted from the original site.
  - Exposes `window.StitchKit` with:
    - `digitize(input)` — turns an image (rgba + w/h) into stitch blocks
    - `writePES(blocks, name)`, `writeDST`, `writeJEF`, `writeEXP`, `writeVP3`, `writeXXX`
    - Many helpers for analysis, fills, satin, text, etc.
- `minimal-demo.html` — Tiny standalone page that loads an image and downloads a `.pes` file using only the engine (no auth, no backend).
- `index.html` — Original full page (for reference).

## How to try the minimal version

```bash
# Serve locally
python3 -m http.server 8080
# Open http://localhost:8080/minimal-demo.html
```

Upload a simple image (logo, cartoon, solid colors) → it calls `StitchKit.digitize` → downloads a PES file.

## Notes

- The original site also has Supabase auth, Pro features, editor, etc. Those are **not** included here.
- Digitizing quality depends heavily on the input image (simple solid-color art works best).
- This is for study / educational purposes.

## Next steps (ideas)

- Improve the demo UI (hoop preview, thread colors, stitch simulation)
- Expose more settings (density, underlay, max colors)
- Add text-to-stitch support (the engine already has `stitchText`)
- Package as a proper npm module / library
