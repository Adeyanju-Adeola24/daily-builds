# markpad

A small live Markdown previewer. Write on the left, read the rendered preview on the right. No libraries, no network calls, no uploads.

Single self-contained `index.html`. Runs from `file://` and from GitHub Pages.

## Live

https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-27-markpad/index.html

## How to use

1. Type Markdown in the **Markdown** pane — the preview updates on every keystroke.
2. Use the toolbar for **bold**, *italic*, headings, inline code, links, bullet lists and quotes. It wraps the selection, or inserts a placeholder when nothing is selected.
3. **Copy HTML** puts the rendered HTML on the clipboard.
4. **Download .md** saves the source as `markpad-YYYY-MM-DD.md`.
5. **Load sample** restores the demo document; **Clear** empties the editor.
6. Word count, character count and estimated reading time (200 words/min) update as you type.

Source is saved in `localStorage` under `markpad:v1`.

## Supported Markdown

- Headings `#` to `######`
- **Bold** (`**text**`), *italic* (`*text*`), ***bold italic***, ~~strikethrough~~, inline `` `code` ``
- Fenced code blocks (optional language tag)
- Links `[text](url)` and images `![alt](url)`
- Ordered lists, unordered lists, blockquotes, horizontal rules (`---`)

## Safety

Raw HTML is escaped and shown as text — `<script>` or `<img onerror=...>` never run. Links only allow `http:`, `https:`, `mailto:` and relative URLs; `javascript:` and `data:` URLs are left as plain text. External links open with `rel="noopener noreferrer"`. The renderer is pure (`window.__markpad.render`).
