# reviseplan

A browser revision planner: put in your exam date, your topics and how confident you feel about each one — get a day-by-day revision timetable.

## Features

- Add subjects as you like, then topics inside each subject with a confidence rating from **1 (shaky) to 5 (confident)**
- Set the exam date and how many minutes you can study per day (10–600)
- Builds a plan from today up to the day before the exam:
  - weakest topics are scheduled first
  - low-confidence topics get more sessions (spaced repeats at +1, +3 and +7 days; confident topics get fewer)
  - no topic is repeated within the same day
  - every study day adds up to exactly your minutes/day setting
- Summary: days to exam, planned days, topics, sessions, total hours and your weakest topics
- Export the plan as **CSV**, as a calendar file (**.ics**), or copy it as text
- Caps very long horizons at 60 days with a clear note
- Inline readable errors for missing/invalid exam date, no topics, empty names, bad minutes
- State saved in `localStorage` (`reviseplan:v1`) and restored on reload; corrupt state falls back safely
- Works from `file://`, zero dependencies, no network calls, keyboard accessible, responsive to 320px

## Files

- `index.html` — the whole app (embedded CSS + JS)
- `meta.json` — gallery metadata
- `README.md` — this file

## Run

Open `index.html` directly in a browser. Hit **Load example** to see a filled plan.

## Tests

37 Playwright checks (plan generation, totals, repeats, dedupe per day, validation, exports, persistence, cap, responsive, labels) pass.
