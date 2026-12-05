/* ===================================================================
   Revision Sprint — study timer and spaced-repetition cards
   Daily build: 2026-12-05 · Adeyanju Adeola
   Offline-first: everything lives in localStorage.
   =================================================================== */
(() => {
'use strict';

const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

const KEY = 'revision-sprint.v1';
const DAY = 86400000;
const MINUTE = 60000;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* ───────────── state ───────────── */
const STARTER = [
  { front: 'What does HTTP 422 mean?', back: 'Unprocessable Content — the syntax was valid but the values failed validation.', subject: 'APIs' },
  { front: 'Difference between PUT and PATCH?', back: 'PUT replaces the whole resource. PATCH applies a partial update to the fields you send.', subject: 'APIs' },
  { front: 'What does idempotent mean?', back: 'Repeating the same request has the same effect as doing it once. GET, PUT and DELETE should be idempotent.', subject: 'APIs' },
  { front: 'What is a race condition?', back: 'Two operations depend on shared state, so the outcome depends on which one runs first.', subject: 'Systems' },
  { front: 'What is a foreign key?', back: 'A column that points at the primary key of another table, which enforces the relationship.', subject: 'Databases' },
  { front: 'What does CORS control?', back: 'Cross-Origin Resource Sharing — it tells a browser whether a page on one origin may call an API on another.', subject: 'Web Basics' }
];

function freshState() {
  const now = Date.now();
  return {
    version: 1,
    cards: STARTER.map((c, i) => ({
      id: 'c' + now + '-' + i,
      front: c.front,
      back: c.back,
      subject: c.subject,
      ease: 2.5,
      interval: 0,
      reps: 0,
      lapses: 0,
      due: now - MINUTE,
      created: now,
      lastReviewed: null
    })),
    sessions: [],
    reviews: [],
    settings: { focus: 25, subject: 'General' }
  };
}

let state;
try {
  const raw = localStorage.getItem(KEY);
  state = raw ? JSON.parse(raw) : freshState();
  if (!state || !Array.isArray(state.cards)) state = freshState();
} catch (e) {
  state = freshState();
}
if (!Array.isArray(state.sessions)) state.sessions = [];
if (!Array.isArray(state.reviews)) state.reviews = [];
if (!state.settings) state.settings = { focus: 25, subject: 'General' };

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
}

/* ───────────── helpers ───────────── */
function dayKey(ts) {
  const d = new Date(ts);
  return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
}
function startOfDay(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function fmtDate(ts) {
  if (!ts) return 'never';
  const d = new Date(ts);
  const today = startOfDay(Date.now());
  const diff = Math.round((startOfDay(ts) - today) / DAY);
  if (diff === 0) return 'due today';
  if (diff === 1) return 'due tomorrow';
  if (diff === -1) return 'due yesterday';
  if (diff < 0) return 'overdue';
  return 'due in ' + diff + ' days';
}
function fmtShort(ts) {
  return new Date(ts).toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
}
function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 2400);
}
function allSubjects() {
  const set = new Set(['General']);
  state.cards.forEach(c => { if (c.subject) set.add(c.subject); });
  state.sessions.forEach(s => { if (s.subject) set.add(s.subject); });
  return [...set].sort();
}
function isDue(card) {
  return card.due <= Date.now();
}
function mastered(card) {
  return card.interval >= 21;
}

/* ───────────── chime (no audio files) ───────────── */
function chime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now + i * 0.16);
      gain.gain.linearRampToValueAtTime(0.16, now + i * 0.16 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 0.32);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.34);
    });
    setTimeout(() => { try { ctx.close(); } catch (e) { /* ignore */ } }, 1200);
  } catch (e) { /* audio blocked */ }
}

/* ───────────── timer ───────────── */
const timer = {
  phase: 'focus',
  total: 25 * 60,
  left: 25 * 60,
  running: false,
  endsAt: 0,
  focusDone: 0
};

function phaseDuration(phase) {
  if (phase === 'focus') return Number(state.settings.focus || 25) * 60;
  if (phase === 'long') return 15 * 60;
  return 5 * 60;
}

