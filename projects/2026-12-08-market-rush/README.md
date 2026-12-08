# Market Rush

A 60-second arcade game about running one stall in a busy market. A customer
walks up, asks for one item, and their patience bar starts draining. Tap the
right thing on your shelf before it empties.

Daily build for **8 December 2026**.

## Play it

Open `index.html` in a browser — no build step, no server, no network calls.
It works straight from `file://` and from GitHub Pages.

## How it plays

- Each customer asks for one item out of eight: charger, shirt, cooking oil,
  phone case, sneakers, cocoa beans, bicycle, blender.
- Your shelf holds six slots. Some are stocked, some are **sold out**. Tap the
  item the customer named.
- **Right tap** → cash, a growing combo, and the next customer arrives faster.
- **Wrong tap** → a strike, screen shake, combo reset.
- **Patience bar empties** → a strike, no money, combo reset.
- **Three strikes** end the round early.
- The round is 60 seconds. Score = cash earned; combos multiply it
  (x2 at 3 in a row, x3 at 6, x4 at 9).
- Three waves — **Open**, **Busy**, **Rush hour** — shrink patience, shrink the
  gap between customers and add another distractor to the shelf.

## Controls

| Input | Action |
|---|---|
| Tap / click a shelf item | Serve that item |
| `1` – `6` | Serve the matching shelf slot |
| `Space` / `Enter` | Start, or restart from the results screen |
| `P` / `Esc` | Pause and resume |
| `R` | Restart the round |
| Losing focus | Auto-pause |

## Technical notes

- One `<canvas>`, rendered by hand — the customer, the patience bar, the
  shelves, the item icons, the wave banner, the floating `+₦` and the spark
  particles are all drawn in code with the 2D context.
- Device-pixel-ratio aware, so lines and text stay crisp on a phone and a
  laptop. The shelf re-lays out to 3 columns on a wide screen and 2 on a
  narrow one.
- Pointer events, so mouse, touch and pen all work with the same handler.
- Web Audio bleeps generated in code — no audio files, no network requests.
- `prefers-reduced-motion` is respected: no screen shake and no particles.
- High score in `localStorage` under `marketrush.best.v1`, shown on the start
  screen and on the results screen.
- Zero dependencies. `index.html` + `style.css` + `script.js`.

## Files

| File | What it is |
|---|---|
| `index.html` | Markup: HUD, canvas, overlay cards, rules section |
| `style.css` | Dark palette matching the Daily Builds gallery, responsive layout |
| `script.js` | Game loop, rendering, input, audio, state |
| `meta.json` | Gallery metadata |
