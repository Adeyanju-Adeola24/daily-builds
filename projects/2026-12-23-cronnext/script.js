/* =====================================================================
   cronnext — cron expression explainer + next run time calculator.
   Zero dependencies, runs entirely in the browser from file://.
   ===================================================================== */
(function () {
  'use strict';

  /* ---------- Field specs ---------- */
  const MONTH_NAMES = {
    JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
    JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12,
  };
  const DOW_NAMES = {
    SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6,
  };
  const MONTH_FULL = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const DOW_FULL = [
    'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
  ];

  const SPEC_SECOND = { key: 'second', label: 'Second', min: 0, max: 59, range: '0–59' };
  const SPECS5 = [
    { key: 'minute', label: 'Minute', min: 0, max: 59, range: '0–59' },
    { key: 'hour', label: 'Hour', min: 0, max: 23, range: '0–23' },
    { key: 'dom', label: 'Day of month', min: 1, max: 31, range: '1–31' },
    { key: 'month', label: 'Month', min: 1, max: 12, range: '1–12 or JAN–DEC', names: MONTH_NAMES },
    { key: 'dow', label: 'Day of week', min: 0, max: 7, range: '0–7 or SUN–SAT', names: DOW_NAMES, dow: true },
  ];

  const PRESETS = [
    { label: 'Every 15 min', expr: '*/15 * * * *' },
    { label: 'Weekdays 09:00', expr: '0 9 * * 1-5' },
    { label: 'Every hour', expr: '0 * * * *' },
    { label: 'Daily midnight', expr: '0 0 * * *' },
    { label: '1st of month', expr: '0 0 1 * *' },
    { label: 'Every 30 sec', expr: '*/30 * * * * *' },
  ];

  /* ---------- Parsing ---------- */
  function fieldError(spec, message) {
    return { field: spec.key, label: spec.label, message };
  }

  function parseValueToken(token, spec) {
    const raw = String(token).trim();
    if (!raw) throw fieldError(spec, 'missing value');
    if (spec.names) {
      const upper = raw.toUpperCase();
      if (Object.prototype.hasOwnProperty.call(spec.names, upper)) {
        return spec.names[upper];
      }
    }
    if (!/^\d+$/.test(raw)) {
      throw fieldError(spec, '"' + raw + '" is not a valid ' + spec.label.toLowerCase());
    }
    const value = Number(raw);
    if (value < spec.min || value > spec.max) {
      throw fieldError(spec, 'value ' + value + ' is out of range (' + spec.range + ')');
    }
    return value;
  }

  function parseField(raw, spec) {
    const text = String(raw).trim();
    if (!text) throw fieldError(spec, 'field is empty');
    const values = new Set();

    for (const part of text.split(',')) {
      if (!part) throw fieldError(spec, 'empty item in list');
      const stepParts = part.split('/');
      if (stepParts.length > 2) throw fieldError(spec, 'too many "/" separators in "' + part + '"');

      const base = stepParts[0];
      let step = 1;
      if (stepParts.length === 2) {
        const stepStr = stepParts[1];
        if (!/^\d+$/.test(stepStr) || Number(stepStr) < 1) {
          throw fieldError(spec, 'step "' + stepStr + '" must be a positive number');
        }
        step = Number(stepStr);
      }

      let lo;
      let hi;
      if (base === '*') {
        lo = spec.min;
        hi = spec.max;
      } else if (base.includes('-')) {
        const bounds = base.split('-');
        if (bounds.length !== 2) throw fieldError(spec, 'invalid range "' + base + '"');
        lo = parseValueToken(bounds[0], spec);
        hi = parseValueToken(bounds[1], spec);
        if (lo > hi) throw fieldError(spec, 'range "' + base + '" is backwards');
      } else {
        lo = parseValueToken(base, spec);
        hi = lo;
      }

      for (let v = lo; v <= hi; v += step) {
        values.add(spec.dow && v === 7 ? 0 : v);
      }
    }

    if (values.size === 0) throw fieldError(spec, 'matches no values');
    return {
      raw: text,
      set: values,
      restricted: text !== '*',
      spec,
    };
  }

  function parseCron(expression) {
    const text = String(expression == null ? '' : expression).trim();
    const tokens = text ? text.split(/\s+/) : [];
    if (tokens.length === 0) {
      return {
        ok: false,
        error: {
          field: null,
          label: null,
          message: 'Expression is empty. Enter 5 fields (minute hour day month weekday) or 6 fields with seconds.',
        },
      };
    }
    if (tokens.length !== 5 && tokens.length !== 6) {
      return {
        ok: false,
        error: {
          field: null,
          label: null,
          message: 'Expected 5 fields (minute hour day month weekday) or 6 fields (second minute hour day month weekday) — got ' + tokens.length + '.',
        },
      };
    }

    const hasSeconds = tokens.length === 6;
    const rawTokens = hasSeconds ? tokens.slice() : ['0', ...tokens];
    const specs = [SPEC_SECOND, ...SPECS5];
    const fields = {};

    for (let i = 0; i < specs.length; i++) {
      try {
        fields[specs[i].key] = parseField(rawTokens[i], specs[i]);
      } catch (err) {
        if (err && err.field) return { ok: false, error: err };
        return {
          ok: false,
          error: { field: null, label: null, message: String(err && err.message || err) },
        };
      }
    }

    return {
      ok: true,
      hasSeconds,
      fields,
      rawTokens,
      raw: tokens,
      fieldKeys: hasSeconds
        ? ['second', 'minute', 'hour', 'dom', 'month', 'dow']
        : ['minute', 'hour', 'dom', 'month', 'dow'],
    };
  }

  /* ---------- Timezone helpers ---------- */
  const dtfCache = new Map();

  function getFormatter(tz) {
    let dtf = dtfCache.get(tz);
    if (!dtf) {
      dtf = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      });
      dtfCache.set(tz, dtf);
    }
    return dtf;
  }

  function localParts(ms, tz) {
    const parts = getFormatter(tz).formatToParts(new Date(ms));
    const out = {};
    for (const p of parts) {
      if (p.type !== 'literal') out[p.type] = Number(p.value);
    }
    return out;
  }

  function tzOffsetMs(ms, tz) {
    const p = localParts(ms, tz);
    const asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    return asUTC - ms;
  }

  function wallToInstant(wallMs, tz) {
    let guess = wallMs;
    for (let i = 0; i < 3; i++) {
      const nextGuess = wallMs - tzOffsetMs(guess, tz);
      if (nextGuess === guess) break;
      guess = nextGuess;
    }
    return guess;
  }

  function matchesWall(instantMs, tz, wallMs) {
    const w = new Date(wallMs);
    const p = localParts(instantMs, tz);
    return (
      p.year === w.getUTCFullYear() &&
      p.month === w.getUTCMonth() + 1 &&
      p.day === w.getUTCDate() &&
      p.hour === w.getUTCHours() &&
      p.minute === w.getUTCMinutes() &&
      p.second === w.getUTCSeconds()
    );
  }

  /* ---------- Matching ---------- */
  function dayMatches(parsed, day, dow) {
    const f = parsed.fields;
    const domMatch = f.dom.set.has(day);
    const dowMatch = f.dow.set.has(dow);
    const domRestricted = f.dom.raw !== '*';
    const dowRestricted = f.dow.raw !== '*';
    if (domRestricted && dowRestricted) return domMatch || dowMatch;
    return domMatch && dowMatch;
  }

  function minuteMatches(parsed, month, day, hour, minute, dow) {
    const f = parsed.fields;
    return (
      f.month.set.has(month) &&
      f.hour.set.has(hour) &&
      f.minute.set.has(minute) &&
      dayMatches(parsed, day, dow)
    );
  }

  /* ---------- Next runs ---------- */
  const MAX_SCAN_MINUTES = 5 * 366 * 24 * 60; // ~5 years

  function nextRuns(parsed, tz, count, fromMs) {
    const from = typeof fromMs === 'number' ? fromMs : Date.now();
    const limit = count || 10;
    const seconds = Array.from(parsed.fields.second.set).sort((a, b) => a - b);
    const offsetNow = tzOffsetMs(from, tz);
    const wallNow = from + offsetNow;
    let wallMin = Math.floor(wallNow / 60000) * 60000;
    const out = [];

    for (let i = 0; i < MAX_SCAN_MINUTES && out.length < limit; i++, wallMin += 60000) {
      const w = new Date(wallMin);
      const month = w.getUTCMonth() + 1;
      const day = w.getUTCDate();
      const hour = w.getUTCHours();
      const minute = w.getUTCMinutes();
      const dow = w.getUTCDay();

      if (!minuteMatches(parsed, month, day, hour, minute, dow)) continue;

      for (const s of seconds) {
        const wallMs = wallMin + s * 1000;
        if (wallMs <= wallNow) continue;
        const instant = wallToInstant(wallMs, tz);
        if (instant <= from) continue;
        if (!matchesWall(instant, tz, wallMs)) continue;
        out.push(instant);
        if (out.length >= limit) break;
      }
    }
    return out;
  }

  /* ---------- Plain-English description ---------- */
  function isSingle(token) {
    return /^\d+$/.test(String(token).trim());
  }

  function tokenValue(token, key) {
    const raw = String(token).trim();
    if (key === 'month') {
      const upper = raw.toUpperCase();
      if (Object.prototype.hasOwnProperty.call(MONTH_NAMES, upper)) return MONTH_NAMES[upper];
    }
    if (key === 'dow') {
      const upper = raw.toUpperCase();
      if (Object.prototype.hasOwnProperty.call(DOW_NAMES, upper)) return DOW_NAMES[upper];
    }
    return Number(raw);
  }

  function fmtVal(key, value) {
    if (key === 'month') return MONTH_FULL[value - 1] || String(value);
    if (key === 'dow') return DOW_FULL[value === 7 ? 0 : value] || String(value);
    if (key === 'hour' || key === 'minute' || key === 'second') return String(value).padStart(2, '0');
    return String(value);
  }

  function joinList(items) {
    if (items.length === 0) return '';
    if (items.length === 1) return items[0];
    if (items.length === 2) return items[0] + ' and ' + items[1];
    return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
  }

  function describeField(field) {
    const key = field.spec.key;
    const raw = field.raw.trim();
    const unit = key === 'dom' ? 'day' : key === 'dow' ? 'weekday' : key;
    const plural = (n) => (n === 1 ? '' : 's');

    if (raw === '*') {
      switch (key) {
        case 'second': return 'every second';
        case 'minute': return 'every minute';
        case 'hour': return 'every hour';
        case 'dom': return 'every day of the month';
        case 'month': return 'every month';
        case 'dow': return 'every day of the week';
      }
    }

    if (raw.includes('/')) {
      const [base, stepStr] = raw.split('/');
      const step = Number(stepStr);
      if (base === '*') {
        return 'every ' + step + ' ' + unit + plural(step);
      }
      if (base.includes('-')) {
        const [a, b] = base.split('-');
        return 'every ' + step + ' ' + unit + plural(step) +
          ' from ' + fmtVal(key, tokenValue(a, key)) + ' to ' + fmtVal(key, tokenValue(b, key));
      }
      return 'every ' + step + ' ' + unit + plural(step) +
        ' starting at ' + fmtVal(key, tokenValue(base, key));
    }

    if (raw.includes(',')) {
      const vals = Array.from(field.set).sort((a, b) => a - b).map((v) => fmtVal(key, v));
      return 'at ' + joinList(vals);
    }

    if (raw.includes('-')) {
      const [a, b] = raw.split('-');
      return fmtVal(key, tokenValue(a, key)) + ' through ' + fmtVal(key, tokenValue(b, key));
    }

    const val = tokenValue(raw, key);
    if (key === 'month') return 'in ' + fmtVal(key, val);
    if (key === 'dow') return 'on ' + fmtVal(key, val);
    return 'at ' + fmtVal(key, val);
  }

  function domPhrase(field) {
    const raw = field.raw.trim();
    if (/^\d+$/.test(raw)) return 'on day ' + raw + ' of the month';
    if (/^\*\/\d+$/.test(raw)) return 'every ' + raw.slice(2) + ' days of the month';
    const vals = Array.from(field.set).sort((a, b) => a - b);
    if (raw.includes('-') && vals.length > 2) {
      return 'on days ' + vals[0] + ' through ' + vals[vals.length - 1] + ' of the month';
    }
    return 'on days ' + joinList(vals.map(String)) + ' of the month';
  }

  function dowPhrase(field) {
    const raw = field.raw.trim();
    const vals = Array.from(field.set).sort((a, b) => a - b);
    if (raw === '1-5' || /^MON-FRI$/i.test(raw)) return 'Monday through Friday';
    if (raw.includes('-') && !raw.includes(',') && !raw.includes('/') && vals.length > 2) {
      return DOW_FULL[vals[0]] + ' through ' + DOW_FULL[vals[vals.length - 1]];
    }
    return 'on ' + joinList(vals.map((v) => DOW_FULL[v]));
  }

  function monthPhrase(field) {
    const raw = field.raw.trim();
    const vals = Array.from(field.set).sort((a, b) => a - b);
    if (raw.includes('-') && !raw.includes(',') && !raw.includes('/') && vals.length > 2) {
      return 'in ' + MONTH_FULL[vals[0] - 1] + ' through ' + MONTH_FULL[vals[vals.length - 1] - 1];
    }
    return 'in ' + joinList(vals.map((v) => MONTH_FULL[v - 1]));
  }

  function describeCron(parsed) {
    const f = parsed.fields;
    const minRaw = f.minute.raw.trim();
    const hrRaw = f.hour.raw.trim();
    const secRaw = f.second.raw.trim();
    let time;

    const everySecond = parsed.hasSeconds && secRaw === '*' && minRaw === '*' && hrRaw === '*';
    const everyNSeconds = parsed.hasSeconds && /^\*\/\d+$/.test(secRaw) && minRaw === '*' && hrRaw === '*';

    if (everySecond) {
      time = 'Every second';
    } else if (everyNSeconds) {
      time = 'Every ' + secRaw.slice(2) + ' seconds';
    } else if (minRaw === '*' && hrRaw === '*') {
      time = 'Every minute';
    } else if (/^\*\/\d+$/.test(minRaw) && hrRaw === '*') {
      time = 'Every ' + minRaw.slice(2) + ' minutes';
    } else if (minRaw === '*' && isSingle(hrRaw)) {
      time = 'Every minute during hour ' + fmtVal('hour', Number(hrRaw));
    } else if (isSingle(minRaw) && hrRaw === '*') {
      time = 'At minute ' + fmtVal('minute', Number(minRaw)) + ' of every hour';
    } else if (isSingle(minRaw) && isSingle(hrRaw)) {
      time = 'At ' + fmtVal('hour', Number(hrRaw)) + ':' + fmtVal('minute', Number(minRaw));
      if (parsed.hasSeconds && isSingle(secRaw) && Number(secRaw) !== 0) {
        time += ':' + fmtVal('second', Number(secRaw));
      }
    } else if (hrRaw === '*') {
      time = 'At minutes ' + describeField(f.minute) + ' of every hour';
    } else if (isSingle(minRaw)) {
      time = 'At minute ' + fmtVal('minute', Number(minRaw)) + ' past ' + describeField(f.hour);
    } else {
      time = 'At ' + describeField(f.minute) + ' past ' + describeField(f.hour);
    }

    if (parsed.hasSeconds && /^\*\/\d+$/.test(secRaw) && !(minRaw === '*' && hrRaw === '*')) {
      time += ', every ' + secRaw.slice(2) + ' seconds';
    }

    const domR = f.dom.raw !== '*';
    const dowR = f.dow.raw !== '*';
    const monR = f.month.raw !== '*';
    const parts = [];
    if (domR && dowR) {
      parts.push(domPhrase(f.dom) + ' or ' + dowPhrase(f.dow));
    } else if (domR) {
      parts.push(domPhrase(f.dom));
    } else if (dowR) {
      parts.push(dowPhrase(f.dow));
    }
    if (monR) parts.push(monthPhrase(f.month));

    const tail = parts.length ? ', ' + parts.join(' ') : ', every day';
    const sentence = time + tail + '.';
    return sentence.charAt(0).toUpperCase() + sentence.slice(1);
  }

  /* ---------- Formatting ---------- */
  function formatRun(ms, tz, withSeconds) {
    const opts = {
      timeZone: tz,
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZoneName: 'short',
    };
    if (withSeconds) opts.second = '2-digit';
    return new Intl.DateTimeFormat('en-GB', opts).format(new Date(ms));
  }

  function relativeTime(ms, now) {
    const diff = Math.max(0, ms - now);
    const s = Math.round(diff / 1000);
    if (s < 60) return 'in ' + s + 's';
    const m = Math.round(s / 60);
    if (m < 60) return 'in ' + m + 'm';
    const h = Math.floor(m / 60);
    const remM = m % 60;
    if (h < 24) return 'in ' + h + 'h' + (remM ? ' ' + remM + 'm' : '');
    const d = Math.floor(h / 24);
    const remH = h % 24;
    return 'in ' + d + 'd' + (remH ? ' ' + remH + 'h' : '');
  }

  /* ---------- DOM ---------- */
  const els = {
    input: document.getElementById('cron-input'),
    presets: document.getElementById('presets'),
    errorBox: document.getElementById('error-box'),
    errorText: document.getElementById('error-text'),
    plain: document.getElementById('plain-english'),
    count: document.getElementById('summary-count'),
    fieldsBody: document.getElementById('fields-body'),
    tz: document.getElementById('tz-select'),
    runs: document.getElementById('runs-list'),
    runsEmpty: document.getElementById('runs-empty'),
    copyExpr: document.getElementById('copy-expr'),
    copyDesc: document.getElementById('copy-desc'),
    copyRuns: document.getElementById('copy-runs'),
  };

  let currentParsed = null;
  let currentRuns = [];
  let currentTz = 'UTC';

  function setupTimezoneOptions() {
    let localTz = 'UTC';
    try { localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (err) { /* ignore */ }
    let zones = [];
    try { zones = Intl.supportedValuesOf('timeZone'); } catch (err) { zones = []; }
    const list = Array.from(new Set([localTz, 'UTC', ...zones]));

    els.tz.innerHTML = '';
    for (const zone of list) {
      const opt = document.createElement('option');
      opt.value = zone;
      opt.textContent = zone + (zone === localTz ? ' (local)' : '');
      els.tz.appendChild(opt);
    }

    let saved = null;
    try { saved = localStorage.getItem('cronnext.tz'); } catch (err) { /* ignore */ }
    if (saved && list.includes(saved)) {
      els.tz.value = saved;
    } else {
      els.tz.value = localTz;
    }
    currentTz = els.tz.value;
  }

  function renderPresets() {
    els.presets.innerHTML = '';
    for (const preset of PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset';
      btn.textContent = preset.label;
      btn.title = preset.expr;
      btn.addEventListener('click', () => {
        els.input.value = preset.expr;
        run();
      });
      els.presets.appendChild(btn);
    }
  }

  function showError(message) {
    els.errorText.textContent = message;
    els.errorBox.hidden = false;
    els.input.classList.add('invalid');
    els.input.setAttribute('aria-invalid', 'true');
  }

  function clearError() {
    els.errorBox.hidden = true;
    els.errorText.textContent = '';
    els.input.classList.remove('invalid');
    els.input.removeAttribute('aria-invalid');
  }

  function renderFieldTable(parsed) {
    els.fieldsBody.innerHTML = '';
    for (const key of parsed.fieldKeys) {
      const field = parsed.fields[key];
      const tr = document.createElement('tr');

      const tdName = document.createElement('td');
      tdName.className = 'f-name';
      tdName.textContent = field.spec.label;

      const tdVal = document.createElement('td');
      tdVal.className = 'f-val';
      tdVal.textContent = field.raw;

      const tdMeaning = document.createElement('td');
      tdMeaning.textContent = describeField(field);

      const tdAllow = document.createElement('td');
      tdAllow.className = 'f-allow';
      tdAllow.textContent = field.spec.range;

      tr.append(tdName, tdVal, tdMeaning, tdAllow);
      els.fieldsBody.appendChild(tr);
    }
  }

  function renderRuns(runs, tz, withSeconds) {
    els.runs.innerHTML = '';
    const now = Date.now();
    if (runs.length === 0) {
      els.runs.hidden = true;
      els.runsEmpty.hidden = false;
      return;
    }
    els.runs.hidden = false;
    els.runsEmpty.hidden = true;

    runs.forEach((ms, index) => {
      const li = document.createElement('li');
      li.className = 'run';

      const num = document.createElement('span');
      num.className = 'run-num';
      num.textContent = (index + 1) + '.';

      const time = document.createElement('span');
      time.className = 'run-time';
      time.textContent = formatRun(ms, tz, withSeconds);

      const rel = document.createElement('span');
      rel.className = 'run-rel';
      rel.textContent = relativeTime(ms, now);

      li.append(num, time, rel);
      els.runs.appendChild(li);
    });
  }

  function run() {
    const expression = els.input.value;
    const parsed = parseCron(expression);

    if (!parsed.ok) {
      currentParsed = null;
      currentRuns = [];
      const err = parsed.error;
      const prefix = err.label ? err.label + ': ' : '';
      showError(prefix + err.message);
      els.plain.textContent = 'Fix the expression above to see what it means.';
      els.count.textContent = '';
      els.fieldsBody.innerHTML = '';
      els.runs.innerHTML = '';
      els.runs.hidden = true;
      els.runsEmpty.hidden = true;
      return;
    }

    clearError();
    currentParsed = parsed;
    currentTz = els.tz.value;

    const description = describeCron(parsed);
    els.plain.textContent = description;
    renderFieldTable(parsed);

    currentRuns = nextRuns(parsed, currentTz, 10, Date.now());
    els.count.textContent =
      currentRuns.length + ' upcoming run' + (currentRuns.length === 1 ? '' : 's') +
      ' · ' + (parsed.hasSeconds ? '6 fields (seconds)' : '5 fields') +
      ' · ' + currentTz;

    renderRuns(currentRuns, currentTz, parsed.hasSeconds);

    try {
      localStorage.setItem('cronnext.expr', expression);
      localStorage.setItem('cronnext.tz', currentTz);
    } catch (err) { /* ignore */ }
  }

  /* ---------- Copy helpers ---------- */
  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function copyText(text, button) {
    const done = (ok) => {
      if (!button) return;
      if (!button.dataset.label) button.dataset.label = button.textContent;
      button.textContent = ok ? 'Copied' : 'Copy failed';
      setTimeout(() => {
        if (button.dataset.label) button.textContent = button.dataset.label;
      }, 1400);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => done(true))
        .catch(() => done(fallbackCopy(text)));
    } else {
      done(fallbackCopy(text));
    }
  }

  function runsAsText() {
    if (!currentRuns.length) return 'No upcoming runs found within 5 years.';
    const withSeconds = currentParsed && currentParsed.hasSeconds;
    return currentRuns.map((ms, i) => (i + 1) + '. ' + formatRun(ms, currentTz, withSeconds)).join('\n');
  }

  /* ---------- Init ---------- */
  let savedExpr = null;
  try { savedExpr = localStorage.getItem('cronnext.expr'); } catch (err) { /* ignore */ }
  if (savedExpr) els.input.value = savedExpr;

  setupTimezoneOptions();
  renderPresets();

  let debounceTimer = null;
  els.input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(run, 90);
  });
  els.tz.addEventListener('change', run);

  els.copyExpr.addEventListener('click', () => copyText(els.input.value.trim(), els.copyExpr));
  els.copyDesc.addEventListener('click', () => copyText(els.plain.textContent, els.copyDesc));
  els.copyRuns.addEventListener('click', () => copyText(runsAsText(), els.copyRuns));

  run();

  // Expose a small read-only surface for tests and debugging.
  window.__cronnext = {
    parseCron,
    describeCron,
    describeField,
    nextRuns,
    formatRun,
  };
})();
