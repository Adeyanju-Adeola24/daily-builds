# plotpad

Browser CSV/TSV → SVG chart tool. Paste data or load a local `.csv`/`.tsv` file (read in-browser, never uploaded), pick columns, choose line/bar/scatter, and render an inline SVG chart.

## Features
- Paste text or choose a local file (File API, in-browser only)
- Auto-detect or manual delimiter (CSV/TSV)
- First-row-as-header toggle
- Quoted fields, escaped quotes, newlines inside quotes
- Blank-line skipping + row/column counts
- Auto-detect numeric columns; toggle series with checkboxes
- Line, bar, scatter chart types
- X column: numeric or category
- Responsive SVG chart: title, axis labels, ticks, nice-number scaling, legend, gridlines, tooltips
- Data preview table
- Download SVG, copy chart summary as text
- Load example dataset, clear
- localStorage state persistence (text, settings, series) with safe fallback
- Works from `file://`, zero dependencies, no network, no console errors
- Keyboard accessible, responsive to 320px

## File
`index.html` — single self-contained HTML file with embedded CSS and JS.

## Run
Open `index.html` directly in a browser or serve from any static host. No build step.