function setPhase(phase, keepRunning) {
  timer.phase = phase;
  timer.total = phaseDuration(phase);
  timer.left = timer.total;
  if (!keepRunning) timer.running = false;
  renderTimer();
}

function toggleTimer() {
  if (timer.running) {
    timer.left = Math.max(0, Math.round((timer.endsAt - Date.now()) / 1000));
    timer.running = false;
  } else {
    if (timer.left <= 0) timer.left = timer.total;
    timer.endsAt = Date.now() + timer.left * 1000;
    timer.running = true;
  }
  renderTimer();
}

function resetTimer() {
  timer.running = false;
  timer.total = phaseDuration(timer.phase);
  timer.left = timer.total;
  renderTimer();
}

function completePhase() {
  const finished = timer.phase;
  if (finished === 'focus') {
    state.sessions.push({
      ts: Date.now(),
      minutes: Math.round(timer.total / 60),
      subject: state.settings.subject || 'General'
    });
    timer.focusDone += 1;
    chime();
    const next = timer.focusDone % 4 === 0 ? 'long' : 'break';
    setPhase(next, false);
    toast('Focus session done. ' + (next === 'long' ? 'Long break — 15 minutes.' : 'Break — 5 minutes.'));
  } else {
    setPhase('focus', false);
    toast('Break over. Back to it.');
  }
  save();
  renderAll();
}

function tick() {
  if (timer.running) {
    timer.left = Math.max(0, Math.round((timer.endsAt - Date.now()) / 1000));
    if (timer.left <= 0) completePhase();
  }
  renderTimer();
}

function renderTimer() {
  const mins = Math.floor(timer.left / 60);
  const secs = timer.left % 60;
  $('#timerTime').textContent = String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  $('#timerPhase').textContent = timer.phase === 'focus' ? 'Focus' : timer.phase === 'long' ? 'Long break' : 'Break';
  $('#timerSub').textContent = timer.phase === 'focus'
    ? 'Session ' + (timer.focusDone + 1)
    : (timer.phase === 'long' ? 'Step away for 15' : 'Step away for 5');

  const btn = $('#timerToggle');
  btn.textContent = timer.running ? 'Pause' : (timer.left < timer.total ? 'Resume' : 'Start');

  const ring = $('#ringFill');
  const circumference = 553;
  const done = timer.total ? (timer.total - timer.left) / timer.total : 0;
  ring.style.strokeDashoffset = String(circumference * clamp(done, 0, 1));
  ring.classList.toggle('break', timer.phase !== 'focus');
}

/* ───────────── spaced repetition ───────────── */
function schedule(card, rating) {
  const now = Date.now();
  let ease = card.ease || 2.5;
  let reps = card.reps || 0;
  let interval = card.interval || 0;

  if (rating === 0) {
    reps = 0;
    interval = 0;
    ease = clamp(ease - 0.2, 1.3, 3);
    card.lapses = (card.lapses || 0) + 1;
    card.due = now + 10 * MINUTE;
  } else if (rating === 1) {
    reps += 1;
    ease = clamp(ease - 0.15, 1.3, 3);
    interval = Math.max(1, Math.round(Math.max(1, interval) * 1.2));
    card.due = now + interval * DAY;
  } else if (rating === 2) {
    reps += 1;
    if (reps === 1) interval = 1;
    else if (reps === 2) interval = 3;
    else interval = Math.max(1, Math.round(Math.max(1, interval) * ease));
    card.due = now + interval * DAY;
  } else {
    reps += 1;
    ease = clamp(ease + 0.15, 1.3, 3);
    interval = Math.max(4, Math.round(Math.max(1, interval) * ease * 1.3));
    card.due = now + interval * DAY;
  }

  card.ease = ease;
  card.reps = reps;
  card.interval = interval;
  card.lastReviewed = now;
}

/* ───────────── review flow ───────────── */
const review = {
  queue: [],
  index: 0,
  revealed: false,
  ahead: false
};

