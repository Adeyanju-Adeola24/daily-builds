# Daily Build Brief — read this before building anything

This file is the instruction set for the automated daily build. The agent that
runs every morning reads it and follows it exactly. Edit this file to change
what gets built — no code changes needed.

---

## 0. Mission

Ship **as many genuinely useful, fully working things per day as you can** into this repository (or into its own repository when the build deserves one), and push them to GitHub so they go live.

There is no daily limit — build one small utility, ten big projects, or anything in between. Build size depends on the day, the idea, and your available time: don't artificially split a big project into tiny pieces, and don't pad a simple idea into something bloated.

Every build must be usable on a phone and on a laptop, load instantly, and never show a console error.


## 1. Environment (already set up — do not reconfigure)

| Thing | Value |
|---|---|
| Working repo | `/home/admin/daily-builds` (git, branch `main`) |
| Remote | `https://github.com/Adeyanju-Adeola24/daily-builds.git` (HTTPS) |
| Push auth | `gh` CLI credential helper, authenticated as `Adeyanju-Adeola24` |
| Live URL | `https://adeyanju-adeola24.github.io/daily-builds/` |
| Rebuild Pages | `gh api --method POST repos/Adeyanju-Adeola24/daily-builds/pages/builds` |
| Screenshot tool | `node /home/admin/tools/pw/shot.mjs <url> <out.png> [width] [height]` |
| Gallery script | `node /home/admin/daily-builds/build-gallery.mjs` |
| Node | v24 (has `node:sqlite`, `node:test`, `node --watch`) |
| Python | 3, `psql` client available; no docker, no vercel/wrangler/railway CLIs |
| Pages on a new repo | `gh api --method POST repos/<owner>/<repo>/pages -f "source[branch]=main" -f "source[path]=/docs"` |

**Never** print, read or copy `.env` files, tokens, SSH keys or any secret.
**Never** push to an existing repository that is not yours to extend. New
repositories under `Adeyanju-Adeola24` are allowed (see §3b).

## 2. Step 0 — check for today's slot

```bash
cd /home/admin/daily-builds
TODAY=$(date +%F)
ls projects/ | grep "^$TODAY" || true
grep -c "\"$TODAY\"" external.json 2>/dev/null || true
```

If today already has up to 5 builds in `projects/<today>-*`, the build slots
for today are full: verify they still work, make sure the gallery is current,
and send the user a short "already shipped today" summary. Do not build more
than 5 things for one date.

**Slot rule:** each folder in `projects/<today>-*` consumes one daily slot,
up to a maximum of 5 slots per date. An `external.json` entry with today's
date is a bigger project shipped outside the daily feed — it does **not**
consume a slot. When §9 names today's build(s), build exactly that(those).

## 3. Step 1 — pick the idea

Look at what already exists (`ls projects/`, `cat external.json`) and pick
something **new**.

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

**Backend, infrastructure and systems work are equally welcome** — the feed is
not frontend-only:

9. **Backend API** — a real REST/JSON service: Express or `node:http`,
   SQLite or Postgres, validation, error shapes, pagination, auth stub
10. **Full-stack** — a backend plus a small UI that consumes it
11. **CLI / tooling** — a command-line tool with subcommands, flags, `--help`
12. **Data pipeline** — fetch, clean and transform data into a report or a
    static JSON artifact that Pages can serve
13. **Automation** — a shell or Python script that does real work
    (backups, link checks, build watchers, repo audits)
14. **Systems / infra** — Dockerfiles, systemd units, CI workflow files,
    Terraform-ish config, deployment scripts

Tie it to the owner's real interests when it makes sense: commerce for Africa's
youth economy, AI agents and automation, cybersecurity, exam/study tooling,
dashboards and small business software.

Rules:
- Must work **entirely in the browser** with **no backend and no API key** —
  OR, for backend categories, run **entirely locally with no API key** and no
  paid service.
- No frameworks and no CDN dependencies unless the build genuinely needs one
  (prefer zero dependencies; everything vanilla HTML/CSS/JS).
- No placeholder/TODO content — it must be *finished*.
- Nothing that duplicates an existing build.

## 3b. One repo or many?

- **Frontend / browser-only build** → stays inside this repo under
  `projects/YYYY-MM-DD-slug/` with an `index.html` that runs from `file://`.
- **Backend, CLI, service or anything with its own run command** → gets its
  **own repository** so it can be cloned and run on its own:
  `Adeyanju-Adeola24/<kebab-name>` (public), created with
  `gh repo create Adeyanju-Adeola24/<name> --public --source=. --remote=origin`.
  Name it after what it is (`tinyledger-api`, `linkdoctor`, `csv-pivot`),
  never `daily-build-1`.
  - Give it a real `README.md` (what it is, why, how to run, how to test) and
    a `docs/index.html` API/document page so it has a live Pages URL.
  - Then list it in `/home/admin/daily-builds/external.json` so the gallery
    shows it with SOURCE and DOCS links.
- Never push into a pre-existing repo of the owner unless the build is a
  deliberate extension of it, and never touch `Adeyanju-Adeola24/Adeyanju-Adeola24`
  (the profile README) as part of a build.

## 4. Step 2 — build it

Browser build — create `projects/$TODAY-<kebab-case-slug>/`:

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
`content`, `ai`, `backend`, `fullstack`, `cli`, `pipeline`, `automation`,
`infra`) plus one technology tag (`vanilla-js`, `node`, `express`, `sqlite`,
`python`, `canvas`, `web-audio`, `css-only`, `localstorage`).

Backend build — create the repo source at `/home/admin/<kebab-name>/`:

```
package.json    scripts: start, test (node --test), seed
src/            the implementation, split into small modules
test/           a real test suite (node:test or pytest)
scripts/        seed / helper scripts
README.md       what it is, why, how to run, how to test, API reference
docs/index.html a browsable document/API page (becomes the Pages site)
.env.example    example config with fake values, never real secrets
```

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

Backend-specific bar:
- Runs with one command (`npm start`) and no manual setup
- A real test suite that passes: `npm test` — at least 8 meaningful tests
  covering the happy path, validation failures, and error statuses
- Every input validated; errors return a consistent JSON shape
- Sensible HTTP status codes (400 / 404 / 405 / 422 / 500)
- No secrets, no committed database files, `.gitignore` in place
- A `docs/index.html` that documents every endpoint

## 5. Step 3 — test it

Browser build:

```bash
cd /home/admin/daily-builds
python3 -m http.server 8123 --bind 127.0.0.1 &
node /home/admin/tools/pw/shot.mjs http://127.0.0.1:8123/projects/$SLUG/index.html /tmp/opencode/daily-build.png 1280 860
```

Then **read the PNG with the read tool** and check the layout actually looks
right — if the screenshot tool cannot render, fall back to checking the DOM
with a small Playwright script. Fix anything broken before shipping.
Also test at 390px wide (mobile) and confirm no horizontal overflow.

Backend build:

```bash
cd /home/admin/<kebab-name>
npm test                     # must be all green
PORT=4123 npm start &        # then hit it for real
curl -s localhost:4123/api/health
```

Check the real responses (status codes and JSON body), then stop the server.
Never leave a dev server running.

## 6. Step 4 — ship

Browser build:

