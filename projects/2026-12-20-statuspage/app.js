/* =====================================================================
   app.js — Status dashboard logic.
   Zero dependencies. Works from file://. Caches results in localStorage.
   ===================================================================== */

const CONFIG_URL = 'config/targets.json';
const STORAGE_KEY = 'statuspage-results-v1';
const WINDOW_HOURS = 24;
const POLL_KEY = 'statuspage-poll-interval';

let targets = [];
let pollIntervalMs = 60000;
let timeoutMs = 8000;
let timer = null;

/* ---------- Load config ---------- */
async function loadConfig() {
  const isFile = location.protocol === 'file:';
  if (isFile) {
    /* file:// cannot fetch local JSON; rely on localStorage cache */
    targets = [];
    return;
  }
  try {
    const res = await fetch(CONFIG_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error('config fetch failed: ' + res.status);
    const cfg = await res.json();
    if (cfg && Array.isArray(cfg.targets)) targets = cfg.targets;
    if (cfg && typeof cfg.pollIntervalMs === 'number')
      pollIntervalMs = cfg.pollIntervalMs;
    if (cfg && typeof cfg.timeoutMs === 'number')
      timeoutMs = cfg.timeoutMs;
    if (cfg && typeof cfg.uptimeWindowHours === 'number')
      WINDOW_HOURS = cfg.uptimeWindowHours;
  } catch (err) {
    console.warn('Could not load config:', err.message);
    /* Fall back to empty list; user can still see cached results */
    targets = [];
  }
  const saved = localStorage.getItem(POLL_KEY);
  if (saved) pollIntervalMs = Number(saved);
  document.getElementById('pollInterval').value =
    pollIntervalMs === 0 ? '0' : String(pollIntervalMs / 1000);
  document.getElementById('intervalText').textContent =
    pollIntervalMs === 0 ? 'manual' : String(pollIntervalMs / 1000);
}

/* ---------- Result storage ---------- */
function loadResults() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (err) { return {}; }
}
function saveResults(results) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(results)); } catch (err) { /* ignore */ }
}

/* ---------- Check one endpoint ---------- */
async function checkTarget(target) {
  const start = performance.now();
  let status = 'unknown';
  let responseTime = null;

  try {
    const res = await fetch(target.url, {
      method: 'GET',
      cache: 'no-store',
      mode: 'no-cors',
      signal: AbortSignal.timeout(timeoutMs),
    });
    /* opaque response: server responded, treat as up */
    responseTime = Math.round(performance.now() - start);
    status = 'up';
  } catch (err) {
    responseTime = Math.round(performance.now() - start);
    status = 'down';
  }

  return {
    name: target.name,
    url: target.url,
    status,
    responseTime,
    checkedAt: new Date().toISOString(),
  };
}

/* ---------- Render ---------- */
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: '2-digit', minute: '2-digit',
  });
}

function formatRelative(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  const now = new Date();
  const secs = Math.round((now - d) / 1000);
  if (secs < 10) return 'just now';
  if (secs < 60) return secs + 's ago';
  const mins = Math.round(secs / 60);
  if (mins < 60) return mins + 'm ago';
  const hrs = Math.round(mins / 60);
  return hrs + 'h ago';
}

function uptimePct(results, url, windowMs) {
  const entries = results[url] || [];
  const now = Date.now();
  const windowStart = now - windowMs;
  let total = 0;
  let up = 0;
  for (const e of entries) {
    if (e.checkedAt < windowStart) continue;
    total++;
    if (e.status === 'up') up++;
  }
  if (total === 0) return null;
  return Math.round((up / total) * 100);
}

function render(results) {
  const tbody = document.getElementById('tableBody');
  tbody.innerHTML = '';

  let upCount = 0;
  let downCount = 0;
  let totalUptimeSum = 0;
  let uptimeCount = 0;

  targets.forEach((target) => {
    const entries = results[target.url] || [];
    const latest = entries.length ? entries[entries.length - 1] : null;
    const pct = uptimePct(results, target.url, WINDOW_HOURS * 60 * 60 * 1000);

    if (latest) {
      if (latest.status === 'up') upCount++;
      else downCount++;
    }
    if (pct !== null) {
      totalUptimeSum += pct;
      uptimeCount++;
    }

    const tr = document.createElement('tr');
    tr.className = latest ? latest.status : 'unknown';
    const statusLabel = latest ? latest.status : 'unknown';
    const uptimeText = pct !== null ? pct + '%' : '—';

    tr.innerHTML = `
      <td><strong>${escapeHtml(target.name)}</strong></td>
      <td><span class="url">${escapeHtml(target.url)}</span></td>
      <td><span class="status ${statusLabel}">
        <span class="status-dot"></span>${statusLabel}
      </span></td>
      <td><span class="response-time">${latest && latest.responseTime !== null ? latest.responseTime + ' ms' : '—'}</span></td>
      <td><span class="last-checked">${latest ? formatRelative(latest.checkedAt) : '—'}</span></td>
      <td><span class="uptime-pct">${uptimeText}</span></td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById('totalTargets').textContent = targets.length;
  document.getElementById('upTargets').textContent = upCount;
  document.getElementById('downTargets').textContent = downCount;
  const avg = uptimeCount
    ? Math.round(totalUptimeSum / uptimeCount)
    : 100;
  document.getElementById('uptimePct').textContent = avg + '%';
}

/* ---------- Poll loop ---------- */
async function runCheck() {
  document.getElementById('lastUpdated').textContent = 'Checking…';
  const results = loadResults();

  for (const target of targets) {
    const result = await checkTarget(target);
    if (!results[target.url]) results[target.url] = [];
    results[target.url].push(result);
    /* Keep window + some extra */
    const cutoff = Date.now() - WINDOW_HOURS * 60 * 60 * 1000 - 3600000;
    results[target.url] = results[target.url].filter(
      (e) => new Date(e.checkedAt).getTime() > cutoff
    );
  }

  saveResults(results);
  render(results);
  document.getElementById('lastUpdated').textContent =
    'Last checked ' + formatRelative(new Date().toISOString());
}

function startPolling() {
  if (timer) clearInterval(timer);
  if (pollIntervalMs > 0) {
    timer = setInterval(runCheck, pollIntervalMs);
  }
}

function stopPolling() {
  if (timer) clearInterval(timer);
  timer = null;
}

/* ---------- Init ---------- */
document.getElementById('pollInterval').addEventListener('change', (e) => {
  const val = Number(e.target.value);
  pollIntervalMs = val === 0 ? 0 : val * 1000;
  localStorage.setItem(POLL_KEY, String(pollIntervalMs));
  document.getElementById('intervalText').textContent =
    pollIntervalMs === 0 ? 'manual' : String(pollIntervalMs / 1000);
  stopPolling();
  startPolling();
});

document.getElementById('checkNow').addEventListener('click', runCheck);

(async () => {
  await loadConfig();
  render(loadResults());
  if (targets.length) runCheck();
  startPolling();
})();