function startReview(ahead) {
  const due = state.cards.filter(isDue);
  let pool = ahead ? state.cards.slice() : due;
  pool = pool.sort((a, b) => (a.due - b.due));
  if (!pool.length) {
    toast('Nothing to review. Add a card first.');
    return;
  }
  review.queue = pool.map(c => c.id);
  review.index = 0;
  review.revealed = false;
  review.ahead = !!ahead;
  showCard();
}

function currentCard() {
  const id = review.queue[review.index];
  return state.cards.find(c => c.id === id) || null;
}

function showCard() {
  const card = currentCard();
  const stage = $('#reviewStage');
  const cardEl = $('#flashcard');

  if (!card) {
    cardEl.hidden = true;
    $('#rateRow').hidden = true;
    stage.querySelector('#reviewEmpty').hidden = false;
    $('#reviewEmpty .empty-title').textContent = 'Queue clear';
    $('#reviewEmpty .empty-copy').textContent = 'You reviewed ' + review.queue.length + ' card' + (review.queue.length === 1 ? '' : 's') + '. Come back when the next ones are due.';
    $('#reviewEmpty #reviewAllBtn').textContent = 'Review ahead';
    $('#reviewCount').textContent = 'done';
    renderAll();
    return;
  }

  stage.querySelector('#reviewEmpty').hidden = true;
  cardEl.hidden = false;
  $('#cardSubject').textContent = card.subject || 'General';
  $('#cardFront').textContent = card.front;
  $('#cardBackText').textContent = card.back;
  $('#cardBack').hidden = true;
  $('#flipBtn').hidden = false;
  $('#rateRow').hidden = true;
  review.revealed = false;
  $('#reviewCount').textContent = (review.index + 1) + ' of ' + review.queue.length;
  renderAll();
}

function flipCard() {
  const card = currentCard();
  if (!card || review.revealed) return;
  review.revealed = true;
  $('#cardBack').hidden = false;
  $('#flipBtn').hidden = true;
  $('#rateRow').hidden = false;
}

function rateCard(rating) {
  const card = currentCard();
  if (!card || !review.revealed) return;
  schedule(card, rating);
  state.reviews.push({ ts: Date.now(), rating: rating, subject: card.subject || 'General' });
  save();
  review.index += 1;
  showCard();
}

/* ───────────── deck ───────────── */
function addCard(front, back, subject) {
  const cleanFront = String(front || '').trim();
  const cleanBack = String(back || '').trim();
  if (!cleanFront || !cleanBack) return false;
  const now = Date.now();
  state.cards.push({
    id: 'c' + now + '-' + Math.random().toString(36).slice(2, 7),
    front: cleanFront,
    back: cleanBack,
    subject: String(subject || 'General').trim() || 'General',
    ease: 2.5,
    interval: 0,
    reps: 0,
    lapses: 0,
    due: now,
    created: now,
    lastReviewed: null
  });
  save();
  renderAll();
  return true;
}

function removeCard(id) {
  state.cards = state.cards.filter(c => c.id !== id);
  review.queue = review.queue.filter(q => q !== id);
  save();
  renderAll();
}

function renderDeck() {
  const search = ($('#deckSearch').value || '').trim().toLowerCase();
  const filter = $('#deckFilter').value || '';
  const list = $('#deckList');

  const items = state.cards.filter(c => {
    const okSearch = !search || c.front.toLowerCase().includes(search) || c.back.toLowerCase().includes(search);
    const okFilter = !filter || c.subject === filter;
    return okSearch && okFilter;
  });

  $('#deckCount').textContent = state.cards.length + ' total';
  list.innerHTML = '';

  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'empty-mini';
    li.textContent = state.cards.length ? 'No cards match that search.' : 'No cards yet. Add one above.';
    list.appendChild(li);
    return;
  }

  items.forEach(card => {
    const li = document.createElement('li');
    li.className = 'deck-item';

    const info = document.createElement('div');
    const q = document.createElement('div');
    q.className = 'q';
    q.textContent = card.front;
    const meta = document.createElement('div');
    meta.className = 'meta' + (mastered(card) ? ' known' : isDue(card) ? ' due' : '');
    const stateText = mastered(card) ? 'mastered' : isDue(card) ? 'due now' : fmtDate(card.due);
    meta.textContent = (card.subject || 'General') + ' · ' + stateText + ' · ' + (card.interval || 0) + 'd';
    info.appendChild(q);
    info.appendChild(meta);

    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = 'Delete';
    del.setAttribute('aria-label', 'Delete card: ' + card.front);
    del.addEventListener('click', () => removeCard(card.id));

    li.appendChild(info);
    li.appendChild(del);
    list.appendChild(li);
  });
}

