#!/usr/bin/env node
/* =====================================================================
   build-gallery.mjs
   Scans every folder under projects/ for a meta.json and regenerates:
     - index.html  (the live gallery)
     - README.md   (the build log table between the markers)
   Run: node build-gallery.mjs
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PROJECTS = path.join(ROOT, 'projects');

const esc = s => String(s ?? '')
  .replace(/&/g, '\u0026')
  .replace(/</g, '\u003c')
  .replace(/>/g, '\u003e')
  .replace(/"/g, '\u0022');

const local = fs.existsSync(PROJECTS)
  ? fs.readdirSync(PROJECTS, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => {
        const metaPath = path.join(PROJECTS, d.name, 'meta.json');
        let meta = {};
        if (fs.existsSync(metaPath)) {
          try { meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')); } catch { meta = {}; }
        }
        return {
          slug: d.name,
          title: meta.title || d.name,
          description: meta.description || '',
          tags: Array.isArray(meta.tags) ? meta.tags : [],
          date: meta.date || d.name.slice(0, 10),
          status: meta.status || 'live',
          external: false
        };
      })
  : [];

/* builds that live in their own repository */
const EXTERNAL_FILE = path.join(ROOT, 'external.json');
let external = [];
if (fs.existsSync(EXTERNAL_FILE)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(EXTERNAL_FILE, 'utf8'));
    external = (Array.isArray(parsed) ? parsed : []).map(e => ({
      slug: e.slug || e.title,
      title: e.title || '',
      description: e.description || '',
      tags: Array.isArray(e.tags) ? e.tags : [],
      date: e.date || '',
      status: e.status || 'live',
      repoUrl: e.repoUrl || '',
      liveUrl: e.liveUrl || '',
      demoUrl: e.demoUrl || '',
      external: true
    }));
  } catch { external = []; }
}

const projects = [...local, ...external]
  .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

/* ---------- index.html ---------- */
const cards = projects.map(p => `
      <article class="card" data-tags="${esc(p.tags.join(',').toLowerCase())}">
        <div class="card-top">
          <span class="card-date">${esc(p.date)}</span>
          <span class="card-status">${esc(p.status)}</span>
        </div>
        <h2>${esc(p.title)}</h2>
        <p>${esc(p.description)}</p>
        <ul class="tags">${p.tags.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
        ${p.external
          ? `<a class="open" href="${esc(p.repoUrl)}" target="_blank" rel="noopener">SOURCE ↗</a>` +
            (p.demoUrl ? `<a class="open" href="${esc(p.demoUrl)}" target="_blank" rel="noopener">DEMO ↗</a>` : '') +
            (p.liveUrl ? `<a class="open" href="${esc(p.liveUrl)}" target="_blank" rel="noopener">DOCS ↗</a>` : '')
          : `<a class="open" href="projects/${esc(p.slug)}/index.html">OPEN BUILD ↗</a>`}
      </article>`).join('');

const allTags = [...new Set(projects.flatMap(p => p.tags))].sort();
const tagChips = allTags.map(t => `<button class="tag-filter" data-tag="${esc(t.toLowerCase())}">${esc(t)}</button>`).join('');

const indexHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Daily Builds — Adeyanju Adeola</title>
<meta name="description" content="One small, useful, fully working thing shipped every day by Adeyanju Adeola.">
<meta name="theme-color" content="#08090b">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{--bg:#08090b;--panel:#101319;--line:rgba(255,255,255,.09);--txt:#f2f5fa;--mut:#98a2b3;--acc:#ff5c35;
--display:'Bricolage Grotesque',sans-serif;--body:'Inter',system-ui,sans-serif;--mono:'JetBrains Mono',monospace}
*,*::before,*::after{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--txt);font-family:var(--body);line-height:1.6;-webkit-font-smoothing:antialiased}
body::before{content:"";position:fixed;inset:0;pointer-events:none;background:radial-gradient(circle at 15% 10%,rgba(255,92,53,.08),transparent 45%)}
.wrap{position:relative;max-width:1080px;margin:0 auto;padding:0 20px}
header{padding:70px 0 34px;border-bottom:1px solid var(--line)}
.kicker{font-family:var(--mono);font-size:11px;letter-spacing:.22em;color:var(--acc);text-transform:uppercase;margin-bottom:18px}
h1{font-family:var(--display);font-weight:800;font-size:clamp(34px,6.4vw,72px);line-height:1;letter-spacing:-.03em;margin:0 0 18px}
.lede{color:var(--mut);font-size:17px;max-width:62ch;margin:0 0 26px}
.stats{display:flex;gap:26px;flex-wrap:wrap;font-family:var(--mono);font-size:12px;color:var(--mut-2)}
.stats b{color:var(--txt);font-family:var(--display);font-size:20px;margin-right:7px}
.filters{display:flex;gap:8px;flex-wrap:wrap;margin:34px 0 24px}
.tag-filter{font-family:var(--mono);font-size:11px;color:var(--mut);background:transparent;border:1px solid var(--line);border-radius:99px;padding:7px 13px;cursor:pointer;transition:.2s}
.tag-filter:hover,.tag-filter.on{border-color:var(--acc);color:var(--txt);background:rgba(255,92,53,.1)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:16px;padding:10px 0 70px}
.card{background:linear-gradient(180deg,#141821,#101319);border:1px solid var(--line);border-radius:14px;padding:20px;display:flex;flex-direction:column;gap:11px;transition:.25s}
.card:hover{transform:translateY(-4px);border-color:rgba(255,255,255,.2);box-shadow:0 22px 46px rgba(0,0,0,.45)}
.card-top{display:flex;justify-content:space-between;font-family:var(--mono);font-size:10px;color:var(--mut-2);letter-spacing:.08em}
.card-status{color:#3ddc97}
.card h2{font-family:var(--display);font-weight:700;font-size:22px;margin:0;line-height:1.1}
.card p{color:var(--mut);font-size:14px;margin:0;flex:1}
.tags{display:flex;gap:6px;flex-wrap:wrap;list-style:none;padding:0;margin:0}
.tags li{font-family:var(--mono);font-size:9.5px;color:var(--mut);border:1px solid var(--line);border-radius:99px;padding:3px 8px}
.open{font-family:var(--mono);font-size:11px;color:var(--acc);text-decoration:none;letter-spacing:.05em;margin-right:16px}
.open:hover{color:#ffd166}
footer{border-top:1px solid var(--line);padding:26px 0 44px;color:var(--mut-2);font-family:var(--mono);font-size:11px;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}
a{color:inherit}
.empty{color:var(--mut-2);font-family:var(--mono);font-size:13px;padding:40px 0}
@media(max-width:640px){header{padding:48px 0 26px}}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <p class="kicker">Daily builds / by Adeyanju Adeola</p>
    <h1>One useful thing,<br>every single day.</h1>
    <p class="lede">Small tools, toys and utilities shipped straight from the build machine — original code, no templates, live on GitHub Pages.</p>
    <div class="stats"><span><b>${projects.length}</b>builds</span><span><b>${allTags.length}</b>categories</span><span><b>100%</b>original code</span></div>
  </header>
  <div class="filters">${tagChips}</div>
  <main class="grid" id="grid">${cards || '<p class="empty">No builds yet — the first one is loading.</p>'}</main>
  <footer>
    <span>© ${new Date().getFullYear()} Adeyanju Adeola · CYBERX AI LAB</span>
    <span><a href="https://github.com/Adeyanju-Adeola24">github.com/Adeyanju-Adeola24</a></span>
  </footer>
</div>
<script>
  const chips=[...document.querySelectorAll('.tag-filter')];
  const cards=[...document.querySelectorAll('.card')];
  chips.forEach(c=>c.addEventListener('click',()=>{
    chips.forEach(x=>x.classList.remove('on'));
    c.classList.add('on');
    const t=c.dataset.tag;
    cards.forEach(card=>{
      card.style.display=(t==='all'||card.dataset.tags.includes(t))?'':'none';
    });
  }));
</script>
</body>
</html>
`;

fs.writeFileSync(path.join(ROOT, 'index.html'), indexHtml);

/* ---------- README table ---------- */
const rows = projects.map(p => {
  const link = p.external ? p.repoUrl : `projects/${p.slug}/`;
  const stack = p.tags.map(t => '`' + t + '`').join(' ');
  return `| ${p.date} | [${p.title}](${link}) | ${p.description} | ${stack} |`;
}).join('\n');

const readmePath = path.join(ROOT, 'README.md');
if (fs.existsSync(readmePath)) {
  let md = fs.readFileSync(readmePath, 'utf8');
  const start = '<!-- BUILD-LOG:START -->';
  const end   = '<!-- BUILD-LOG:END -->';
  const block = `${start}\n| Date | Build | What it does | Stack |\n|---|---|---|---|\n${rows || '| — | — | no builds yet | — |'}\n${end}`;
  if (md.includes(start) && md.includes(end)) {
    md = md.replace(new RegExp(`${start}[\\s\\S]*?${end}`), block);
  } else {
    md += '\n\n' + block + '\n';
  }
  fs.writeFileSync(readmePath, md);
}

console.log(`gallery rebuilt — ${projects.length} build(s)`);