```bash
cd /home/admin/daily-builds
node build-gallery.mjs
git add -A
git -c user.name="Adeyanju Adeola" -c user.email="168910717+Adeyanju-Adeola24@users.noreply.github.com" \
    commit -m "build: <slug> — <short description>"
git push origin main
gh api --method POST repos/Adeyanju-Adeola24/daily-builds/pages/builds
```

Backend build (own repo):

```bash
cd /home/admin/<kebab-name>
git init && git checkout -b main
git add -A
git -c user.name="Adeyanju Adeola" -c user.email="168910717+Adeyanju-Adeola24@users.noreply.github.com" \
    commit -m "<name>: <one-line description>"
gh repo create Adeyanju-Adeola24/<kebab-name> --public --source=. --remote=origin \
    --description "<one line>" --homepage "https://adeyanju-adeola24.github.io/<kebab-name>/"
git push -u origin main
gh api --method POST repos/Adeyanju-Adeola24/<kebab-name>/pages \
    -f "source[branch]=main" -f "source[path]=/docs"
```

Then add it to the gallery:

```bash
cd /home/admin/daily-builds
# add an entry to external.json: slug, title, description, tags, date, status,
# repoUrl, liveUrl
node build-gallery.mjs
git add -A && git commit -m "build: <name> — <description>" && git push origin main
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

For a backend build, poll its own docs URL instead
(`https://adeyanju-adeola24.github.io/<kebab-name>/`) and the gallery URL.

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

For a backend build, mention the test count and the command to run it.

Do not ask the user anything. Do not wait for a reply.

## 8. Never do these

- Never print or copy secrets, tokens, `.env` files or SSH keys
- Never commit a database file, a `.env` file or a node_modules folder
- Never push to a repository that is not yours to extend, and never force-push
- Never delete earlier builds
- Never claim something is deployed until you have checked the URL returns 200
- Never leave the build half-finished — if it cannot be finished properly,
  ship the simpler complete version instead
- Never create a repo with a name that implies a number or a date
  (`daily-build-7`) — name it after what it does

---

## 9. Today's builds (2027-01-01) — build exactly these

**Build 1: `typerace`** — Browser typing-speed test (game category, browser
build at `projects/2027-01-01-typerace/`): type a passage against the clock and
watch real numbers. Modes: 15 s, 30 s, 60 s and full-passage; 4 built-in
passages (everyday English, exam-style paragraph, code-like text with symbols,
numbers/punctuation) chosen at random per run with a "next text" button after
finishing. Character-by-character rendering: typed-correct green, typed-wrong
red with the wrong character shown, current caret, untyped dim; a wrong
character must be corrected (backspace) before advancing so tests measure real
accuracy. Live stats while typing: words per minute (net = correct chars / 5 /
minutes), raw WPM, accuracy %, errors, time left. On finish: results card with
net WPM, raw WPM, accuracy, characters correct/incorrect, consistency %
(1 - CV of per-second WPM) and a 10-point WPM sparkline drawn on canvas;
personal best per mode stored in localStorage `typerace:v1` with a "new best"
badge; best-score table. Keyboard-first (Tab, typing, Backspace, Esc restart),
click/tap on the passage focuses it, works on phone keyboards, dark theme,
`prefers-reduced-motion` respected, no network, works from `file://`, no
console errors, responsive down to 320px. index.html + meta.json + README.md.

**Build 2: `secretscan`** — Own-repo CLI `Adeyanju-Adeola24/secretscan`
(source `/home/admin/secretscan`): zero-dependency Node.js scanner that finds
hard-coded secrets before they get pushed. Rules: AWS access key IDs, RSA/EC/
OpenSSH/PGP private-key blocks, GitHub tokens (`ghp_`, `gho_`, `ghs_`,
`ghu_`, `github_pat_`), Slack tokens (`xox*`), Google API keys (`AIza...`),
Stripe live keys, JWTs, generic assignments (`password =`, `api_key:`,
`secret_token =`, `Authorization: Bearer`) plus high-entropy strings (Shannon
entropy ≥ 3.5 bits/char, length ≥ 20, base64/hex runs) that the named rules
missed. Respects `.gitignore`-style skips for `.git`, `node_modules`, binary
files, `.env` files are scanned but values are never printed in full — every
finding is masked (first 4 + last 2 characters). `scan [path]` (default `.`),
`--json`, `--no-entropy`, `--min-entropy <n>`, `--exclude <glob>...`,
`--max-size <kb>`, `--no-mask` (explicit opt-in for local debugging; prints a
warning to stderr), `--git-history` (scans added lines in `git log -p --all`
for leaked history), `--help`/`--version`; table output with file:line, rule
name, masked match and severity-ish class. Exit codes 0 clean, 1 findings, 2
usage/IO error. `node:test` suite using temp directories and clearly fake
synthetic tokens (init, each rule class, entropy detection, masking, exclusions,
max-size, JSON shape, exit codes, git-history mode on a temp repo). README +
docs/index.html with a real recorded scan, repo Pages from `/docs`, listed in
`external.json`.

---

## 10. Earlier build notes (history — do not rebuild these)

### 2026-12-31 — `reviseplan` + `snapkeep` (revision planner + snapshot backup CLI)

