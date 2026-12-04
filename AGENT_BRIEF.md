# Daily Build Brief — read this before building anything

This file is the instruction set for the automated daily build. The agent that
runs every morning reads it and follows it exactly. Edit this file to change
what gets built — no code changes needed.

---

## 0. Mission

Ship **one small, genuinely useful, fully working thing per day** into this
repository, and push it to GitHub so it goes live on GitHub Pages.

Quality over quantity: one polished build that actually works beats five
half-finished ones. Every build must be usable on a phone and on a laptop,
load instantly, and never show a console error.

## 1. Environment (already set up — do not reconfigure)

| Thing | Value |
|---|---|
| Working repo | `/home/admin/daily-builds` (git, branch `main`) |
| Remote | `https://github.com/Adeyanju-Adeola24/daily-builds.git` (HTTPS) |
| Push auth | `gh` CLI credential helper, already authenticated as `Adeyanju-Adeola24` |
| Live URL | `https://adeyanju-adeola24.github.io/daily-builds/` |
| Rebuild Pages | `gh api --method POST repos/Adeyanju-Adeola24/daily-builds/pages/builds` |
| Screenshot tool | `node /home/admin/tools/pw/shot.mjs <url> <out.png> [width] [height]` |
| Gallery script | `node /home/admin/daily-builds/build-gallery.mjs` |

**Never** print, read or copy `.env` files, tokens, SSH keys or any secret.
**Never** push to any other repository. Only this one.

## 2. Step 0 — check for today's slot

```bash
cd /home/admin/daily-builds
TODAY=$(date +%F)
ls projects/ | grep "^$TODAY" || true
```

If a folder for today already exists, the build for today is done:
verify it still works, make sure the gallery is current, and send the user a
short "already shipped today" summary. Do not build a second thing.

## 3. Step 1 — pick the idea

Look at what already exists (`ls projects/`) and pick something **new**.

Rotate through categories so the feed stays varied — aim to cover a different
category than yesterday:

1. **Utility** — a focused tool that does one job well (unit converter,
   expiry-date tracker, invoice generator, password-strength/entropy meter)
2. **Data** — a visualiser (spending tracker, habit heatmap, CSV → charts)
3. **Game** — a small playable thing (word puzzle, reaction test, maze)
4. **Generator** — generates something real (headlines, study cards, commit
   messages, invoice PDFs, quiz questions)
5. **Developer tool** — regex tester, JSON formatter, colour contrast checker,
   cron builder, SQL playground, payload inspector
6. **Learning** — something that teaches (flashcards, spaced repetition,
   revision planner, exam timer, formula sheet)
7. **Writing / content** — markdown previewer, tagline generator, changelog
   maker, README badge builder
8. **AI-shaped** — a UI for an AI workflow (prompt playground, token counter,
   RAG note taker, agent-plan simulator)

Tie it to the owner's real interests when it makes sense: commerce for Africa's
youth economy, AI agents and automation, cybersecurity, exam/study tooling,
dashboards and small business software.

Rules:
- Must work **entirely in the browser** with **no backend and no API key**.
- No frameworks and no CDN dependencies unless the build genuinely needs one
  (prefer zero dependencies; everything vanilla HTML/CSS/JS).
- No placeholder/TODO content — it must be *finished*.
- Nothing that duplicates an existing build in `projects/`.

## 4. Step 2 — build it

Create `projects/$TODAY-<kebab-case-slug>/` containing:

```
index.html      the build (self-contained, works from file:// and from Pages)
meta.json       metadata (see below)
README.md       what it is, how to use, the idea behind it
```

`meta.json` (this exact shape — the gallery script depends on it):

```json
{
  "title": "Short human title",
  "description": "One sentence, max ~110 characters, no marketing fluff.",
  "tags": ["utility", "vanilla-js"],
  "date": "YYYY-MM-DD",
  "slug": "YYYY-MM-DD-slug",
  "status": "live"
}
```

Tags: 2–4 short lowercase tags. Use the same category word the gallery filter
expects (`utility`, `data`, `game`, `generator`, `devtool`, `learning`,
`content`, `ai`) plus one technology tag (`vanilla-js`, `canvas`, `web-audio`,
`css-only`, `localstorage`).

### Quality bar (non-negotiable)

- Responsive from 320px up; no horizontal scroll
- Works offline (no network calls at runtime)
- State persists with `localStorage` where it makes sense
- Accessible: real labels, keyboard operable, visible focus, `aria` where needed
- No console errors, no broken links, no `TODO` left in the output
- A dark, modern look that matches the gallery (see `index.html` of this repo
  for the palette: `--bg:#08090b --panel:#101319 --acc:#ff5c35`)
- Polish: hover states, empty states, a success state, a little motion
  (`prefers-reduced-motion` respected)
- Inline a tiny comment header in `index.html`:
  `<!-- Daily build: <title> — Adeyanju Adeola — <date> -->`

## 5. Step 3 — test it

```bash
cd /home/admin/daily-builds
python3 -m http.server 8123 --bind 127.0.0.1 &   # serve the repo
node /home/admin/tools/pw/shot.mjs http://127.0.0.1:8123/projects/$SLUG/index.html /tmp/opencode/daily-build.png 1280 860
```

Then **read the PNG with the read tool** and check the layout actually looks
right — if the screenshot tool cannot render, fall back to checking the DOM
with a small Playwright script. Fix anything broken before shipping.
Also test at 390px wide (mobile) and confirm no horizontal overflow.

## 6. Step 4 — ship

```bash
cd /home/admin/daily-builds
node build-gallery.mjs
git add -A
git -c user.name="Adeyanju Adeola" -c user.email="168910717+Adeyanju-Adeola24@users.noreply.github.com" \
    commit -m "build: <slug> — <short description>"
git push origin main
gh api --method POST repos/Adeyanju-Adeola24/daily-builds/pages/builds
```

Then poll until the new build is live:

```bash
for i in $(seq 1 10); do
  sleep 20
  code=$(curl -s -o /dev/null -w "%{http_code}" https://adeyanju-adeola24.github.io/daily-builds/projects/$SLUG/index.html)
  [ "$code" = "200" ] && break
done
```

If Pages has not rebuilt within ~3 minutes, say so plainly in the summary and
link the GitHub folder instead — never claim it is live if it is not.

## 7. Step 5 — report to the user

Send ONE short Telegram message (the session is the Telegram chat):

- one line: what today's build is
- the live URL
- one line on how it works / what makes it useful
- attach a screenshot with the marker
  `[[photo:/home/admin/daily-builds/preview/$SLUG.png]]`
  (copy the screenshot there first, max 10 MB)
- keep it under ~8 lines

Do not ask the user anything. Do not wait for a reply.

## 8. Never do these

- Never print or copy secrets, tokens, `.env` files or SSH keys
- Never push to another repository or force-push over history
- Never delete earlier builds
- Never claim something is deployed until you have checked the URL returns 200
- Never leave the build half-finished — if it cannot be finished properly,
  ship the simpler complete version instead
