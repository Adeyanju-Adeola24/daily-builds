# Daily Builds

**One small, genuinely useful thing shipped every single day** — original code,
no templates, live on GitHub Pages.

Live gallery: **https://adeyanju-adeola24.github.io/daily-builds/**

Each build lives in `projects/YYYY-MM-DD-slug/` and is completely self-contained:
open `projects/<slug>/index.html` and it just works.

## How it works

- A scheduled agent picks one idea per day
- Builds it properly — responsive, accessible, no console errors, tested
- Writes it into `projects/`, regenerates the gallery, commits and pushes
- GitHub Pages rebuilds and the build goes live automatically

```bash
node build-gallery.mjs      # regenerate index.html + the table below
```

<!-- BUILD-LOG:START -->
| Date | Build | What it does | Stack |
|---|---|---|---|
| 2027-01-01 | [typerace](projects/2027-01-01-typerace/) | Typing speed test with 15/30/60s and full-passage modes — live WPM, accuracy, consistency and personal bests. | `game` `vanilla-js` `localstorage` `utility` |
| 2027-01-01 | [secretscan](https://github.com/Adeyanju-Adeola24/secretscan) | Zero-dependency Node.js CLI that finds hard-coded keys, tokens and passwords before they get pushed — 9 rule families, entropy scan, masking, git-history mode and 27 tests. | `cli` `security` `node` `devtools` |
| 2026-12-31 | [reviseplan](projects/2026-12-31-reviseplan/) | Turn exam date, topics and confidence ratings into a day-by-day revision timetable with spaced repeats — CSV and .ics export. | `learning` `vanilla-js` `localstorage` `utility` |
| 2026-12-31 | [snapkeep](https://github.com/Adeyanju-Adeola24/snapkeep) | Zero-dependency Node.js CLI for local snapshot backups with a content-addressed store — snap, diff, restore, verify and prune, with 196 test assertions. | `cli` `devtools` `node` `backup` |
| 2026-12-29 | [2026-12-29-plotpad](projects/2026-12-29-plotpad/) | Browser CSV/TSV to SVG chart tool — paste or load local data, pick columns, render line/bar/scatter charts inline. Zero dependencies, works offline. |  |
| 2026-12-29 | [plotpad](https://github.com/Adeyanju-Adeola24/daily-builds) | Browser CSV/TSV to SVG chart tool — paste or load local data, pick columns, render line/bar/scatter charts inline. Zero dependencies, works offline. | `data` `visualization` `browser` `csv` `chart` `svg` |
| 2026-12-29 | [dirdiff](https://github.com/Adeyanju-Adeola24/dirdiff) | Zero-dependency Node.js CLI that compares two directory trees — added, removed, changed, type-changed and unchanged, table or JSON output, 18 tests. | `cli` `devtools` `node` |
| 2026-12-28 | [tablesplit](projects/2026-12-28-tablesplit/) | Split a bill item by item — who shared each dish, service charge, tip, per-person totals and a minimal who-pays-whom settlement. | `utility` `money` `vanilla-js` `localstorage` |
| 2026-12-28 | [logdigest](https://github.com/Adeyanju-Adeola24/logdigest) | Zero-dependency Node.js CLI that summarises Apache/Nginx and JSON-lines access logs: top paths, IPs, user agents, status classes, error rate, bytes and busiest UTC hour. Table or JSON output, 30 tests. | `cli` `devtools` `node` `logs` |
| 2026-12-27 | [habitheat](projects/2026-12-27-habitheat/) | Track daily habits on a 12-week heatmap — tick today or any past day, with streaks and a 30-day rate. | `data` `utility` `vanilla-js` `localstorage` |
| 2026-12-27 | [markpad](projects/2026-12-27-markpad/) | Write Markdown and see a safe live preview, with a toolbar, word count, copy HTML and download .md. | `content` `devtool` `vanilla-js` `localstorage` |
| 2026-12-27 | [unitcast](projects/2026-12-27-unitcast/) | Convert length, mass, temperature, time, area, volume, speed and data units instantly, with a full table. | `utility` `vanilla-js` `localstorage` |
| 2026-12-26 | [balancelab](projects/2026-12-26-balancelab/) | Balance chemical equations offline: smallest whole-number coefficients, atom tally and exact working. | `learning` `chemistry` `vanilla-js` `utility` |
| 2026-12-26 | [linkrot](https://github.com/Adeyanju-Adeola24/linkrot) | Zero-dependency Node.js CLI that checks a static site folder for broken internal links and missing anchors. File:line reports, table or JSON output. 43 tests. | `cli` `devtools` `node` `html` |
| 2026-12-25 | [timeoverlap](projects/2026-12-25-timeoverlap/) | Plan meetings across time zones: add people, set their working hours and see overlapping windows for the next 48 hours on a visual timeline. | `utility` `vanilla-js` `timezone` `planner` |
| 2026-12-25 | [churnmap](https://github.com/Adeyanju-Adeola24/churnmap) | Zero-dependency Node.js CLI that summarises a git repository's change hotspots from git log --numstat: per-file commits, added/deleted lines, top hotspots, author share. 65 tests. | `cli` `git` `devtools` `node` |
| 2026-12-24 | [subnetlab](projects/2026-12-24-subnetlab/) | IPv4 CIDR calculator and subnet splitter: network, broadcast, mask, wildcard, host range, bit-level binary view, live validation and split by count or prefix — offline. | `devtool` `vanilla-js` `networking` `utility` |
| 2026-12-24 | [dupehound](https://github.com/Adeyanju-Adeola24/dupehound) | Zero-dependency Node.js CLI that finds duplicate files by grouping on size then SHA-256, reports every duplicate group and wasted bytes, never deletes anything. 45 tests. | `cli` `devtools` `node` `utility` |
| 2026-12-23 | [contrastlab](projects/2026-12-23-contrastlab/) | WCAG colour contrast checker — exact ratio, AA/AAA pass badges for normal text, large text and UI components, presets and a live preview. Runs offline. | `accessibility` `devtool` `vanilla-js` `color` `wcag` |
| 2026-12-23 | [cronnext](projects/2026-12-23-cronnext/) | Turn a cron expression into plain English and see the next 10 run times in any timezone. Supports 5-field and 6-field (seconds) syntax, field breakdown, presets and copy buttons — runs offline. | `devtool` `vanilla-js` `cron` `time` `utility` |
| 2026-12-23 | [posbook](projects/2026-12-23-posbook/) | Offline daily cash book for POS agents and small traders — track float, transactions, fees, expected vs counted cash, shortages and profit. | `utility` `vanilla-js` `localstorage` `small-business` `finance` |
| 2026-12-23 | [csvdiff](https://github.com/Adeyanju-Adeola24/csvdiff) | Zero-dependency Node.js CLI that diffs two CSV files by a key column — added, removed, changed and unchanged rows, table or JSON output, real CSV quoting and CRLF handling. 31 passing tests. | `cli` `data` `node` `devtools` `csv` |
| 2026-12-23 | [recall](https://github.com/Adeyanju-Adeola24/recall) | Spaced-repetition study platform: zero-dependency Node HTTP API, SQLite storage, SM-2-style scheduler, responsive web app and CLI sharing one database. 57 automated tests, 125 browser checks. | `fullstack` `study` `node` `sqlite` `api` `cli` |
| 2026-12-22 | [uptime-api](projects/2026-12-22-uptime-api/) | Zero-dependency Node.js HTTP API that wraps uptime monitoring results — health, latest status, flip history and batch ingest from statuspage. | `backend` `api` `node` `monitoring` `http` |
| 2026-12-22 | [cert-monitor](https://github.com/Adeyanju-Adeola24/cert-monitor) | Zero-dependency Node.js CLI and HTTP API that checks TLS certificate expiry for domains — days remaining, severity levels, certificate details, bulk checks. 13 passing tests. | `cli` `backend` `security` `node` `tls` `monitoring` |
| 2026-12-21 | [Uptime Alerts](projects/2026-12-21-uptime-alerts/) | Desktop notifications when monitored endpoints flip up or down. Flip detection, quiet hours, alert history. Works from file://. | `devtool` `vanilla-js` `localstorage` `notifications` `monitoring` |
| 2026-12-21 | [ssl-scan](https://github.com/Adeyanju-Adeola24/ssl-scan) | Zero-dependency Node.js SSL/TLS security scanner — certificate expiry, TLS versions, cipher suites, weak configurations, self-signed detection, bulk scanning, HTTP API and CLI. Inspired by ksanyok/ssl-checker (MIT). | `backend` `security` `cli` `node` `crypto` `monitoring` |
| 2026-12-20 | [Status](projects/2026-12-20-statuspage/) | Endpoint uptime dashboard — up/down status, response time, last checked and 24-hour uptime, vanilla JS. | `devtool` `vanilla-js` `localstorage` |
| 2026-12-19 | [lookout](https://github.com/Adeyanju-Adeola24/lookout) | Continuous exposure monitor for authorised targets — asset inventory, exposure checks (TLS cert expiry, HSTS, CSP, exposed paths) and differential alerting. Zero npm dependencies. | `backend` `security` `cli` `node` `sqlite` `monitoring` |
| 2026-12-18 | [HigherLower](projects/2026-12-18-higherlower/) | Call the next card higher or lower. The game computes the true probability from the cards left in the shoe, pays you more for the riskier call, and shows the odds you left on the table. | `game` `probability` `canvas` `vanilla-js` |
| 2026-12-17 | [SchemaScope](projects/2026-12-17-schemascope/) | Paste your CREATE TABLE statements. See an ER diagram of your database and a scored review of missing keys, unindexed foreign keys and other schema mistakes. | `dev-tool` `database` `data-visualiser` `vanilla-js` |
| 2026-12-16 | [CropWatch](projects/2026-12-16-cropwatch/) | Drop a photo, drag the crop, and see the pixel size, print size and real file size before you save. | `utility` `vanilla-js` `canvas` |
| 2026-12-15 | [tapeline](https://github.com/Adeyanju-Adeola24/tapeline) | Webhook receiver that verifies HMAC signatures, rejects duplicate deliveries with an idempotency key and lets you replay what arrived. | `backend` `api` `webhooks` `security` `node` `sqlite` |
| 2026-12-14 | [Join Lab](projects/2026-12-14-joinlab/) | Step through an SQL join one row at a time and watch the result table fill in — with the SQL written for you. | `learning` `sql` `databases` `developer-tools` `vanilla-js` |
| 2026-12-13 | [API Docs](projects/2026-12-13-apidocs/) | Drop an OpenAPI or Swagger file and read it as a real reference — parameters, request bodies, responses, auth and copyable curl examples. | `developer-tools` `openapi` `swagger` `documentation` `vanilla-js` |
| 2026-12-12 | [envdiff](https://github.com/Adeyanju-Adeola24/envdiff) | Command-line tool that compares two environment files and shows every key as added, removed, changed or unchanged — without ever printing a secret. | `cli` `devtools` `node` `security` `ci` |
| 2026-12-11 | [Regex Lab](projects/2026-12-11-regexlab/) | Test a regular expression, see every match highlighted, and read the pattern back in plain English — entirely in your browser. | `developer-tools` `regex` `vanilla-js` `learning` |
| 2026-12-10 | [Changelog Forge](projects/2026-12-10-changelog-forge/) | Paste a git log and get a versioned Keep a Changelog Markdown file plus a GitHub-style preview. | `generator` `developer-tools` `markdown` `vanilla-js` |
| 2026-12-09 | [SpendScope](projects/2026-12-09-spendscope/) | Paste a CSV of transactions and get a clear spending board: totals, category charts, weekday patterns, biggest expenses. | `data` `canvas` `vanilla-js` `csv` |
| 2026-12-08 | [Market Rush](projects/2026-12-08-market-rush/) | 60-second arcade game: serve each market customer the right item before their patience runs out. | `game` `canvas` `vanilla-js` `localstorage` |
| 2026-12-07 | [Prompt Lab](projects/2026-12-07-prompt-lab/) | Write, measure and improve AI prompts offline: token and cost estimates, a structure checklist, versions and a diff. | `ai` `utility` `vanilla-js` `localstorage` |
| 2026-12-06 | [EkitiMarket](https://github.com/Adeyanju-Adeola24/ekitimarket) | Full-stack marketplace for local businesses: Express API, SQLite database, storefront and admin dashboard. | `fullstack` `backend` `api` `express` `sqlite` |
| 2026-12-06 | [SalesPulse](https://github.com/Adeyanju-Adeola24/salespulse) | Command-line tool that turns a sales CSV into revenue, best sellers, weekday patterns and a restock list. | `cli` `data-pipeline` `node` `csv` `reporting` |
| 2026-12-05 | [Revision Sprint](projects/2026-12-05-revision-sprint/) | Study timer plus spaced-repetition flashcards that work offline. Everything stays in your browser. | `learning` `utility` `vanilla-js` `localstorage` |
| 2026-12-04 | [Invoice Generator](projects/2026-12-04-invoice-generator/) | Build a clean invoice, add line items, apply VAT, then print it to PDF. Nothing leaves your browser. | `utility` `generator` `vanilla-js` `localstorage` |
| 2026-12-04 | [TinyLedger API](https://github.com/Adeyanju-Adeola24/tinyledger-api) | Zero-dependency REST API for tracking freelance income and expenses. Node built-ins only, SQLite storage. | `backend` `api` `node` `sqlite` |
<!-- BUILD-LOG:END -->