**Build 1: `reviseplan`** — Browser exam revision planner (learning category):
add subjects and topics each with a confidence rating 1–5 (1 = shaky,
5 = confident); set the exam date and minutes available per study day; the
planner generates a day-by-day schedule from today to the exam that puts weaker
topics first, gives low-confidence topics more slots, and schedules spaced
repeats (1, 3, 7 days later) inside the remaining days; topics are never
repeated within the same day, and every study day has a total that respects the
minutes/day setting. Editable inputs (add/remove subject, add/remove topic,
change confidence), plan validation with inline readable errors (no exam date,
exam date in the past, no topics, zero minutes, too many days capped with a
message), load example data, clear plan, copy plan as text, download CSV and
download `.ics` calendar file (valid VEVENTs with the day's topics/times).
Plan view shows each day's card with subjects, topics and minutes, a summary
(outstanding topics, total hours, days to exam, weakest topics), and persists
state in localStorage (`reviseplan:v1`) restoring on reload with safe fallback
on corrupt data. Works from file://, zero dependencies, no network, no console
errors, keyboard accessible, responsive down to 320px. Lives in
`projects/2026-12-31-reviseplan/` with index.html + meta.json + README.

**Build 2: `snapkeep`** — Own-repo CLI `Adeyanju-Adeola24/snapkeep`
(source `/home/admin/snapkeep`): zero-dependency Node.js local snapshot backup
CLI with a content-addressed store. `snapkeep init` creates a `.snapkeep/`
store (objects/sha256-xx/<sha256>, snapshots/<id>.json manifest with
path/size/mode/sha256 for every file); `snap <dir> [-m note]` skips `.snapkeep`
and symlinks, deduplicates unchanged blobs, prints files stored/added/changed/
removed vs previous; `list` (id, time, note, file count, bytes) and
`diff <a> <b>` (added/removed/changed/modified) with `--json`/table; `restore
<id> <dir>` writes files back (refuses a non-empty target unless `--force`);
`verify` checks every manifest blob exists and re-hashes correctly (exit 1 on a
missing/corrupt object); `prune --keep N` removes old snapshots then garbage-
collects unreferenced blobs. `--help`/`--version`; exit codes 0 ok, 1 differences/
integrity failure, 2 usage/IO error. Real `node:test` suite using temp
directories (init, snapshots incrementally, dedupe, diff, restore, corrupt
store detection, prune, full restore of a nested tree, symlink skip, exit
codes, JSON output), README + docs/index.html with a real recorded run, repo
Pages from `/docs`, listed in `external.json`.

### 2026-12-29 — `plotpad` + `dirdiff` (CSV chart tool + directory diff CLI)

**plotpad** — browser CSV/TSV to SVG chart tool: paste or load a local file,
delimiter auto/CSV/TSV, quoted fields, line/bar/scatter charts with axes,
legend and tooltips, SVG download, preview table, localStorage state. Source
`projects/2026-12-29-plotpad/`. Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-29-plotpad/index.html

**dirdiff** — own-repo CLI `Adeyanju-Adeola24/dirdiff`: zero-dependency Node.js
directory tree comparison (added/removed/changed/type-changed/unchanged),
SHA-256 content compare, `--format table|json`, `--only`, `--exclude`,
`--no-color`, exit 0/1/2. Source `/home/admin/dirdiff`, docs
https://adeyanju-adeola24.github.io/dirdiff/

### 2026-12-28 — `tablesplit` + `logdigest` (shipped early from the Dec 29 spec)

**tablesplit** — browser bill splitter by item: editable people and receipt
items (name, unit price, qty, who shared), service charge %, tip; integer-kobo
maths, proportional service/tip apportioning, largest-remainder whole-naira
rounding, minimal debtor→creditor settlement, paid tracking, copy summary,
localStorage `tablesplit:v1`. 132 Playwright checks. Source
`projects/2026-12-28-tablesplit/`. Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-28-tablesplit/index.html

**logdigest** — own-repo CLI `Adeyanju-Adeola24/logdigest`: zero-dependency
Node.js access-log summariser for combined/common CLF and JSON lines; top
paths/IPs/user agents, status classes, error rate, bytes, busiest UTC hour;
`--format table|json`, `--top N`, `--no-color`; exit 0/2. 30 node:test tests.
Repo: https://github.com/Adeyanju-Adeola24/logdigest · Live docs:
https://adeyanju-adeola24.github.io/logdigest/

### 2026-12-27 — `habitheat` + `markpad` + `unitcast` (extra builds)

**habitheat** — 12-week habit heatmap with streaks, 30-day completion rate and
editing of selected past days; `localStorage` key `habitheat:v1`; 20px desktop
cells (13px at ≤600px). Source `projects/2026-12-27-habitheat/`. Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-27-habitheat/index.html

**markpad** — live Markdown preview with toolbar, copy HTML and download `.md`;
sanitises raw HTML, supports linked/code text via placeholder tokens and only
`http:`, `https:`, `mailto:`/relative URLs; `localStorage` key `markpad:v1`.
Source `projects/2026-12-27-markpad/`. Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-27-markpad/index.html

**unitcast** — unit converter with 8 categories, full conversion table, swap
and copy; mobile selects 13px; `localStorage` key `unitcast:v1`. Source
`projects/2026-12-27-unitcast/`. Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-27-unitcast/index.html

### 2026-12-26 — `balancelab` + `linkrot` (chemistry balancer + static-site link CLI)

**balancelab** — browser chemistry equation balancer: accepts `->`, `→` or
`=`, ignores state symbols like `(s)`/`(aq)`, parses subscripts, nested
parentheses and optional input coefficients, solves atom-count equations for
smallest whole-number coefficients; shows balanced equation, element tally
table, per-element equations, "already balanced" state, readable errors,
presets, copy, `localStorage` last valid equation; runs from file://.
Source `projects/2026-12-26-balancelab/` (102 Playwright checks). Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-26-balancelab/index.html

**linkrot** — own-repo zero-dependency Node CLI (`Adeyanju-Adeola24/linkrot`,
source `/home/admin/linkrot`) checking a static site for broken internal links
and missing anchors — scans HTML `href`/`src`/`srcset`/`poster`/`data`,
resolves relative/root-relative/percent-encoded paths, checks files,
directory `index.html` and `#fragment` IDs, reports file:line + reason;
`--format table|json`, `--ignore`, `--no-color`; exit 0 clean / 1 broken /
2 error; 43 node:test tests, README + docs, listed in `external.json`. Live:
https://adeyanju-adeola24.github.io/linkrot/

### 2026-12-25 — `timeoverlap` + `churnmap` (time-zone planner + git hotspot CLI)

**timeoverlap** — browser meeting planner across time zones (source
`projects/2026-12-25-timeoverlap/`): add people with IANA time zones and local
working hours, see work bars and the overlap row on a 48-hour UTC timeline,
suggested windows listed with each person's local time span, best-partial
windows naming who is missing when no full overlap exists, readable errors for
unknown zones / bad hours / duplicates / 12-person cap, copy suggested times,
`localStorage` restore; 102 Playwright checks passing (DST maths incl. winter
and summer London/New York, partial mode, copy text, CRUD, persistence,
overflow 320–1280, 0 console errors, 0 network). Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-25-timeoverlap/index.html

**churnmap** — own-repo zero-dependency Node.js CLI that summarises git change
hotspots from `git log --numstat`: per-file commits/added/deleted/churn, ranked
hotspots with share, author aggregation by email with share, `--since`,
`--top`, `--format table|json`, `--no-color`; exit 0 report / 2 error. 65
`node:test` tests passing (NUL numstat parsing incl. tabs/newlines in paths,
ranking/truncation, author grouping, CLI end-to-end on fixture git repos).
Source `/home/admin/churnmap`, repo `Adeyanju-Adeola24/churnmap`, README +
`docs/index.html`, Pages from `/docs`, added to `external.json`; gallery
rebuilt (32 builds). Live:
https://adeyanju-adeola24.github.io/churnmap/

### 2026-12-24 — `subnetlab` + `dupehound` (IPv4 browser tool + duplicate-file CLI)

**subnetlab** — browser IPv4 CIDR calculator and subnet splitter (source
`projects/2026-12-24-subnetlab/`): live conversion to network, broadcast,
subnet mask, wildcard mask, usable host range, usable/total counts, class and
scope (private RFC 1918, loopback, link-local, CGNAT/shared, documentation,
multicast, public); `/31` uses both addresses (RFC 3021) and `/32` is a single
host; dotted masks accepted and non-contiguous masks rejected; binary view
paints 128 bits with network bits vs host bits colour-coded and counted;
readable validation naming the bad octet or prefix (e.g. `Octet 2 is 256 —
must be 0–255.`, `Prefix /33 is out of range — use 0–32.`); splitter by equal
subnet count (2–256) or new prefix with per-subnet CIDR/host range/broadcast/
usable hosts, capped at 256 rows with a clear note; copy buttons for CIDR,
summary, facts, a subnet row and all listed CIDRs; 7 presets; localStorage
key `subnetlab:v1` stores only last inputs. 457 Playwright checks passing
(maths for /0–/32, dotted/non-contiguous masks, 27 malformed inputs, DOM
validation, binary counts/labels, splitter/errors/truncation, clipboard,
storage restore + corrupt recovery, 0 console errors, 0 external requests,
no overflow at 320–1280, clean file:// boot). Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-24-subnetlab/index.html

**dupehound** — own-repo zero-dependency Node.js CLI that finds duplicate
files by grouping on size then streaming SHA-256: reports each group's copy
count, size, SHA-256, paths and wasted bytes plus totals; `--format
table|json`, `--min-size` (bytes or 10k/2M/1G), `--include-hidden` (default
skips dotfiles), `--no-color`, skips symlinks/special files/empty files,
de-duplicates overlapping roots, records permission/hash errors as warnings,
never deletes or modifies anything; exit codes 0 none / 1 duplicates / 2
error. 45 `node:test` tests passing (hash vectors, scan rules incl. symlinks
and FIFOs, grouping/order/waste accounting, size parsing + table/JSON format,
and real-executable end-to-end runs asserting untouched files). Source
`/home/admin/dupehound`, repo `Adeyanju-Adeola24/dupehound`, docs page
`docs/index.html` and `README.md`, Pages from `main` `/docs`, added to
`external.json`; gallery rebuilt (30 builds). Live:
https://adeyanju-adeola24.github.io/dupehound/

### 2026-12-23 — `cronnext` + `csvdiff` + `recall` + `posbook` (dev tool + data CLI + study app + cash book)

**contrastlab** (extra, user-requested beyond §9) — browser WCAG 2.x colour
contrast checker: exact ratio, AA/AAA PASS/FAIL badges for normal text,
large text and UI components, hex inputs + native pickers, swap, presets,
live preview, copy report, localStorage persistence, readable invalid-hex
errors, runs from file://. 57 Playwright checks passing (maths incl.
#777777 4.48 / #767676 4.54 / blue 8.59 / orange-on-dark 6.48, criteria
thresholds, validation, picker sync, presets, swap, overflow 320–1280, no
console errors). Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-23-contrastlab/index.html

**cronnext** — browser cron expression explainer: 5-field and 6-field
(seconds) support, plain-English description, per-field breakdown, next 10
runs in any IANA timezone (`Intl`), presets, readable errors naming the
offending field, copy buttons, localStorage keeps last expression/timezone,
runs from file://. 63 Playwright checks passing (cron maths, OR day rule,
6-field seconds, timezone difference, invalid cases, overflow at
320/390/768/1280, no console errors). Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-23-cronnext/index.html

