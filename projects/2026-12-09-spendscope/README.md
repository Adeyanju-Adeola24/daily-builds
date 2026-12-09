# SpendScope

Paste a CSV of transactions, get a clear answer to "where did the money go?".
Totals, spend by category, a daily trend, weekday patterns and your five
biggest expenses — drawn in the browser, with nothing uploaded anywhere.

Daily build for **9 December 2026**.

## Use it

Open `index.html` in a browser — no build step, no server, no network calls.
Works from `file://` and from GitHub Pages.

1. Press **Load sample data** to see the board immediately (400 sample rows).
2. Or paste CSV into the box, or drop a `.csv` file onto the drop zone.
3. Press **Build the board**.
4. If a column was not recognised, pick it in the column mapping and press
   **Rebuild with this mapping**.

## What it understands

- **Delimiters** — comma, semicolon, tab and pipe are detected automatically.
- **Messy files** — UTF-8 BOM, CRLF line endings, blank lines, quoted fields
  containing the delimiter or a newline, and trailing commas are all handled.
- **Columns** — `date` (`day`, `posted`), `description` (`merchant`, `note`,
  `memo`, `payee`), `amount` (`total`, `price`, `value`, `cost`) and
  `category` (`type`, `group`, `tag`). Matching is case-insensitive; anything
  ambiguous is exposed as a dropdown rather than guessed.
- **Money** — `1,250.00`, `1250`, `₦1250.5`, `(250)` and `1.250,00` all parse.
  Everything is held as integer kobo, so no float drift.
- **Dates** — `YYYY-MM-DD`, `DD/MM/YYYY`, `DD-MM-YYYY` and `9 Nov 2026`.
- **Signed files** — negative amounts are treated as income and left out of
  the spend totals. The number of excluded rows is reported under the table.

Rows that cannot be read are skipped and counted, never silently dropped and
never a crash.

## The board

| Piece | What it shows |
|---|---|
| Tiles | Total spend, transaction count, average transaction, biggest expense, date range |
| Spend by category | Horizontal bars with share percentages, top 8 plus an *Other* bucket |
| Spend by day | Columns per day, switched to weekly buckets when the range is over 40 days |
| Weekday pattern | Monday to Sunday, weekends highlighted |
| Five biggest expenses | With hover linking back to the category bar |
| Transactions | Sortable by date, amount or description; first 100 rows rendered |
| Filter chips | One per category plus *All*, filtering every chart and the table |

## Privacy

There is no `fetch`, no CDN, no analytics and no API key. The only thing
written to `localStorage` is your column mapping and the last category filter
you picked — never the money itself.

## Technical notes

- Three `<canvas>` charts, hand-drawn, device-pixel-ratio aware, redrawn on
  resize, with hover/tap tooltips.
- Chart hover and the biggest-expenses list are linked: hovering a row
  highlights its category bar.
- Dark palette matching the Daily Builds gallery, responsive from 320px with
  no horizontal scroll, `prefers-reduced-motion` respected.
- Zero dependencies. `index.html` + `style.css` + `script.js`.

## Files

| File | What it is |
|---|---|
| `index.html` | Markup: input panel, mapping controls, tiles, charts, list, table |
| `style.css` | Dark palette, responsive grid, chips, table and chart card styling |
| `script.js` | CSV parser, column detection, kobo money, aggregation, charts, events |
| `meta.json` | Gallery metadata |
