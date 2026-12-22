# Uptime Alerts

Desktop notifications when your monitored endpoints flip up or down.
Pairs with the [statuspage](https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-20-statuspage/) dashboard — reads its localStorage results and alerts on state changes.

Zero dependencies — vanilla HTML/CSS/JS. Works from `file://`.

## Features

| Feature | Description |
|---------|-------------|
| **Flip detection** | Only alerts when an endpoint changes state (up→down or down→up), not on every poll |
| **Desktop notifications** | Uses the Browser Notifications API with graceful permission flow |
| **Quiet hours** | Optional mute window (e.g. 22:00–08:00) stored in localStorage |
| **Alert history** | Every flip recorded with timestamp, old→new state, and quiet-hours flag |
| **Offline-first** | Works from `file://`; all state in localStorage |
| **No dependencies** | No backend, no API keys, no tracking |

## Files

```
index.html      the page
style.css       dark gallery styling (mobile first)
app.js          polling, flip detection, notifications, quiet hours, rendering
build-gallery-entry.md    short entry for the daily-builds gallery
meta.json       gallery metadata
README.md       this file
```

## How it works

1. Open `index.html` (or serve it with any static server).
2. Click **Enable Notifications** to grant permission.
3. Optionally set **Quiet Hours** to suppress alerts during a time window.
4. The page polls the statuspage results in localStorage every 30 seconds.
5. When an endpoint changes state (up→down or down→up), a desktop notification fires and the flip is added to the alert history.

The statuspage dashboard writes results to `localStorage` under key `statuspage-results-v1`. Uptime Alerts reads that same key.

## Run it

Open `index.html` from disk:

```bash
# Or serve it with any static server:
python3 -m http.server 8123 --bind 127.0.0.1
# http://127.0.0.1:8123/projects/2026-12-21-uptime-alerts/index.html
```

## Privacy

No cookies, no tracking, no analytics. `localStorage` holds only:
- `statuspage-results-v1` — read from the statuspage dashboard
- `uptime-alerts-history-v1` — alert history written by this tool
- `uptime-alerts-quiet-v1` — your quiet-hours preference

## License

MIT License
