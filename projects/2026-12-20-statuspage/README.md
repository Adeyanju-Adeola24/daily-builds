# Status

Endpoint uptime dashboard: ping the endpoints you own and read a public up/down page with response time, last checked and 24-hour uptime.

Live: <https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-20-statuspage/index.html>

## What it does

- **Endpoint checker** — polls every URL in `config/targets.json` (HTTP GET, with a per-request timeout).
- **Status dashboard** — each endpoint renders as up or down with response time, HTTP status, last checked time and 24-hour uptime percentage.
- **Auto-refresh** — polls on the interval from `config/targets.json` (default 60 s) and updates the page without reloading. Pauses while the tab is in the background.
- **Mobile-first** — single column on phones, multiple columns on desktop; no horizontal scroll at 320–1280 px.
- **Offline-first** — works from `file://`; results are kept in `localStorage` so the last-known status still shows when the network is down.
- **No dependencies, no backend, no API key** — vanilla HTML/CSS/JS.

## Files

```
index.html      the page
style.css       dark gallery styling (mobile first)
app.js          polling, uptime maths, localStorage cache, rendering
config/targets.json   endpoints, poll interval and request timeout
meta.json       gallery metadata
README.md       this file
build-gallery-entry.md    short entry for the daily-builds gallery
```

## Configure

Edit `config/targets.json`:

```json
{
  "pollIntervalMs": 60000,
  "timeoutMs": 8000,
  "targets": [
    { "name": "Homepage", "url": "https://example.com/", "method": "GET" }
  ]
}
```

- `pollIntervalMs` — how often every target is polled (default 60 000 ms).
- `timeoutMs` — per-request timeout (default 8 000 ms).
- `targets` — `name`, `url` and `method` for each endpoint you own.

## Run it

Open `index.html` from disk, or serve it with any static server:

```bash
python3 -m http.server 8123 --bind 127.0.0.1
# http://127.0.0.1:8123/projects/2026-12-20-statuspage/index.html
```

## How it works

Each poll measures response time with `performance.now()` and treats any 2xx/3xx response as up; network errors, timeouts and 4xx/5xx responses count as down. Results are stored per endpoint in `localStorage` under `statuspage:v1`; history older than 24 hours is dropped and uptime is `up checks ÷ total checks in the window × 100`. The page only ever talks to the targets you configure.

## Privacy

No cookies, no tracking, no analytics. `localStorage` holds only your last-known results — never anything else.

---

A daily build by Adeyanju Adeola — 2026-12-20.
