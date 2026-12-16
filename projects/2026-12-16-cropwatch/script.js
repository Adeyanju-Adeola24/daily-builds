/* =====================================================================
   cropwatch — see exactly what a crop keeps.

   Everything happens in this tab: the image is decoded by the browser,
   cropped on a canvas, and exported with canvas.toBlob(). No upload,
   no network call, no server.

   The crop rectangle is stored in IMAGE pixel coordinates, so zooming
   and panning never change what is selected.
   ===================================================================== */
(function () {
  'use strict';

  var SETTINGS_KEY = 'cropwatch.settings';

  var ASPECTS = {
    'free': null,
    '1:1': 1,
    '4:5': 4 / 5,
    '3:2': 3 / 2,
    '16:9': 16 / 9,
    '9:16': 9 / 16,
    '3:4': 3 / 4,
    '5:7': 5 / 7,
    '4:3': 4 / 3
  };

  var HANDLE_KEYS = {
    '1': 'nw', '2': 'n', '3': 'ne', '4': 'e',
    '5': 'se', '6': 's', '7': 'sw', '8': 'w'
  };

  var HANDLE_ORDER = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

  var state = {
    image: null,
    fileName: 'image',
    zoom: 1,
    panX: 0,
    panY: 0,
    crop: { x: 0, y: 0, w: 0, h: 0 },
    aspectKey: 'free',
    customRatioText: '',
    format: 'jpeg',
    quality: 85,
    bg: '#ffffff',
    thirds: true,
    circle: true,
    panMode: false,
    handle: null,
    spaceDown: false,
    pointers: new Map(),
    drag: null,
    pinch: null
  };

  /* ---------------- elements ---------------- */

  function el(id) { return document.getElementById(id); }

  var canvas = el('editor');
  var ctx = canvas.getContext('2d');
  var empty = el('empty');
  var canvasHint = el('canvasHint');
  var status = el('status');
  var fileInput = el('fileInput');
  var aspectSelect = el('aspect');
  var customWrap = el('customWrap');
  var customRatio = el('customRatio');
  var customNote = el('customNote');
  var dpiSelect = el('dpi');
  var formatSelect = el('format');
  var quality = el('quality');
  var qualityValue = el('qualityValue');
  var bg = el('bg');
  var bgRow = el('bgRow');
  var thirdsBox = el('thirds');
  var circleBox = el('circle');
  var zoomLabel = el('zoomLabel');
  var panBtn = el('panBtn');
  var previewCanvas = el('preview');
  var previewBox = el('previewBox');
  var downloadBtn = el('downloadBtn');
  var copyBtn = el('copyBtn');

  var out = {
    crop: el('nCrop'),
    print: el('nPrint'),
    mp: el('nMp'),
    percent: el('nPercent'),
    ratio: el('nRatio'),
    size: el('nSize'),
    warning: el('warning')
  };

  /* ---------------- helpers ---------------- */

  function clamp(value, low, high) {
    return value < low ? low : value > high ? high : value;
  }

  function gcd(a, b) {
    a = Math.abs(Math.round(a));
    b = Math.abs(Math.round(b));
    while (b) { var t = b; b = a % b; a = t; }
    return a || 1;
  }

  function formatBytes(bytes) {
    if (!bytes || bytes < 0) return '—';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function say(message, kind) {
    status.textContent = message || '';
    status.className = 'status' + (kind ? ' ' + kind : '');
  }

  /* ---------------- settings ---------------- */

  function loadSettings() {
    var raw = null;
    try { raw = window.localStorage.getItem(SETTINGS_KEY); } catch (err) { raw = null; }
    if (!raw) return;
    var saved;
    try { saved = JSON.parse(raw); } catch (err) { return; }
    if (!saved || typeof saved !== 'object') return;

    if (saved.aspect && (saved.aspect === 'free' || saved.aspect === 'custom' || ASPECTS[saved.aspect] !== undefined)) {
      state.aspectKey = saved.aspect;
    }
    if (typeof saved.customRatio === 'string') state.customRatioText = saved.customRatio;
    if (saved.format === 'jpeg' || saved.format === 'png' || saved.format === 'webp') state.format = saved.format;
    if (Number.isFinite(Number(saved.quality))) {
      state.quality = clamp(Math.round(Number(saved.quality)), 10, 100);
    }
    if (saved.thirds === false) state.thirds = false;
    if (saved.circle === false) state.circle = false;
  }

  function saveSettings() {
    var payload = {
      aspect: state.aspectKey,
      customRatio: state.customRatioText,
      format: state.format,
      quality: state.quality,
      thirds: state.thirds,
      circle: state.circle
    };
    try { window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(payload)); } catch (err) { /* private mode */ }
  }

  /* ---------------- ratio ---------------- */

  function parseCustomRatio(text) {
    var value = String(text || '').trim().replace(/\s+/g, '');
    if (!value) return { ok: false, ratio: null };
    var parts = value.split(':');
    if (parts.length === 1) {
      var single = Number(parts[0]);
      if (!Number.isFinite(single) || single <= 0) return { ok: false, ratio: null };
      return { ok: true, ratio: single };
    }
    if (parts.length !== 2) return { ok: false, ratio: null };
    var w = Number(parts[0]);
    var h = Number(parts[1]);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return { ok: false, ratio: null };
    return { ok: true, ratio: w / h };
  }

  function currentRatio() {
    if (state.aspectKey === 'free') return null;
    if (state.aspectKey === 'custom') {
      var parsed = parseCustomRatio(state.customRatioText);
      return parsed.ok ? parsed.ratio : null;
    }
    return ASPECTS[state.aspectKey];
  }

  function applyRatioToCrop() {
    if (!state.image) return;
    var ratio = currentRatio();
    if (!ratio) return;
    var iw = state.image.naturalWidth;
    var ih = state.image.naturalHeight;
    var crop = state.crop;
    var centerX = crop.x + crop.w / 2;
    var centerY = crop.y + crop.h / 2;

    var w = crop.w;
    var h = crop.h;
    if (w / h > ratio) h = w / ratio; else w = h * ratio;
    if (w > iw) { w = iw; h = w / ratio; }
    if (h > ih) { h = ih; w = h * ratio; }
    if (w < 1) w = 1;
    if (h < 1) h = 1;

    var x = clamp(centerX - w / 2, 0, Math.max(0, iw - w));
    var y = clamp(centerY - h / 2, 0, Math.max(0, ih - h));
    state.crop = { x: x, y: y, w: w, h: h };
  }

  /* ---------------- geometry ---------------- */

  function view() {
    var cw = canvas.clientWidth || 1;
    var ch = canvas.clientHeight || 1;
    var iw = state.image ? state.image.naturalWidth : 0;
    var ih = state.image ? state.image.naturalHeight : 0;
    var base = iw && ih ? Math.min(cw / iw, ch / ih) : 1;
    var scale = base * state.zoom;
    return {
      cw: cw, ch: ch, iw: iw, ih: ih, scale: scale,
      offX: (cw - iw * scale) / 2 + state.panX,
      offY: (ch - ih * scale) / 2 + state.panY
    };
  }

  function cropScreen(v) {
    var crop = state.crop;
    return {
      x: v.offX + crop.x * v.scale,
      y: v.offY + crop.y * v.scale,
      w: crop.w * v.scale,
      h: crop.h * v.scale
    };
  }

  function handlePoints(r) {
    return {
      nw: { x: r.x, y: r.y },
      n: { x: r.x + r.w / 2, y: r.y },
      ne: { x: r.x + r.w, y: r.y },
      e: { x: r.x + r.w, y: r.y + r.h / 2 },
      se: { x: r.x + r.w, y: r.y + r.h },
      s: { x: r.x + r.w / 2, y: r.y + r.h },
      sw: { x: r.x, y: r.y + r.h },
      w: { x: r.x, y: r.y + r.h / 2 }
    };
  }

  function localPoint(event) {
    var rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function hitTest(point, v) {
    if (!state.image) return null;
    var r = cropScreen(v);
    var points = handlePoints(r);
    for (var i = 0; i < HANDLE_ORDER.length; i += 1) {
      var p = points[HANDLE_ORDER[i]];
      if (Math.abs(point.x - p.x) <= 10 && Math.abs(point.y - p.y) <= 10) return HANDLE_ORDER[i];
    }
    if (point.x >= r.x && point.x <= r.x + r.w && point.y >= r.y && point.y <= r.y + r.h) return 'move';
    return null;
  }

  function clampCrop(rect) {
    var iw = state.image.naturalWidth;
    var ih = state.image.naturalHeight;
    if (rect.w > iw) { rect.w = iw; rect.x = 0; }
    if (rect.h > ih) { rect.h = ih; rect.y = 0; }
    if (rect.x < 0) rect.x = 0;
    if (rect.y < 0) rect.y = 0;
    if (rect.x + rect.w > iw) rect.x = Math.max(0, iw - rect.w);
    if (rect.y + rect.h > ih) rect.y = Math.max(0, ih - rect.h);
    return rect;
  }

  function anchorFor(handle, rect) {
    switch (handle) {
      case 'nw': return { x: rect.x + rect.w, y: rect.y + rect.h, anchor: 'se' };
      case 'ne': return { x: rect.x, y: rect.y + rect.h, anchor: 'sw' };
      case 'se': return { x: rect.x, y: rect.y, anchor: 'nw' };
      case 'sw': return { x: rect.x + rect.w, y: rect.y, anchor: 'ne' };
      case 'n': return { x: rect.x + rect.w / 2, y: rect.y + rect.h, anchor: 's' };
      case 's': return { x: rect.x + rect.w / 2, y: rect.y, anchor: 'n' };
      case 'w': return { x: rect.x + rect.w, y: rect.y + rect.h / 2, anchor: 'e' };
      case 'e': return { x: rect.x, y: rect.y + rect.h / 2, anchor: 'w' };
      default: return { x: rect.x, y: rect.y, anchor: 'nw' };
    }
  }

  function positionFor(handle, anchor, w, h) {
    switch (handle) {
      case 'nw': return { x: anchor.x - w, y: anchor.y - h };
      case 'ne': return { x: anchor.x, y: anchor.y - h };
      case 'se': return { x: anchor.x, y: anchor.y };
      case 'sw': return { x: anchor.x - w, y: anchor.y };
      case 'n': return { x: anchor.x - w / 2, y: anchor.y - h };
      case 's': return { x: anchor.x - w / 2, y: anchor.y };
      case 'w': return { x: anchor.x - w, y: anchor.y - h / 2 };
      case 'e': return { x: anchor.x, y: anchor.y - h / 2 };
      default: return { x: anchor.x, y: anchor.y };
    }
  }

  function resizeCrop(handle, ix, iy, startRect) {
    var rect = { x: startRect.x, y: startRect.y, w: startRect.w, h: startRect.h };

    if (handle === 'nw') { rect.x = ix; rect.y = iy; rect.w = startRect.x + startRect.w - ix; rect.h = startRect.y + startRect.h - iy; }
    else if (handle === 'ne') { rect.y = iy; rect.w = ix - startRect.x; rect.h = startRect.y + startRect.h - iy; }
    else if (handle === 'se') { rect.w = ix - startRect.x; rect.h = iy - startRect.y; }
    else if (handle === 'sw') { rect.x = ix; rect.w = startRect.x + startRect.w - ix; rect.h = iy - startRect.y; }
    else if (handle === 'n') { rect.y = iy; rect.h = startRect.y + startRect.h - iy; }
    else if (handle === 's') { rect.h = iy - startRect.y; }
    else if (handle === 'e') { rect.w = ix - startRect.x; }
    else if (handle === 'w') { rect.x = ix; rect.w = startRect.x + startRect.w - ix; }

    if (rect.w < 0) { rect.x += rect.w; rect.w = -rect.w; }
    if (rect.h < 0) { rect.y += rect.h; rect.h = -rect.h; }

    var ratio = currentRatio();
    if (ratio) {
      var anchor = anchorFor(handle, startRect);
      if (rect.w / rect.h > ratio) rect.h = rect.w / ratio; else rect.w = rect.h * ratio;
      var placed = positionFor(handle, anchor, rect.w, rect.h);
      rect.x = placed.x;
      rect.y = placed.y;
      rect = clampCrop(rect);
      if (rect.w / rect.h > ratio) {
        rect.h = rect.w / ratio;
        placed = positionFor(handle, anchor, rect.w, rect.h);
        rect.x = placed.x;
        rect.y = placed.y;
        rect = clampCrop(rect);
      } else {
        rect.w = rect.h * ratio;
        placed = positionFor(handle, anchor, rect.w, rect.h);
        rect.x = placed.x;
        rect.y = placed.y;
        rect = clampCrop(rect);
      }
    } else {
      rect = clampCrop(rect);
    }

    if (rect.w < 1) rect.w = 1;
    if (rect.h < 1) rect.h = 1;
    return rect;
  }

  function createCrop(start, end, ratio) {
    var x = Math.min(start.x, end.x);
    var y = Math.min(start.y, end.y);
    var w = Math.abs(end.x - start.x);
    var h = Math.abs(end.y - start.y);
    if (ratio) {
      if (w / h > ratio) h = w / ratio; else w = h * ratio;
      var left = end.x < start.x;
      var top = end.y < start.y;
      if (left) x = start.x - w; else x = start.x;
      if (top) y = start.y - h; else y = start.y;
    }
    var rect = { x: x, y: y, w: Math.max(w, 1), h: Math.max(h, 1) };
    return clampCrop(rect);
  }

  /* ---------------- drawing ---------------- */

  function draw() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var v = view();
    var width = Math.max(1, Math.round(v.cw * dpr));
    var height = Math.max(1, Math.round(v.ch * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, v.cw, v.ch);

    if (!state.image) {
      ctx.fillStyle = 'rgba(255,255,255,.03)';
      ctx.fillRect(0, 0, v.cw, v.ch);
      return;
    }

    ctx.imageSmoothingEnabled = state.zoom < 3;
    ctx.drawImage(state.image, v.offX, v.offY, v.iw * v.scale, v.ih * v.scale);

    var r = cropScreen(v);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, v.cw, v.ch);
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip('evenodd');
    ctx.fillStyle = 'rgba(5,6,8,.66)';
    ctx.fillRect(0, 0, v.cw, v.ch);
    ctx.restore();

    if (state.thirds) drawThirds(ctx, r);
    if (state.circle) drawCircle(ctx, r);

    ctx.strokeStyle = '#ff5c35';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, Math.max(0, r.w - 1), Math.max(0, r.h - 1));

    var points = handlePoints(r);
    HANDLE_ORDER.forEach(function (name) {
      var p = points[name];
      var selected = state.handle === name;
      ctx.fillStyle = selected ? '#ff5c35' : '#ffffff';
      ctx.strokeStyle = '#ff5c35';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.rect(p.x - 5, p.y - 5, 10, 10);
      ctx.fill();
      ctx.stroke();
    });
  }

  function drawThirds(context, r) {
    context.save();
    context.strokeStyle = 'rgba(255,255,255,.34)';
    context.lineWidth = 1;
    context.beginPath();
    for (var i = 1; i < 3; i += 1) {
      var x = r.x + (r.w * i) / 3;
      var y = r.y + (r.h * i) / 3;
      context.moveTo(x, r.y);
      context.lineTo(x, r.y + r.h);
      context.moveTo(r.x, y);
      context.lineTo(r.x + r.w, y);
    }
    context.stroke();
    context.restore();
  }

  function drawCircle(context, r) {
    context.save();
    context.strokeStyle = 'rgba(255,92,53,.75)';
    context.lineWidth = 1.5;
    context.beginPath();
    var radius = Math.min(r.w, r.h) * 0.36;
    context.arc(r.x + r.w / 2, r.y + r.h / 2, Math.max(1, radius), 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }

  function drawChecker(context, w, h, square) {
    var size = square || 10;
    context.save();
    context.fillStyle = '#cfd3da';
    context.fillRect(0, 0, w, h);
    context.fillStyle = '#9aa1ac';
    for (var y = 0; y < h; y += size) {
      for (var x = (y / size) % 2 === 0 ? 0 : size; x < w; x += size * 2) {
        context.fillRect(x, y, size, size);
      }
    }
    context.restore();
  }

  function renderPreview() {
    if (!state.image) {
      previewCanvas.width = 1;
      previewCanvas.height = 1;
      return;
    }
    var crop = state.crop;
    var maxWidth = Math.max(120, previewBox.clientWidth - 2);
    var maxHeight = 260;
    var w = maxWidth;
    var h = w * (crop.h / Math.max(1, crop.w));
    if (h > maxHeight) { h = maxHeight; w = h * (crop.w / Math.max(1, crop.h)); }

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    previewCanvas.width = Math.round(w * dpr);
    previewCanvas.height = Math.round(h * dpr);
    previewCanvas.style.width = Math.round(w) + 'px';
    previewCanvas.style.height = Math.round(h) + 'px';

    var context = previewCanvas.getContext('2d');
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, w, h);

    if (state.format === 'png') drawChecker(context, w, h, 8);
    else { context.fillStyle = state.bg; context.fillRect(0, 0, w, h); }

    context.drawImage(state.image, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);

    if (state.thirds) drawThirds(context, { x: 0, y: 0, w: w, h: h });
    if (state.circle) drawCircle(context, { x: 0, y: 0, w: w, h: h });
  }

  /* ---------------- readouts ---------------- */

  function updateReadouts() {
    if (!state.image) {
      out.crop.textContent = '—';
      out.print.textContent = '—';
      out.mp.textContent = '—';
      out.percent.textContent = '—';
      out.ratio.textContent = '—';
      out.size.textContent = '—';
      out.warning.className = 'warn';
      out.warning.textContent = 'Load an image to see the numbers.';
      return;
    }

    var crop = state.crop;
    var iw = state.image.naturalWidth;
    var ih = state.image.naturalHeight;
    var dpi = Number(dpiSelect.value) || 300;
    var w = Math.round(crop.w);
    var h = Math.round(crop.h);

    out.crop.textContent = w + ' × ' + h + ' px';
    out.print.textContent = (w / dpi).toFixed(1) + ' × ' + (h / dpi).toFixed(1) + ' in @ ' + dpi + ' DPI';
    out.mp.textContent = ((w * h) / 1000000).toFixed(2) + ' MP';

    var percent = (w * h) / Math.max(1, iw * ih) * 100;
    out.percent.textContent = percent.toFixed(1) + '% of original';

    var ratioW = Math.round(crop.w);
    var ratioH = Math.round(crop.h);
    var divisor = gcd(ratioW, ratioH);
    out.ratio.textContent = (ratioW / divisor) + ':' + (ratioH / divisor);

    updateWarning(w, h, percent);

    if (state.drag && state.drag.mode === 'move') {
      say('Crop moved — ' + w + ' × ' + h + ' px.', '');
    }
  }

  function updateWarning(w, h, percent) {
    var iw = state.image.naturalWidth;
    var ih = state.image.naturalHeight;
    var shortEdge = Math.min(w, h);

    if (w < 1 || h < 1) {
      out.warning.className = 'warn bad';
      out.warning.textContent = 'The crop has no area yet — drag a handle or drag on the image.';
      return;
    }
    if (w > iw || h > ih) {
      out.warning.className = 'warn bad';
      out.warning.textContent = 'This crop is larger than the source (' + iw + ' × ' + ih + ' px), so it will be upscaled — not sharper.';
      return;
    }
    if (shortEdge < 300) {
      out.warning.className = 'warn warn';
      out.warning.textContent = 'Too small to print at 4×6: the short edge is ' + shortEdge + ' px, ' + (300 - shortEdge) + ' px short of 300. It keeps ' + percent.toFixed(1) + '% of the original.';
      return;
    }
    out.warning.className = 'warn ok';
    out.warning.textContent = 'Big enough for a crisp 4×6 print at 300 DPI. It keeps ' + percent.toFixed(1) + '% of the original (' + iw + ' × ' + ih + ' px).';
  }

  var sizeTimer = null;
  function scheduleSizeEstimate() {
    if (sizeTimer) window.clearTimeout(sizeTimer);
    out.size.textContent = 'measuring…';
    sizeTimer = window.setTimeout(function () {
      if (!state.image) return;
      exportBlob().then(function (blob) {
        out.size.textContent = formatBytes(blob.size);
      }).catch(function () {
        out.size.textContent = '—';
      });
    }, 420);
  }

  function refreshAll() {
    /* the crop in image pixels, exposed for automation and tests */
    canvas.dataset.crop = [state.crop.x, state.crop.y, state.crop.w, state.crop.h]
      .map(function (n) { return Math.round(n); })
      .join(',');
    canvas.dataset.image = state.image ? state.image.naturalWidth + 'x' + state.image.naturalHeight : '';
    draw();
    renderPreview();
    updateReadouts();
    scheduleSizeEstimate();
  }

  /* ---------------- image loading ---------------- */

  function loadFile(file) {
    if (!file) return;
    if (!file.type || file.type.indexOf('image/') !== 0) {
      say('That file is not an image. Try a JPEG, PNG, WebP, GIF or AVIF.', 'bad');
      return;
    }
    var url = URL.createObjectURL(file);
    var image = new Image();
    image.onload = function () {
      URL.revokeObjectURL(url);
      state.image = image;
      state.fileName = (file.name || 'image').replace(/\.[^.]+$/, '');
      empty.hidden = true;
      canvasHint.hidden = false;
      state.zoom = 1;
      state.panX = 0;
      state.panY = 0;
      state.handle = null;
      state.crop = { x: 0, y: 0, w: image.naturalWidth, h: image.naturalHeight };
      applyRatioToCrop();
      downloadBtn.disabled = false;
      copyBtn.disabled = false;
      say('Loaded ' + image.naturalWidth + ' × ' + image.naturalHeight + ' px. Drag the handles to crop.', 'ok');
      refreshAll();
    };
    image.onerror = function () {
      URL.revokeObjectURL(url);
      say('That file could not be decoded. Try a JPEG, PNG, WebP, GIF or AVIF.', 'bad');
    };
    image.src = url;
  }

  function readClipboardImage() {
    if (!navigator.clipboard || !navigator.clipboard.read) {
      say('This browser will not let the page read the clipboard. Press Ctrl+V instead.', 'bad');
      return;
    }
    navigator.clipboard.read().then(function (items) {
      for (var i = 0; i < items.length; i += 1) {
        var type = items[i].type || '';
        if (type.indexOf('image/') === 0) {
          return items[i].getType(type).then(function (blob) {
            loadFile(new File([blob], 'pasted-image', { type: type }));
          });
        }
      }
      say('There is no image on the clipboard.', 'bad');
    }).catch(function () {
      say('The browser blocked the clipboard. Press Ctrl+V instead.', 'bad');
    });
  }

  /* ---------------- zoom and pan ---------------- */

  function clampPan() {
    var v = view();
    var w = v.iw * v.scale;
    var h = v.ih * v.scale;
    state.panX = w <= v.cw ? 0 : clamp(state.panX, v.cw - w, 0);
    state.panY = h <= v.ch ? 0 : clamp(state.panY, v.ch - h, 0);
  }

  function setZoom(next, anchorX, anchorY) {
    if (!state.image) return;
    var v = view();
    var target = clamp(next, 1, 8);
    if (Math.abs(target - state.zoom) < 0.0001) return;
    var imageX = (anchorX - v.offX) / v.scale;
    var imageY = (anchorY - v.offY) / v.scale;
    state.zoom = target;
    var after = view();
    state.panX = anchorX - imageX * after.scale - (after.cw - after.iw * after.scale) / 2;
    state.panY = anchorY - imageY * after.scale - (after.ch - after.ih * after.scale) / 2;
    clampPan();
    zoomLabel.textContent = Math.round(state.zoom * 100) + '%';
    draw();
  }

  function resetView() {
    state.zoom = 1;
    state.panX = 0;
    state.panY = 0;
    zoomLabel.textContent = '100%';
    draw();
    say('View reset.', '');
  }

  /* ---------------- pointer interaction ---------------- */

  canvas.addEventListener('pointerdown', function (event) {
    if (!state.image) return;
    canvas.setPointerCapture(event.pointerId);
    var point = localPoint(event);
    state.pointers.set(event.pointerId, point);

    if (state.pointers.size === 2) {
      var list = Array.from(state.pointers.values());
      state.pinch = {
        distance: Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y),
        zoom: state.zoom,
        center: { x: (list[0].x + list[1].x) / 2, y: (list[0].y + list[1].y) / 2 }
      };
      state.drag = null;
      return;
    }

    var v = view();
    var wantsPan = state.panMode || event.button === 1 || state.spaceDown;
    if (wantsPan) {
      state.drag = { mode: 'pan', start: point, panX: state.panX, panY: state.panY };
      canvas.classList.add('panning');
      return;
    }

    var hit = hitTest(point, v);
    if (hit === 'move') {
      state.drag = { mode: 'move', start: point, rect: { x: state.crop.x, y: state.crop.y, w: state.crop.w, h: state.crop.h } };
    } else if (hit) {
      state.drag = { mode: 'resize', handle: hit, start: point, rect: { x: state.crop.x, y: state.crop.y, w: state.crop.w, h: state.crop.h } };
    } else {
      state.drag = { mode: 'create', start: point, rect: null };
    }
    event.preventDefault();
  });

  canvas.addEventListener('pointermove', function (event) {
    if (!state.image) return;
    var point = localPoint(event);
    if (state.pointers.has(event.pointerId)) state.pointers.set(event.pointerId, point);

    if (state.pinch && state.pointers.size === 2) {
      var list = Array.from(state.pointers.values());
      var distance = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
      var center = { x: (list[0].x + list[1].x) / 2, y: (list[0].y + list[1].y) / 2 };
      var factor = state.pinch.distance > 0 ? distance / state.pinch.distance : 1;
      setZoom(state.pinch.zoom * factor, center.x, center.y);
      return;
    }

    if (!state.drag) return;
    var v = view();

    if (state.drag.mode === 'pan') {
      state.panX = state.drag.panX + (point.x - state.drag.start.x);
      state.panY = state.drag.panY + (point.y - state.drag.start.y);
      clampPan();
      draw();
      return;
    }

    var imageX = (point.x - v.offX) / v.scale;
    var imageY = (point.y - v.offY) / v.scale;

    if (state.drag.mode === 'move') {
      var dx = (point.x - state.drag.start.x) / v.scale;
      var dy = (point.y - state.drag.start.y) / v.scale;
      state.crop = clampCrop({
        x: state.drag.rect.x + dx,
        y: state.drag.rect.y + dy,
        w: state.drag.rect.w,
        h: state.drag.rect.h
      });
    } else if (state.drag.mode === 'resize') {
      state.crop = resizeCrop(state.drag.handle, imageX, imageY, state.drag.rect);
    } else if (state.drag.mode === 'create') {
      state.crop = createCrop(state.drag.start, { x: imageX, y: imageY }, currentRatio());
    }
    refreshAll();
  });

  function endPointer(event) {
    if (state.pointers.has(event.pointerId)) state.pointers.delete(event.pointerId);
    if (state.pointers.size < 2) state.pinch = null;
    if (state.drag && state.drag.mode === 'create') {
      var rect = state.crop;
      if (!rect || rect.w < 4 || rect.h < 4) {
        state.crop = state.drag.rect || state.crop;
      }
    }
    canvas.classList.remove('panning');
    state.drag = null;
    /* a mouse drag ends any keyboard handle selection, so the arrow keys
       go back to moving the whole crop */
    state.handle = null;
    refreshAll();
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener('wheel', function (event) {
    if (!state.image) return;
    event.preventDefault();
    var point = localPoint(event);
    var factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
    setZoom(state.zoom * factor, point.x, point.y);
  }, { passive: false });

  /* ---------------- keyboard ---------------- */

  canvas.addEventListener('keydown', function (event) {
    if (!state.image) return;
    var step = event.shiftKey ? 10 : 1;
    var arrows = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]
    };

    if (arrows[event.key]) {
      event.preventDefault();
      var delta = arrows[event.key];
      if (state.handle) resizeByKeyboard(state.handle, delta[0] * step, delta[1] * step);
      else moveCrop(delta[0] * step, delta[1] * step);
      return;
    }
    if (HANDLE_KEYS[event.key]) {
      state.handle = HANDLE_KEYS[event.key];
      draw();
      say('Handle ' + state.handle + ' selected — the arrow keys now resize the crop.', '');
      return;
    }
    if (event.key === 'Escape') {
      state.handle = null;
      draw();
      say('Handle released — the arrow keys move the crop again.', '');
      return;
    }
    if (event.key === '+' || event.key === '=') {
      var v = view();
      setZoom(state.zoom * 1.25, v.cw / 2, v.ch / 2);
      return;
    }
    if (event.key === '-') {
      var v2 = view();
      setZoom(state.zoom / 1.25, v2.cw / 2, v2.ch / 2);
    }
  });

  function moveCrop(dx, dy) {
    state.crop = clampCrop({
      x: state.crop.x + dx,
      y: state.crop.y + dy,
      w: state.crop.w,
      h: state.crop.h
    });
    refreshAll();
    announce();
  }

  function resizeByKeyboard(handle, dx, dy) {
    var v = view();
    var r = cropScreen(v);
    var points = handlePoints(r);
    var point = points[handle];
    /* dx and dy are image pixels: convert them to screen pixels, then
       back to image pixels around the handle's own position */
    var imageX = (point.x - v.offX + dx * v.scale) / v.scale;
    var imageY = (point.y - v.offY + dy * v.scale) / v.scale;
    state.crop = resizeCrop(handle, imageX, imageY, { x: state.crop.x, y: state.crop.y, w: state.crop.w, h: state.crop.h });
    refreshAll();
    announce();
  }

  function announce() {
    var w = Math.round(state.crop.w);
    var h = Math.round(state.crop.h);
    say('Crop ' + w + ' × ' + h + ' pixels.', '');
  }

  window.addEventListener('keydown', function (event) {
    if (event.code === 'Space' && !event.repeat) {
      state.spaceDown = true;
      if (state.image) canvas.classList.add('panning');
    }
  });
  window.addEventListener('keyup', function (event) {
    if (event.code === 'Space') {
      state.spaceDown = false;
      if (!state.panMode) canvas.classList.remove('panning');
    }
  });

  /* ---------------- export ---------------- */

  function exportCanvas() {
    var crop = state.crop;
    var w = Math.max(1, Math.round(crop.w));
    var h = Math.max(1, Math.round(crop.h));
    var out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    var context = out.getContext('2d');
    if (state.format !== 'png') {
      context.fillStyle = state.bg;
      context.fillRect(0, 0, w, h);
    }
    context.drawImage(state.image, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
    return out;
  }

  function exportBlob() {
    return new Promise(function (resolve, reject) {
      var canvasOut = exportCanvas();
      var type = 'image/' + state.format;
      var quality = state.format === 'png' ? undefined : state.quality / 100;
      canvasOut.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error('the browser could not encode the image'));
      }, type, quality);
    });
  }

  function downloadCrop() {
    if (!state.image) return;
    exportBlob().then(function (blob) {
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = state.fileName + '-crop.' + state.format;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      say('Saved ' + link.download + ' — ' + formatBytes(blob.size) + '.', 'ok');
    }).catch(function (err) {
      say('The export failed: ' + (err && err.message ? err.message : 'unknown error'), 'bad');
    });
  }

  function copyPng() {
    if (!state.image) return;
    if (!navigator.clipboard || typeof window.ClipboardItem === 'undefined') {
      say('This browser will not copy images to the clipboard. Use Download crop instead.', 'bad');
      return;
    }
    var canvasOut = exportCanvas();
    canvasOut.toBlob(function (blob) {
      if (!blob) {
        say('The export failed, so nothing was copied.', 'bad');
        return;
      }
      navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]).then(function () {
        say('The crop is on your clipboard as a PNG (' + formatBytes(blob.size) + ').', 'ok');
      }).catch(function () {
        say('Your browser blocked the clipboard copy. Use Download crop instead.', 'bad');
      });
    }, 'image/png');
  }

  /* ---------------- wiring ---------------- */

  el('openBtn').addEventListener('click', function () { fileInput.click(); });
  el('chooseBtn').addEventListener('click', function () { fileInput.click(); });
  fileInput.addEventListener('change', function () {
    if (fileInput.files && fileInput.files[0]) loadFile(fileInput.files[0]);
  });
  el('pasteBtn').addEventListener('click', readClipboardImage);

  window.addEventListener('paste', function (event) {
    if (!event.clipboardData || !event.clipboardData.items) return;
    var items = event.clipboardData.items;
    for (var i = 0; i < items.length; i += 1) {
      if (items[i].type && items[i].type.indexOf('image/') === 0) {
        var file = items[i].getAsFile();
        if (file) {
          loadFile(file);
          event.preventDefault();
          return;
        }
      }
    }
  });

  var wrap = el('canvasWrap');
  wrap.addEventListener('dragover', function (event) { event.preventDefault(); });
  wrap.addEventListener('drop', function (event) {
    event.preventDefault();
    var files = event.dataTransfer && event.dataTransfer.files;
    if (files && files[0]) loadFile(files[0]);
  });

  aspectSelect.addEventListener('change', function () {
    state.aspectKey = aspectSelect.value;
    customWrap.hidden = state.aspectKey !== 'custom';
    if (state.aspectKey === 'custom') {
      var parsed = parseCustomRatio(state.customRatioText);
      if (!parsed.ok) {
        customNote.textContent = 'Type two numbers separated by a colon, like 2.35:1.';
        customNote.className = 'fieldnote bad';
      } else {
        customNote.textContent = 'Locked to ' + parsed.ratio.toFixed(3) + ':1.';
        customNote.className = 'fieldnote';
      }
    }
    applyRatioToCrop();
    saveSettings();
    refreshAll();
  });

  customRatio.addEventListener('input', function () {
    state.customRatioText = customRatio.value;
    var parsed = parseCustomRatio(state.customRatioText);
    if (parsed.ok) {
      customNote.textContent = 'Locked to ' + parsed.ratio.toFixed(3) + ':1.';
      customNote.className = 'fieldnote';
      applyRatioToCrop();
      refreshAll();
    } else {
      customNote.textContent = 'Type two numbers separated by a colon, like 2.35:1.';
      customNote.className = 'fieldnote bad';
    }
    saveSettings();
  });

  dpiSelect.addEventListener('change', updateReadouts);

  formatSelect.addEventListener('change', function () {
    state.format = formatSelect.value;
    bgRow.hidden = state.format === 'png';
    saveSettings();
    refreshAll();
  });

  quality.addEventListener('input', function () {
    state.quality = Number(quality.value);
    qualityValue.textContent = state.quality + '%';
    saveSettings();
    scheduleSizeEstimate();
  });

  bg.addEventListener('input', function () {
    state.bg = bg.value;
    renderPreview();
  });

  thirdsBox.addEventListener('change', function () {
    state.thirds = thirdsBox.checked;
    saveSettings();
    draw();
    renderPreview();
  });

  circleBox.addEventListener('change', function () {
    state.circle = circleBox.checked;
    saveSettings();
    draw();
    renderPreview();
  });

  panBtn.addEventListener('click', function () {
    state.panMode = !state.panMode;
    panBtn.setAttribute('aria-pressed', state.panMode ? 'true' : 'false');
    canvas.classList.toggle('panning', state.panMode);
    say(state.panMode ? 'Pan mode on — drag to move the image.' : 'Crop mode on — drag the handles.', '');
  });

  el('zoomIn').addEventListener('click', function () {
    var v = view();
    setZoom(state.zoom * 1.25, v.cw / 2, v.ch / 2);
  });
  el('zoomOut').addEventListener('click', function () {
    var v = view();
    setZoom(state.zoom / 1.25, v.cw / 2, v.ch / 2);
  });
  el('resetBtn').addEventListener('click', resetView);

  downloadBtn.addEventListener('click', downloadCrop);
  copyBtn.addEventListener('click', copyPng);

  if (window.ResizeObserver) {
    var observer = new ResizeObserver(function () {
      draw();
      renderPreview();
    });
    observer.observe(wrap);
  } else {
    window.addEventListener('resize', function () { draw(); renderPreview(); });
  }

  /* ---------------- start ---------------- */

  loadSettings();
  aspectSelect.value = state.aspectKey;
  customWrap.hidden = state.aspectKey !== 'custom';
  customRatio.value = state.customRatioText;
  formatSelect.value = state.format;
  quality.value = state.quality;
  qualityValue.textContent = state.quality + '%';
  bg.value = state.bg;
  bgRow.hidden = state.format === 'png';
  thirdsBox.checked = state.thirds;
  circleBox.checked = state.circle;
  downloadBtn.disabled = true;
  copyBtn.disabled = true;
  zoomLabel.textContent = '100%';

  draw();
  renderPreview();
})();
