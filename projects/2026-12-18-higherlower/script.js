/* =====================================================================
   higherlower — a card game that shows you the real odds.

   The deck is 52 real cards. Before every call the game counts the cards
   still in the shoe that are higher, lower or equal to the face-up card,
   and that is the probability it pays you on.
   ===================================================================== */
(function () {
  'use strict';

  var SUITS = ['\u2660', '\u2665', '\u2666', '\u2663'];
  var SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs'];
  var RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  var RED = [false, true, true, false];
  var STORE_KEY = 'higherlower.v1';
  var RESHUFFLE_AT = 13;

  var reduceMotion = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;

  /* ---------------- elements ---------------- */

  function el(id) { return document.getElementById(id); }

  var canvas = el('table');
  var ctx = canvas.getContext('2d');

  var els = {
    score: el('hudScore'),
    streak: el('hudStreak'),
    bestStreak: el('hudBestStreak'),
    rounds: el('hudRounds'),
    cards: el('hudCards'),
    ties: el('hudTies'),
    status: el('status'),
    summary: el('summary'),
    summaryLine: el('summaryLine'),
    summaryCompare: el('summaryCompare'),
    deckNote: el('deckNote'),
    oddsNote: el('oddsNote'),
    lastRound: el('lastRound'),
    bestScore: el('bestScore'),
    bestEver: el('bestEver'),
    seedInput: el('seedInput'),
    assistBox: el('assistBox'),
    soundBox: el('soundBox'),
    startBtn: el('startBtn'),
    againBtn: el('againBtn'),
    higherBtn: el('higherBtn'),
    lowerBtn: el('lowerBtn'),
    higherMini: el('higherMini'),
    lowerMini: el('lowerMini'),
    odHigherCount: el('odHigherCount'),
    odTieCount: el('odTieCount'),
    odLowerCount: el('odLowerCount'),
    odHigherPct: el('odHigherPct'),
    odTiePct: el('odTiePct'),
    odLowerPct: el('odLowerPct')
  };

  /* ---------------- state ---------------- */

  var state = {
    phase: 'idle',
    deck: [],
    rand: null,
    seed: '',
    current: null,
    next: null,
    score: 0,
    streak: 0,
    bestStreak: 0,
    rounds: 0,
    ties: 0,
    wins: 0,
    safeScore: 0,
    safeStreak: 0,
    lastRound: null,
    anim: null,
    assist: true,
    sound: true,
    bestScore: 0,
    bestEver: 0,
    reshuffled: false
  };

  /* ---------------- helpers ---------------- */

  function clamp(v, low, high) { return v < low ? low : v > high ? high : v; }

  function say(message, kind) {
    els.status.textContent = message || '';
    els.status.className = 'status' + (kind ? ' ' + kind : '');
  }

  function hashSeed(text) {
    var hash = 2166136261;
    var value = String(text || '');
    for (var i = 0; i < value.length; i += 1) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildDeck() {
    var deck = [];
    for (var suit = 0; suit < 4; suit += 1) {
      for (var rank = 1; rank <= 13; rank += 1) {
        deck.push({ rank: rank, suit: suit });
      }
    }
    return deck;
  }

  function shuffle(deck, rand) {
    for (var i = deck.length - 1; i > 0; i -= 1) {
      var j = Math.floor(rand() * (i + 1));
      var swap = deck[i];
      deck[i] = deck[j];
      deck[j] = swap;
    }
    return deck;
  }

  function cardName(card) {
    if (!card) return 'nothing';
    return RANKS[card.rank - 1] + ' of ' + SUIT_NAMES[card.suit];
  }

  function dailySeed() {
    var now = new Date();
    var month = String(now.getMonth() + 1);
    var day = String(now.getDate());
    if (month.length < 2) month = '0' + month;
    if (day.length < 2) day = '0' + day;
    return now.getFullYear() + '-' + month + '-' + day;
  }

  /* ---------------- probability ---------------- */

  function odds() {
    var total = state.deck.length;
    var result = { total: total, higher: 0, lower: 0, tie: 0, pHigher: 0, pLower: 0, pTie: 0 };
    if (!state.current || total === 0) return result;
    var rank = state.current.rank;
    state.deck.forEach(function (card) {
      if (card.rank > rank) result.higher += 1;
      else if (card.rank < rank) result.lower += 1;
      else result.tie += 1;
    });
    result.pHigher = result.higher / total;
    result.pLower = result.lower / total;
    result.pTie = result.tie / total;
    return result;
  }

  function pointsFor(probability, streak) {
    if (!probability || probability <= 0) return 0;
    var base = Math.round(10 / probability);
    if (!state.assist) base = Math.round(base / 2);
    return base + 2 * streak;
  }

  /* ---------------- game flow ---------------- */

  function loadSettings() {
    var saved = null;
    try { saved = JSON.parse(window.localStorage.getItem(STORE_KEY) || 'null'); } catch (err) { saved = null; }
    if (!saved || typeof saved !== 'object') return;
    if (typeof saved.assist === 'boolean') state.assist = saved.assist;
    if (typeof saved.sound === 'boolean') state.sound = saved.sound;
    if (typeof saved.bestScore === 'number') state.bestScore = saved.bestScore;
    if (typeof saved.bestEver === 'number') state.bestEver = saved.bestEver;
    if (typeof saved.seed === 'string' && saved.seed) state.seed = saved.seed;
  }

  function saveSettings() {
    var payload = {
      assist: state.assist,
      sound: state.sound,
      bestScore: state.bestScore,
      bestEver: state.bestEver,
      seed: state.seed
    };
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(payload)); } catch (err) { /* private mode */ }
  }

  function resetShoe(seed) {
    state.seed = String(seed || state.seed || dailySeed());
    state.rand = mulberry32(hashSeed(state.seed));
    state.deck = shuffle(buildDeck(), state.rand);
    state.reshuffled = false;
  }

  function newGame(seed) {
    resetShoe(seed || state.seed || dailySeed());
    state.phase = 'idle';
    state.current = null;
    state.next = null;
    state.score = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.rounds = 0;
    state.ties = 0;
    state.wins = 0;
    state.safeScore = 0;
    state.safeStreak = 0;
    state.lastRound = null;
    state.anim = null;
    els.summary.hidden = true;
    els.seedInput.value = state.seed;
    updateAll();
    say('Press Deal to turn over the first card.', '');
  }

  function deal() {
    if (state.phase === 'betting' || state.phase === 'revealing') return;
    if (state.phase === 'over') newGame(state.seed);
    if (state.deck.length < RESHUFFLE_AT) {
      resetShoe(state.seed);
      state.reshuffled = true;
    }
    state.current = state.deck.pop();
    state.phase = 'betting';
    updateAll();
    say('The ' + cardName(state.current) + ' is up. Call the next card.' +
      (state.reshuffled ? ' The shoe was short, so it was reshuffled.' : ''), '');
  }

  function placeBet(side) {
    if (state.phase !== 'betting') return;
    var table = odds();
    if (table.total === 0) { resetShoe(state.seed); table = odds(); }
    var probability = side === 'higher' ? table.pHigher : table.pLower;
    if (!probability) {
      say('There are no cards on that side — the deck was reshuffled. Call again.', 'warn');
      resetShoe(state.seed);
      updateAll();
      return;
    }
    var potential = pointsFor(probability, state.streak);
    /* the comparison line: a player who always calls the more likely side */
    var safeSide = table.pHigher >= table.pLower ? 'higher' : 'lower';
    var safeProb = table.pHigher >= table.pLower ? table.pHigher : table.pLower;
    var safePoints = pointsFor(safeProb, state.safeStreak);

    state.next = state.deck.pop();
    state.phase = 'revealing';
    state.pending = {
      side: side,
      potential: potential,
      probability: probability,
      safeSide: safeSide,
      safePoints: safePoints,
      higher: table.higher,
      lower: table.lower,
      tie: table.tie,
      pHigher: table.pHigher,
      pLower: table.pLower
    };
    updateAll();

    if (reduceMotion) {
      resolveRound();
      return;
    }
    state.anim = { t0: performance.now(), duration: 280 };
    requestAnimationFrame(loop);
  }

  function resolveRound() {
    var pending = state.pending;
    var next = state.next;
    var current = state.current;
    state.anim = null;
    state.rounds += 1;

    if (next.rank === current.rank) {
      state.ties += 1;
      state.lastRound = {
        side: pending.side,
        result: 'tie',
        text: 'Tie — the ' + cardName(next) + '. Push, the streak holds at ' + state.streak + '.',
        probability: pending.probability
      };
      state.current = next;
      state.next = null;
      state.phase = 'betting';
      updateAll();
      say(state.lastRound.text, 'warn');
      beep('tie');
      return;
    }

    var wasHigher = next.rank > current.rank;
    var correct = (pending.side === 'higher') === wasHigher;

    /* the safe line: always calling the more likely side */
    var safeCorrect = (pending.safeSide === 'higher') === wasHigher;
    if (safeCorrect) {
      state.safeScore += pending.safePoints;
      state.safeStreak += 1;
    } else {
      state.safeStreak = 0;
    }

    state.lastRound = {
      side: pending.side,
      result: correct ? 'win' : 'loss',
      text: correct
        ? 'You called ' + pending.side + ' — the ' + cardName(next) + ' was ' + (wasHigher ? 'higher' : 'lower') + '. +' + pending.potential + ' points.'
        : 'You called ' + pending.side + ' — the ' + cardName(next) + ' was ' + (wasHigher ? 'higher' : 'lower') + '. Wrong call.',
      probability: pending.probability
    };

    if (correct) {
      state.score += pending.potential;
      state.wins += 1;
      state.streak += 1;
      if (state.streak > state.bestStreak) state.bestStreak = state.streak;
      state.current = next;
      state.next = null;
      state.phase = 'betting';
      if (state.score > state.bestScore) state.bestScore = state.score;
      if (state.bestStreak > state.bestEver) state.bestEver = state.bestStreak;
      updateAll();
      say(state.lastRound.text, 'ok');
      beep('win');
      return;
    }

    state.current = next;
    state.next = null;
    state.phase = 'over';
    if (state.score > state.bestScore) state.bestScore = state.score;
    if (state.bestStreak > state.bestEver) state.bestEver = state.bestStreak;
    updateAll();
    say(state.lastRound.text, 'bad');
    beep('loss');
    showSummary();
  }

  function showSummary() {
    var gap = state.safeScore - state.score;
    els.summaryLine.textContent = 'You scored ' + state.score + ' points in ' + state.rounds +
      ' rounds — ' + state.wins + ' right, ' + state.ties + ' tie' + (state.ties === 1 ? '' : 's') +
      ', longest streak ' + state.bestStreak + '.';
    if (gap > 0) {
      els.summaryCompare.textContent = 'Always calling the more likely side would have scored ' +
        state.safeScore + '. You left ' + gap + ' points on the table.';
    } else {
      els.summaryCompare.textContent = 'You beat the safe line — ' + (-gap) + ' points better than always calling the more likely side.';
    }
    els.summary.hidden = false;
    saveSettings();
  }

  /* ---------------- sound ---------------- */

  var audio = null;

  function beep(kind) {
    if (!state.sound) return;
    try {
      if (!audio) {
        var Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        audio = new Ctor();
      }
      if (audio.state === 'suspended') audio.resume();
      var now = audio.currentTime;
      var oscillator = audio.createOscillator();
      var gain = audio.createGain();
      oscillator.type = 'triangle';
      var frequency = kind === 'win' ? 660 : kind === 'loss' ? 180 : kind === 'tie' ? 420 : 520;
      oscillator.frequency.setValueAtTime(frequency, now);
      if (kind === 'win') oscillator.frequency.linearRampToValueAtTime(frequency * 1.5, now + 0.12);
      if (kind === 'loss') oscillator.frequency.linearRampToValueAtTime(frequency * 0.6, now + 0.18);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.24);
    } catch (err) { /* no audio device */ }
  }

  /* ---------------- drawing ---------------- */

  function roundRect(context, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    context.beginPath();
    context.moveTo(x + radius, y);
    context.lineTo(x + w - radius, y);
    context.quadraticCurveTo(x + w, y, x + w, y + radius);
    context.lineTo(x + w, y + h - radius);
    context.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    context.lineTo(x + radius, y + h);
    context.quadraticCurveTo(x, y + h, x, y + h - radius);
    context.lineTo(x, y + radius);
    context.quadraticCurveTo(x, y, x + radius, y);
    context.closePath();
  }

  function layout() {
    var width = canvas.clientWidth;
    var height = canvas.clientHeight;
    var cardH = Math.min(height - 44, 232);
    var cardW = Math.round(cardH * 0.7);
    var gap = Math.max(14, Math.min(44, width * 0.05));
    var total = cardW * 2 + gap;
    var x0 = Math.round((width - total) / 2);
    var x1 = x0 + cardW + gap;
    var y = Math.round((height - cardH) / 2);
    return { width: width, height: height, cardW: cardW, cardH: cardH, gap: gap, x0: x0, x1: x1, y: y };
  }

  function drawFaceDown(x, y, w, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    roundRect(ctx, x + 3, y + 5, w, h, 12);
    ctx.fill();
    ctx.fillStyle = '#171b23';
    roundRect(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.save();
    roundRect(ctx, x, y, w, h, 12);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,92,53,.28)';
    ctx.lineWidth = 1;
    for (var i = -h; i < w + h; i += 12) {
      ctx.beginPath();
      ctx.moveTo(x + i, y);
      ctx.lineTo(x + i + h, y + h);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = '#ff5c35';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, w, h, 12);
    ctx.stroke();
    ctx.restore();
  }

  function drawFaceUp(x, y, w, h, card) {
    var colour = RED[card.suit] ? '#d92c3f' : '#141922';
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    roundRect(ctx, x + 3, y + 5, w, h, 12);
    ctx.fill();
    ctx.fillStyle = '#f5f7fb';
    roundRect(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.25)';
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, h, 12);
    ctx.stroke();

    ctx.fillStyle = colour;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold ' + Math.round(w * 0.19) + 'px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(RANKS[card.rank - 1], x + w * 0.09, y + h * 0.17);
    ctx.font = Math.round(w * 0.16) + 'px system-ui, sans-serif';
    ctx.fillText(SUITS[card.suit], x + w * 0.09, y + h * 0.31);

    ctx.textAlign = 'center';
    ctx.font = 'bold ' + Math.round(w * 0.36) + 'px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(RANKS[card.rank - 1], x + w / 2, y + h * 0.53);
    ctx.font = Math.round(w * 0.30) + 'px system-ui, sans-serif';
    ctx.fillText(SUITS[card.suit], x + w / 2, y + h * 0.79);

    ctx.save();
    ctx.translate(x + w * 0.91, y + h * 0.85);
    ctx.rotate(Math.PI);
    ctx.textAlign = 'left';
    ctx.font = 'bold ' + Math.round(w * 0.19) + 'px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(RANKS[card.rank - 1], 0, 0);
    ctx.restore();
    ctx.restore();
  }

  function drawArrow(x, y, colour) {
    ctx.save();
    ctx.strokeStyle = colour;
    ctx.fillStyle = colour;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 14, y - 8);
    ctx.lineTo(x + 8, y);
    ctx.lineTo(x - 14, y + 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 12, y);
    ctx.lineTo(x - 2, y - 8);
    ctx.lineTo(x - 2, y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function draw() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var width = Math.max(1, canvas.clientWidth);
    var height = Math.max(1, canvas.clientHeight);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    var place = layout();

    /* the shoe */
    var stackW = Math.round(place.cardW * 0.42);
    var stackH = Math.round(place.cardH * 0.58);
    for (var i = 2; i >= 0; i -= 1) {
      drawFaceDown(14 + i * 3, place.y + i * 3, stackW, stackH);
    }

    if (state.phase === 'idle' && !state.current) {
      ctx.save();
      ctx.fillStyle = '#6f7a8c';
      ctx.font = '13px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('The shoe is full. Deal a card to start.', place.width / 2, place.height - 18);
      ctx.restore();
      return;
    }

    var progress = 1;
    if (state.anim) {
      progress = clamp((performance.now() - state.anim.t0) / state.anim.duration, 0, 1);
      progress = 1 - Math.pow(1 - progress, 3);
    }

    if (state.phase === 'revealing' && state.current && state.next) {
      /* the old card slides out to the right, the new one slides in */
      var outX = place.x0 + (place.cardW + place.gap) * progress;
      var inX = place.x1 - (place.cardW + place.gap) * progress;
      drawFaceUp(outX, place.y, place.cardW, place.cardH, state.current);
      drawFaceUp(inX, place.y, place.cardW, place.cardH, state.next);
      drawArrow(place.x0 + place.cardW + place.gap / 2, place.y + place.cardH / 2, 'rgba(255,255,255,.3)');
      return;
    }

    if (state.current) {
      drawFaceUp(place.x0, place.y, place.cardW, place.cardH, state.current);
    }

    if (state.next) {
      drawFaceUp(place.x1, place.y, place.cardW, place.cardH, state.next);
    } else {
      drawFaceDown(place.x1, place.y, place.cardW, place.cardH);
      ctx.save();
      ctx.fillStyle = '#4d5766';
      ctx.font = '13px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('next card', place.x1 + place.cardW / 2, place.y + place.cardH + 18);
      ctx.restore();
    }

    drawArrow(place.x0 + place.cardW + place.gap / 2, place.y + place.cardH / 2,
      state.current ? 'rgba(255,255,255,.3)' : 'rgba(255,255,255,.12)');
  }

  function loop(now) {
    draw();
    if (state.anim) {
      if (now - state.anim.t0 >= state.anim.duration) {
        resolveRound();
      } else {
        requestAnimationFrame(loop);
      }
    }
  }

  /* ---------------- panels ---------------- */

  function updateHud() {
    els.score.textContent = String(state.score);
    els.streak.textContent = String(state.streak);
    els.bestStreak.textContent = String(state.bestStreak);
    els.rounds.textContent = String(state.rounds);
    els.cards.textContent = String(state.deck.length);
    els.ties.textContent = String(state.ties);
    els.bestScore.textContent = String(state.bestScore);
    els.bestEver.textContent = String(state.bestEver);
  }

  function updateOdds() {
    var table = odds();
    var show = state.assist && state.phase === 'betting' && !!state.current && table.total > 0;

    els.odHigherCount.textContent = show ? table.higher + ' cards' : '—';
    els.odTieCount.textContent = show ? table.tie + ' cards' : '—';
    els.odLowerCount.textContent = show ? table.lower + ' cards' : '—';
    els.odHigherPct.textContent = show ? Math.round(table.pHigher * 100) + '%' : '—';
    els.odTiePct.textContent = show ? Math.round(table.pTie * 100) + '%' : '—';
    els.odLowerPct.textContent = show ? Math.round(table.pLower * 100) + '%' : '—';

    el('barHigher').style.width = show ? (Math.round(table.pHigher * 100)) + '%' : '0';
    el('barTie').style.width = show ? (Math.round(table.pTie * 100)) + '%' : '0';
    el('barLower').style.width = show ? (Math.round(table.pLower * 100)) + '%' : '0';

    if (state.phase === 'betting' && state.current) {
      els.oddsNote.textContent = state.assist
        ? 'Counted from the ' + table.total + ' cards left in the shoe.'
        : 'Assist is off — the odds are hidden and the points are halved.';
    } else if (state.phase === 'revealing') {
      els.oddsNote.textContent = 'Turning the next card...';
    } else if (state.phase === 'over') {
      els.oddsNote.textContent = 'The run is over. Deal again to play the same deck.';
    } else {
      els.oddsNote.textContent = 'Deal a card to see the real probability of the next one.';
    }

    var canBet = state.phase === 'betting' && !!state.current && table.total > 0;
    els.higherBtn.disabled = !canBet || table.pHigher <= 0;
    els.lowerBtn.disabled = !canBet || table.pLower <= 0;

    if (canBet) {
      if (state.assist) {
        els.higherMini.textContent = Math.round(table.pHigher * 100) + '% · up to ' + pointsFor(table.pHigher, state.streak) + ' pts';
        els.lowerMini.textContent = Math.round(table.pLower * 100) + '% · up to ' + pointsFor(table.pLower, state.streak) + ' pts';
      } else {
        els.higherMini.textContent = 'blind';
        els.lowerMini.textContent = 'blind';
      }
    } else {
      els.higherMini.textContent = '—';
      els.lowerMini.textContent = '—';
    }
  }

  function updateLastRound() {
    if (!state.lastRound) {
      els.lastRound.textContent = 'No round played yet.';
      return;
    }
    var table = state.lastRound;
    var text;
    if (state.assist && table.probability) {
      text = 'You called ' + table.side + ' at ' + Math.round(table.probability * 100) + '% — ' +
        (table.result === 'win' ? 'right.' : table.result === 'tie' ? 'a tie.' : 'wrong.');
    } else {
      text = 'You called ' + table.side + ' — ' +
        (table.result === 'win' ? 'right.' : table.result === 'tie' ? 'a tie.' : 'wrong.');
    }
    els.lastRound.textContent = text;
  }

  function updateAll() {
    updateHud();
    updateOdds();
    updateLastRound();
    els.startBtn.textContent = state.phase === 'over' ? 'New game' : state.phase === 'idle' ? 'Deal a card' : 'Restart';
    els.startBtn.disabled = state.phase === 'betting' || state.phase === 'revealing';
    els.deckNote.textContent = state.deck.length + ' cards in the shoe · seed ' + state.seed;
    draw();
  }

  /* ---------------- wiring ---------------- */

  els.startBtn.addEventListener('click', function () {
    if (state.phase === 'over') newGame(state.seed);
    else deal();
  });
  els.againBtn.addEventListener('click', function () { newGame(state.seed); });
  els.higherBtn.addEventListener('click', function () { placeBet('higher'); });
  els.lowerBtn.addEventListener('click', function () { placeBet('lower'); });

  els.assistBox.addEventListener('change', function () {
    state.assist = els.assistBox.checked;
    saveSettings();
    updateAll();
  });
  els.soundBox.addEventListener('change', function () {
    state.sound = els.soundBox.checked;
    saveSettings();
    if (state.sound) beep('win');
  });

  el('dailyBtn').addEventListener('click', function () {
    newGame(dailySeed());
  });
  el('randomBtn').addEventListener('click', function () {
    newGame(String(Math.floor(Math.random() * 1000000)));
  });
  els.seedInput.addEventListener('change', function () {
    var value = els.seedInput.value.trim();
    if (!value) { els.seedInput.value = state.seed; return; }
    newGame(value);
  });

  window.addEventListener('keydown', function (event) {
    if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
    var key = event.key.toLowerCase();
    if (key === 'h' || event.key === 'ArrowUp' || event.key === 'ArrowRight') {
      event.preventDefault();
      if (state.phase === 'betting') placeBet('higher');
      else if (state.phase === 'idle') deal();
      return;
    }
    if (key === 'l' || event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
      event.preventDefault();
      if (state.phase === 'betting') placeBet('lower');
      return;
    }
    if (event.key === ' ') {
      event.preventDefault();
      if (state.phase === 'idle') deal();
      else if (state.phase === 'over') newGame(state.seed);
      return;
    }
    if (key === 'r') {
      event.preventDefault();
      newGame(state.seed);
      return;
    }
    if (key === 'a') {
      event.preventDefault();
      els.assistBox.checked = !els.assistBox.checked;
      els.assistBox.dispatchEvent(new Event('change'));
    }
  });

  if (window.ResizeObserver) {
    var observer = new ResizeObserver(function () { draw(); });
    observer.observe(canvas.parentNode);
  } else {
    window.addEventListener('resize', draw);
  }

  /* ---------------- start ---------------- */

  loadSettings();
  els.assistBox.checked = state.assist;
  els.soundBox.checked = state.sound;
  els.seedInput.value = state.seed || dailySeed();
  newGame(state.seed || dailySeed());
  requestAnimationFrame(loop);

  /* a read-only hook so a test runner can inspect the game */
  window.__hl = {
    state: function () {
      return {
        phase: state.phase,
        score: state.score,
        streak: state.streak,
        bestStreak: state.bestStreak,
        rounds: state.rounds,
        ties: state.ties,
        wins: state.wins,
        safeScore: state.safeScore,
        cardsLeft: state.deck.length,
        seed: state.seed,
        assist: state.assist,
        current: state.current ? cardName(state.current) : null
      };
    },
    odds: function () {
      var table = odds();
      return {
        higher: table.higher,
        lower: table.lower,
        tie: table.tie,
        total: table.total,
        pHigher: table.pHigher,
        pLower: table.pLower,
        pTie: table.pTie
      };
    },
    call: function (side) { placeBet(side); },
    points: function (probability, streak) { return pointsFor(probability, streak); },
    deal: function () { deal(); }
  };
})();
