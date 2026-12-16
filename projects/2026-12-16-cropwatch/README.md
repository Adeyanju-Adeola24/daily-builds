# CropWatch

**See exactly what the crop keeps — before you save it.**

Drop a photo in, drag the crop, and read the numbers that actually matter:
the crop's pixel size, its print size at 300 DPI, the megapixels, how much
of the original survives, and the real size of the file you are about to
write. Everything runs in the browser. The image never leaves the device.

Live: <https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-16-cropwatch/index.html>

## The idea

Every phone photo editor hides the part that matters: what survives the
crop. You make a "4:5" crop, export it, and then find out the short edge
is 214 pixels — too small to print at 4×6, and smaller than the one you
already had.

CropWatch puts those numbers next to the crop while you are still moving
it, and tells you the truth when the selection is too small.

## What it does

- **Drop, pick or paste an image** — JPEG, PNG, WebP, GIF and AVIF all work
  because the browser decodes them. No upload, no server, no network call.
- **A live crop rectangle** with the image dimmed outside the selection.
  Eight handles: four corners and four edges.
- **Aspect presets** — free, 1:1, 4:5, 3:2, 16:9, 9:16, 3:4, 5:7, 4:3, plus
  a custom ratio you type in (`2.35:1`).
- **Live numbers** — crop pixels, print size at your chosen DPI,
  megapixels, percentage of the original, the ratio in its simplest form,
  and the measured size of the exported file.
- **An honest resolution warning** — too small for a 4×6 print (and by how
  many pixels), or fine for 300 DPI print, or larger than the source and
  therefore upscaled rather than sharper.
- **Zoom and pan** — scroll or pinch from 1× to 8×, drag to pan, with a
  reset button. The crop stays pinned to the same part of the image.
- **Safe-area guides** — rule of thirds and a centred circle, drawn over
  the crop and again over the output preview.
- **Export settings** — JPEG, PNG or WebP, quality 10–100, and a
  background colour for the formats that have no transparency.
- **A real export** — *Download crop* writes the file at the requested
  format, size and quality; *Copy PNG* puts it on the clipboard when the
  browser allows it, and says so plainly when it does not.
- **Keyboard control** — arrow keys move the crop by one pixel, Shift plus
  arrow by ten, keys 1–8 pick a resize handle, Escape releases it.

## Files

```
index.html   the page
style.css    the dark gallery styling
script.js    the whole tool
meta.json    gallery metadata
```

## Run it

Open `index.html` straight from disk — it works from `file://` with no
build step, no server and no dependencies.

```bash
python3 -m http.server 8123 --bind 127.0.0.1
# then open http://127.0.0.1:8123/projects/2026-12-16-cropwatch/index.html
```

## Privacy

The image is decoded with the browser's own image decoder, cropped on a
`<canvas>` and encoded with `canvas.toBlob()`. Nothing is uploaded, and
the page makes no network request at runtime. `localStorage` keeps only
your last aspect preset, export format, quality and guide toggles —
never the image.

---

A daily build by Adeyanju Adeola — 2026-12-16.
