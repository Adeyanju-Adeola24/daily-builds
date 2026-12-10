/* Changelog Forge — daily build 2026-12-10, Adeyanju Adeola.
   Turns pasted git log output into a versioned Keep a Changelog Markdown
   file plus a GitHub-style preview. Runs entirely in the browser: no
   network calls, no dependencies, works from file:// and from Pages. */

(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Constants
   * ------------------------------------------------------------------ */

  var LS_KEY = 'changelogforge.settings.v1';

  var AMP = String.fromCharCode(38);

  var SECTION_ORDER = ['Added', 'Changed', 'Fixed', 'Removed', 'Security'];
  var ALL_SECTIONS = ['Breaking changes'].concat(SECTION_ORDER);

  /* Conventional-commit prefix -> Keep a Changelog section */
  var TYPE_MAP = {
    feat: 'Added',
    fix: 'Fixed',
    docs: 'Changed',
    style: 'Changed',
    refactor: 'Changed',
    perf: 'Changed',
    test: 'Changed',
    build: 'Changed',
    ci: 'Changed',
    chore: 'Changed',
    revert: 'Changed'
  };

  /* Keyword fallback for commits with no known conventional prefix. */
  var KEYWORDS = [
    { section: 'Security', re: /\b(security|vulnerab\w*|cve-\d+|exploit\w*|xss|csrf|injection|auth\s*bypass|leak\w*|breach\w*)\b/i },
    { section: 'Removed', re: /\b(remove[ds]?|removing|delete[ds]?|deleted|drop(s|ped)?|cleanup|clean\s*up|retire[ds]?)\b/i },
    { section: 'Fixed', re: /\b(fix(es|ed)?|bug|bugs|resolve[ds]?|resolved|repair(s|ed)?|correct(s|ed)?|crash\w*)\b/i },
    { section: 'Added', re: /\b(add(s|ed)?|adding|new|introduc\w+|implement(s|ed)?|creat(e|es|ed)|support)\b/i },
    { section: 'Changed', re: /\b(update[ds]?|updat\w+|chang(e|ed|es)|improv\w+|refactor\w+|performance|perf|optimi[sz]\w+|rename[ds]?|bump\w*)\b/i }
  ];

  var MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

  /* ------------------------------------------------------------------ *
   * Helpers
   * ------------------------------------------------------------------ */

  function el(id) { return document.getElementById(id); }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function escHtml(s) {
    return String(s)
      .replace(/&/g, AMP + '#38;')
      .replace(/</g, AMP + '#60;')
      .replace(/>/g, AMP + '#62;');
  }

  function escMd(s) {
    return String(s)
      .replace(/\\/g, '\\\\')
      .replace(/([*_`\[\]<>])/g, '\\$1');
  }

  function slug(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'changelog';
  }

  function store(key, value) {
    try {
      if (value === undefined) {
        var raw = window.localStorage.getItem(key);
        return raw === null ? null : JSON.parse(raw);
      }
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* private mode — the tool still works, it just forgets */
    }
    return null;
  }

  /* ------------------------------------------------------------------ *
   * Date handling
   * ------------------------------------------------------------------ */

  function isoFromDateLine(s) {
    var text = String(s || '').trim();

    /* Tue Dec 8 10:32:11 2026 +0100 */
    var m = /([A-Za-z]{3,})\s+(\d{1,2})\s+[\d:]*\s*(\d{4})/.exec(text);
    if (m) {
      var mo = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
      if (mo >= 0) return m[3] + '-' + pad2(mo + 1) + '-' + pad2(parseInt(m[2], 10));
    }

    /* 2026-12-08 10:32:11 +0100 */
    var iso = /(\d{4})-(\d{2})-(\d{2})/.exec(text);
    if (iso) return iso[1] + '-' + iso[2] + '-' + iso[3];

    return '';
  }

  /* ------------------------------------------------------------------ *
   * Classification
   * ------------------------------------------------------------------ */

  function keywordSection(text) {
    for (var i = 0; i < KEYWORDS.length; i++) {
      if (KEYWORDS[i].re.test(text)) return KEYWORDS[i].section;
    }
    return 'Changed';
  }

  function classify(subject, body) {
    var out = {
      text: subject,
      scope: '',
      type: '',
      section: 'Changed',
      breaking: false
    };

    var m = /^([A-Za-z]+)(\(([^)]*)\))?(!)?:\s*(.+)$/.exec(subject);
    if (m) {
      var type = m[1].toLowerCase();
      if (Object.prototype.hasOwnProperty.call(TYPE_MAP, type)) {
        out.type = type;
        out.scope = (m[3] || '').trim();
        out.breaking = !!m[4];
        out.text = m[5].trim();
        out.section = TYPE_MAP[type];
        return out;
      }
      /* unknown prefix: keep the description, classify it by keyword */
      out.text = m[5].trim();
      out.breaking = !!m[4];
      out.section = keywordSection(subject);
      return out;
    }

    out.section = keywordSection(subject);
    if (/BREAKING[ -]CHANGE/i.test(body || '')) out.breaking = true;
    return out;
  }

  /* ------------------------------------------------------------------ *
   * Log parser
   * ------------------------------------------------------------------ */

  function parseLog(text) {
    var out = { commits: [], ignored: [] };
    var lines = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    var i = 0;

    function ignore(what, reason) {
      out.ignored.push({ text: String(what).slice(0, 80), reason: reason });
    }

    function addCommit(hash, date, subject, body) {
      var trimmed = String(subject || '').trim();
      if (!trimmed) {
        ignore(hash || '(empty line)', 'no subject');
        return;
      }
      var info = classify(trimmed, body);
      if (/BREAKING[ -]CHANGE/i.test(body || '')) info.breaking = true;
      out.commits.push({
        hash: hash || '',
        date: date || '',
        subject: trimmed,
        text: info.text,
        scope: info.scope,
        type: info.type,
        section: info.section,
        breaking: info.breaking
      });
    }

    while (i < lines.length) {
      var line = lines[i];
      var trimmed = line.trim();

      if (trimmed === '') { i++; continue; }

      /* full git log block */
      var cm = /^commit\s+([0-9a-fA-F]{7,40})$/.exec(trimmed);
      if (cm) {
        var hash = cm[1];
        var date = '';
        var body = [];
        i++;

        /* header lines: Author, Date, Merge ... */
        while (i < lines.length) {
          var h = lines[i];
          var ht = h.trim();
          if (ht === '') { i++; break; }
          if (/^commit\s+[0-9a-fA-F]{7,40}$/.test(ht)) break;
          if (/^(\s{4,}|\t)/.test(h)) break;
          var dm = /^Date:\s*(.+)$/.exec(ht);
          if (dm) {
            date = isoFromDateLine(dm[1]);
          } else if (/^(Author|Merge|Commit|Reflog|CommitDate|AuthorDate):/.test(ht)) {
            ignore(ht, 'commit metadata');
          }
          i++;
        }

        /* message body: indented lines. A blank line only ends the message
           when no indented line follows it, so multi-paragraph messages
           survive a paste that stripped the trailing spaces. */
        while (i < lines.length) {
          var b = lines[i];
          if (b === '') {
            var j = i + 1;
            while (j < lines.length && lines[j].trim() === '') j++;
            if (j < lines.length && /^(\s{4,}|\t)/.test(lines[j])) {
              while (i < j) { body.push(''); i++; }
              continue;
            }
            i++;
            break;
          }
          var bt = b.trim();
          if (/^commit\s+[0-9a-fA-F]{7,40}$/.test(bt)) break;
          if (/^(\s{4,}|\t)/.test(b)) {
            body.push(b.replace(/^(\s{4,}|\t)/, ''));
            i++;
            continue;
          }
          break;
        }

        addCommit(hash, date, body.length ? body[0] : '', body.slice(1).join('\n'));
        continue;
      }

      /* metadata that belongs to no commit */
      if (/^(Author|Date|Merge|Commit|Reflog|CommitDate|AuthorDate):/.test(trimmed) ||
          /^diff --git /.test(trimmed) || /^(---|\+\+\+) /.test(trimmed)) {
        ignore(trimmed, 'not a commit line');
        i++;
        continue;
      }

      /* one line per commit, optional hash and optional date */
      var om = /^([0-9a-fA-F]{7,40})\s+(.+)$/.exec(trimmed);
      if (om) {
        var rest = om[2];
        var d2 = /^(\d{4}-\d{2}-\d{2})(?:[ T][\d:]+(?:[+-]\d{2}:?\d{2}|Z)?)?\s+(.+)$/.exec(rest);
        if (d2) {
          addCommit(om[1], d2[1], d2[2], '');
        } else {
          addCommit(om[1], '', rest, '');
        }
        i++;
        continue;
      }

      /* plain subject list */
      addCommit('', '', trimmed, '');
      i++;
    }

    return out;
  }

  /* ------------------------------------------------------------------ *
   * Model
   * ------------------------------------------------------------------ */

  function groupCommits(commits) {
    var groups = {};
    ALL_SECTIONS.forEach(function (name) { groups[name] = []; });
    commits.forEach(function (c) {
      if (c.breaking) {
        groups['Breaking changes'].push(c);
      } else {
        groups[c.section].push(c);
      }
    });
    return groups;
  }

  function entryText(c, s, breaking) {
    var txt = escMd(c.text);
    if (c.scope) txt += ' **(' + escMd(c.scope) + ')**';
    if (breaking) txt = '**Breaking:** ' + txt;
    if (s.hashes && c.hash) txt += ' <!-- ' + c.hash + ' -->';
    return txt;
  }

  function renderMarkdown(groups, s) {
    var L = [];
    var title = s.name ? s.name : 'Changelog';

    L.push('# ' + title);
    L.push('');
    L.push('All notable changes to ' + (s.name ? s.name : 'this project') + ' will be documented in this file.');
    L.push('');
    L.push('The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).');
    L.push('');
    L.push('## [' + s.version + ']' + (s.date ? ' - ' + s.date : ''));
    L.push('');

    if (s.sections['Breaking changes'] && groups['Breaking changes'].length) {
      L.push('### Breaking changes');
      L.push('');
      groups['Breaking changes'].forEach(function (c) {
        L.push('- ' + entryText(c, s, true));
      });
      L.push('');
    }

    SECTION_ORDER.forEach(function (name) {
      if (!s.sections[name]) return;
      var list = groups[name];
      if (!list.length && !s.empty) return;
      L.push('### ' + name);
      L.push('');
      if (!list.length) {
        L.push('- _No changes._');
      } else {
        list.forEach(function (c) {
          L.push('- ' + entryText(c, s, false));
        });
      }
      L.push('');
    });

    while (L.length && L[L.length - 1] === '') L.pop();
    return L.join('\n') + '\n';
  }

  function renderHtml(groups, s) {
    var H = [];
    H.push('<h1>' + escHtml(s.name ? s.name : 'Changelog') + '</h1>');
    H.push('<p>All notable changes to ' + escHtml(s.name ? s.name : 'this project') + ' will be documented in this file.</p>');
    H.push('<p>The format is based on <a href="https://keepachangelog.com/en/1.1.0/">Keep a Changelog</a>, and this project adheres to <a href="https://semver.org/spec/v2.0.0.html">Semantic Versioning</a>.</p>');
    H.push('<h2>' + escHtml(s.version) + (s.date ? ' - ' + escHtml(s.date) : '') + '</h2>');

    if (s.sections['Breaking changes'] && groups['Breaking changes'].length) {
      H.push('<h3>Breaking changes</h3>');
      H.push('<ul>');
      groups['Breaking changes'].forEach(function (c) {
        H.push('<li>' + htmlEntry(c, s, true) + '</li>');
      });
      H.push('</ul>');
    }

    SECTION_ORDER.forEach(function (name) {
      if (!s.sections[name]) return;
      var list = groups[name];
      if (!list.length && !s.empty) return;
      H.push('<h3>' + escHtml(name) + '</h3>');
      H.push('<ul>');
      if (!list.length) {
        H.push('<li><em>No changes.</em></li>');
      } else {
        list.forEach(function (c) {
          H.push('<li>' + htmlEntry(c, s, false) + '</li>');
        });
      }
      H.push('</ul>');
    });

    return H.join('\n');
  }

  function htmlEntry(c, s, breaking) {
    var h = '';
    if (breaking) h += '<span class="breaking">Breaking:</span> ';
    h += escHtml(c.text);
    if (c.scope) h += ' <strong class="scope">(' + escHtml(c.scope) + ')</strong>';
    if (s.hashes && c.hash) h += ' <code class="hash">' + escHtml(c.hash) + '</code>';
    return h;
  }

  /* ------------------------------------------------------------------ *
   * State and settings
   * ------------------------------------------------------------------ */

  var settings = {
    version: '1.0.0',
    date: todayISO(),
    name: '',
    hashes: true,
    empty: false,
    sections: {}
  };
  ALL_SECTIONS.forEach(function (name) { settings.sections[name] = true; });

  var state = {
    parsed: null,
    groups: null,
    built: false,
    markdown: '',
    html: ''
  };

  function loadSettings() {
    var saved = store(LS_KEY);
    if (!saved || typeof saved !== 'object') return;
    if (typeof saved.version === 'string') settings.version = saved.version;
    if (typeof saved.date === 'string') settings.date = saved.date;
    if (typeof saved.name === 'string') settings.name = saved.name;
    if (typeof saved.hashes === 'boolean') settings.hashes = saved.hashes;
    if (typeof saved.empty === 'boolean') settings.empty = saved.empty;
    if (saved.sections && typeof saved.sections === 'object') {
      ALL_SECTIONS.forEach(function (name) {
        if (typeof saved.sections[name] === 'boolean') settings.sections[name] = saved.sections[name];
      });
    }
  }

  function saveSettings() {
    store(LS_KEY, settings);
  }

  /* ------------------------------------------------------------------ *
   * DOM refs
   * ------------------------------------------------------------------ */

  var drop = el('drop');
  var fileInput = el('file');
  var paste = el('log');
  var btnSample = el('btn-sample');
  var btnBuild = el('btn-build');
  var btnClear = el('btn-clear');
  var status = el('status');
  var fileName = el('file-name');

  var inVersion = el('in-version');
  var inDate = el('in-date');
  var inName = el('in-name');
  var inHashes = el('in-hashes');
  var inEmpty = el('in-empty');

  var filterPanel = el('filter-panel');
  var chips = el('chips');
  var filterNote = el('filter-note');

  var outputs = el('outputs');
  var mdOut = el('md-out');
  var htmlOut = el('html-out');
  var btnCopy = el('btn-copy');
  var btnDownload = el('btn-download');

  var sCommits = el('s-commits');
  var sEntries = el('s-entries');
  var sSections = el('s-sections');
  var sBreaking = el('s-breaking');

  /* ------------------------------------------------------------------ *
   * Status
   * ------------------------------------------------------------------ */

  function setStatus(text, kind) {
    status.textContent = text;
    status.className = 'status' + (kind ? ' ' + kind : '');
  }

  /* ------------------------------------------------------------------ *
   * Rendering
   * ------------------------------------------------------------------ */

  function renderChips() {
    chips.innerHTML = '';
    var counts = {};
    if (state.groups) {
      ALL_SECTIONS.forEach(function (name) { counts[name] = state.groups[name].length; });
    }

    ALL_SECTIONS.forEach(function (name) {
      var b = document.createElement('button');
      b.type = 'button';
      var on = !!settings.sections[name];
      b.className = 'chip ' + (on ? 'on' : 'off');
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.dataset.section = name;
      b.appendChild(document.createTextNode(name));
      var c = document.createElement('span');
      c.className = 'cnt';
      c.textContent = String(counts[name] || 0);
      b.appendChild(c);
      b.addEventListener('click', function () {
        settings.sections[name] = !settings.sections[name];
        saveSettings();
        renderChips();
        if (state.built) renderOutputs();
      });
      chips.appendChild(b);
    });

    var off = ALL_SECTIONS.filter(function (n) { return !settings.sections[n]; });
    filterNote.textContent = off.length ? off.length + ' off' : 'all on';
  }

  function renderStats() {
    var commits = state.parsed ? state.parsed.commits.length : 0;
    var breaking = state.parsed ? state.parsed.commits.filter(function (c) { return c.breaking; }).length : 0;
    var entries = 0;
    var used = 0;
    if (state.groups) {
      ALL_SECTIONS.forEach(function (name) {
        entries += state.groups[name].length;
        if (state.groups[name].length) used++;
      });
    }
    sCommits.textContent = String(commits);
    sEntries.textContent = String(entries);
    sSections.textContent = String(used);
    sBreaking.textContent = String(breaking);
  }

  function renderOutputs() {
    if (!state.groups) return;
    state.markdown = renderMarkdown(state.groups, settings);
    state.html = renderHtml(state.groups, settings);
    mdOut.textContent = state.markdown;
    htmlOut.innerHTML = state.html;
    outputs.hidden = false;
    state.built = true;
  }

  function resetOutputs() {
    state.built = false;
    state.markdown = '';
    state.html = '';
    outputs.hidden = true;
    mdOut.textContent = '';
    htmlOut.innerHTML = '';
  }

  /* ------------------------------------------------------------------ *
   * Parse feedback
   * ------------------------------------------------------------------ */

  function parseNow() {
    var text = paste.value;
    var parsed = parseLog(text);
    state.parsed = parsed;
    state.groups = groupCommits(parsed.commits);
    state.built = false;

    renderStats();
    renderChips();

    if (!text.trim()) {
      filterPanel.hidden = true;
      outputs.hidden = true;
      setStatus('Paste a log or load the sample to begin — nothing is built yet.', '');
      return;
    }

    filterPanel.hidden = false;

    if (!parsed.commits.length) {
      outputs.hidden = true;
      var why = parsed.ignored.length
        ? ' — ' + parsed.ignored.length + ' line' + (parsed.ignored.length === 1 ? '' : 's') + ' skipped (' + parsed.ignored[0].reason + ')'
        : '';
      setStatus('No recognisable commits in that log' + why + '.', 'warn');
      return;
    }

    var breaking = parsed.commits.filter(function (c) { return c.breaking; }).length;
    var msg = 'Read ' + parsed.commits.length + ' commit' + (parsed.commits.length === 1 ? '' : 's');
    if (parsed.ignored.length) {
      msg += ' · ' + parsed.ignored.length + ' ignored (' + parsed.ignored[0].reason + ')';
    }
    if (breaking) msg += ' · ' + breaking + ' breaking';
    setStatus(msg + ' — press Build changelog.', '');

    if (state.built) renderOutputs();
  }

  function build() {
    parseNow();
    if (!state.parsed || !state.parsed.commits.length) {
      setStatus('Nothing to build — no recognisable commits in that log.', 'warn');
      return;
    }
    renderOutputs();
    var entries = 0;
    ALL_SECTIONS.forEach(function (name) { entries += state.groups[name].length; });
    setStatus('Changelog built — ' + entries + ' entr' + (entries === 1 ? 'y' : 'ies') + ' across ' +
      SECTION_ORDER.filter(function (n) { return state.groups[n].length; }).length + ' section' +
      (SECTION_ORDER.filter(function (n) { return state.groups[n].length; }).length === 1 ? '' : 's') + '.', 'ok');
  }

  /* ------------------------------------------------------------------ *
   * Clipboard and download
   * ------------------------------------------------------------------ */

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'readonly');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      document.body.removeChild(ta);
      if (ok) resolve(); else reject(new Error('copy failed'));
    });
  }

  function downloadMarkdown() {
    if (!state.built) {
      setStatus('Build the changelog first, then download it.', 'warn');
      return;
    }
    var name = slug(settings.name || 'changelog');
    var ver = String(settings.version || '0.0.0').trim().toLowerCase().replace(/[^0-9a-z.+-]+/g, '-') || '0.0.0';
    var blob = new Blob([state.markdown], { type: 'text/markdown;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name + '-v' + ver + '.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    setStatus('Downloaded ' + a.download + '.', 'ok');
  }

  /* ------------------------------------------------------------------ *
   * Sample log
   * ------------------------------------------------------------------ */

  function sampleLog() {
    var rows = [
      ['9f3c1ab2d4e5f60718293a4b5c6d7e8f90123456', 'Wed Dec 9 21:14:02 2026 +0100',
        'feat(spendscope): add weekday spend chart', 'Shows Monday to Sunday totals so a weekly pattern is obvious at a glance.'],
      ['1a2b3c4d5e6f708192a3b4c5d6e7f80912a3b4c', 'Wed Dec 9 08:31:55 2026 +0100',
        'feat(api)!: drop the legacy /v1 ledger endpoint', 'Clients should move to /v2 — the v1 route now returns 410.',
        'BREAKING CHANGE: the /v1/ledger route was removed.'],
      ['2b3c4d5e6f708192a3b4c5d6e7f80912a3b4c5d', 'Tue Dec 8 22:04:11 2026 +0100',
        'fix: stop the gallery from dropping the newest build', ''],
      ['3c4d5e6f708192a3b4c5d6e7f80912a3b4c5d6e', 'Tue Dec 8 19:12:40 2026 +0100',
        'docs: explain the daily build brief', ''],
      ['4d5e6f708192a3b4c5d6e7f80912a3b4c5d6e7f', 'Mon Dec 7 23:48:03 2026 +0100',
        'perf: cache the gallery metadata read', ''],
      ['5e6f708192a3b4c5d6e7f80912a3b4c5d6e7f80', 'Mon Dec 7 15:20:19 2026 +0100',
        'test: cover the CSV edge cases', ''],
      ['6f708192a3b4c5d6e7f80912a3b4c5d6e7f8091', 'Sun Dec 6 18:02:47 2026 +0100',
        'chore: bump the daily build counter', ''],
      ['708192a3b4c5d6e7f80912a3b4c5d6e7f809122', 'Sun Dec 6 11:37:22 2026 +0100',
        'refactor: split the chart renderer out of the page script', ''],
      ['8192a3b4c5d6e7f80912a3b4c5d6e7f80912233', 'Sat Dec 5 20:55:08 2026 +0100',
        'security: redact the bot token in gateway logs', ''],
      ['92a3b4c5d6e7f80912a3b4c5d6e7f8091223344', 'Fri Dec 4 17:12:36 2026 +0100',
        'build: pin the Pages workflow version', ''],
      ['a3b4c5d6e7f80912a3b4c5d6e7f809122334455', 'Thu Dec 3 21:44:50 2026 +0100',
        'style: tidy the palette constants', ''],
      ['b4c5d6e7f80912a3b4c5d6e7f80912233445566', 'Wed Dec 2 09:30:12 2026 +0100',
        'remove the unused legacy exporter', ''],
      ['c5d6e7f80912a3b4c5d6e7f8091223344556677', 'Tue Dec 1 13:26:41 2026 +0100',
        'add weekly spending buckets', ''],
      ['d6e7f80912a3b4c5d6e7f809122334455667788', 'Mon Nov 30 19:03:27 2026 +0100',
        'update the README screenshots', '']
    ];

    var out = [];
    rows.forEach(function (r) {
      out.push('commit ' + r[0]);
      out.push('Author: Adeyanju Adeola <168910717+Adeyanju-Adeola24@users.noreply.github.com>');
      out.push('Date:   ' + r[1]);
      out.push('');
      out.push('    ' + r[2]);
      if (r[3]) { out.push(''); out.push('    ' + r[3]); }
      if (r[4]) { out.push(''); out.push('    ' + r[4]); }
      out.push('');
    });
    return out.join('\n');
  }

  /* ------------------------------------------------------------------ *
   * Events
   * ------------------------------------------------------------------ */

  btnSample.addEventListener('click', function () {
    paste.value = sampleLog();
    fileName.textContent = 'sample log';
    resetOutputs();
    parseNow();
    setStatus('Sample log loaded — ' + (state.parsed ? state.parsed.commits.length : 0) +
      ' commits read. Press Build changelog.', '');
  });

  btnBuild.addEventListener('click', build);

  btnClear.addEventListener('click', function () {
    paste.value = '';
    fileName.textContent = 'no file';
    state.parsed = null;
    state.groups = null;
    resetOutputs();
    renderStats();
    renderChips();
    setStatus('Cleared. Paste a log or load the sample to begin.', '');
  });

  btnCopy.addEventListener('click', function () {
    if (!state.built) {
      setStatus('Build the changelog first, then copy it.', 'warn');
      return;
    }
    copyText(state.markdown).then(function () {
      setStatus('Markdown copied to the clipboard — ' + state.markdown.length + ' characters.', 'ok');
    }, function () {
      setStatus('The browser blocked the clipboard. Select the Markdown and copy it by hand.', 'warn');
    });
  });

  btnDownload.addEventListener('click', downloadMarkdown);

  var debounce = null;
  paste.addEventListener('input', function () {
    if (debounce) window.clearTimeout(debounce);
    debounce = window.setTimeout(function () {
      resetOutputs();
      parseNow();
    }, 180);
  });

  function syncInputs() {
    inVersion.value = settings.version;
    inDate.value = settings.date;
    inName.value = settings.name;
    inHashes.checked = settings.hashes;
    inEmpty.checked = settings.empty;
  }

  function readInputs() {
    settings.version = inVersion.value.trim() || '0.0.0';
    settings.date = inDate.value;
    settings.name = inName.value.trim();
    settings.hashes = inHashes.checked;
    settings.empty = inEmpty.checked;
    saveSettings();
  }

  [inVersion, inDate, inName].forEach(function (input) {
    input.addEventListener('input', function () {
      readInputs();
      if (state.built) renderOutputs();
    });
  });

  [inHashes, inEmpty].forEach(function (input) {
    input.addEventListener('change', function () {
      readInputs();
      if (state.built) renderOutputs();
    });
  });

  drop.addEventListener('click', function () { fileInput.click(); });
  drop.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); fileInput.click(); }
  });
  drop.addEventListener('dragover', function (ev) {
    ev.preventDefault();
    drop.classList.add('hot');
  });
  drop.addEventListener('dragleave', function () { drop.classList.remove('hot'); });
  drop.addEventListener('drop', function (ev) {
    ev.preventDefault();
    drop.classList.remove('hot');
    readFile(ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]);
  });

  fileInput.addEventListener('change', function () {
    readFile(fileInput.files && fileInput.files[0]);
  });

  function readFile(f) {
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      paste.value = String(reader.result || '');
      fileName.textContent = f.name;
      resetOutputs();
      parseNow();
    };
    reader.readAsText(f);
  }

  /* ------------------------------------------------------------------ *
   * Boot
   * ------------------------------------------------------------------ */

  loadSettings();
  syncInputs();
  renderStats();
  renderChips();
  filterPanel.hidden = true;
  setStatus('Paste a log or load the sample to begin — nothing is built yet.', '');

  /* hook so automated checks can drive the page */
  window.changelogforge = {
    load: function (text, label) {
      paste.value = String(text || '');
      fileName.textContent = label || 'pasted log';
      resetOutputs();
      parseNow();
    },
    sample: function () {
      paste.value = sampleLog();
      fileName.textContent = 'sample log';
      resetOutputs();
      parseNow();
    },
    build: build,
    parse: parseNow,
    markdown: function () { return state.markdown; },
    html: function () { return state.html; },
    settings: function () { return JSON.parse(JSON.stringify(settings)); },
    setSection: function (name, on) {
      settings.sections[name] = !!on;
      saveSettings();
      renderChips();
      if (state.built) renderOutputs();
    },
    set: function (key, value) {
      settings[key] = value;
      saveSettings();
      syncInputs();
      if (state.built) renderOutputs();
    },
    report: function () {
      var parsed = state.parsed || { commits: [], ignored: [] };
      var groups = state.groups || {};
      var entries = 0;
      var used = 0;
      ALL_SECTIONS.forEach(function (name) {
        var n = (groups[name] || []).length;
        entries += n;
        if (n) used++;
      });
      return {
        commits: parsed.commits.length,
        ignored: parsed.ignored.length,
        ignoredReasons: parsed.ignored.map(function (x) { return x.reason; }),
        entries: entries,
        sectionsUsed: used,
        breaking: parsed.commits.filter(function (c) { return c.breaking; }).length,
        built: state.built,
        counts: (function () {
          var c = {};
          ALL_SECTIONS.forEach(function (name) { c[name] = (groups[name] || []).length; });
          return c;
        })()
      };
    }
  };
})();
