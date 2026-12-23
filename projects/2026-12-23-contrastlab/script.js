/* =====================================================================
   contrastlab — WCAG 2.x colour contrast checker.
   Zero dependencies, runs entirely in the browser from file://.
   ===================================================================== */
(function () {
  'use strict';

  const HEX_RE = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

  const CRITERIA = [
    { id: 'aa-normal', label: 'AA · Normal text', threshold: 4.5 },
    { id: 'aaa-normal', label: 'AAA · Normal text', threshold: 7 },
    { id: 'aa-large', label: 'AA · Large text', threshold: 3 },
    { id: 'aaa-large', label: 'AAA · Large text', threshold: 4.5 },
    { id: 'aa-ui', label: 'AA · UI components', threshold: 3 },
  ];

  const PRESETS = [
    { label: 'Black on white', fg: '#000000', bg: '#FFFFFF' },
    { label: '#767676 on white', fg: '#767676', bg: '#FFFFFF' },
    { label: '#777777 on white', fg: '#777777', bg: '#FFFFFF' },
    { label: 'Blue on white', fg: '#0000FF', bg: '#FFFFFF' },
    { label: 'Orange on dark', fg: '#FF5C35', bg: '#08090B' },
    { label: 'White on #08090B', fg: '#FFFFFF', bg: '#08090B' },
  ];

  /* ---------- Colour maths ---------- */
  function normalizeHex(input) {
    const raw = String(input == null ? '' : input).trim();
    const match = HEX_RE.exec(raw);
    if (!match) return null;
    let hex = match[1].toUpperCase();
    if (hex.length === 3) {
      hex = hex.split('').map((ch) => ch + ch).join('');
    }
    return '#' + hex;
  }

  function hexToRgb(hex) {
    const clean = normalizeHex(hex);
    if (!clean) return null;
    const n = parseInt(clean.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function channelToLinear(value) {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function relativeLuminance(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) throw new Error('Invalid hex colour: ' + hex);
    return (
      0.2126 * channelToLinear(rgb[0]) +
      0.7152 * channelToLinear(rgb[1]) +
      0.0722 * channelToLinear(rgb[2])
    );
  }

  function contrastRatio(colorA, colorB) {
    const a = relativeLuminance(colorA);
    const b = relativeLuminance(colorB);
    const lighter = Math.max(a, b);
    const darker = Math.min(a, b);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function formatRatio(ratio) {
    return (Math.round(ratio * 100) / 100).toFixed(2);
  }

  function evaluate(colorA, colorB) {
    const ratio = contrastRatio(colorA, colorB);
    const criteria = CRITERIA.map((c) => ({
      id: c.id,
      label: c.label,
      threshold: c.threshold,
      pass: ratio >= c.threshold,
    }));
    return { ratio, display: formatRatio(ratio), criteria };
  }

  function verdictText(result) {
    const map = Object.fromEntries(result.criteria.map((c) => [c.id, c.pass]));
    const display = formatRatio(result.ratio);

    if (map['aaa-normal']) {
      return { html: '<strong class="pass">AAA</strong> — great for normal body text, large text and UI.' };
    }
    if (map['aa-normal']) {
      return { html: '<strong class="pass">AA</strong> — passes for normal text and large text (not AAA).' };
    }
    if (map['aa-large']) {
      return { html: '<strong class="pass">AA large only</strong> — too low for normal text; use for large or bold text only.' };
    }
    if (result.ratio >= 1.5) {
      return { html: '<strong class="fail">Fails WCAG</strong> — below 3:1; only usable for decorative contrast.' };
    }
    return { html: '<strong class="fail">Fails WCAG</strong> — nearly invisible; pick more contrasting colours.' };
  }

  /* ---------- DOM ---------- */
  const els = {
    fgPicker: document.getElementById('fg-picker'),
    bgPicker: document.getElementById('bg-picker'),
    fgHex: document.getElementById('fg-hex'),
    bgHex: document.getElementById('bg-hex'),
    swap: document.getElementById('swap-btn'),
    errorBox: document.getElementById('error-box'),
    errorText: document.getElementById('error-text'),
    ratioValue: document.getElementById('ratio-value'),
    verdict: document.getElementById('verdict'),
    criteria: document.getElementById('criteria'),
    preview: document.getElementById('preview'),
    presets: document.getElementById('presets'),
    copy: document.getElementById('copy-btn'),
  };

  let lastValid = { fg: '#777777', bg: '#FFFFFF' };
  let lastResult = null;

  function showError(message, whichInput) {
    els.errorText.textContent = message;
    els.errorBox.hidden = false;
    els.fgHex.classList.toggle('invalid', whichInput === 'fg');
    els.bgHex.classList.toggle('invalid', whichInput === 'bg');
    if (whichInput === 'fg') els.fgHex.setAttribute('aria-invalid', 'true');
    if (whichInput === 'bg') els.bgHex.setAttribute('aria-invalid', 'true');
  }

  function clearError() {
    els.errorBox.hidden = true;
    els.errorText.textContent = '';
    els.fgHex.classList.remove('invalid');
    els.bgHex.classList.remove('invalid');
    els.fgHex.removeAttribute('aria-invalid');
    els.bgHex.removeAttribute('aria-invalid');
  }

  function criteriaRow(criterion) {
    const row = document.createElement('div');
    row.className = 'criterion';

    const nameWrap = document.createElement('span');
    nameWrap.className = 'c-name';
    nameWrap.textContent = criterion.label;

    const threshold = document.createElement('span');
    threshold.className = 'c-threshold';
    threshold.textContent = '≥ ' + criterion.threshold + ':1';
    nameWrap.appendChild(threshold);

    const badge = document.createElement('span');
    badge.className = 'badge ' + (criterion.pass ? 'pass' : 'fail');
    badge.textContent = criterion.pass ? 'PASS' : 'FAIL';
    badge.setAttribute('data-criterion', criterion.id);

    row.append(nameWrap, badge);
    return row;
  }

  function applyValid(fg, bg) {
    lastValid = { fg, bg };
    const result = evaluate(fg, bg);
    lastResult = result;

    els.fgPicker.value = fg.toLowerCase();
    els.bgPicker.value = bg.toLowerCase();
    els.fgHex.value = fg;
    els.bgHex.value = bg;

    els.ratioValue.textContent = result.display;
    els.verdict.innerHTML = verdictText(result).html;

    els.criteria.innerHTML = '';
    for (const criterion of result.criteria) {
      els.criteria.appendChild(criteriaRow(criterion));
    }

    els.preview.style.color = fg;
    els.preview.style.backgroundColor = bg;

    try {
      localStorage.setItem('contrastlab.fg', fg);
      localStorage.setItem('contrastlab.bg', bg);
    } catch (err) { /* ignore */ }
  }

  function handleHexInput(which) {
    const input = which === 'fg' ? els.fgHex : els.bgHex;
    const other = which === 'fg' ? lastValid.bg : lastValid.fg;
    const normalized = normalizeHex(input.value);

    if (!normalized) {
      showError('Not a valid hex colour — use #rgb or #rrggbb (for example #1a2b3c).', which);
      return;
    }

    clearError();
    if (which === 'fg') applyValid(normalized, other);
    else applyValid(other, normalized);
  }

  /* ---------- Copy report ---------- */
  function reportText() {
    if (!lastResult) return '';
    const r = lastResult;
    const lines = [];
    lines.push('contrastlab — ' + lastValid.fg + ' text on ' + lastValid.bg + ' background');
    lines.push('Contrast ratio: ' + r.display + ':1');
    for (const c of r.criteria) {
      lines.push(c.label + ' (≥ ' + c.threshold + ':1): ' + (c.pass ? 'PASS' : 'FAIL'));
    }
    return lines.join('\n');
  }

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

  function copyReport() {
    const text = reportText();
    const done = (ok) => {
      if (!els.copy.dataset.label) els.copy.dataset.label = els.copy.textContent;
      els.copy.textContent = ok ? 'Copied' : 'Copy failed';
      setTimeout(() => {
        els.copy.textContent = els.copy.dataset.label;
      }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => done(true)).catch(() => done(fallbackCopy(text)));
    } else {
      done(fallbackCopy(text));
    }
  }

  /* ---------- Init ---------- */
  function buildPresets() {
    els.presets.innerHTML = '';
    for (const preset of PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset';
      btn.title = preset.fg + ' on ' + preset.bg;

      const swatch = document.createElement('span');
      swatch.className = 'preset-swatch';
      swatch.style.backgroundColor = preset.bg;
      swatch.style.color = preset.fg;
      swatch.textContent = 'Aa';

      const label = document.createElement('span');
      label.textContent = preset.label;

      btn.append(swatch, label);
      btn.addEventListener('click', () => {
        clearError();
        applyValid(preset.fg, preset.bg);
      });
      els.presets.appendChild(btn);
    }
  }

  let savedFg = null;
  let savedBg = null;
  try {
    savedFg = localStorage.getItem('contrastlab.fg');
    savedBg = localStorage.getItem('contrastlab.bg');
  } catch (err) { /* ignore */ }

  const startFg = normalizeHex(savedFg) || '#777777';
  const startBg = normalizeHex(savedBg) || '#FFFFFF';

  buildPresets();
  clearError();
  applyValid(startFg, startBg);

  els.fgHex.addEventListener('input', () => handleHexInput('fg'));
  els.bgHex.addEventListener('input', () => handleHexInput('bg'));
  els.fgHex.addEventListener('blur', () => { if (normalizeHex(els.fgHex.value)) els.fgHex.value = normalizeHex(els.fgHex.value); });
  els.bgHex.addEventListener('blur', () => { if (normalizeHex(els.bgHex.value)) els.bgHex.value = normalizeHex(els.bgHex.value); });

  els.fgPicker.addEventListener('input', () => {
    clearError();
    applyValid(els.fgPicker.value.toUpperCase(), lastValid.bg);
  });
  els.bgPicker.addEventListener('input', () => {
    clearError();
    applyValid(lastValid.fg, els.bgPicker.value.toUpperCase());
  });

  els.swap.addEventListener('click', () => {
    clearError();
    applyValid(lastValid.bg, lastValid.fg);
  });

  els.copy.addEventListener('click', copyReport);

  // Read-only testing surface.
  window.__contrastlab = {
    normalizeHex,
    hexToRgb,
    relativeLuminance,
    contrastRatio,
    formatRatio,
    evaluate,
  };
})();
