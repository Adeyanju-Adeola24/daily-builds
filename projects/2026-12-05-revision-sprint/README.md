# Revision Sprint — 2026-12-05

A study timer and spaced-repetition flashcard deck in three plain files. No
framework, no build step, no account, no network calls — everything lives in
`localStorage` and works offline.

## What it does

**Timer** — a focus dial with 15/25/50 minute sessions, short breaks and a
long break every fourth session. It runs off timestamps, so it stays accurate
even if the tab is backgrounded. Finished sessions are logged automatically.

**Cards** — add question and answer cards by subject, then review them on a
schedule. The scheduling is a trimmed SM-2: each card carries an ease factor,
an interval and a due date, and your rating moves that date.

| Rating | Effect |
|---|---|
| Again | Back in 10 minutes, ease drops, lapse counted |
| Hard | Short interval, ease drops slightly |
| Good | 1 day, then 3 days, then interval × ease |
| Easy | Long interval, ease rises |

A card is considered mastered once its interval reaches 21 days.

**Stats** — minutes studied, reviews done, accuracy, day streak, a seven-day
review chart and mastery broken down by subject.

## Keyboard

| Key | Action |
|---|---|
| `Space` | start or pause the timer, or flip the card during a review |
| `1` `2` `3` `4` | rate the card: again, hard, good, easy |
| `T` | jump to the timer |
| `C` | jump to the cards |

## Import and export

Export writes a JSON deck you can back up or move to another browser. Import
reads that same file and merges it in, skipping cards you already have.

## Files

```
index.html   markup
style.css    the design system
script.js    timer, scheduler, deck and stats
meta.json    gallery metadata
```

## Notes

- The deck starts with six starter cards so there is something to review on
  first run.
- Reviews and sessions are stored separately from the cards, so stats survive
  a deck import.
- Respects `prefers-reduced-motion`.

Daily build #2 — learning category.