**csvdiff** — own-repo zero-dependency CLI that diffs two CSV files by a key
column: added/removed/changed/unchanged rows, auto key detection or `--key`,
`--format table|json`, `--ignore-columns`, real CSV parsing (quoted fields,
escaped quotes, embedded commas/newlines, CRLF, BOM), duplicate/empty key
errors, exit codes 0 no diff / 1 diff / 2 error. 31 `node:test` tests
passing. Source `/home/admin/csvdiff`, repo `Adeyanju-Adeola24/csvdiff`,
Pages from `/docs`, added to `external.json`; gallery rebuilt (25 builds).
Live: https://adeyanju-adeola24.github.io/csvdiff/

**recall** (extra, user-requested "build big project") — own-repo
zero-dependency full-stack spaced-repetition study platform: Node HTTP API
(17 endpoints, JSON errors, validation, 3 MB cap, no-store), SQLite via
`node:sqlite` (decks/cards/reviews with cascades), SM-2-style scheduler
(1m/10m learning steps, 1d graduate, 4d easy, ease 1.3–3.0, lapses into
relearning, day-rounded intervals, per-card grade previews), responsive
vanilla web app (Study/Decks/Stats tabs, Space + 1–4 keyboard, CSV/TSV/JSON
import, search, two-step reset/delete, toasts) and CLI (serve, decks,
add-deck, import, due, stats, export, --db/--help/--version), demo seed
script and a docs page with a real screenshot. 57 `node:test` tests passing
+ 125-check Playwright browser flow (0 console errors, 0 horizontal overflow
at 320/360/1280). Source `/home/admin/recall`, repo
`Adeyanju-Adeola24/recall`, Pages from `/docs`, added to `external.json`;
gallery rebuilt (27 builds).
Live: https://adeyanju-adeola24.github.io/recall/

**posbook** (extra, user asked for a value-creating build) — browser offline
daily cash book for POS agents/small traders: opening float, 7 transaction
types (withdrawals, transfers, airtime, bills, expenses, cash top-up/removed),
fee/commission with fee-in-cash flag, live cash/profit previews, expected vs
counted cash with Balanced/Over/Short variance, profit = fees − expenses,
previous-day carry-over, edit + inline delete confirm, localStorage per day,
History with 6-metric cards, day/all CSV (quoted, CRLF, formula-injection
guard), JSON backup + validated restore, erase-all confirm, file:// and
320–1280 layouts. 169 functional Playwright checks + 12 width/layout checks
passing, 0 console errors. Lives `projects/2026-12-23-posbook/`; gallery 28
builds. Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-23-posbook/index.html


### 2026-12-22 — `uptime-api` + `cert-monitor` (backend API + security CLI)

**uptime-api** — zero-dependency Node HTTP API wrapping statuspage results:
`GET /health`, `GET /status?host=<url>`, `GET /history?host=<url>`,
`POST /results` (batch ingest, 25h retention, 500-entry history cap, flip
detection). Lives in `projects/2026-12-22-uptime-api/` with docs `index.html`,
`meta.json`, README, tests (`node --test`, dynamic port). Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-22-uptime-api/
Also source at `/home/admin/uptime-api`.

**cert-monitor** — own-repo zero-dependency CLI + HTTP API that checks TLS
certificate expiry: severity levels (critical ≤7d, high ≤14d, medium ≤30d,
low ≤60d), issuer/subject, key size/algorithm, SHA-256 fingerprint,
self-signed detection, bulk `--file` checks with concurrency, `serve` HTTP API.
13 `node:test` tests passing. Source at `/home/admin/cert-monitor`, repo
`Adeyanju-Adeola24/cert-monitor`, Pages from `/docs`. Live:
https://adeyanju-adeola24.github.io/cert-monitor/ . Added to `external.json`;
gallery rebuilt (23 builds).


### 2026-12-19 — `lookout` (security backend, own repo)

**Name:** `lookout` — a continuous exposure monitor for the servers you own.
**Repo:** `Adeyanju-Adeola24/lookout` (source `/home/admin/lookout`)
**Live:** https://adeyanju-adeola24.github.io/lookout/
**Added to:** `daily-builds/external.json` (SOURCE + DOCS links)
**Tests:** 8/8 passing — db, checks, fingerprint, notify, scanners, targets, app, cli
**Real scan:** ran against `vps-estate` (11 owned hosts, 5 URLs), 0 new findings
**Shipped:** committed, pushed, GitHub Pages enabled from `/docs`

### 2026-12-18 — `higherlower` (game, browser build)

**Name:** `higherlower` — call the next card higher or lower, and pay for the
odds you actually took.

**Why this one:** the feed had no game since Market Rush (12-08), and the
build before it was a schema tool. A card game that computes the real
probability from the cards still in the shoe is the cleanest way to show a
browser build doing genuine arithmetic instead of fake randomness.

