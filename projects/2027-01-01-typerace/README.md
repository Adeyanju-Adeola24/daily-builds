# typerace

A typing-speed test that tells the truth. Type a passage against the clock and
watch real numbers: words per minute, accuracy and consistency. A wrong key
turns red and **must be fixed with Backspace before the text moves on**, so the
score reflects what you can actually type, not how fast you can mash keys.

Live: https://adeyanju-adeola24.github.io/daily-builds/projects/2027-01-01-typerace/index.html

## How to use

1. Pick a mode: **15s**, **30s**, **60s** or **Passage** (finish the whole text).
2. Tap the passage (or just start typing on a hardware keyboard) — the timer
   starts on your first keystroke.
3. Type the text. Correct characters light up, a wrong one goes red, and you
   cannot continue until you backspace over it.
4. When the round ends you get net WPM, raw WPM, accuracy, consistency, a
   characters-correct / errors line and a sparkline of your pace.

- **Restart** (or `Esc`) runs the same text again.
- **New text** picks a different passage.
- Best WPM per mode is kept on this device in `localStorage` (`typerace:v1`);
  a "new personal best" badge shows when you beat it.

## Why it is built this way

- **Net WPM = correct characters ÷ 5, per minute.** Only characters you got
  right count; raw WPM counts every key.
- **Accuracy counts every key press**, including the one you backspaced — so
  fixing a mistake costs you, just like in a real typing test.
- **Consistency** is `100 × (1 − standard deviation ÷ mean)` of the per-second
  WPM samples, a simple measure of whether you are steady or bursty.
- **Four passages**: everyday English, an exam-revision paragraph, code with
  symbols, and numbers/dates/currency. Timed modes pull in a fresh passage if
  you finish one before the clock runs out, so 60 seconds is always 60 seconds.
- **Your text is never uploaded.** Everything runs in the browser; the only
  stored data is the best score per mode.

## Technical notes

- One self-contained `index.html`, zero dependencies, works from `file://`.
- A hidden text input captures typing (works with phone keyboards); the
  passage is rendered as individual character spans so highlighting is exact.
- Keyboard-first: `Tab` to the controls, `Esc` restarts, visible focus rings,
  `aria-live` result announcement, `prefers-reduced-motion` respected.
- Responsive down to 320px; the passage auto-scrolls to keep the caret in
  view.
