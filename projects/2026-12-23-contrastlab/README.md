# contrastlab

WCAG 2.x colour contrast checker that runs entirely in the browser from `file://` — zero dependencies, no network calls, no console errors.

## What it does

- **Exact contrast ratio** using the WCAG relative-luminance formula, calculated live for any text/background pair.
- **Pass/fail badges** for five criteria: AA normal text (≥4.5), AAA normal text (≥7), AA large text (≥3), AAA large text (≥4.5), AA UI components (≥3).
- **Hex inputs + colour pickers** synced both ways; accepts `#rgb` and `#rrggbb` (with or without `#`).
- **Readable validation** — invalid hex shows an inline error and marks the offending input.
- **Swap button** to flip text and background.
- **Presets** — black on white, borderline pairs, orange on dark.
- **Live preview** styled with your chosen colours: large heading, body copy, small text, button and chip.
- **Copy report** — copies the ratio and all pass/fail results as plain text.
- **Remembers** the last pair in `localStorage`.

## Files

- `index.html` — page structure
- `style.css` — dark responsive UI
- `script.js` — colour maths, validation, presets, preview and persistence
- `meta.json` — gallery metadata

## Run

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8080
# http://localhost:8080/
```

## Reference ratios

| Pair | Ratio |
|------|-------|
| `#000000` on `#FFFFFF` | 21.00:1 |
| `#767676` on `#FFFFFF` | 4.54:1 (AA normal pass) |
| `#777777` on `#FFFFFF` | 4.48:1 (AA normal fail, large pass) |
| `#0000FF` on `#FFFFFF` | 8.59:1 (AAA normal pass) |
| `#FF5C35` on `#08090B` | 6.48:1 (AA normal pass) |

## License

MIT
