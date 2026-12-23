# cronnext

Turn a cron expression into plain English and see the next 10 run times in any timezone. Runs entirely in the browser from `file://` — no dependencies, no network calls, no console errors.

## What it does

- **5-field and 6-field support** — `minute hour day-of-month month weekday`, or add `seconds` at the front for 6-field expressions.
- **Plain-English explanation** — e.g. `0 9 * * 1-5` → "At 09:00, Monday through Friday."
- **Per-field breakdown** — shows each field's raw value, what it means, and its allowed range.
- **Next 10 runs** — calculated with real cron semantics, including day-of-month OR day-of-week when both are restricted.
- **Timezone picker** — any IANA timezone supported by the browser's `Intl` API, plus local time.
- **Presets** — common schedules such as every 15 minutes, weekdays at 09:00, daily midnight and every 30 seconds.
- **Readable errors** — an invalid expression names the offending field (e.g. "Minute: value 60 is out of range (0–59)").
- **Copy buttons** — copy the expression, description or the list of upcoming runs.

## Files

- `index.html` — page structure
- `style.css` — dark responsive UI
- `script.js` — parser, describer, next-run calculator and UI wiring
- `meta.json` — gallery metadata

## Run

Open `index.html` directly in a browser, or serve the folder:

```bash
python3 -m http.server 8080
# http://localhost:8080/
```

## Syntax notes

- `*` any value · `5` exact · `1,3,5` list · `1-5` range · `*/10` every 10 units · `2-20/3` every 3rd in range.
- Month names `JAN–DEC` and weekday names `SUN–SAT` are accepted.
- Weekday `0` and `7` both mean Sunday.
- When both day-of-month and day-of-week are set (not `*`), the run happens when **either** matches, as in standard cron.

## License

MIT
