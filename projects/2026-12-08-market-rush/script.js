/* Market Rush — daily build 2026-12-08, Adeyanju Adeola.
   A 60-second arcade game: serve each customer the right item before their
   patience runs out. Canvas rendering, Web Audio bleeps, localStorage high
   score. Zero dependencies, zero network calls, works from file:// and Pages. */

(function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Data
   * ------------------------------------------------------------------ */

  var ITEMS = [
    { id: 'charger', name: 'Charger', price: 500, color: '#f5b544' },
    { id: 'shirt', name: 'Shirt', price: 1200, color: '#4f9cf9' },
    { id: 'oil', name: 'Cooking oil', price: 900, color: '#e8c547' },
    { id: 'case', name: 'Phone case', price: 700, color: '#a78bfa' },
    { id: 'sneakers', name: 'Sneakers', price: 2500, color: '#3ecf8e' },
    { id: 'cocoa', name: 'Cocoa beans', price: 800, color: '#c08457' },
    { id: 'bicycle', name: 'Bicycle', price: 15000, color: '#ff6b6b' },
    { id: 'blender', name: 'Blender', price: 4500, color: '#38bdf8' }
  ];

  var ITEM_BY_ID = {};
  ITEMS.forEach(function (it) { ITEM_BY_ID[it.id] = it; });

  var WAVES = [
    { name: 'Open', slots: 4, patience: 5.8, spawn: 0.80, note: 'Market open' },
    { name: 'Busy', slots: 5, patience: 4.4, spawn: 0.52, note: 'Busy now' },
    { name: 'Rush hour', slots: 6, patience: 3.3, spawn: 0.30, note: 'Rush hour' }
  ];

  var ROUND_SECONDS = 60;
  var WAVE_SECONDS = ROUND_SECONDS / WAVES.length;
  var MAX_STRIKES = 3;
  var SLOT_COUNT = 6;
  var HIGH_KEY = 'marketrush.best.v1';
  var SOUND_KEY = 'marketrush.sound.v1';

  var Naira = String.fromCharCode(8358);
  var money = function (n) {
    return Naira + Math.round(n).toLocaleString('en-NG');
  };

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
      /* private mode or file:// restrictions — the game still plays */
    }
    return null;
  }

  function rand(n) { return Math.floor(Math.random() * n); }

  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = rand(i + 1);
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  /* ------------------------------------------------------------------ *
   * Item icons — flat vector shapes drawn straight onto the canvas
   * ------------------------------------------------------------------ */

  function drawIcon(ctx, id, cx, cy, s) {
    var c = ITEM_BY_ID[id].color;
    var x = cx - s / 2;
    var y = cy - s / 2;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.5, s * 0.055);
    ctx.strokeStyle = c;
    ctx.fillStyle = c;

    if (id === 'charger') {
      roundRect(ctx, x + s * 0.18, y + s * 0.24, s * 0.64, s * 0.42, s * 0.08);
      ctx.fill();
      ctx.strokeStyle = '#0b0d11';
      ctx.beginPath();
      ctx.moveTo(x + s * 0.5, y + s * 0.24);
      ctx.lineTo(x + s * 0.5, y + s * 0.12);
      ctx.stroke();
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.moveTo(x + s * 0.3, y + s * 0.1);
      ctx.lineTo(x + s * 0.3, y + s * 0.02);
      ctx.moveTo(x + s * 0.7, y + s * 0.1);
      ctx.lineTo(x + s * 0.7, y + s * 0.02);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + s * 0.5, y + s * 0.66);
      ctx.quadraticCurveTo(x + s * 0.5, y + s * 0.9, x + s * 0.72, y + s * 0.88);
      ctx.stroke();
      roundRect(ctx, x + s * 0.62, y + s * 0.8, s * 0.2, s * 0.14, s * 0.04);
      ctx.fill();
    } else if (id === 'shirt') {
      ctx.beginPath();
      ctx.moveTo(x + s * 0.18, y + s * 0.3);
      ctx.lineTo(x + s * 0.36, y + s * 0.16);
      ctx.lineTo(x + s * 0.44, y + s * 0.24);
      ctx.lineTo(x + s * 0.56, y + s * 0.24);
      ctx.lineTo(x + s * 0.64, y + s * 0.16);
      ctx.lineTo(x + s * 0.82, y + s * 0.3);
      ctx.lineTo(x + s * 0.71, y + s * 0.46);
      ctx.lineTo(x + s * 0.65, y + s * 0.42);
      ctx.lineTo(x + s * 0.65, y + s * 0.84);
      ctx.lineTo(x + s * 0.35, y + s * 0.84);
      ctx.lineTo(x + s * 0.35, y + s * 0.42);
      ctx.lineTo(x + s * 0.29, y + s * 0.46);
      ctx.closePath();
      ctx.fill();
    } else if (id === 'oil') {
      roundRect(ctx, x + s * 0.42, y + s * 0.08, s * 0.16, s * 0.12, s * 0.03);
      ctx.fill();
      roundRect(ctx, x + s * 0.38, y + s * 0.2, s * 0.24, s * 0.14, s * 0.03);
      ctx.fill();
      roundRect(ctx, x + s * 0.26, y + s * 0.34, s * 0.48, s * 0.54, s * 0.1);
      ctx.fill();
      ctx.fillStyle = '#0b0d11';
      ctx.globalAlpha = 0.45;
      roundRect(ctx, x + s * 0.32, y + s * 0.5, s * 0.36, s * 0.16, s * 0.03);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (id === 'case') {
      roundRect(ctx, x + s * 0.3, y + s * 0.12, s * 0.4, s * 0.76, s * 0.09);
      ctx.stroke();
      roundRect(ctx, x + s * 0.36, y + s * 0.2, s * 0.16, s * 0.16, s * 0.03);
      ctx.fill();
    } else if (id === 'sneakers') {
      ctx.beginPath();
      ctx.moveTo(x + s * 0.2, y + s * 0.7);
      ctx.quadraticCurveTo(x + s * 0.28, y + s * 0.42, x + s * 0.52, y + s * 0.44);
      ctx.quadraticCurveTo(x + s * 0.72, y + s * 0.46, x + s * 0.82, y + s * 0.66);
      ctx.lineTo(x + s * 0.82, y + s * 0.74);
      ctx.lineTo(x + s * 0.2, y + s * 0.74);
      ctx.closePath();
      ctx.fill();
      roundRect(ctx, x + s * 0.16, y + s * 0.74, s * 0.68, s * 0.14, s * 0.05);
      ctx.fill();
      ctx.strokeStyle = '#0b0d11';
      ctx.lineWidth = Math.max(1, s * 0.04);
      ctx.beginPath();
      ctx.moveTo(x + s * 0.38, y + s * 0.52);
      ctx.lineTo(x + s * 0.46, y + s * 0.58);
      ctx.moveTo(x + s * 0.48, y + s * 0.5);
      ctx.lineTo(x + s * 0.56, y + s * 0.56);
      ctx.stroke();
    } else if (id === 'cocoa') {
      ctx.beginPath();
      ctx.moveTo(x + s * 0.36, y + s * 0.24);
      ctx.quadraticCurveTo(x + s * 0.5, y + s * 0.32, x + s * 0.64, y + s * 0.24);
      ctx.lineTo(x + s * 0.72, y + s * 0.44);
      ctx.quadraticCurveTo(x + s * 0.8, y + s * 0.78, x + s * 0.5, y + s * 0.86);
      ctx.quadraticCurveTo(x + s * 0.2, y + s * 0.78, x + s * 0.28, y + s * 0.44);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0b0d11';
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.ellipse(x + s * 0.42, y + s * 0.6, s * 0.09, s * 0.06, -0.4, 0, Math.PI * 2);
      ctx.ellipse(x + s * 0.58, y + s * 0.64, s * 0.09, s * 0.06, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (id === 'bicycle') {
      ctx.strokeStyle = c;
      ctx.lineWidth = Math.max(1.5, s * 0.05);
      ctx.beginPath();
      ctx.arc(x + s * 0.24, y + s * 0.68, s * 0.18, 0, Math.PI * 2);
      ctx.arc(x + s * 0.76, y + s * 0.68, s * 0.18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + s * 0.24, y + s * 0.68);
      ctx.lineTo(x + s * 0.44, y + s * 0.68);
      ctx.lineTo(x + s * 0.6, y + s * 0.34);
      ctx.lineTo(x + s * 0.76, y + s * 0.68);
      ctx.moveTo(x + s * 0.44, y + s * 0.68);
      ctx.lineTo(x + s * 0.6, y + s * 0.34);
      ctx.moveTo(x + s * 0.6, y + s * 0.34);
      ctx.lineTo(x + s * 0.68, y + s * 0.2);
      ctx.stroke();
      ctx.fillStyle = c;
      roundRect(ctx, x + s * 0.5, y + s * 0.26, s * 0.18, s * 0.06, s * 0.03);
      ctx.fill();
    } else {
      /* blender */
      ctx.beginPath();
      ctx.moveTo(x + s * 0.3, y + s * 0.78);
      ctx.lineTo(x + s * 0.7, y + s * 0.78);
      ctx.lineTo(x + s * 0.76, y + s * 0.9);
      ctx.lineTo(x + s * 0.24, y + s * 0.9);
      ctx.closePath();
      ctx.fill();
      roundRect(ctx, x + s * 0.34, y + s * 0.2, s * 0.32, s * 0.58, s * 0.07);
      ctx.stroke();
      ctx.fillStyle = c;
      ctx.globalAlpha = 0.45;
      roundRect(ctx, x + s * 0.36, y + s * 0.46, s * 0.28, s * 0.3, s * 0.05);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = c;
      roundRect(ctx, x + s * 0.3, y + s * 0.12, s * 0.4, s * 0.08, s * 0.03);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ *
   * Sound — tiny Web Audio blips, no files, no network
   * ------------------------------------------------------------------ */

  var audioCtx = null;
  var soundOn = store(SOUND_KEY);
  if (soundOn === null) soundOn = true;

  function ac() {
    if (!soundOn) return null;
    try {
      if (!audioCtx) {
        var C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        audioCtx = new C();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (err) {
      return null;
    }
  }

  function tone(freq, dur, type, vol, delay) {
    var ctx = ac();
    if (!ctx) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol || 0.16, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function sfxCorrect(combo) {
    var step = Math.min(combo, 8);
    tone(620 + step * 32, 0.1, 'triangle', 0.16, 0);
    tone(880 + step * 40, 0.12, 'triangle', 0.13, 0.08);
  }
  function sfxWrong() {
    tone(190, 0.2, 'sawtooth', 0.13, 0);
    tone(120, 0.26, 'sawtooth', 0.11, 0.05);
  }
  function sfxCash() {
    tone(1180, 0.07, 'square', 0.07, 0);
    tone(1560, 0.09, 'square', 0.06, 0.05);
  }
  function sfxWave() {
    tone(440, 0.12, 'triangle', 0.13, 0);
    tone(660, 0.12, 'triangle', 0.13, 0.11);
    tone(880, 0.18, 'triangle', 0.14, 0.22);
  }
  function sfxOver() {
    tone(420, 0.18, 'triangle', 0.13, 0);
    tone(300, 0.2, 'triangle', 0.12, 0.16);
    tone(190, 0.34, 'triangle', 0.12, 0.34);
  }

  /* ------------------------------------------------------------------ *
   * DOM
   * ------------------------------------------------------------------ */

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var overlay = document.getElementById('overlay');
  var cardMenu = document.getElementById('card-menu');
  var cardPause = document.getElementById('card-pause');
  var cardResults = document.getElementById('card-results');
  var banner = document.getElementById('banner');
  var live = document.getElementById('live');
  var hudCash = document.getElementById('hud-cash');
  var hudCombo = document.getElementById('hud-combo');
  var hudWave = document.getElementById('hud-wave');
  var hudTime = document.getElementById('hud-time');
  var hudStrikes = document.getElementById('hud-strikes');
  var timeFill = document.getElementById('time-fill');
  var menuHigh = document.getElementById('menu-high');
  var resTitle = document.getElementById('res-title');
  var resKicker = document.getElementById('res-kicker');
  var resRecord = document.getElementById('res-record');
  var resServed = document.getElementById('res-served');
  var resCombo = document.getElementById('res-combo');
  var resBest = document.getElementById('res-best');
  var btnStart = document.getElementById('btn-start');
  var btnPause = document.getElementById('btn-pause');
  var btnRestart = document.getElementById('btn-restart');
  var btnBegin = document.getElementById('btn-begin');
  var btnResume = document.getElementById('btn-resume');
  var btnQuit = document.getElementById('btn-quit');
  var btnAgain = document.getElementById('btn-again');
  var btnHome = document.getElementById('btn-home');

  var strikeDots = hudStrikes.querySelectorAll('.dot');

  function say(text) { live.textContent = text; }

  /* ------------------------------------------------------------------ *
   * Game state
   * ------------------------------------------------------------------ */

  var G = {
    state: 'menu',
    cash: 0,
    combo: 0,
    bestCombo: 0,
    served: 0,
    strikes: 0,
    elapsed: 0,
    wave: 0,
    speed: 1,
    shelf: new Array(SLOT_COUNT),
    request: null,
    customer: null,
    spawnTimer: 0,
    shake: 0,
    flash: 0,
    floats: [],
    sparks: [],
    high: store(HIGH_KEY) || { cash: 0, combo: 0, served: 0 },
    startBest: 0,
    newRecord: false
  };

  var W = 800;
  var H = 500;
  var dpr = 1;
  var layout = null;

  function resize() {
    var rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    W = rect.width;
    H = rect.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    computeLayout();
  }

  function computeLayout() {
    var cols = (H / W) > 1.15 ? 2 : 3;
    var rows = Math.ceil(SLOT_COUNT / cols);
    var pad = Math.max(8, Math.min(20, W * 0.022));
    var gap = Math.max(6, Math.min(14, W * 0.016));
    var shelfTop = H * (rows === 3 ? 0.47 : 0.52);
    var regionW = W - pad * 2;
    var regionH = H - shelfTop - pad;
    var cellW = (regionW - gap * (cols - 1)) / cols;
    var cellH = (regionH - gap * (rows - 1)) / rows;
    var slots = [];
    for (var i = 0; i < SLOT_COUNT; i++) {
      var c = i % cols;
      var r = Math.floor(i / cols);
      slots.push({
        x: pad + c * (cellW + gap),
        y: shelfTop + r * (cellH + gap),
        w: cellW,
        h: cellH
      });
    }
    layout = { slots: slots, cols: cols, rows: rows, shelfTop: shelfTop };
  }

  /* ------------------------------------------------------------------ *
   * Shelf stocking and customers
   * ------------------------------------------------------------------ */

  function restock() {
    var wave = WAVES[G.wave];
    var pool = shuffle(ITEMS.map(function (i) { return i.id; })).slice(0, wave.slots);
    var positions = shuffle([0, 1, 2, 3, 4, 5]);
    G.shelf = new Array(SLOT_COUNT);
    for (var i = 0; i < SLOT_COUNT; i++) G.shelf[i] = null;
    for (var j = 0; j < pool.length; j++) {
      G.shelf[positions[j]] = pool[j];
    }
  }

  function stockedIds() {
    var out = [];
    for (var i = 0; i < SLOT_COUNT; i++) {
      if (G.shelf[i]) out.push(G.shelf[i]);
    }
    return out;
  }

  function spawnCustomer() {
    var stocked = stockedIds();
    if (!stocked.length) return;
    var id = stocked[rand(stocked.length)];
    var wave = WAVES[G.wave];
    var patienceMax = wave.patience * G.speed;
    G.request = id;
    G.customer = { item: id, patience: patienceMax, patienceMax: patienceMax, mood: 0 };
    var it = ITEM_BY_ID[id];
    say('Customer wants a ' + it.name + ', ' + money(it.price) + '.');
  }

  function multiplier(combo) {
    if (combo >= 9) return 4;
    if (combo >= 6) return 3;
    if (combo >= 3) return 2;
    return 1;
  }

  /* keep the stored best in step with the live score, so a refresh mid-round
     never loses the haul */
  function persistBest() {
    var best = G.high || { cash: 0, combo: 0, served: 0 };
    if (G.cash > (best.cash || 0) || G.bestCombo > (best.combo || 0)) {
      G.high = {
        cash: Math.max(G.cash, best.cash || 0),
        combo: Math.max(G.bestCombo, best.combo || 0),
        served: Math.max(G.served, best.served || 0)
      };
      store(HIGH_KEY, G.high);
      menuHigh.textContent = money(G.high.cash || 0);
    }
  }

  function addStrike() {
    G.strikes += 1;
    G.combo = 0;
    G.shake = reduceMotion ? 0 : 1;
    G.flash = reduceMotion ? 0 : 1;
    sfxWrong();
    say('Strike ' + G.strikes + ' of ' + MAX_STRIKES + '. Combo reset.');
    if (G.strikes >= MAX_STRIKES) endRound('Too many strikes');
  }

  function serve(slotIndex) {
    var id = G.shelf[slotIndex];
    if (!id) return;
    if (!G.customer) return;
    var it = ITEM_BY_ID[id];
    var rect = layout.slots[slotIndex];
    if (id === G.request) {
      G.combo += 1;
      if (G.combo > G.bestCombo) G.bestCombo = G.combo;
      var mult = multiplier(G.combo);
      var earned = it.price * mult;
      G.cash += earned;
      G.served += 1;
      G.speed = Math.max(0.55, G.speed * 0.97);
      sfxCorrect(G.combo);
      if (mult > 1) setTimeout(sfxCash, 120);
      G.floats.push({
        x: rect.x + rect.w / 2,
        y: rect.y + rect.h * 0.32,
        text: '+' + money(earned) + (mult > 1 ? ' x' + mult : ''),
        life: 1,
        color: mult > 1 ? '#ff5c35' : '#3ecf8e'
      });
      if (!reduceMotion) {
        for (var i = 0; i < 12; i++) {
          G.sparks.push({
            x: rect.x + rect.w / 2,
            y: rect.y + rect.h * 0.32,
            vx: (Math.random() - 0.5) * 5.2,
            vy: (Math.random() - 0.9) * 4.4,
            life: 1,
            color: mult > 1 ? '#ff5c35' : '#3ecf8e'
          });
        }
      }
      say('Served ' + it.name + ', ' + money(earned) + '. Combo ' + G.combo + '.');
      persistBest();
      G.customer = null;
      G.spawnTimer = WAVES[G.wave].spawn;
    } else {
      addStrike();
      if (G.state === 'playing') say('Wrong item — they wanted a ' + ITEM_BY_ID[G.request].name + '.');
    }
  }

  /* ------------------------------------------------------------------ *
   * Round control
   * ------------------------------------------------------------------ */

  function startRound() {
    G.state = 'playing';
    G.cash = 0;
    G.combo = 0;
    G.bestCombo = 0;
    G.served = 0;
    G.strikes = 0;
    G.elapsed = 0;
    G.wave = 0;
    G.speed = 1;
    G.customer = null;
    G.spawnTimer = 0.25;
    G.floats = [];
    G.sparks = [];
    G.shake = 0;
    G.flash = 0;
    G.newRecord = false;
    G.startBest = G.high.cash || 0;
    restock();
    setCards();
    showBanner(WAVES[0].note);
    say('Round started. 60 seconds on the clock.');
    updateHud();
  }

  function pauseGame() {
    if (G.state !== 'playing') return;
    G.state = 'paused';
    setCards();
    say('Paused.');
  }

  function resumeGame() {
    if (G.state !== 'paused') return;
    G.state = 'playing';
    setCards();
    say('Back in business.');
  }

  function endRound(reason) {
    if (G.state === 'over') return;
    G.state = 'over';
    G.customer = null;
    sfxOver();
    var best = G.high || { cash: 0, combo: 0, served: 0 };
    if (G.cash > (G.startBest || 0)) {
      G.newRecord = true;
    }
    best = {
      cash: Math.max(G.cash, best.cash || 0),
      combo: Math.max(G.bestCombo, best.combo || 0),
      served: Math.max(G.served, best.served || 0)
    };
    store(HIGH_KEY, best);
    G.high = best;
    resTitle.textContent = money(G.cash) + ' earned';
    resKicker.textContent = reason || 'Round over';
    resRecord.hidden = !G.newRecord;
    resServed.textContent = String(G.served);
    resCombo.textContent = 'x' + Math.max(1, multiplier(G.bestCombo));
    resBest.textContent = money(G.high.cash || 0);
    menuHigh.textContent = money(G.high.cash || 0);
    setCards();
    say('Round over. ' + money(G.cash) + ' earned, ' + G.served + ' customers served, best combo x' + Math.max(1, multiplier(G.bestCombo)) + '.');
    updateHud();
  }

  function goHome() {
    G.state = 'menu';
    G.customer = null;
    G.floats = [];
    G.sparks = [];
    menuHigh.textContent = money(G.high.cash || 0);
    setCards();
    say('Back at the stall. Press start when you are ready.');
    updateHud();
  }

  function setCards() {
    cardMenu.hidden = G.state !== 'menu';
    cardPause.hidden = G.state !== 'paused';
    cardResults.hidden = G.state !== 'over';
    overlay.hidden = G.state === 'playing';
    btnStart.disabled = G.state === 'playing' || G.state === 'paused';
    btnPause.disabled = G.state !== 'playing' && G.state !== 'paused';
    btnRestart.disabled = G.state === 'menu';
    btnPause.textContent = G.state === 'paused' ? 'Resume' : 'Pause';
  }

  var bannerTimer = null;
  function showBanner(text) {
    banner.textContent = text;
    banner.hidden = false;
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { banner.hidden = true; }, 1700);
  }

  function updateHud() {
    hudCash.textContent = money(G.cash);
    hudCombo.textContent = 'x' + multiplier(G.combo);
    hudWave.textContent = WAVES[G.wave].name;
    var left = Math.max(0, ROUND_SECONDS - G.elapsed);
    hudTime.textContent = Math.ceil(left) + 's';
    timeFill.style.transform = 'scaleX(' + (left / ROUND_SECONDS).toFixed(4) + ')';
    for (var i = 0; i < strikeDots.length; i++) {
      strikeDots[i].classList.toggle('on', i < G.strikes);
    }
  }

  /* ------------------------------------------------------------------ *
   * Input
   * ------------------------------------------------------------------ */

  function hitSlot(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    var x = clientX - rect.left;
    var y = clientY - rect.top;
    for (var i = 0; i < layout.slots.length; i++) {
      var s = layout.slots[i];
      if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return i;
    }
    return -1;
  }

  canvas.addEventListener('pointerdown', function (ev) {
    if (G.state !== 'playing') return;
    ev.preventDefault();
    var idx = hitSlot(ev.clientX, ev.clientY);
    if (idx >= 0) serve(idx);
  });

  document.addEventListener('keydown', function (ev) {
    var key = ev.key;
    if (key === ' ' || key === 'Enter') {
      if (G.state === 'menu' || G.state === 'over') {
        ev.preventDefault();
        startRound();
      }
      return;
    }
    if (key === 'p' || key === 'P' || key === 'Escape') {
      ev.preventDefault();
      if (G.state === 'playing') pauseGame();
      else if (G.state === 'paused') resumeGame();
      return;
    }
    if (key === 'r' || key === 'R') {
      if (G.state !== 'menu') {
        ev.preventDefault();
        startRound();
      }
      return;
    }
    if (key >= '1' && key <= '6') {
      if (G.state === 'playing') {
        ev.preventDefault();
        serve(parseInt(key, 10) - 1);
      }
    }
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) pauseGame();
  });
  window.addEventListener('blur', function () {
    pauseGame();
  });

  btnStart.addEventListener('click', function () { startRound(); });
  btnBegin.addEventListener('click', function () { startRound(); });
  btnAgain.addEventListener('click', function () { startRound(); });
  btnHome.addEventListener('click', function () { goHome(); });
  btnResume.addEventListener('click', function () { resumeGame(); });
  btnQuit.addEventListener('click', function () { endRound('Round ended'); });
  btnPause.addEventListener('click', function () {
    if (G.state === 'playing') pauseGame();
    else if (G.state === 'paused') resumeGame();
  });
  btnRestart.addEventListener('click', function () { startRound(); });

  /* ------------------------------------------------------------------ *
   * Rendering
   * ------------------------------------------------------------------ */

  function drawBackground() {
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#11151c');
    grad.addColorStop(1, '#0a0c10');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    /* awning stripe across the top */
    var aw = Math.max(26, H * 0.075);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, aw);
    ctx.clip();
    var band = aw * 0.55;
    for (var x = -aw; x < W + aw; x += band * 2) {
      ctx.fillStyle = '#ff5c35';
      ctx.fillRect(x, 0, band, aw);
      ctx.fillStyle = '#f2f5fa';
      ctx.fillRect(x + band, 0, band, aw);
    }
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, aw - 4, W, 4);
    ctx.restore();
    ctx.fillStyle = '#1b2029';
    ctx.fillRect(0, aw, W, 2);
  }

  function drawCustomer() {
    if (!G.customer) return;
    var area = layout.shelfTop;
    var cx = W / 2;
    var baseY = area - 18;
    var scale = clamp(area / 220, 0.7, 1.5);
    var bob = reduceMotion ? 0 : Math.sin(G.elapsed * 3.2) * 2.4;
    var ratio = G.customer.patience / G.customer.patienceMax;
    var mood = ratio > 0.55 ? 0 : (ratio > 0.25 ? 1 : 2);

    /* body */
    var bodyH = 74 * scale;
    var bodyW = 62 * scale;
    ctx.fillStyle = '#2a3140';
    roundRect(ctx, cx - bodyW / 2, baseY - bodyH + bob, bodyW, bodyH, 14 * scale);
    ctx.fill();

    /* head */
    var headR = 21 * scale;
    var headY = baseY - bodyH - headR * 0.75 + bob;
    ctx.fillStyle = '#e8b48c';
    ctx.beginPath();
    ctx.arc(cx, headY, headR, 0, Math.PI * 2);
    ctx.fill();

    /* hair */
    ctx.fillStyle = '#1b1d24';
    ctx.beginPath();
    ctx.arc(cx, headY - 2 * scale, headR * 0.98, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();

    /* eyes + mouth change with patience */
    ctx.fillStyle = '#1b1d24';
    var eyeY = headY + 1 * scale;
    if (mood === 2) {
      ctx.strokeStyle = '#1b1d24';
      ctx.lineWidth = Math.max(1.4, 2.1 * scale);
      ctx.beginPath();
      ctx.moveTo(cx - headR * 0.55, eyeY - 3 * scale);
      ctx.lineTo(cx - headR * 0.2, eyeY + 2 * scale);
      ctx.moveTo(cx - headR * 0.2, eyeY - 3 * scale);
      ctx.lineTo(cx - headR * 0.55, eyeY + 2 * scale);
      ctx.moveTo(cx + headR * 0.2, eyeY - 3 * scale);
      ctx.lineTo(cx + headR * 0.55, eyeY + 2 * scale);
      ctx.moveTo(cx + headR * 0.55, eyeY - 3 * scale);
      ctx.lineTo(cx + headR * 0.2, eyeY + 2 * scale);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx - headR * 0.38, eyeY, 2.4 * scale, 0, Math.PI * 2);
      ctx.arc(cx + headR * 0.38, eyeY, 2.4 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#8a4a3a';
    ctx.lineWidth = Math.max(1.4, 2 * scale);
    ctx.beginPath();
    if (mood === 2) {
      ctx.arc(cx, headY + headR * 0.5, headR * 0.3, Math.PI * 1.15, Math.PI * 1.85);
    } else {
      ctx.arc(cx, headY + headR * 0.24, headR * 0.3, Math.PI * 0.18, Math.PI * 0.82);
    }
    ctx.stroke();

    /* speech bubble with the requested item */
    var it = ITEM_BY_ID[G.customer.item];
    var label = it.name;
    ctx.font = '600 ' + Math.round(clamp(15 * scale, 12, 19)) + 'px system-ui, sans-serif';
    var textW = ctx.measureText(label).width;
    var bubW = textW + 84 * scale;
    var bubH = 52 * scale;
    var bubX = cx - bubW / 2;
    var bubY = Math.max(6, headY - headR - bubH - 14 * scale);

    ctx.fillStyle = '#f2f5fa';
    roundRect(ctx, bubX, bubY, bubW, bubH, 12 * scale);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 9 * scale, bubY + bubH - 1);
    ctx.lineTo(cx, bubY + bubH + 12 * scale);
    ctx.lineTo(cx + 9 * scale, bubY + bubH - 1);
    ctx.closePath();
    ctx.fill();

    drawIcon(ctx, it.id, bubX + 28 * scale, bubY + bubH / 2, 30 * scale);
    ctx.fillStyle = '#101319';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bubX + 52 * scale, bubY + bubH / 2 - 5 * scale);
    ctx.fillStyle = '#5b6472';
    ctx.font = '500 ' + Math.round(clamp(11 * scale, 9, 13)) + 'px ui-monospace, monospace';
    ctx.fillText(money(it.price), bubX + 52 * scale, bubY + bubH / 2 + 11 * scale);

    /* patience bar */
    var barW = Math.min(W * 0.62, 320);
    var barH = 12 * scale;
    var barX = cx - barW / 2;
    var barY = baseY + 14;
    ctx.fillStyle = 'rgba(255,255,255,.09)';
    roundRect(ctx, barX, barY, barW, barH, barH / 2);
    ctx.fill();
    var fill = clamp(ratio, 0, 1);
    var col = ratio > 0.55 ? '#3ecf8e' : (ratio > 0.25 ? '#f5b544' : '#ff6b6b');
    ctx.fillStyle = col;
    roundRect(ctx, barX, barY, Math.max(barH, barW * fill), barH, barH / 2);
    ctx.fill();
    ctx.fillStyle = '#98a2b3';
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PATIENCE', cx, barY + barH + 12);
    ctx.textAlign = 'left';
  }

  function drawShelf() {
    var start = layout.shelfTop;
    ctx.fillStyle = '#0d0f14';
    ctx.fillRect(0, start, W, H - start);
    ctx.fillStyle = 'rgba(255,255,255,.08)';
    ctx.fillRect(0, start, W, 2);

    ctx.fillStyle = '#98a2b3';
    ctx.font = '600 10px ui-monospace, monospace';
    ctx.fillText('YOUR SHELF', 10, start + 16);

    for (var i = 0; i < SLOT_COUNT; i++) {
      var s = layout.slots[i];
      var id = G.shelf[i];
      var isTarget = G.state === 'playing' && G.customer && id === G.request;
      var pad = Math.min(10, s.w * 0.06);
      var bx = s.x + pad;
      var by = s.y + pad;
      var bw = s.w - pad * 2;
      var bh = s.h - pad * 2;

      ctx.fillStyle = id ? '#151a23' : '#0f1218';
      roundRect(ctx, bx, by, bw, bh, 10);
      ctx.fill();
      ctx.strokeStyle = isTarget ? 'rgba(255,92,53,.5)' : 'rgba(255,255,255,.09)';
      ctx.lineWidth = 1;
      roundRect(ctx, bx, by, bw, bh, 10);
      ctx.stroke();

      if (!id) {
        ctx.fillStyle = '#39404d';
        ctx.font = '600 ' + Math.round(clamp(10, 9, 12)) + 'px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('SOLD OUT', bx + bw / 2, by + bh / 2);
        ctx.textAlign = 'left';
        continue;
      }

      var it = ITEM_BY_ID[id];
      var showPrice = bh >= 74;
      var iconS = clamp(Math.min(bw * 0.42, showPrice ? bh * 0.52 : bh * 0.66), 22, 60);
      drawIcon(ctx, id, bx + bw / 2, by + bh * (showPrice ? 0.4 : 0.44), iconS);

      ctx.fillStyle = '#f2f5fa';
      ctx.font = '600 ' + Math.round(clamp(12, 10, 15)) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      var label = it.name;
      var maxW = bw - 8;
      while (ctx.measureText(label).width > maxW && label.length > 4) {
        label = label.slice(0, -1);
      }
      if (label !== it.name) label = label.slice(0, -1) + '...';
      ctx.fillText(label, bx + bw / 2, by + bh - (showPrice ? 26 : 10));
      if (showPrice) {
        ctx.fillStyle = it.color;
        ctx.font = '600 ' + Math.round(clamp(11, 9, 13)) + 'px ui-monospace, monospace';
        ctx.fillText(money(it.price), bx + bw / 2, by + bh - 9);
      }
      ctx.textAlign = 'left';

      /* key hint */
      ctx.fillStyle = 'rgba(255,255,255,.22)';
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.fillText(String(i + 1), bx + 5, by + 13);
    }
  }

  function drawEffects() {
    for (var i = 0; i < G.floats.length; i++) {
      var f = G.floats[i];
      ctx.globalAlpha = clamp(f.life, 0, 1);
      ctx.fillStyle = f.color;
      ctx.font = '700 17px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x, f.y - (reduceMotion ? 0 : (1 - f.life) * 34));
      ctx.textAlign = 'left';
    }
    ctx.globalAlpha = 1;

    for (var j = 0; j < G.sparks.length; j++) {
      var p = G.sparks[j];
      ctx.globalAlpha = clamp(p.life, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    ctx.save();
    if (G.shake > 0) {
      var mag = 9 * G.shake;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }
    drawBackground();
    drawCustomer();
    drawShelf();
    drawEffects();
    ctx.restore();

    if (G.flash > 0) {
      ctx.fillStyle = 'rgba(255,80,80,' + (G.flash * 0.22).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  /* ------------------------------------------------------------------ *
   * Loop
   * ------------------------------------------------------------------ */

  var last = 0;

  function frame(ts) {
    var dt = last ? Math.min((ts - last) / 1000, 0.05) : 0;
    last = ts;

    if (G.state === 'playing') {
      G.elapsed += dt;
      var wave = Math.min(WAVES.length - 1, Math.floor(G.elapsed / WAVE_SECONDS));
      if (wave !== G.wave) {
        G.wave = wave;
        restock();
        G.customer = null;
        G.spawnTimer = WAVES[G.wave].spawn;
        showBanner(WAVES[G.wave].note);
        sfxWave();
        say(WAVES[G.wave].note + '. ' + WAVES[G.wave].slots + ' items on the shelf.');
      }

      if (G.customer) {
        G.customer.patience -= dt;
        if (G.customer.patience <= 0) {
          G.customer = null;
          G.spawnTimer = WAVES[G.wave].spawn;
          addStrike();
        }
      } else {
        G.spawnTimer -= dt;
        if (G.spawnTimer <= 0) spawnCustomer();
      }

      if (G.elapsed >= ROUND_SECONDS) {
        G.elapsed = ROUND_SECONDS;
        endRound('Time up');
      }
    }

    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 3.2);
    if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 2.6);

    for (var i = G.floats.length - 1; i >= 0; i--) {
      G.floats[i].life -= dt * 1.1;
      if (G.floats[i].life <= 0) G.floats.splice(i, 1);
    }
    for (var j = G.sparks.length - 1; j >= 0; j--) {
      var p = G.sparks[j];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.22;
      p.life -= dt * 1.6;
      if (p.life <= 0) G.sparks.splice(j, 1);
    }

    updateHud();
    render();
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------ *
   * Boot
   * ------------------------------------------------------------------ */

  window.addEventListener('resize', resize);
  if (window.ResizeObserver) {
    new ResizeObserver(resize).observe(document.getElementById('canvas-wrap'));
  }

  menuHigh.textContent = money(G.high.cash || 0);
  restock();
  resize();
  setCards();
  updateHud();
  say('Market Rush. Press start or hit space to open the stall.');
  requestAnimationFrame(frame);

  /* expose a tiny hook so automated checks can drive the game */
  window.marketRush = {
    state: function () { return G.state; },
    cash: function () { return G.cash; },
    combo: function () { return G.combo; },
    strikes: function () { return G.strikes; },
    request: function () { return G.customer ? G.request : null; },
    customer: function () { return G.customer ? G.customer.item : null; },
    shelf: function () { return G.shelf.slice(); },
    slotOf: function (id) {
      for (var i = 0; i < G.shelf.length; i++) if (G.shelf[i] === id) return i;
      return -1;
    },
    high: function () { return G.high.cash || 0; },
    start: startRound,
    pause: pauseGame,
    resume: resumeGame,
    tap: function (i) { serve(i); },
    setWave: function (w) {
      G.wave = clamp(w, 0, WAVES.length - 1);
      G.elapsed = G.wave * WAVE_SECONDS;
      restock();
    }
  };
})();