/* ───────────── stats ───────────── */
function todayStats() {
  const today = startOfDay(Date.now());
  const minutes = state.sessions
    .filter(s => s.ts >= today)
    .reduce((sum, s) => sum + (s.minutes || 0), 0);
  const reviews = state.reviews.filter(r => r.ts >= today).length;
  return { minutes: minutes, reviews: reviews };
}

function streakDays() {
  const days = new Set();
  state.sessions.forEach(s => days.add(dayKey(s.ts)));
  state.reviews.forEach(r => days.add(dayKey(r.ts)));
  let streak = 0;
  const cursor = startOfDay(Date.now());
  if (!days.has(dayKey(cursor))) {
    return 0;
  }
  for (let i = 0; i < 365; i++) {
    if (days.has(dayKey(cursor - i * DAY))) streak += 1;
    else break;
  }
  return streak;
}

function renderStats() {
  const total = state.cards.length;
  const done = state.cards.filter(mastered).length;
  const reviews = state.reviews.length;
  const good = state.reviews.filter(r => r.rating >= 2).length;
  const accuracy = reviews ? Math.round((good / reviews) * 100) : 0;
  const minutes = state.sessions.reduce((sum, s) => sum + (s.minutes || 0), 0);

  $('#statCards').textContent = total;
  $('#statMastered').textContent = done;
  $('#statReviews').textContent = reviews;
  $('#statAccuracy').textContent = accuracy + '%';
  $('#statMinutes').textContent = minutes;
  $('#statStreak').textContent = streakDays();

  const bars = $('#weekBars');
  bars.innerHTML = '';
  const today = startOfDay(Date.now());
  const counts = [];
  for (let i = 6; i >= 0; i--) {
    const ts = today - i * DAY;
    const n = state.reviews.filter(r => startOfDay(r.ts) === ts).length;
    counts.push({ ts: ts, n: n });
  }
  const max = Math.max(1, ...counts.map(c => c.n));
  counts.forEach(c => {
    const col = document.createElement('div');
    col.className = 'bar-col';
    const bar = document.createElement('div');
    bar.className = 'bar' + (c.n === 0 ? ' zero' : '');
    bar.style.height = Math.round((c.n / max) * 100) + '%';
    const b = document.createElement('b');
    b.textContent = String(c.n);
    const s = document.createElement('span');
    s.textContent = fmtShort(c.ts);
    col.appendChild(bar);
    col.appendChild(b);
    col.appendChild(s);
    bars.appendChild(col);
  });

  const list = $('#subjectList');
  list.innerHTML = '';
  const bySubject = new Map();
  state.cards.forEach(c => {
    const key = c.subject || 'General';
    if (!bySubject.has(key)) bySubject.set(key, { total: 0, mastered: 0 });
    const entry = bySubject.get(key);
    entry.total += 1;
    if (mastered(c)) entry.mastered += 1;
  });
  if (!bySubject.size) {
    const li = document.createElement('li');
    li.className = 'empty-mini';
    li.textContent = 'Add a few cards to see progress by subject.';
    list.appendChild(li);
    return;
  }
  [...bySubject.entries()].sort((a, b) => b[1].total - a[1].total).forEach(([subject, data]) => {
    const li = document.createElement('li');
    li.className = 'subject-row';
    const line = document.createElement('div');
    line.className = 'top-line';
    const name = document.createElement('b');
    name.textContent = subject;
    const val = document.createElement('span');
    val.textContent = data.mastered + ' / ' + data.total + ' mastered';
    line.appendChild(name);
    line.appendChild(val);
    const track = document.createElement('div');
    track.className = 'bar-track';
    const fill = document.createElement('div');
    fill.className = 'bar-fill';
    fill.style.width = Math.round((data.mastered / data.total) * 100) + '%';
    track.appendChild(fill);
    li.appendChild(line);
    li.appendChild(track);
    list.appendChild(li);
  });
}