**Shipped:** browser build in `projects/2026-12-18-higherlower/`
(`index.html`, `style.css`, `script.js`, `meta.json`, `README.md`).

**Behaviour:** a real 52-card shoe, no jokers, shuffled from a seed you can
set — the same seed always deals the same deck and the daily seed is
today's date, so everybody plays the same cards. Before every call the game
counts the cards still in the shoe that are higher, lower or equal to the
face-up card, and shows the live counts, percentages and bars. Points are
`round(10 divided by the odds you took) plus 2 times your streak`, so a 10%
shot pays 100 points and a 90% shot pays 11. One wrong call ends the run; a
tie is a push — no points, the streak holds, and the tied card becomes the
new face-up card. Assist mode hides the odds and halves the points for
playing blind. When the run ends the game compares your score with the
score of a player who always called the more likely side, so you can see
exactly what your gambling habit cost. The shoe reshuffles when 13 cards
are left. Keyboard control: `H` or the up arrow for Higher, `L` or the down
arrow for Lower, `Space` to deal, `R` to restart, `A` to toggle assist.
Best score, best streak and the three settings live in `localStorage` and
nothing else does. The table is drawn on a canvas with real card faces, and
there is no network call at runtime.

**Verified:** 32 Playwright checks green — the empty state, dealing a card,
the odds adding up to the cards left in the shoe, the odds panel and the
bars matching the computed numbers, the buttons showing the odds and the
potential points, a call resolving, a deliberate wrong call ending the run,
the summary and the points-left-on-the-table comparison, the best score
surviving in `localStorage`, the same seed dealing the same card and two
different seeds not, the daily seed being today's date, the scoring maths
(100 points at 10%, 11 at 90%, plus 2 a round for the streak, halved blind),
assist hiding the odds, the keyboard shortcuts, the restart, the canvas
actually being painted on both sides, no horizontal overflow at 320/390/
1280px and no console errors. It also boots clean from `file://` (card
dealt, odds counted, 90 573 painted canvas pixels, no overflow, no errors).
Bugs found and fixed by those tests: the odds panel elements were never
bound (the page threw on load), `layout()` never returned the second card's
x position so only one card was ever drawn, the odds bars used the raw
fraction instead of the rounded percentage, and the "points left on the
table" line was a rough approximation — it now tracks a real safe-line
player with its own streak. Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-18-higherlower/index.html
— screenshot `preview/higherlower.png`.

---

### 2026-12-17 — `schemascope` (database / schema tool, browser build)

**Name:** `schemascope` — paste your `CREATE TABLE` statements and see the
shape of your database, plus what is wrong with it.

**Why this one:** the feed had no database or schema tool at all, and the
build before it was a browser image utility. Every backend project in this
repo starts with a schema, and every schema starts with mistakes nobody
notices until production: a table with no primary key, a foreign key with no
index, a `UNIQUE` column that still accepts two NULLs, money stored in a
`FLOAT`.

**Shipped:** browser build in `projects/2026-12-17-schemascope/`
(`index.html`, `style.css`, `script.js`, `samples.js`, `meta.json`,
`README.md`).

**Behaviour:** a hand-written DDL lexer and parser — not a regex over the
file. It reads `CREATE TABLE` (with `IF NOT EXISTS`, schema-qualified and
quoted names), column constraints (`PRIMARY KEY`, `NOT NULL`, `UNIQUE`,
`DEFAULT`, `REFERENCES`, `CHECK`, `AUTO_INCREMENT`, `GENERATED ... AS
IDENTITY`), table constraints (`PRIMARY KEY (...)`, `UNIQUE (...)`,
`FOREIGN KEY (...) REFERENCES ...`, `CHECK (...)`), `ALTER TABLE ... ADD
CONSTRAINT`, `CREATE INDEX`, `CREATE VIEW`, `CREATE TABLE ... AS SELECT`,
and `--` plus `/* */` comments. The ER diagram is drawn on a canvas, one
box per table with the columns, their types and PK/FK marks, relationship
lines labelled `1:N` or `1:1`, pan, wheel-zoom, fit, reset layout, and
click-to-select with highlighting and a detail panel. Twelve real checks,
each with a severity, the table and column it belongs to and the fix: no
primary key, a foreign key to a table that does not exist, an unindexed
foreign key, a `UNIQUE` constraint that still accepts NULLs, money in
`FLOAT`/`DOUBLE`/`REAL`, mixed column naming, a missing `created_at` or
`updated_at`, engine-specific types (`JSONB`, `SERIAL`, `ENUM`, `DATETIME2`,
`TINYTINT(1)`, `LONGTEXT`), a duplicate column, a table wider than 30
columns, an unbounded `TEXT` column used as a foreign key, and a table with
no index other than its primary key. The score out of 100, the letter grade
and the top three fixes are computed from those findings. The diagram
exports to PNG, the review exports to Markdown, and the report copies to the
clipboard. Three built-in samples: a clean commerce schema that scores 100
with zero findings, a POS schema in the B range, and a deliberately messy
legacy schema that trips every error class. `localStorage` keeps only the
last sample id — never the pasted DDL.

**Verified:** 43 Playwright checks green plus a clean `file://` boot (sample
parsed, score 25, five boxes drawn, PNG export, no overflow, no console
errors). Bugs found and fixed by those tests: a primary key written on the
column was not seen by the check, a `FOREIGN KEY` table constraint was read
as pointing at a table called `REFERENCES`, a `VARCHAR(20)` type was
rendered as `VARCHAR (20)`, a `UNIQUE` constraint was not counted as the
secondary index it creates, and every relationship line was labelled `1:1`
because a primary-key target was treated as unique — the label now depends
on the *referencing* columns being `UNIQUE`. Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-17-schemascope/index.html
— screenshot `preview/schemascope.png`.

---
### 2026-12-16 — `cropwatch` (image utility, browser build)

**Name:** `cropwatch` — see exactly what a crop keeps, before you save it.

**Why this one:** the feed had no image utility, and every phone photo
editor hides the part that matters — what actually survives the crop.

**Shipped:** browser build in `projects/2026-12-16-cropwatch/` (`index.html`,
`style.css`, `script.js`, `meta.json`, `README.md`).

**Behaviour:** drop, pick or paste an image (JPEG/PNG/WebP/GIF/AVIF) and
drag a crop rectangle over it, with the image dimmed outside the selection.
Eight handles, aspect presets (`free`, `1:1`, `4:5`, `3:2`, `16:9`, `9:16`,
`3:4`, `5:7`, `4:3`) plus a custom ratio you type in (`2.35:1`), zoom and
pan from 1× to 8× (scroll, pinch, drag, reset), rule-of-thirds and
centre-circle guides drawn over both the crop and the output preview, and
live numbers: crop pixels, print size at a chosen DPI, megapixels,
percentage of the original, the ratio in its simplest form, and the measured
size of the file that would be written. A resolution warning tells the
truth — too small for a 4×6 print (and by how many pixels), fine for 300
DPI, or larger than the source and therefore upscaled rather than sharper.
Export as JPEG, PNG or WebP with a quality slider and a background colour
for the formats without alpha; **Download crop** writes a real file and
**Copy PNG** puts it on the clipboard when the browser allows it and says so
plainly when it does not. Arrow keys move the crop by one pixel, Shift+arrow
by ten, keys 1–8 pick a resize handle, Escape releases it.

