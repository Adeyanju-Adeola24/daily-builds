# Changelog Forge

Paste the output of `git log`, get a proper Keep a Changelog file — versioned,
sectioned and ready to commit.

Daily build for **10 December 2026**.

## Use it

Open `index.html` in a browser — no build step, no server, no network calls.
Works from `file://` and from GitHub Pages.

1. Press **Load sample log** to see it work on a full `git log` output.
2. Or paste your own log, or drop a `.txt` / `.log` file onto the drop zone.
3. Set the version, release date and project name.
4. Press **Build changelog**.
5. Copy the Markdown or download it as a `.md` file.

## Log formats it reads

| Format | Example |
|---|---|
| `git log --oneline` | `a1b2c3d feat(api): add pagination` |
| `git log --pretty=format:"%h %ad %s" --date=short` | `a1b2c3d 2026-12-08 feat(api): add pagination` |
| Full `git log` | `commit` blocks with Author, Date and an indented body |
| Plain subject lists | one commit per line, no hash |
| Single lines | `fix: stop the gallery from dropping the newest build` |

Dates are picked up from `--date=short` output and from the `Date:` header of a
full log (`Tue Dec 8 10:32:11 2026 +0100` becomes `2026-12-08`).

## How commits are classified

**Conventional-commit prefixes** map straight to a section:

| Prefix | Section |
|---|---|
| `feat` | Added |
| `fix` | Fixed |
| `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert` | Changed |

**Anything else** falls back to keyword heuristics — `added`, `new`, `implement`
→ Added; `fixed`, `bug`, `resolve`, `crash` → Fixed; `removed`, `delete`,
`drop`, `cleanup` → Removed; `security`, `vulnerability`, `CVE`, `leak` →
Security; `updated`, `changed`, `performance`, `rename` → Changed. A commit
that matches nothing lands under **Changed**.

**Breaking changes** are detected two ways: a `!` before the colon
(`feat(api)!: ...`) or a `BREAKING CHANGE` note in the commit body. Those
entries move into their own **Breaking changes** section at the top of the
release.

## What comes out

- **Keep a Changelog** structure: title, the standard intro lines, then
  `## [1.4.0] - 2026-12-10`
- One `### Added` / `Changed` / `Fixed` / `Removed` / `Security` section per
  non-empty type, newest first
- Scope kept in the entry text — `add pagination **(api)**`
- The raw hash kept as a trailing HTML comment — `<!-- a1b2c3d -->` — so the
  Markdown stays clean and the commit is still traceable
- A **GitHub-style HTML preview** of exactly the same content
- **Copy** to clipboard and **Download .md** (Blob URL, no server)

## Controls

| Control | What it does |
|---|---|
| Version | The version in the heading — `## [1.4.0] - 2026-12-10` |
| Release date | The date after the version; leave empty for `## [1.4.0]` |
| Project name | The document title and the intro line; empty means "Changelog" |
| Include commit hashes | Keeps or drops the `<!-- hash -->` suffix |
| Include empty sections | Shows sections with no entries, marked `- _No changes._` |
| Section chips | Switch individual sections on or off — both outputs follow |

## Privacy

There is no `fetch`, no CDN, no analytics and no API key. The only thing
written to `localStorage` is your version, date, project name, the two toggles
and which sections are switched on. The pasted log is never stored.

## Technical notes

- Hand-written parser: no regular-expression-only shortcuts, quoted log lines
  and indented multi-paragraph bodies are handled
- Order is preserved exactly as it arrives, which keeps `git log`'s
  newest-first ordering
- Dark palette matching the Daily Builds gallery, responsive from 320px with
  no horizontal scroll, `prefers-reduced-motion` respected
- Zero dependencies. `index.html` + `style.css` + `script.js`

## Files

| File | What it is |
|---|---|
| `index.html` | Markup: input panel, release controls, section chips, outputs |
| `style.css` | Dark palette, controls, chips, Markdown pane and light GitHub preview |
| `script.js` | Log parser, classifier, Markdown and HTML renderers, controls |
| `meta.json` | Gallery metadata |