function renderSessions() {
  const list = $('#sessionList');
  list.innerHTML = '';
  const recent = state.sessions.slice(-6).reverse();
  if (!recent.length) {
    const li = document.createElement('li');
    li.className = 'empty-mini';
    li.textContent = 'No sessions yet. Press Start.';
    list.appendChild(li);
    return;
  }
  recent.forEach(s => {
    const li = document.createElement('li');
    const left = document.createElement('span');
    left.textContent = s.subject || 'General';
    const right = document.createElement('b');
    right.textContent = s.minutes + ' min · ' + fmtTime(s.ts);
    li.appendChild(left);
    li.appendChild(right);
    list.appendChild(li);
  });
}

function renderSubjects() {
  const subjects = allSubjects();
  const timerSelect = $('#timerSubject');
  const current = state.settings.subject || 'General';
  timerSelect.innerHTML = '';
  subjects.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s;
    opt.textContent = s;
    timerSelect.appendChild(opt);
  });
  timerSelect.value = subjects.includes(current) ? current : 'General';
  state.settings.subject = timerSelect.value;

  const filter = $('#deckFilter');
  const previous = filter.value;
  filter.innerHTML = '';
  const all = document.createElement('option');
  all.value = '';
  all.textContent = 'All subjects';
  filter.appendChild(all);
  subjects.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s;
    opt.textContent = s;
    filter.appendChild(opt);
  });
  if (previous) filter.value = previous;

  const datalist = $('#subjectList');
  datalist.innerHTML = '';
  subjects.forEach(s => {
    const opt = document.createElement('option');
    opt.value = s;
    datalist.appendChild(opt);
  });
}

function renderDue() {
  const due = state.cards.filter(isDue).length;
  const pill = $('#duePill');
  pill.textContent = due + ' due';
  pill.classList.toggle('hot', due > 0);
}

function renderAll() {
  const today = todayStats();
  $('#todayMinutes').textContent = today.minutes;
  $('#todayReviews').textContent = today.reviews;
  $('#streakDays').textContent = streakDays();
  renderSubjects();
  renderDeck();
  renderStats();
  renderSessions();
  renderDue();
}