**Verified:** 32 Playwright checks green — the empty state, the load path,
the initial crop, every readout (pixels, MP, percent, print size), the
aspect presets producing exact ratios (1:1 square of 800 px, 16:9, custom
2.35:1), handle dragging, the pixel and MP readouts following the
rectangle, one-pixel and ten-pixel keyboard nudges, keyboard handle
resize, both warning wordings, zoom in and reset, the downloaded file's
name and size, the measured file size, the clipboard message, the quality
setting surviving a reload, `localStorage` holding only the six settings
and never the image, no horizontal overflow at 320/390/1280px, and no
console errors. It also boots clean from `file://` (image loads, export
downloads, no overflow, no errors). Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-16-cropwatch/index.html
— screenshot `preview/cropwatch.png`.

---

### 2026-12-15 — `tapeline` (backend service, own repo)

**Name:** `tapeline` — a webhook receiver that verifies signatures, rejects
duplicates and lets you replay what arrived.

**Why this one:** the feed had no backend service since `envdiff` (a CLI),
and `apidocs`/`joinlab` were both browser builds. A webhook inbox is the
one backend every product needs and almost everybody gets wrong: no
signature check, no idempotency, no replay, no audit trail.

**Shipped:** own repo `Adeyanju-Adeola24/tapeline` (source
`/home/admin/tapeline`), public, Pages docs at
https://adeyanju-adeola24.github.io/tapeline/ . Zero dependencies — Node
built-ins only (`node:http`, `node:sqlite`, `node:crypto`, `node:test`).

**Behaviour:** `POST /hooks/:channel` receives a signed event. The signature
is HMAC-SHA256 over the exact bytes received, compared in constant time,
in two forms: `sha256=<hex>` for the raw body and `t=<unix>,v1=<hex>` for a
timestamped signature with a tolerance window (default 300s) so a captured
signature cannot be replayed later. A bad or missing signature gets 401 and
the body is **never stored**. Idempotency works through an `Idempotency-Key`
header or a `tapeline_idempotency_key` payload field: the first delivery is
stored and answered 202, every repeat comes back 200 with the same event id
and an `x-tapeline-duplicate: true` header, and nothing new is written.
`GET /events` lists events filtered by `channel`, `since`, `limit` (capped
at 500) and `cursor`, with `nextCursor` for paging. `POST /events/:id/replay`
re-signs a stored event and posts it to the channel subscriber, recording
the status code, the error and the replay count — 409 when there is no
subscriber, 403 for an arbitrary URL unless the channel allows it, 502 when
the subscriber is unreachable. `GET /channels` never returns a secret;
`POST /channels` returns the secret exactly once.

**Security:** channel secrets are encrypted at rest with AES-256-GCM using a
scrypt-derived key, so the plaintext is shown once at creation or rotation
and never written to disk; the master key lives outside the database
(`TAPELINE_MASTER_KEY` or a 0600 file next to the database). Bodies over
1 MiB get 413 before parsing. Every response carries an
`x-tapeline-request-id`. The server binds to 127.0.0.1 by default.

**CLI:** `serve`, `channels`, `events`, `inspect <id>`, `key <channelId>`
(rotates the secret and prints the new one — how you recover from a leaked
secret), `send --channel <id> --url <url>` (signs and posts an event), and
`--help`.

**Verified:** 69 `node:test` tests green across 9 files — signature
verification (valid, wrong, missing, tampered body, unrecognised format,
timestamped in and out of window, stale timestamp, cross-channel secret),
idempotency (header and payload key, duplicates, per-channel isolation),
storage (byte-for-byte payload, headers kept, delete), listing (channel,
since, limit, cursor, cap at 500), channels (secret shown once, never
listed, rotation stops the old secret working, secret stored encrypted),
replay (status recorded, count bumped, 409/403/502 cases), limits (1 MiB
ceiling), health, the crypto primitives, and the CLI run as a real child
process. The service was then run for real: health answered, a channel was
created, a signed event was accepted (202), the same idempotency key
returned 200 with the duplicate header, a bad signature returned 401, a
replay delivered a re-signed payload to a live subscriber (200, count 2),
and the CLI printed the channels, the events and a full event. The server
was then stopped. The docs page carries the real TAP output injected by
`npm run docs`, and the live page was re-checked after deploy (no console
errors, no horizontal overflow at 320/390/1280px).

---

### 2026-12-14 — `joinlab` (learning tool, browser build)

**Name:** `joinlab` — learn SQL JOINs by watching them happen.

**Why this one:** the feed had no learning tool since Revision Sprint, and
apidocs was a documentation tool, not a teaching one. Every backend project
in the repo talks about relations; nobody had shown what an INNER JOIN does
to two tables row by row.

**Shipped:** browser build in `projects/2026-12-14-joinlab/` (`index.html`,
`style.css`, `script.js`, `meta.json`, `README.md`).

**Behaviour:** two tables side by side with their rows already on screen.
Pick the join type (`INNER`, `LEFT`, `RIGHT`, `FULL OUTER`, `CROSS`), pick
the two key columns, then step through the left table with **Next match** or
**Play**. Each step shows the left row being tested with its key value
highlighted, every right row marked **✓ matches** or **✗ no match**, and the
rows that step adds to the result (including the NULL-padded rows an outer
join adds). The result table fills in as you step — matched rows green,
NULL-padded rows amber — and the counts show left rows, right rows, matched
pairs, result rows so far and the right rows that matched nothing (the
records an INNER JOIN silently drops). The SQL is written for you from the
chosen type and key columns, with a copy button, and a "watch for" panel
changes with the join type to explain what that type quietly does.

**Also:** three datasets (`customers × orders`, `students × courses`,
`products × order items`), each containing a row that matches many, a row
that matches nothing and a row pointing at a record that does not exist;
every cell in either table is editable and the join re-runs on the new data
(break a key and watch an INNER JOIN drop a row the moment you do it); a key
that never matches gives a readable inline message; `localStorage` keeps
only the last dataset and the last join type.

**Verified:** 28 Playwright checks green — the default counts, all five join
types and their exact row counts (INNER 5, LEFT 7 with 2 NULL-padded,
RIGHT 6, FULL OUTER 8, CROSS 30), the stepper, Play, the cell editor, the
SQL output for every type, the empty-result message, the other two
datasets, `Step back`, the copy button, localStorage restore, no console
errors and no horizontal overflow at 320/390/1280px. The live page was
re-checked after deploy (all five SQL variants, no console errors, no
overflow). Screenshot at `preview/joinlab.png`.

---
### 2026-12-13 — `apidocs` (documentation tool, browser build)

**Name:** `apidocs` — turn an OpenAPI file into a readable API reference.

**Why this one:** the feed had no documentation tool at all, and every
backend project in this repo has an API whose endpoint list lives in
somebody's head.

**Shipped:** browser build in `projects/2026-12-13-apidocs/` (`index.html`,
`style.css`, `script.js`, `samples.js`, `samples/openapi3.json`,
`samples/swagger2.json`, `meta.json`, `README.md`).

