# Regex Lab

Test a regular expression, watch every match light up, and read the pattern
back in plain English.

Daily build for **11 December 2026**.

## Use it

Open `index.html` in a browser — no build step, no server, no network calls.
Works from `file://` and from GitHub Pages.

1. Type a pattern in the pattern box, or pick one of the eight recipes.
2. Paste the text you want to match against.
3. Every match is highlighted with a numbered badge, and listed in the match
   table with its capture groups and named groups.
4. Read the **What the pattern says** panel to see every piece of the pattern
   explained in plain English.

## What it shows you

- **Matches, highlighted** — every match is wrapped and badged in the preview,
  so the order and the overlap are obvious at a glance.
- **Capture groups** — each match lists its numbered groups and its named
  groups, with the exact text each one captured.
- **Match time** — measured in milliseconds, so a catastrophic pattern is
  visibly slow instead of silently hanging.
- **The pattern explained** — the pattern is tokenised and every piece is
  described: literals, character classes, shorthand classes, quantifiers
  (greedy and lazy), groups, named groups, alternation, anchors, escapes,
  shorthand escapes, backreferences, lookaheads and lookbehinds.
- **Honest flags** — the global, ignore-case, multiline, dot-all, unicode and
  sticky flags are real toggles, each with a one-line explanation. Turn the
  global flag off and only the first match is found, exactly like in a script.

## Recipes

Eight presets, each with a pattern, the right flags and a sample text:

| Recipe | Shows off |
|---|---|
| Email | character classes, a quantifier, the ignore-case flag |
| URL | an optional character and a negated class |
| ISO date | `\d` shorthand and a `{n}` quantifier |
| IPv4 | lookbehind, lookahead and nested groups |
| Hex colour | a non-capturing group and an alternation |
| Nigerian phone | an optional prefix and a nested group |
| Slug | anchors with the multiline flag |
| Strong password | four lookaheads in a row |

## When a pattern is wrong

An invalid pattern shows a readable error naming the problem — an unterminated
group, an unterminated character class, a quantifier with nothing to repeat —
instead of a blank page or a console exception. Nothing is matched until the
pattern compiles.

## Privacy

There is no `fetch`, no CDN, no analytics and no API key. The only thing
written to `localStorage` is your pattern, your flags and the last recipe you
picked. **Your test text is never stored.**

## Technical notes

- The pattern is compiled with the browser's own `RegExp`, so what you see
  here is exactly what the same pattern does in your code.
- The `d` (has indices) flag is added internally so every match knows its
  exact position in the text.
- Zero-length matches are handled without looping forever.
- Dark palette matching the Daily Builds gallery, responsive from 320px with
  no horizontal scroll, `prefers-reduced-motion` respected.
- Zero dependencies. `index.html` + `style.css` + `script.js`.

## Files

| File | What it is |
|---|---|
| `index.html` | Markup: pattern panel, flags, recipes, test text, matches, explain panel |
| `style.css` | Dark palette, flag toggles, recipe chips, highlights, match table, token cards |
| `script.js` | Tokeniser and explainer, matcher, renderers, presets, persistence |
| `meta.json` | Gallery metadata |