/* ───────────── views ───────────── */
function showView(name) {
  ['timer', 'cards', 'stats'].forEach(v => {
    $('#view-' + v).classList.toggle('is-hidden', v !== name);
  });
  $$('.tab').forEach(t => {
    const on = t.dataset.view === name;
    t.classList.toggle('is-on', on);
    t.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}

/* ───────────── import / export ───────────── */
function exportDeck() {
  const payload = {
    app: 'revision-sprint',
    version: 1,
    exported: new Date().toISOString(),
    cards: state.cards.map(c => ({
      front: c.front,
      back: c.back,
      subject: c.subject,
      ease: c.ease,
      interval: c.interval,
      reps: c.reps,
      lapses: c.lapses,
      due: c.due
    }))
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'revision-sprint-deck-' + dayKey(Date.now()) + '.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast('Deck exported');
}

function importDeck(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      const incoming = Array.isArray(data) ? data : data.cards;
      if (!Array.isArray(incoming)) throw new Error('bad file');
      let added = 0;
      const now = Date.now();
      incoming.forEach((c, i) => {
        if (!c || !c.front || !c.back) return;
        const exists = state.cards.some(x => x.front === c.front && x.subject === (c.subject || 'General'));
        if (exists) return;
        state.cards.push({
          id: 'c' + now + '-i' + i + '-' + Math.random().toString(36).slice(2, 6),
          front: String(c.front),
          back: String(c.back),
          subject: String(c.subject || 'General'),
          ease: typeof c.ease === 'number' ? c.ease : 2.5,
          interval: typeof c.interval === 'number' ? c.interval : 0,
          reps: typeof c.reps === 'number' ? c.reps : 0,
          lapses: typeof c.lapses === 'number' ? c.lapses : 0,
          due: typeof c.due === 'number' ? c.due : now,
          created: now,
          lastReviewed: null
        });
        added += 1;
      });
      save();
      renderAll();
      toast(added ? 'Imported ' + added + ' card' + (added === 1 ? '' : 's') : 'Nothing new to import');
    } catch (e) {
      toast('That file is not a valid deck');
    }
  };
  reader.readAsText(file);
}

/* ───────────── events ───────────── */
$('#tabs').addEventListener('click', e => {
  const tab = e.target.closest('.tab');
  if (tab) showView(tab.dataset.view);
});

$('#timerToggle').addEventListener('click', toggleTimer);
$('#timerReset').addEventListener('click', resetTimer);

$$('.seg-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('.seg-btn').forEach(b => b.classList.remove('is-on'));
    btn.classList.add('is-on');
    state.settings.focus = Number(btn.dataset.min) || 25;
    if (timer.phase === 'focus') {
      timer.total = phaseDuration('focus');
      timer.left = timer.total;
    }
    save();
    renderTimer();
  });
});

$('#timerSubject').addEventListener('change', e => {
  state.settings.subject = e.target.value;
  save();
});

$('#addForm').addEventListener('submit', e => {
  e.preventDefault();
  const front = $('#newFront').value;
  const back = $('#newBack').value;
  const subject = $('#newSubject').value || 'General';
  if (addCard(front, back, subject)) {
    $('#newFront').value = '';
    $('#newBack').value = '';
    $('#newSubject').value = '';
    toast('Card added');
  }
});

$('#flipBtn').addEventListener('click', flipCard);
$('#flashcard').addEventListener('click', e => {
  if (e.target.closest('#flipBtn')) return;
  if (!review.revealed) flipCard();
});
$('#rateRow').addEventListener('click', e => {
  const btn = e.target.closest('.rate');
  if (btn) rateCard(Number(btn.dataset.rate));
});
$('#reviewAllBtn').addEventListener('click', () => {
  if (review.queue.length && $('#reviewEmpty .empty-title').textContent === 'Queue clear') {
    startReview(true);
  } else {
    startReview(true);
  }
});
$('#deckSearch').addEventListener('input', renderDeck);
$('#deckFilter').addEventListener('change', renderDeck);
$('#exportBtn').addEventListener('click', exportDeck);
$('#importBtn').addEventListener('click', () => $('#importInput').click());
$('#importInput').addEventListener('change', e => {
  const file = e.target.files && e.target.files[0];
  if (file) importDeck(file);
  e.target.value = '';
});

document.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

  if (e.code === 'Space' || e.key === ' ') {
    e.preventDefault();
    if (!$('#view-cards').classList.contains('is-hidden') && currentCard()) {
      if (!review.revealed) flipCard();
    } else {
      toggleTimer();
    }
    return;
  }
  const key = e.key.toLowerCase();
  if (key === 't') { showView('timer'); return; }
  if (key === 'c') { showView('cards'); return; }
  if (['1', '2', '3', '4'].includes(key)) {
    if (!$('#view-cards').classList.contains('is-hidden') && review.revealed) {
      e.preventDefault();
      rateCard(Number(key) - 1);
    }
  }
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) tick();
});

/* ───────────── boot ───────────── */
timer.total = phaseDuration('focus');
timer.left = timer.total;
$$('.seg-btn').forEach(b => {
  b.classList.toggle('is-on', Number(b.dataset.min) === Number(state.settings.focus || 25));
});
renderAll();
renderTimer();
setInterval(tick, 250);

})();