**Behaviour:** drop, pick or paste an OpenAPI 3.x or Swagger 2.0 document
(JSON or YAML) and read it as a reference. A sidebar lists every endpoint
grouped by tag (method badge, path, one-line summary) and clicking one jumps
to its panel. Each panel shows the summary and description, the auth scheme
(bearer, basic, API key in header/query/cookie, OAuth 2.0, with scopes), the
parameters (path, query, header, cookie) in a table with required marked,
the request body schema as a field table (name, type, required, example,
default, enum, description), every response code with its schema, and a
copyable `curl` command built from the real server URL and path, with the
example value of every required path and query parameter, the auth header and
a JSON body generated from the request schema.

**Schemas:** `type`, `format`, `enum`, `default`, `items`, `properties`,
`required`, local `$ref` (`#/components/schemas/...` and
`#/definitions/...`), nested objects, arrays of objects (shown as
`lines[].description`), and `oneOf`/`anyOf`/`allOf` as a readable "one of"
list. A self-referencing schema stops at three levels. Example values come
from the spec's `example`/`examples`/`enum` when they exist, otherwise they
are generated from the type, the format and the field name.

**Also:** a search box that filters on method, path, tag and summary;
GET/POST/PUT/PATCH/DELETE filter chips; two built-in samples (an OpenAPI 3
ledger API with 10 endpoints and a Swagger 2 task queue with 4); a small YAML
subset parser (nested maps, lists, quoted and unquoted scalars, flow
collections, comments, block scalars); a readable inline error for invalid
JSON, invalid YAML or a document with no `openapi`/`swagger` key;
`localStorage` keeps only the last spec and the last method filter.

**Verified:** 25 Playwright checks green — the sample renders with the
sidebar count matching the panel count and a curl on every panel, `$ref`
expansion, nested and array schemas, search and chip filters, both sample
formats, a YAML spec, broken JSON and a non-spec document, the file picker,
no console errors, and no horizontal overflow at 320/390/1280px. The live
page was re-checked after deploy (10 panels, 10 curls, no console errors).
Screenshot at `preview/apidocs.png`.

---
### 2026-12-12 — `envdiff` (CLI, own repo)

**Name:** `envdiff` — compare two environment files and see exactly what
changed, without printing a secret.

**Why this one:** the feed had run six browser builds in a row and the daily
feed is not frontend-only. Every deploy means environment files drift, and a
missing key in production is discovered the ugly way.

**Shipped:** own repo `Adeyanju-Adeola24/envdiff` (source
`/home/admin/envdiff`: `src/cli.js`, `src/parse.js`, `src/diff.js`,
`src/format.js`, `src/secrets.js`, `src/version.js`, `test/`, `scripts/`,
`docs/`, `examples/`). Zero dependencies, Node built-ins only. Live docs:
https://adeyanju-adeola24.github.io/envdiff/ — added to
`daily-builds/external.json` with SOURCE + DOCS links.

**Behaviour:** `envdiff <before> <after>` compares two `.env` files; either
side may be `-` to read stdin. Every key is listed alphabetically with a
status of added, removed, changed or unchanged, followed by a summary line
(`2 added, 0 removed, 5 changed, 6 unchanged`).

**Secrets are never printed by default.** A key whose name contains KEY,
SECRET, TOKEN, PASSWORD, PASSWD, PWD, CREDENTIAL, PRIVATE, AUTH, SALT,
CERT, SIGNATURE, APIKEY, ACCESS or DSN shows its status but never its value
— in the table, in the JSON and in the merged file (a masked secret stays
commented out so a merged file can never be mistaken for a deployable one).
`--show-secrets` reveals the values and prints a warning to stderr first.

**Options:** `--format table|json|dotenv`, `--merged` (after file wins, every
changed key gets a `# changed` comment, every removed key is kept as a
commented-out line), `--strict` (a removed key also fails), `--help`,
`--version`. Exit codes: `0` no drift, `1` drift found, `2` usage or file
error. Parsing: `KEY=value` and `export KEY=value`, single/double/bare
values, `\n` `\t` `\\` decoded inside double quotes, blank lines and `#`
comments ignored, inline `# comment` after a bare value stripped, whitespace
trimmed, a line with no `=` is a parse warning on stderr (never a crash),
CRLF and BOM handled, last value wins for a duplicate key.

**Verified:** 77 `node:test` tests green — parser, comparator, secret
masking, all three output formats and the real command line (exit codes,
stdin handling, error messages). Run for real against the example files and
the output checked; the docs page is generated from a real run. Screenshot at
`preview/envdiff.png`.

---
### 2026-12-11 — `regexlab` (developer tool, browser build)

**Name:** `regexlab` — test a regular expression and see exactly what it matches.

**Why this one:** the feed had no developer tool yet, and a regex tester is the
page every developer opens when a pattern misbehaves.

**Shipped:** browser build at
`/home/admin/daily-builds/projects/2026-12-11-regexlab/` (index.html,
style.css, script.js, meta.json, README.md). Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-11-regexlab/

**Behaviour:** the pattern is compiled with the browser's own `RegExp`, so the
tool shows exactly what the pattern does in real code. Six real flag toggles
(`g`, `i`, `m`, `s`, `u`, `y`), each with a one-line explanation. Every match
is highlighted with a numbered badge in the preview, and listed in a match
table with its numbered and named capture groups. Match count and match time
in milliseconds. Eight clickable recipes — email, URL, ISO date, IPv4, hex
colour, Nigerian phone, slug, strong password — each with a pattern, the
right flags and a sample text. Copy pattern, copy test text, reset.

The **explain panel** tokenises the pattern and describes every piece in plain
English: literals, character classes, shorthand classes, quantifiers (greedy
and lazy), groups, named groups, alternation, anchors, escapes, shorthand
escapes, backreferences, lookaheads and lookbehinds. An invalid pattern shows
a readable error naming the problem instead of a blank page.

**Verified:** 122 Playwright checks green — all eight recipes, flag behaviour,
groups and named groups, every explained construct, invalid-pattern and
no-match states, clipboard, reset, `localStorage` hygiene (the test text is
never stored), zero console errors, no horizontal overflow at
320/390/768/1024/1280px, side-by-side layout confirmed at 1280px, boots
clean from `file://`. Screenshot at `preview/regexlab.png`.

---
### 2026-12-10 — `changelog-forge` (generator, browser build)

**Name:** `changelog-forge` — paste a git log, get a clean Keep a Changelog file.

**Why this one:** the feed had no generator yet, and a changelog is the one
piece of release hygiene that always gets skipped when you ship every day.

**Shipped:** browser build at
`/home/admin/daily-builds/projects/2026-12-10-changelog-forge/` (index.html,
style.css, script.js, meta.json, README.md). Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-10-changelog-forge/

**Behaviour:** parses `git log --oneline`, `--pretty=format` with short dates,
full `git log` blocks (commit, Author, Date, indented multi-paragraph bodies)
and plain subject lists. Conventional-commit prefixes map to Added, Changed,
Fixed, Removed and Security; unknown prefixes fall back to keyword heuristics
(added, fixed, removed, security, performance). A `!` before the colon or a
`BREAKING CHANGE` body note marks a breaking entry, which moves into its own
section at the top. Output is a versioned Keep a Changelog Markdown document
with the scope kept in the entry text and the hash as a trailing HTML comment,
plus a GitHub-style HTML preview. Version, release date, project name, hash
toggle, empty-section toggle and per-section chips are editable; copy to
clipboard and download `.md` included. Only the release details are stored in
`localStorage` — never the pasted log.

