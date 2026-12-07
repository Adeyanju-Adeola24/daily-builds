# Prompt Lab

**Write a prompt. See what it costs. Find what is missing. Keep every version.**

Prompt Lab is an offline workbench for AI prompts. It lives entirely in your browser — no key, no server, no network call — and it answers the questions that come up every time you write a prompt for a model:

- How many tokens is this, roughly?
- What will this request cost?
- What have I forgotten to say?
- What exactly did I change between two attempts?

---

## What it does

### Live measurement
Characters, words, lines, estimated tokens and reading time, updating as you type. Token count is an estimate from character and word length — good enough to plan with, never a billing figure.

### Cost model
Pick a model, see the estimated request cost for your prompt plus the expected answer length. The prices are examples you can edit to match your provider, and your edits are saved in the browser.

### Structure checklist
Eight things a strong prompt usually has, checked live:

| Check | Why it matters |
|---|---|
| Role or persona | "You are a ..." removes a lot of guessing |
| A clear task verb | write, summarise, classify, list, extract, compare |
| Context or input | say what the material is and where it starts |
| Output format | a list, a table, JSON, N words |
| Constraints | at most 3 items, under 120 words, no jargon |
| An example | one sample teaches more than a paragraph of rules |
| Delimited input | mark where input starts and ends |
| Success criteria or audience | say who the answer is for |

Each missing item comes with the fix, not just the verdict. The score is a plain 0–100 with a plain-English label.

### Versions
Save any draft with a name. Load an old one back, copy it, delete it. Fifty versions kept in the browser.

### Templates
Six starting points that already satisfy most of the checklist: product listing, support reply, summarise, extract to JSON, code review, study cards. Save your own prompt as a template too.

### Diff
Paste two versions, compare them word by word. Added words are highlighted, removed words are struck through, unchanged text stays dim. Counts tell you how much actually moved.

### Your data
Everything is stored in `localStorage` on your own machine. Export it all as JSON whenever you like, or erase it in one click. Nothing is sent anywhere.

---

## Use it

Open `index.html` in a browser — that is all. It works from a file on disk and from the web.

| Action | How |
|---|---|
| Write | Type in the editor, top left |
| Measure | Live numbers update on every keystroke |
| Set the cost model | Choose a model, edit the prices if yours differ |
| Save a version | Name it, then **Save version** |
| Load a version | **Load** on any saved version |
| Compare two drafts | Paste into the Diff section, press **Compare** |
| Start from a template | **Use template** on any template card |

---

## Design notes

- **No dependencies.** Plain HTML, CSS and JavaScript — one file each.
- **No network calls at runtime.** System fonts only, so it works with the machine offline.
- **Keyboard friendly.** Every control is a real button or input, visible focus rings, Enter saves a version or template.
- **Responsive from 320px.** The two-column layout collapses to one column on small screens.
- **Respects `prefers-reduced-motion`.**
- **Nothing breaks on a corrupt store.** If the saved data cannot be parsed, the tool starts empty instead of failing.

---

## Files

```
index.html   the app
style.css    the styling
script.js    the logic — estimation, checklist, diff, storage
meta.json    gallery metadata
```

---

Part of the [Daily Builds](https://adeyanju-adeola24.github.io/daily-builds/) series by [Adeyanju-Adeola24](https://github.com/Adeyanju-Adeola24) — one small, working thing shipped every day.
