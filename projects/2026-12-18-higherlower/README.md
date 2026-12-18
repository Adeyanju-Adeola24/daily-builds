# HigherLower

**A card game that shows you the real odds — and pays you for the risk.**

Call the next card **Higher** or **Lower**. One wrong call ends the run; a tie is a
push. Before every call the game counts the cards still in the shoe that are
higher, lower or equal to the face-up card, and that is the probability it
pays you on: a 10% shot pays 100 points, a 90% shot pays 11.

Live: <https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-18-higherlower/index.html>

## The idea

Almost every card game hides its arithmetic. HigherLower shows it: the
odds panel is counted from the actual cards left in the shoe, the buttons
tell you what a correct call is worth before you make it, and when the run
ends the game tells you what always calling the safer side would have
scored — so you can see exactly what your gambling habit cost you.

It is a game about probability, and the maths is the whole point.

## What it does

- **A real 52-card shoe**, no jokers, shuffled from a seed you can set —
  the same seed always deals the same deck, and the daily seed is today's
  date, so everyone plays the same cards.
- **Live odds** counted from the remaining cards: how many are higher, how
  many lower, how many tie, and the percentage for each. The bars show the
  split at a glance.
- **Risk pays.** Points are `round(10 ÷ the odds you took) + 2 × your
  streak`, so calling the unlikely side is worth far more when you are
  right.
- **One mistake ends the run.** A tie is a push: no points, the streak
  holds, and the tied card becomes the new face-up card.
- **Assist mode** — turn the odds off and play blind. The points are halved
  because you are guessing instead of reading the table.
- **The score you left on the table** — at the end of a run the game
  compares your score with the score of a player who always called the more
  likely side.
- **A shoe that reshuffles** when 13 cards are left, so a long run never
  runs out of cards.
- **Keyboard control** — `H` or the up arrow for Higher, `L` or the down
  arrow for Lower, `Space` to deal, `R` to restart, `A` to toggle assist.
- **Records** — best score and best streak, kept in `localStorage` with the
  assist, sound and seed settings. Nothing else is stored.

## Files

```
index.html   the page
style.css    the dark gallery styling
script.js    the deck, the probability, the scoring and the table
meta.json    gallery metadata
```

## Run it

Open `index.html` straight from disk — it works from `file://` with no
build step, no server and no dependencies.

```bash
python3 -m http.server 8123 --bind 127.0.0.1
# then open http://127.0.0.1:8123/projects/2026-12-18-higherlower/index.html
```

## Privacy

The deck is shuffled in the page with a small seeded PRNG. There is no
network call at runtime, no CDN and no account. `localStorage` keeps your
best score, best streak and the three settings — never anything else.

---

A daily build by Adeyanju Adeola — 2026-12-18.
