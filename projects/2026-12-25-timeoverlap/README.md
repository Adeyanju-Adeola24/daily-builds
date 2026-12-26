# timeoverlap

Plan meetings across time zones. Add the people involved, set each one's local working hours, and see every window across the **next 48 hours** where everyone is available — drawn on a visual timeline and listed with each person's local time.

Single self-contained `index.html`. Zero dependencies, no network calls, works from `file://` and from GitHub Pages.

## Live

https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-25-timeoverlap/index.html

## How to use

1. Each person has a **name**, an **IANA time zone** (e.g. `Africa/Lagos`, `Europe/London`, `America/New_York`) and **local working hours** (`From` → `To`).
2. Add someone with the form, or edit the times of anyone already in the list. `Reset example` restores Lagos / London / New York (09:00–17:00); `Clear all` empties the list.
3. The timeline shows the next 48 hours on a **UTC axis**:
   - one row per person, with bars over the hours they are working (in their own zone),
   - an **Overlap** row with the windows where everyone is available at once.
4. **Suggested windows** lists each overlap with the exact local time range for every person and the participating zone. `Copy suggested times` copies the full list as text for pasting into chat or email.
5. If there is no full overlap, the tool says so and shows the **best partial windows** (the most people who can make it) plus who is missing.

Your last list of people is saved in `localStorage` under `timeoverlap.v1` (names, zones and hours only — nothing else is stored or sent anywhere).

## What it handles

- **Real time-zone offsets, including DST**, via `Intl.DateTimeFormat` with `timeZone` — no hardcoded UTC offsets. A 09:00–17:00 New York worker is 14:00–22:00 UTC in December and 13:00–21:00 UTC in July.
- **Unknown time zones** are rejected with a readable message naming the bad input and an example (`Unknown time zone "Mars/Phobos". Use an IANA name such as Africa/Lagos.`).
- **Invalid hours** — missing values, non-`HH:MM` text, or a `To` time that is not after `From` — are rejected with a readable message. Overnight shifts (e.g. 22:00 → 06:00) are not supported and are rejected rather than guessed.
- **Duplicate names** are rejected so the suggested-times list stays unambiguous.
- Up to **12 people**; the timeline adapts down to 320px wide.

## Precision and limits

- Availability is evaluated in **30-minute slots** starting at the next half-hour boundary (server-less, based on your device clock). A window may start or end up to 30 minutes after a person's actual boundary when hours are not aligned to half-hours, and windows are reported at 30-minute precision.
- Each person has one daily working-hours range; weekends are not skipped — the next 48 hours are shown exactly as they come.
- Times on the timeline axis are UTC; every window is also translated into each person's local time.

## Files

- `index.html` — the whole app (HTML + CSS + JS inline)
- `meta.json` — gallery metadata
- `README.md` — this file

## Tested

Verified with Playwright against `file://`: default example windows, DST offsets, adding/editing/removing people, all validation errors, partial windows, copy text, localStorage persistence across reloads, no console errors, and no horizontal overflow at 320 / 390 / 768 / 1280 px.
