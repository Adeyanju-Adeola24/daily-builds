/* SpendScope — daily build 2026-12-09, Adeyanju Adeola.
   A spending dashboard that runs entirely in the browser: paste a CSV of
   transactions, get totals and three canvas charts. Real CSV parsing, integer
   kobo money, localStorage for the column mapping only. Zero dependencies,
   zero network calls, works from file:// and from Pages. */

(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Constants
   * ------------------------------------------------------------------ */

  var LS_MAPPING = 'spendscope.mapping.v1';
  var LS_FILTER = 'spendscope.filter.v1';

  var Naira = String.fromCharCode(8358);
  var AMP = String.fromCharCode(38);
  var DASH = String.fromCharCode(8212);

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  var CATEGORY_PATTERNS = {
    amount: ['amount', 'total', 'price', 'value', 'cost', 'spend', 'spent', 'debit', 'charge'],
    date: ['date', 'day', 'posted', 'timestamp', 'when'],
    category: ['category', 'type', 'group', 'class', 'tag'],
    desc: ['description', 'merchant', 'note', 'memo', 'details', 'payee', 'item', 'name', 'transaction', 'particulars']
  };

  var PALETTE = ['#ff5c35', '#f5b544', '#3ecf8e', '#4f9cf9', '#a78bfa', '#38bdf8', '#f472b6', '#84cc16', '#fb923c', '#22d3ee'];

  /* ------------------------------------------------------------------ *
   * Small helpers
   * ------------------------------------------------------------------ */

  var reduceMotion = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;

  function store(key, value) {
    try {
      if (value === undefined) {
        var raw = window.localStorage.getItem(key);
        return raw === null ? null : JSON.parse(raw);
      }
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* private mode — the board still works */
    }
    return null;
  }

  function el(id) { return document.getElementById(id); }

  function money(kobo) {
    var v = Math.abs(Math.round(kobo || 0));
    var neg = (kobo || 0) < 0;
    var whole = Math.floor(v / 100);
    var frac = v % 100;
    return (neg ? '-' : '') + Naira + whole.toLocaleString('en-NG') + '.' + (frac < 10 ? '0' + frac : frac);
  }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  /* ------------------------------------------------------------------ *
   * CSV parsing
   * ------------------------------------------------------------------ */

  function parseDelimited(text, delim) {
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    var i = 0;
    var len = text.length;

    while (i < len) {
      var ch = text.charAt(i);
      if (inQuotes) {
        if (ch === '"') {
          if (text.charAt(i + 1) === '"') { field += '"'; i += 2; continue; }
          inQuotes = false;
          i++;
          continue;
        }
        field += ch;
        i++;
        continue;
      }
      if (ch === '"') { inQuotes = true; i++; continue; }
      if (ch === delim) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch;
      i++;
    }
    if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
    return rows;
  }

  function detectDelimiter(text) {
    var lines = text.split(/\r?\n/).filter(function (l) { return l.trim().length > 0; }).slice(0, 20);
    var candidates = [',', ';', '\t', '|'];
    var best = ',';
    var bestScore = -1;

    for (var c = 0; c < candidates.length; c++) {
      var d = candidates[c];
      var counts = lines.map(function (l) {
        var parsed = parseDelimited(l, d);
        return parsed.length ? parsed[0].length : 0;
      });
      var multi = counts.filter(function (n) { return n > 1; });
      if (!multi.length) continue;
      var mode = counts[0];
      var consistent = counts.filter(function (n) { return n === mode; }).length / counts.length;
      var score = consistent * 100 + Math.min(mode, 12);
      if (score > bestScore) { bestScore = score; best = d; }
    }
    return best;
  }

  function parseAmount(raw) {
    if (raw === null || raw === undefined) return null;
    var s = String(raw).trim();
    if (!s) return null;

    var neg = false;
    if (s.charAt(0) === '(' && s.charAt(s.length - 1) === ')') { neg = true; s = s.slice(1, -1); }

    s = s.replace(/[^0-9.,\-]/g, '');
    if (!s) return null;

    var lastDot = s.lastIndexOf('.');
    var lastComma = s.lastIndexOf(',');

    if (lastDot >= 0 && lastComma >= 0) {
      if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
      else s = s.replace(/,/g, '');
    } else if (lastComma >= 0) {
      var after = s.length - lastComma - 1;
      if (after === 1 || after === 2) s = s.replace(',', '.');
      else s = s.replace(/,/g, '');
    } else if (lastDot >= 0) {
      var dotAfter = s.length - lastDot - 1;
      if (dotAfter === 3) s = s.replace(/\./g, '');
    }

    if (s.charAt(0) === '-') { neg = true; s = s.slice(1); }
    if (!/^\d*\.?\d*$/.test(s) || s === '' || s === '.') return null;

    var parts = s.split('.');
    var whole = parts[0] || '0';
    var frac = (parts[1] || '').slice(0, 2);
    while (frac.length < 2) frac += '0';

    var kobo = parseInt(whole, 10) * 100 + parseInt(frac, 10);
    if (isNaN(kobo)) return null;
    return neg ? -kobo : kobo;
  }

  function mkDate(y, m, d) {
    if (!(y >= 1970 && y <= 2200)) return null;
    if (!(m >= 1 && m <= 12)) return null;
    if (!(d >= 1 && d <= 31)) return null;
    var dt = new Date(y, m - 1, d);
    if (dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    var key = y + '-' + (m < 10 ? '0' + m : m) + '-' + (d < 10 ? '0' + d : d);
    return { y: y, m: m, d: d, ts: dt.getTime(), key: key };
  }

  function parseDate(raw) {
    if (raw === null || raw === undefined) return null;
    var s = String(raw).trim();
    if (!s) return null;

    var m = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/.exec(s);
    if (m) return mkDate(+m[1], +m[2], +m[3]);

    m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/.exec(s);
    if (m) {
      var a = +m[1];
      var b = +m[2];
      var y = +m[3];
      if (a > 12 && b <= 12) return mkDate(y, b, a);
      if (b > 12 && a <= 12) return mkDate(y, a, b);
      return mkDate(y, b, a);
    }

    m = /^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/.exec(s);
    if (m) {
      var name = m[2].toLowerCase().slice(0, 3);
      for (var i = 0; i < 12; i++) {
        if (MONTHS[i].toLowerCase() === name) return mkDate(+m[3], i + 1, +m[1]);
      }
    }
    return null;
  }

  function formatDate(d) {
    if (!d) return DASH;
    return d.d + ' ' + MONTHS[d.m - 1] + ' ' + d.y;
  }

  function formatDay(d) {
    if (!d) return DASH;
    return d.d + ' ' + MONTHS[d.m - 1];
  }

  /* ------------------------------------------------------------------ *
   * State
   * ------------------------------------------------------------------ */

  var state = {
    raw: '',
    rawRows: [],
    delim: ',',
    header: [],
    hasHeader: true,
    mapping: { date: -1, desc: -1, amount: -1, category: -1 },
    rows: [],
    skipped: 0,
    income: 0,
    filter: 'all',
    sort: 'date-asc',
    loaded: false
  };

  var charts = { cat: null, day: null, week: null };

  /* ------------------------------------------------------------------ *
   * Column mapping
   * ------------------------------------------------------------------ */

  function looksLikeHeader(cells) {
    var numeric = 0;
    for (var i = 0; i < cells.length; i++) {
      var s = String(cells[i] || '').trim();
      if (!s) continue;
      if (parseAmount(s) !== null || parseDate(s) !== null) numeric++;
    }
    return numeric < Math.max(1, Math.floor(cells.length / 2));
  }

  function guessMapping(header) {
    var m = { date: -1, desc: -1, amount: -1, category: -1 };
    var roles = ['amount', 'date', 'category', 'desc'];
    var used = {};

    for (var r = 0; r < roles.length; r++) {
      var role = roles[r];
      var pats = CATEGORY_PATTERNS[role];
      for (var c = 0; c < header.length; c++) {
        if (used[c]) continue;
        var name = String(header[c] || '').toLowerCase().trim();
        if (!name) continue;
        var hit = false;
        for (var p = 0; p < pats.length; p++) {
          if (name === pats[p] || name.indexOf(pats[p]) !== -1) { hit = true; break; }
        }
        if (hit) { m[role] = c; used[c] = true; break; }
      }
    }
    return m;
  }

  function headerSignature(header) {
    return header.map(function (h) { return String(h || '').toLowerCase().trim(); }).join('|');
  }

  function loadSavedMapping(sig) {
    var saved = store(LS_MAPPING);
    if (!saved || saved.sig !== sig) return null;
    if (!saved.mapping || typeof saved.mapping !== 'object') return null;
    return saved.mapping;
  }

  function saveMapping() {
    store(LS_MAPPING, { sig: headerSignature(state.header), mapping: state.mapping });
  }

  /* ------------------------------------------------------------------ *
   * Building rows
   * ------------------------------------------------------------------ */

  function buildRows() {
    var rows = [];
    var skipped = 0;
    var income = 0;
    var m = state.mapping;
    var start = state.hasHeader ? 1 : 0;

    for (var i = start; i < state.rawRows.length; i++) {
      var r = state.rawRows[i];
      var kobo = m.amount >= 0 ? parseAmount(r[m.amount]) : null;
      var dt = m.date >= 0 ? parseDate(r[m.date]) : null;

      if (kobo === null || dt === null) { skipped++; continue; }
      if (kobo < 0) { income++; continue; }

      var desc = m.desc >= 0 ? String(r[m.desc] || '').trim() : '';
      if (!desc) desc = 'Transaction';
      var cat = m.category >= 0 ? String(r[m.category] || '').trim() : '';
      if (!cat) cat = 'Uncategorised';

      rows.push({ date: dt, desc: desc, kobo: kobo, cat: cat });
    }

    state.rows = rows;
    state.skipped = skipped;
    state.income = income;
  }

  /* ------------------------------------------------------------------ *
   * Aggregation
   * ------------------------------------------------------------------ */

  function filteredRows() {
    if (state.filter === 'all') return state.rows.slice();
    return state.rows.filter(function (r) { return r.cat === state.filter; });
  }

  function aggregate(rows) {
    var total = 0;
    var max = null;
    var byCat = {};
    var byDay = {};
    var byWeek = [0, 0, 0, 0, 0, 0, 0];
    var cats = [];

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      total += r.kobo;
      if (!max || r.kobo > max.kobo) max = r;

      if (!byCat[r.cat]) { byCat[r.cat] = 0; cats.push(r.cat); }
      byCat[r.cat] += r.kobo;

      if (!byDay[r.date.key]) byDay[r.date.key] = { date: r.date, kobo: 0 };
      byDay[r.date.key].kobo += r.kobo;

      var wd = (new Date(r.date.ts).getDay() + 6) % 7;
      byWeek[wd] += r.kobo;
    }

    var catList = cats.map(function (name) {
      return { name: name, kobo: byCat[name], share: total ? byCat[name] / total : 0 };
    }).sort(function (a, b) { return b.kobo - a.kobo; });

    var dayList = Object.keys(byDay).sort().map(function (k) { return byDay[k]; });

    var top = rows.slice().sort(function (a, b) { return b.kobo - a.kobo; }).slice(0, 5);

    return {
      total: total,
      count: rows.length,
      avg: rows.length ? Math.round(total / rows.length) : 0,
      max: max,
      cats: catList,
      days: dayList,
      weeks: byWeek,
      top: top
    };
  }

  /* ------------------------------------------------------------------ *
   * DOM refs
   * ------------------------------------------------------------------ */

  var drop = el('drop');
  var fileInput = el('file');
  var paste = el('paste');
  var btnParse = el('btn-parse');
  var btnSample = el('btn-sample');
  var btnClear = el('btn-clear');
  var status = el('status');
  var mappingBox = el('mapping');
  var mapDate = el('map-date');
  var mapDesc = el('map-desc');
  var mapAmount = el('map-amount');
  var mapCategory = el('map-category');
  var btnRemap = el('btn-remap');
  var board = el('board');
  var fileName = el('file-name');

  var tTotal = el('t-total');
  var tCount = el('t-count');
  var tAvg = el('t-avg');
  var tMax = el('t-max');
  var tRange = el('t-range');
  var chips = el('chips');
  var catNote = el('cat-note');
  var dayNote = el('day-note');
  var dayTitle = el('day-title');
  var topList = el('top-list');
  var topNote = el('top-note');
  var tbody = el('tbody');
  var tableNote = el('table-note');
  var sortSel = el('sort');

  var canvasCat = el('chart-cat');
  var canvasDay = el('chart-day');
  var canvasWeek = el('chart-week');
  var tipCat = el('tip-cat');
  var tipDay = el('tip-day');
  var tipWeek = el('tip-week');

  /* ------------------------------------------------------------------ *
   * Status
   * ------------------------------------------------------------------ */

  function setStatus(text, kind) {
    status.textContent = text;
    status.className = 'status' + (kind ? ' ' + kind : '');
  }

  /* ------------------------------------------------------------------ *
   * Canvas helpers
   * ------------------------------------------------------------------ */

  function prepCanvas(canvas, cssHeight) {
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var w = Math.max(1, Math.round(rect.width));
    var h = cssHeight || Math.max(1, Math.round(rect.height));
    if (cssHeight) canvas.style.height = cssHeight + 'px';
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx: ctx, w: w, h: h };
  }

  function attachTipsUnused() {}

  /* ------------------------------------------------------------------ *
   * Chart: spend by category (horizontal bars)
   * ------------------------------------------------------------------ */

  function drawCategoryChart(cats, total, highlight) {
    var shown = cats.slice(0, 8);
    var rest = cats.slice(8);
    if (rest.length) {
      var restSum = rest.reduce(function (a, c) { return a + c.kobo; }, 0);
      shown.push({ name: 'Other (' + rest.length + ')', kobo: restSum, share: total ? restSum / total : 0, other: true });
    }

    var rowH = 26;
    var height = Math.max(70, shown.length * rowH + 10);
    var c = prepCanvas(canvasCat, height);
    var ctx = c.ctx;
    var chart = { hits: [] };
    charts.cat = chart;

    if (!shown.length) {
      ctx.fillStyle = '#98a2b3';
      ctx.font = '12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('No spend in this filter', c.w / 2, c.h / 2);
      ctx.textAlign = 'left';
      return;
    }

    var labelW = Math.min(120, Math.max(74, c.w * 0.32));
    var valueW = 92;
    var barX = labelW + 8;
    var barW = Math.max(20, c.w - barX - valueW);
    var max = shown[0].kobo || 1;

    for (var i = 0; i < shown.length; i++) {
      var item = shown[i];
      var y = 6 + i * rowH;
      var bh = rowH - 9;
      var isHi = highlight && highlight === item.name;

      ctx.fillStyle = isHi ? '#f2f5fa' : '#c3cbd8';
      ctx.font = (isHi ? '700 ' : '600 ') + '11.5px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      var label = item.name;
      while (ctx.measureText(label).width > labelW - 4 && label.length > 3) label = label.slice(0, -1);
      if (label !== item.name) label = label.slice(0, -1) + '...';
      ctx.fillText(label, 0, y + bh / 2);

      ctx.fillStyle = 'rgba(255,255,255,.06)';
      roundRect(ctx, barX, y, barW, bh, 5);
      ctx.fill();

      var w = Math.max(2, (item.kobo / max) * barW);
      ctx.fillStyle = item.other ? '#5b6472' : PALETTE[i % PALETTE.length];
      roundRect(ctx, barX, y, w, bh, 5);
      ctx.fill();

      ctx.fillStyle = isHi ? '#ffffff' : '#98a2b3';
      ctx.font = '600 10.5px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText((item.share * 100).toFixed(0) + '%', c.w, y + bh / 2);
      ctx.textAlign = 'left';

      chart.hits.push({ x: 0, y: y, w: c.w, h: bh, label: item.name + ' — ' + money(item.kobo) + ' (' + (item.share * 100).toFixed(1) + '%)' });
    }
  }

  /* ------------------------------------------------------------------ *
   * Chart: spend by day (columns, weekly buckets for long ranges)
   * ------------------------------------------------------------------ */

  function drawDayChart(days) {
    var buckets = days;
    var title = 'Spend by day';
    var note = days.length ? days.length + ' days with spend' : '';

    if (days.length > 40) {
      var weekly = [];
      var current = null;
      for (var i = 0; i < days.length; i++) {
        var d = days[i].date;
        var weekStart = new Date(d.ts);
        weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
        var key = weekStart.getFullYear() + '-' + weekStart.getMonth() + '-' + weekStart.getDate();
        if (!current || current.key !== key) {
          current = { key: key, date: weekStart, kobo: 0 };
          weekly.push(current);
        }
        current.kobo += days[i].kobo;
      }
      buckets = weekly;
      title = 'Spend by week';
      note = weekly.length + ' weeks covered';
    }
    dayTitle.textContent = title;
    dayNote.textContent = note;

    var c = prepCanvas(canvasDay, 190);
    var ctx = c.ctx;
    var chart = { hits: [] };
    charts.day = chart;

    if (!buckets.length) {
      ctx.fillStyle = '#98a2b3';
      ctx.font = '12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('No spend in this filter', c.w / 2, c.h / 2);
      ctx.textAlign = 'left';
      return;
    }

    var padL = 6;
    var padR = 6;
    var padT = 10;
    var padB = 24;
    var plotH = c.h - padT - padB;
    var plotW = c.w - padL - padR;
    var max = buckets.reduce(function (a, b) { return Math.max(a, b.kobo); }, 0) || 1;
    var slot = plotW / buckets.length;
    var barW = Math.max(3, Math.min(34, slot * 0.66));

    ctx.strokeStyle = 'rgba(255,255,255,.07)';
    ctx.lineWidth = 1;
    for (var g = 0; g <= 2; g++) {
      var gy = padT + (plotH * g) / 2;
      ctx.beginPath();
      ctx.moveTo(padL, gy + 0.5);
      ctx.lineTo(c.w - padR, gy + 0.5);
      ctx.stroke();
    }

    var labelEvery = Math.ceil(buckets.length / 7);

    for (var j = 0; j < buckets.length; j++) {
      var b = buckets[j];
      var h = Math.max(2, (b.kobo / max) * plotH);
      var x = padL + j * slot + (slot - barW) / 2;
      var y = padT + plotH - h;

      var grad = ctx.createLinearGradient(0, y, 0, padT + plotH);
      grad.addColorStop(0, '#ff8a5c');
      grad.addColorStop(1, '#ff5c35');
      ctx.fillStyle = grad;
      roundRect(ctx, x, y, barW, h, Math.min(4, barW / 2));
      ctx.fill();

      chart.hits.push({ x: x, y: padT, w: barW, h: plotH, label: formatDay(b.date) + ' — ' + money(b.kobo) });

      if (j % labelEvery === 0) {
        ctx.fillStyle = '#98a2b3';
        ctx.font = '10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(formatDay(b.date).replace(' ' + b.date.y, ''), x + barW / 2, c.h - 8);
        ctx.textAlign = 'left';
      }
    }
  }

  /* ------------------------------------------------------------------ *
   * Chart: weekday pattern
   * ------------------------------------------------------------------ */

  function drawWeekChart(weeks) {
    var c = prepCanvas(canvasWeek, 190);
    var ctx = c.ctx;
    var chart = { hits: [] };
    charts.week = chart;

    var max = Math.max.apply(null, weeks.concat([1]));
    var padT = 10;
    var padB = 26;
    var plotH = c.h - padT - padB;
    var slot = c.w / 7;
    var barW = Math.min(30, slot * 0.55);

    for (var i = 0; i < 7; i++) {
      var v = weeks[i] || 0;
      var h = Math.max(2, (v / max) * plotH);
      var x = i * slot + (slot - barW) / 2;
      var y = padT + plotH - h;

      ctx.fillStyle = i >= 5 ? 'rgba(255,92,53,.85)' : 'rgba(79,156,249,.85)';
      roundRect(ctx, x, y, barW, h, 4);
      ctx.fill();

      ctx.fillStyle = '#98a2b3';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(WEEKDAYS[i].slice(0, 3), x + barW / 2, c.h - 10);
      ctx.textAlign = 'left';

      chart.hits.push({ x: x, y: padT, w: barW, h: plotH, label: WEEKDAYS[i] + ' — ' + money(v) });
    }
  }

  /* ------------------------------------------------------------------ *
   * Rendering
   * ------------------------------------------------------------------ */

  function renderChips(cats) {
    chips.innerHTML = '';
    var all = document.createElement('button');
    all.type = 'button';
    all.className = 'chip' + (state.filter === 'all' ? ' on' : '');
    all.textContent = 'All';
    all.setAttribute('aria-pressed', state.filter === 'all' ? 'true' : 'false');
    all.addEventListener('click', function () { setFilter('all'); });
    chips.appendChild(all);

    cats.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (state.filter === c.name ? ' on' : '');
      b.textContent = c.name;
      b.setAttribute('aria-pressed', state.filter === c.name ? 'true' : 'false');
      b.addEventListener('click', function () { setFilter(c.name); });
      chips.appendChild(b);
    });
  }

  function renderTop(list, total) {
    topList.innerHTML = '';
    list.forEach(function (r) {
      var li = document.createElement('li');
      var who = document.createElement('span');
      who.className = 'who';
      var what = document.createElement('span');
      what.className = 'what';
      what.textContent = r.desc;
      var when = document.createElement('span');
      when.className = 'when';
      when.textContent = formatDate(r.date) + ' · ' + r.cat;
      who.appendChild(what);
      who.appendChild(when);
      var amt = document.createElement('span');
      amt.className = 'amt';
      amt.textContent = money(r.kobo);
      li.appendChild(who);
      li.appendChild(amt);
      li.addEventListener('mouseenter', function () { redrawCharts(r.cat); });
      li.addEventListener('mouseleave', function () { redrawCharts(null); });
      topList.appendChild(li);
    });
    if (!list.length) {
      var empty = document.createElement('li');
      empty.innerHTML = '<span class="mut">Nothing to show for this filter.</span>';
      topList.appendChild(empty);
    }
    var sum = list.reduce(function (a, r) { return a + r.kobo; }, 0);
    topNote.textContent = list.length
      ? 'Biggest one is ' + (list.length ? (list[0].kobo / sum * 100).toFixed(0) : 0) + '% of the top five combined (' + money(sum) + ').'
      : '';
  }

  function sortRows(rows) {
    var s = state.sort;
    var copy = rows.slice();
    if (s === 'date-asc') copy.sort(function (a, b) { return a.date.ts - b.date.ts; });
    else if (s === 'date-desc') copy.sort(function (a, b) { return b.date.ts - a.date.ts; });
    else if (s === 'amount-desc') copy.sort(function (a, b) { return b.kobo - a.kobo; });
    else if (s === 'amount-asc') copy.sort(function (a, b) { return a.kobo - b.kobo; });
    else if (s === 'desc-asc') copy.sort(function (a, b) { return a.desc.toLowerCase().localeCompare(b.desc.toLowerCase()); });
    return copy;
  }

  function renderTable(rows) {
    tbody.innerHTML = '';
    var sorted = sortRows(rows);
    var shown = sorted.slice(0, 100);

    shown.forEach(function (r) {
      var tr = document.createElement('tr');
      var td1 = document.createElement('td');
      td1.textContent = formatDate(r.date);
      var td2 = document.createElement('td');
      td2.className = 'desc';
      td2.textContent = r.desc;
      td2.title = r.desc;
      var td3 = document.createElement('td');
      td3.className = 'cat';
      td3.textContent = r.cat;
      var td4 = document.createElement('td');
      td4.className = 'num';
      td4.textContent = money(r.kobo);
      tr.appendChild(td1);
      tr.appendChild(td2);
      tr.appendChild(td3);
      tr.appendChild(td4);
      tbody.appendChild(tr);
    });

    if (!shown.length) {
      var tr2 = document.createElement('tr');
      var td = document.createElement('td');
      td.colSpan = 4;
      td.className = 'mut';
      td.textContent = 'No transactions for this filter.';
      tr2.appendChild(td);
      tbody.appendChild(tr2);
    }

    var bits = [];
    bits.push(sorted.length + ' transaction' + (sorted.length === 1 ? '' : 's'));
    if (sorted.length > shown.length) bits.push('showing first ' + shown.length);
    if (state.income) bits.push(state.income + ' income row' + (state.income === 1 ? '' : 's') + ' excluded');
    if (state.skipped) bits.push(state.skipped + ' unusable row' + (state.skipped === 1 ? '' : 's') + ' skipped');
    tableNote.textContent = bits.join(' · ');
  }

  function render(opts) {
    opts = opts || {};
    var rows = filteredRows();
    var agg = aggregate(rows);

    tTotal.textContent = money(agg.total);
    tCount.textContent = String(agg.count);
    tAvg.textContent = money(agg.avg);
    tMax.textContent = agg.max ? money(agg.max.kobo) : money(0);

    if (agg.days.length) {
      var first = agg.days[0].date;
      var last = agg.days[agg.days.length - 1].date;
      tRange.textContent = formatDate(first) + ' to ' + formatDate(last);
    } else {
      tRange.textContent = DASH;
    }

    var allAgg = aggregate(state.rows);
    renderChips(allAgg.cats);
    catNote.textContent = agg.cats.length + ' categor' + (agg.cats.length === 1 ? 'y' : 'ies');

    drawCategoryChart(agg.cats, agg.total, opts.highlight || null);
    drawDayChart(agg.days);
    drawWeekChart(agg.weeks);
    renderTop(agg.top, agg.total);
    renderTable(rows);
  }

  /* ------------------------------------------------------------------ *
   * Mapping UI
   * ------------------------------------------------------------------ */

  function fillSelect(sel, value) {
    sel.innerHTML = '';
    var none = document.createElement('option');
    none.value = '-1';
    none.textContent = 'Not in this file';
    sel.appendChild(none);
    state.header.forEach(function (h, i) {
      var o = document.createElement('option');
      o.value = String(i);
      o.textContent = h ? h : 'Column ' + (i + 1);
      sel.appendChild(o);
    });
    sel.value = String(value);
  }

  function showMapping() {
    mappingBox.hidden = false;
    fillSelect(mapDate, state.mapping.date);
    fillSelect(mapDesc, state.mapping.desc);
    fillSelect(mapAmount, state.mapping.amount);
    fillSelect(mapCategory, state.mapping.category);
  }

  function readMappingInputs() {
    state.mapping.date = parseInt(mapDate.value, 10);
    state.mapping.desc = parseInt(mapDesc.value, 10);
    state.mapping.amount = parseInt(mapAmount.value, 10);
    state.mapping.category = parseInt(mapCategory.value, 10);
  }

  /* ------------------------------------------------------------------ *
   * Loading text
   * ------------------------------------------------------------------ */

  function loadText(text, label) {
    if (!text || !text.trim()) {
      setStatus('Nothing to read — paste some CSV first.', 'warn');
      return;
    }

    state.raw = text;
    state.rawRows = [];
    state.rows = [];
    state.skipped = 0;
    state.income = 0;
    state.delim = detectDelimiter(text);
    var rows = parseDelimited(text, state.delim).filter(function (r) {
      for (var i = 0; i < r.length; i++) if (String(r[i] || '').trim() !== '') return true;
      return false;
    });

    if (!rows.length) {
      setStatus('No rows found in that file.', 'bad');
      return;
    }

    state.rawRows = rows;
    state.hasHeader = looksLikeHeader(rows[0]);
    if (state.hasHeader) {
      state.header = rows[0].map(function (h) { return String(h || '').trim(); });
    } else {
      var width = rows[0].length;
      state.header = [];
      for (var w = 0; w < width; w++) state.header.push('Column ' + (w + 1));
    }

    var sig = headerSignature(state.header);
    var saved = loadSavedMapping(sig);
    if (!state.hasHeader) {
      /* no header row: assume the usual order and let the user correct it */
      state.mapping = {
        date: state.header.length > 0 ? 0 : -1,
        desc: state.header.length > 1 ? 1 : -1,
        amount: state.header.length > 2 ? 2 : -1,
        category: state.header.length > 3 ? 3 : -1
      };
    } else {
      state.mapping = saved || guessMapping(state.header);
    }

    showMapping();

    var needs = [];
    if (state.mapping.date < 0) needs.push('a date column');
    if (state.mapping.amount < 0) needs.push('an amount column');

    if (needs.length) {
      board.hidden = true;
      setStatus('I could not find ' + needs.join(' or ') + ' — pick them in the column mapping below and press Rebuild.', 'warn');
      return;
    }

    buildRows();

    if (!state.rows.length) {
      board.hidden = true;
      setStatus('Read the file, but no usable spend rows came out of it. Check the mapping, then press Rebuild.', 'bad');
      return;
    }

    var savedFilter = store(LS_FILTER);
    state.filter = 'all';
    if (savedFilter) {
      var known = false;
      for (var i = 0; i < state.rows.length; i++) if (state.rows[i].cat === savedFilter) { known = true; break; }
      if (known) state.filter = savedFilter;
    }

    saveMapping();
    board.hidden = false;
    state.loaded = true;
    fileName.textContent = label || 'pasted data';

    var agg = aggregate(state.rows);
    var msg = 'Loaded ' + agg.count + ' transaction' + (agg.count === 1 ? '' : 's') +
      ' · ' + money(agg.total) + ' spend' +
      ' · ' + state.skipped + ' row' + (state.skipped === 1 ? '' : 's') + ' skipped';
    if (state.income) msg += ' · ' + state.income + ' income row' + (state.income === 1 ? '' : 's') + ' excluded';
    if (!state.hasHeader) msg += ' · no header row, so date, description, amount and category were assumed';
    setStatus(msg, 'ok');

    render();
  }

  function setFilter(name) {
    state.filter = name;
    store(LS_FILTER, name);
    render();
  }

  /* ------------------------------------------------------------------ *
   * Sample data
   * ------------------------------------------------------------------ */

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function sampleCSV() {
    var rnd = mulberry32(20261209);
    var pick = function (arr) { return arr[Math.floor(rnd() * arr.length)]; };
    var between = function (lo, hi) { return lo + rnd() * (hi - lo); };

    var cats = [
      { name: 'Food ' + AMP + ' groceries', items: ['Shoprite', 'Jumia Foods', 'Market vegetables', 'Chicken counter', 'Rice store'], lo: 850, hi: 14500 },
      { name: 'Transport', items: ['Danfo fare', 'Fuel', 'Okada ride', 'Bus terminal', 'Bike repair'], lo: 300, hi: 9500 },
      { name: 'Data ' + AMP + ' airtime', items: ['MTN data', 'Airtel recharge', 'DStv renewal', 'Startimes'], lo: 200, hi: 6500 },
      { name: 'Market supplies', items: ['Cardboard boxes', 'Nylon bags', 'String rope', 'Tape', 'Labels'], lo: 400, hi: 12000 },
      { name: 'School', items: ['Exercise books', 'Biro pack', 'School fees', 'Crates'], lo: 500, hi: 25000 },
      { name: 'Health', items: ['Pharmacy', 'Clinic visit', 'Vitamins', 'Dressing'], lo: 700, hi: 18000 },
      { name: 'Utilities', items: ['Power prepaid', 'Water bill', 'Waste disposal'], lo: 1000, hi: 15000 },
      { name: 'Household', items: ['Soap and detergent', 'Brooms', 'Cleansing', 'Sacks'], lo: 350, hi: 9000 },
      { name: 'Family', items: ['School run', 'Church', 'Haircut', 'Tailor'], lo: 500, hi: 16000 }
    ];

    var lines = ['date,description,amount,category'];
    var start = new Date(2026, 9, 12);

    for (var i = 0; i < 400; i++) {
      var dayOffset = Math.floor(rnd() * 60);
      var dt = new Date(start.getTime() + dayOffset * 86400000);
      var c = cats[Math.floor(rnd() * cats.length)];
      var amount = between(c.lo, c.hi);
      var desc = pick(c.items);
      var iso = dt.getFullYear() + '-' + (dt.getMonth() + 1 < 10 ? '0' : '') + (dt.getMonth() + 1) +
        '-' + (dt.getDate() < 10 ? '0' : '') + dt.getDate();
      lines.push(iso + ',' + desc + ',' + amount.toFixed(2) + ',' + c.name);
    }

    for (var j = 0; j < 14; j++) {
      var dayOffset2 = Math.floor(rnd() * 60);
      var dt2 = new Date(start.getTime() + dayOffset2 * 86400000);
      var iso2 = dt2.getFullYear() + '-' + (dt2.getMonth() + 1 < 10 ? '0' : '') + (dt2.getMonth() + 1) +
        '-' + (dt2.getDate() < 10 ? '0' : '') + dt2.getDate();
      lines.push(iso2 + ',Sales income,-' + between(8000, 90000).toFixed(2) + ',Sales');
    }

    return lines.join('\n');
  }

  /* ------------------------------------------------------------------ *
   * Events
   * ------------------------------------------------------------------ */

  btnSample.addEventListener('click', function () {
    paste.value = sampleCSV();
    loadText(paste.value, 'sample data (400 rows)');
  });

  btnParse.addEventListener('click', function () {
    loadText(paste.value, 'pasted data');
  });

  btnClear.addEventListener('click', function () {
    paste.value = '';
    board.hidden = true;
    state.loaded = false;
    state.rows = [];
    setStatus('Cleared. Paste a CSV or load the sample data.', '');
  });

  btnRemap.addEventListener('click', function () {
    readMappingInputs();
    saveMapping();
    buildRows();
    if (!state.rows.length) {
      board.hidden = true;
      setStatus('Still no usable rows with that mapping. Check the date and amount columns.', 'bad');
      return;
    }
    state.filter = 'all';
    board.hidden = false;
    var agg = aggregate(state.rows);
    setStatus('Rebuilt with your mapping: ' + agg.count + ' transactions, ' + money(agg.total) + ' spend.', 'ok');
    render();
  });

  sortSel.addEventListener('change', function () {
    state.sort = sortSel.value;
    render();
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
    var f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      paste.value = String(reader.result || '');
      loadText(paste.value, f.name);
    };
    reader.readAsText(f);
  });

  fileInput.addEventListener('change', function () {
    var f = fileInput.files && fileInput.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      paste.value = String(reader.result || '');
      loadText(paste.value, f.name);
    };
    reader.readAsText(f);
  });

  paste.addEventListener('input', function () {
    if (paste.value.length > 40) {
      /* live preview of the status line only — the board is built on demand */
      var lines = paste.value.split(/\r?\n/).filter(function (l) { return l.trim(); }).length;
      setStatus(lines + ' line' + (lines === 1 ? '' : 's') + ' ready to parse.', '');
    }
  });

  function redrawCharts(highlight) {
    if (!state.rows.length) return;
    var agg = aggregate(filteredRows());
    drawCategoryChart(agg.cats, agg.total, highlight || null);
    drawDayChart(agg.days);
    drawWeekChart(agg.weeks);
  }

  window.addEventListener('resize', function () {
    redrawCharts(null);
  });

  /* the tip handlers need the live hit lists, so re-bind with getters */
  function bindTip(canvas, tipBox, key) {
    canvas.addEventListener('mousemove', function (ev) {
      var chart = charts[key];
      if (!chart) { tipBox.hidden = true; return; }
      var rect = canvas.getBoundingClientRect();
      var x = ev.clientX - rect.left;
      var y = ev.clientY - rect.top;
      var hit = null;
      for (var i = 0; i < chart.hits.length; i++) {
        var r = chart.hits[i];
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) { hit = r; break; }
      }
      if (!hit) { tipBox.hidden = true; return; }
      tipBox.textContent = hit.label;
      tipBox.hidden = false;
      var tw = tipBox.offsetWidth;
      var th = tipBox.offsetHeight;
      var px = clamp(hit.x + hit.w / 2 - tw / 2, 2, Math.max(2, rect.width - tw - 2));
      var py = Math.max(2, hit.y - th - 6);
      tipBox.style.left = px + 'px';
      tipBox.style.top = py + 'px';
    });
    canvas.addEventListener('mouseleave', function () { tipBox.hidden = true; });
  }

  bindTip(canvasCat, tipCat, 'cat');
  bindTip(canvasDay, tipDay, 'day');
  bindTip(canvasWeek, tipWeek, 'week');

  /* ------------------------------------------------------------------ *
   * Boot
   * ------------------------------------------------------------------ */

  setStatus('Nothing loaded yet — press Load sample data to see the board, or paste your own CSV.', '');

  /* small hook so automated checks can drive the page */
  window.spendscope = {
    load: loadText,
    sample: function () { paste.value = sampleCSV(); loadText(paste.value, 'sample data'); },
    rows: function () { return state.rows.slice(); },
    totals: function () { var a = aggregate(filteredRows()); return { total: a.total, count: a.count, cats: a.cats.length }; },
    filter: function () { return state.filter; },
    setFilter: setFilter,
    sort: function (v) { state.sort = v; render(); },
    mapping: function () { return state.mapping; },
    skipped: function () { return state.skipped; },
    income: function () { return state.income; }
  };
})();