**Verified:** 123 Playwright checks green — all five log formats, keyword
fallback, both breaking-change styles, section filters, toggles, clipboard,
download, localStorage hygiene, warning and empty states, zero console
errors, no horizontal overflow at 320/390/768/1024/1280px, boots clean from
`file://`. Screenshot at `preview/changelog-forge.png`.

---
### 2026-12-09 — `spendscope` (data visualiser, browser build)

**Name:** `spendscope` — paste a CSV of transactions, see where the money went.

**Why this one:** the feed had no data visualiser yet, and a "where did the
money go" board is the most useful next board for someone building commerce
software for small businesses.

**Shipped:** browser build at
`/home/admin/daily-builds/projects/2026-12-09-spendscope/` (index.html,
style.css, script.js, meta.json, README.md). Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-09-spendscope/

**Behaviour:** real CSV parser (delimiter auto-detection for comma, semicolon,
tab and pipe; UTF-8 BOM; CRLF; quoted fields with delimiters or newlines;
blank lines; headerless files). Column mapping detected by name (date,
description/merchant/note, amount/total/price, category/type) with dropdowns
for anything ambiguous and for headerless files. Money held as integer kobo,
dates as YYYY-MM-DD / DD/MM/YYYY / `9 Nov 2026`. Negative amounts treated as
income and excluded from spend totals. Unusable rows are counted, never a
crash.

**The board:** five tiles (total spend, transactions, average, biggest
expense, date range), three hand-drawn canvas charts (spend by category with
share percentages, spend by day or week, weekday pattern), five biggest
expenses linked to the category bars on hover, category filter chips, and a
sortable transaction table (first 100 rows rendered). No network calls at
runtime; only the column mapping and the last filter are remembered.

**Verified:** 69 Playwright checks green — parsing edge cases (semicolon +
quoted comma + BOM + CRLF, tab separated, bad rows, DD/MM/YYYY with quoted
naira amounts, no header row, signed files), totals, filters, sorting, chart
pixels actually painted, tooltips, zero console errors, no horizontal
overflow at 320/390/768/1024/1280px, boots clean from `file://`. Screenshot at
`preview/spendscope.png`.

---
### 2026-12-08 — `market-rush` (game, browser build)

**Name:** `market-rush` — a 60-second canvas arcade game about running one
market stall.

**Why this one:** the feed had no game yet, and the gallery needed something
genuinely playable on a phone, not a demo of a game.

**Shipped:** browser build at
`/home/admin/daily-builds/projects/2026-12-08-market-rush/` (index.html,
style.css, script.js, meta.json, README.md). Live:
https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-08-market-rush/

**Behaviour:** customers ask for one of eight items (charger, shirt, cooking
oil, phone case, sneakers, cocoa beans, bicycle, blender); tap the right one
of six shelf slots before the patience bar empties. Correct tap = cash +
combo, wrong tap or lost customer = a strike, three strikes end the round.
60-second round, score = cash, combos multiply (x2 at 3, x3 at 6, x4 at 9).
Three waves — Open, Busy, Rush hour — shorten patience, speed up arrivals
and add distractors. High score in `localStorage` (`marketrush.best.v1`),
shown on the start screen and on the results card.

**Polish:** hand-drawn canvas customer, item icons, patience bar, wave
banner, floating `+₦`, screen shake and spark particles, Web Audio bleeps
generated in code, `prefers-reduced-motion` respected, pointer + keyboard
(`1`–`6`, `Space`, `P`, `R`), auto-pause on blur.

**Verified:** 51 Playwright checks green (gameplay logic, pause freezes the
clock, restart, keys, results + new-record badge, wave change, zero console
errors, no horizontal overflow at 320/390/768/1024/1280px, boots clean from
`file://`) plus a fake-clock check that the round ends on "Time up" at 60 s.
Screenshot at `preview/market-rush.png`.

---
### 2026-12-06 — `salespulse` (CLI + data pipeline, own repo)

**Name:** `salespulse` — a zero-dependency Node CLI that turns a sales CSV into
a clear, printable report.

**Why this one:** the feed so far runs utility → backend → learning → full-stack.
Today is a **CLI + data pipeline** build: local, testable, no API key, and
genuinely useful to a small shop. Drop in a sales export (Shopify, WooCommerce
or EkitiMarket's own orders) and get revenue, best sellers, weekday patterns and
a restock list. It also gives the feed a CLI category to rotate from.

**Own repo:** `Adeyanju-Adeola24/salespulse` (public), source at
`/home/admin/salespulse/`. Then add it to `external.json` with `repoUrl` and
`liveUrl` (the docs page).

**Layout**

```
package.json     scripts: start (prints help), test (node --test), demo
src/cli.js       argument parsing, --help, exit codes
src/csv.js       CSV parser (quotes, commas, CRLF, BOM) and row mapping
src/report.js    the report maths and the three output formats
src/format.js    money and date formatting
test/            node:test suite, 12+ tests
sample-data/     sales-sample.csv and stock-sample.csv
docs/index.html  usage plus a real generated sample report
README.md
```

**Behaviour**

- `node src/cli.js --input <file.csv>` prints the report to the terminal.
- Flags: `--format text|md|json` (default `text`), `--out <file>` (write the
  output to a file), `--since YYYY-MM-DD`, `--top N` (default 5),
  `--stock <file.csv>` (enables the restock list), `--help`.
- Column mapping is forgiving: `date` `day` `product` `item` `sku`
  `quantity` `qty` `unit_price` `price` `revenue` `amount` `total`
  `category`. Missing `revenue` is computed as `unit_price × quantity`. A row
  without a product name or a usable amount is skipped and counted as a
  warning — never a crash.
- Dates: accept `YYYY-MM-DD` and `DD/MM/YYYY`.
- Money: parse to integer kobo, never floats; format as `₦12,500.00`.
- Report sections: headline (revenue, orders, units, average order value, date
  range), top products by revenue, revenue by weekday, best and worst day,
  revenue by category, restock list (from `--stock`: items with no sales), and a
  warnings line with the number of skipped rows.
- `--format json` emits `{ generatedAt, range, totals, topProducts, byWeekday,
  byCategory, restock, warnings }`.
- Exit codes: `0` ok, `1` bad input or missing file, `2` no usable rows.

**Quality bar:** 12+ real tests (quoted fields containing commas, CRLF, BOM,
missing columns, skipped rows, date filtering, both date formats, kobo
arithmetic, md and json output shape). README with real sample output.
`docs/index.html` shows the actual generated report and the usage.

**Ship:** own repo → push → Pages from `/docs` → add to `external.json` →
rebuild the gallery → poll until the docs URL returns 200.

### 2026-12-07 — `prompt-lab` (AI-shaped browser build, in this repo)

**Name:** `prompt-lab` — an offline workbench for AI prompts: live token and
cost estimates, an eight-point structure checklist with fixes, named versions,
six starting templates, and a word-level diff between two drafts. Browser
build in `projects/2026-12-07-prompt-lab/`. Vanilla HTML/CSS/JS, `localStorage`
only, no network calls at runtime.
