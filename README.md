# Daily Builds

**One small, genuinely useful thing shipped every single day** — original code,
no templates, live on GitHub Pages.

Live gallery: **https://adeyanju-adeola24.github.io/daily-builds/**

Each build lives in `projects/YYYY-MM-DD-slug/` and is completely self-contained:
open `projects/<slug>/index.html` and it just works.

## How it works

- A scheduled agent picks one idea per day
- Builds it properly — responsive, accessible, no console errors, tested
- Writes it into `projects/`, regenerates the gallery, commits and pushes
- GitHub Pages rebuilds and the build goes live automatically

```bash
node build-gallery.mjs      # regenerate index.html + the table below
```

<!-- BUILD-LOG:START -->
| Date | Build | What it does | Stack |
|---|---|---|---|
| 2026-12-04 | [Invoice Generator](projects/2026-12-04-invoice-generator/) | Build a clean invoice, add line items, apply VAT, then print it to PDF. Nothing leaves your browser. | `utility` `generator` `vanilla-js` `localstorage` |
<!-- BUILD-LOG:END -->
