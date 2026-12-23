# posbook

An offline daily cash book for POS agents and small traders. Track the opening float, every cash movement, fees and commissions, then compare expected cash with what you actually count at close — so shortages show up the same day instead of at month-end.

No account, no server, no network calls. Open `index.html` in any modern browser, on a phone or laptop, and your records stay in that browser's local storage.

## Why

A typical POS day mixes cash withdrawals, customer transfers, airtime, bill payments, float top-ups and small expenses. A notebook tells you what happened, but not whether the cash in the box matches it. posbook separates:

- **Cash in the box** — what should be there right now.
- **Profit** — fees and commissions earned, minus business expenses.
- **Variance** — counted cash minus expected cash, flagged as Balanced, Over or Short.

## What it does

- **Day book** — pick any date with the arrows or date input; *Today* jumps back.
- **Cash check** — enter opening cash and counted cash; see expected cash, variance and a status badge update live.
- **Transactions** — add, edit and delete entries with inline delete confirmation:
  - Cash withdrawal (you gave cash)
  - Customer transfer (you collected cash and sent from your bank)
  - Airtime / data (customer paid cash)
  - Bill payment (customer paid cash)
  - Business expense (cash paid out)
  - Cash top-up / float in
  - Cash removed / float out
- **Fees / commission** — optional fee with a "Fee collected in cash" checkbox. Each transaction form previews its cash effect and profit before you save.
- **Carry-over** — a new day suggests the previous day's counted cash (or expected cash if it was not counted) as its opening float.
- **History** — every recorded day with opening, cash in/out, expected, counted, variance and net profit; open any day in one click.
- **CSV export** — current day or all days, with proper quoting and CRLF rows for spreadsheets.
- **Backup / restore** — download all days as JSON and restore on the same or another device. Backups are validated before anything is replaced.
- **Erase all** — two-step confirmed clear of all local data.
- **Responsive & accessible** — real labels, keyboard operable, visible focus, 320px+ layouts, reduced-motion support, works from `file://`.

## How the numbers work

| Type | Cash effect | Profit effect |
| --- | --- | --- |
| Cash withdrawal | − amount (+ fee if fee is cash) | + fee |
| Customer transfer | + amount (+ fee if fee is cash; on by default) | + fee |
| Airtime / data | + amount (+ fee if fee is cash) | + fee |
| Bill payment | + amount (+ fee if fee is cash) | + fee |
| Business expense | − amount | − amount |
| Cash top-up | + amount | none |
| Cash removed | − amount | none |

- **Expected cash** = opening cash + cash in − cash out.
- **Variance** = counted cash − expected cash. `0` is Balanced; positive is Over; negative is Short.
- **Net profit** = fees/commissions − business expenses.
- Float top-ups and removals move cash between your pocket/bank and the box; they are not income or expenses.

## Use it

Open `index.html` directly, or serve the folder:

```bash
cd projects/2026-12-23-posbook
python3 -m http.server 8080
# http://127.0.0.1:8080/
```

On a phone, open the same page and use **Backup** at the end of the day. Everything runs locally; there is nothing to install.

## Data and backup

- Data is stored in this browser's `localStorage` under `posbook:v1`.
- It is per browser, per device. Clearing site data, using private mode or switching browsers loses the book — **download a Backup regularly**.
- Backup files look like `posbook-backup-YYYY-MM-DD.json`. Keep them private: they contain your business records.
- CSV export is for spreadsheets; notes beginning with `=`, `+`, `-` or `@` are prefixed with `'` to avoid spreadsheet formula injection.
- If storage is blocked, posbook still works for the session and shows a banner.

## Files

- `index.html` — semantic page structure
- `style.css` — dark responsive design matching the daily-builds gallery
- `script.js` — state, scheduling math, validation, CSV/backup, rendering and events
- `meta.json` — gallery metadata
- `README.md` — this file

## Verified

169 functional Playwright browser checks covering the full flow — transaction maths, fees in/out of cash, opening carry-over, counted/variance states, validation and focus handling, editing, inline delete confirm, localStorage reload, history, CSV quoting/CRLF/formula guarding, backup/restore including invalid files, erase confirmation, keyboard tab switching and zero console errors — plus 12 multi-width overflow checks at 320/360/390/768/1024/1280 and a `file://` run.

## License

MIT © 2026 Adeyanju Adeola
