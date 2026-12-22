/* =====================================================================
   app.js — Uptime Alerts logic.
   
   Reads statuspage results from localStorage (key: 'statuspage-results-v1'),
   polls every 30s, detects state flips (up→down / down→up), and sends
   desktop notifications via the Notification API.
   
   Zero dependencies. Works from file://.
   ===================================================================== */

const STORAGE_KEY = 'statuspage-results-v1';
const HISTORY_KEY = 'uptime-alerts-history-v1';
const QUIET_KEY = 'uptime-alerts-quiet-v1';
const POLL_INTERVAL_MS = 30000;

let notificationPermission = 'default';
let quietEnable = false;
let quietFrom = null;
let quietTo = null;
let timer = null;
let lastKnownState = new Map(); // url -> 'up'|'down'|'unknown'

/* ---------- DOM elements ---------- */
const permBox = document.getElementById('permStatus');
const permText = document.getElementById('permText');
const permBtn = document.getElementById('permBtn');
const quietEnableEl = document.getElementById('quietEnable');
const quietFromEl = document.getElementById('quietFrom');
const quietToEl = document.getElementById('quietTo');
const endpointsBody = document.getElementById('endpointsBody');
const noEndpoints = document.getElementById('noEndpoints');
const historyBox = document.getElementById('historyBox');
const clearHistoryBtn = document.getElementById('clearHistory');

/* ---------- Permission helpers ---------- */
function updatePermissionUI() {
  notificationPermission = Notification.permission;
  permText.textContent =
    notificationPermission === 'granted' ? 'Notifications enabled'
    : notificationPermission === 'denied' ? 'Notifications denied'
    : 'Notifications not enabled';
  permBox.className = 'perm-box ' + notificationPermission;
  permBtn.textContent =
    notificationPermission === 'granted' ? 'Notifications enabled'
    : 'Enable Notifications';
  permBtn.disabled = notificationPermission === 'granted';
}

async function requestPermission() {
  const result = await Notification.requestPermission();
  updatePermissionUI();
  return result;
}

/* ---------- Quiet hours helpers ---------- */
function loadQuietConfig() {
  try {
    const raw = localStorage.getItem(QUIET_KEY);
    if (raw) {
      const cfg = JSON.parse(raw);
      quietEnable = cfg.enabled === true;
      quietFrom = cfg.from || null;
      quietTo = cfg.to || null;
    }
  } catch (err) { /* ignore */ }
  quietEnableEl.checked = quietEnable;
  if (quietFrom) quietFromEl.value = quietFrom;
  if (quietTo) quietToEl.value = quietTo;
}

function saveQuietConfig() {
  try {
    localStorage.setItem(QUIET_KEY, JSON.stringify({
      enabled: quietEnable,
      from: quietFrom,
      to: quietTo,
    }));
  } catch (err) { /* ignore */ }
}

function isQuietTime() {
  if (!quietEnable || !quietFrom || !quietTo) return false;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const [fh, fm] = quietFrom.split(':').map(Number);
  const [th, tm] = quietTo.split(':').map(Number);
  const fromMin = fh * 60 + fm;
  const toMin = th * 60 + tm;
  if (fromMin <= toMin) {
    return nowMin >= fromMin && nowMin < toMin;
  } else {
    // overnight window (e.g. 22:00 to 08:00)
    return nowMin >= fromMin || nowMin < toMin;
  }
}

/* ---------- Load statuspage results ---------- */
function loadResults() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (err) { return {}; }
}

/* ---------- Alert history ---------- */
function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) { return []; }
}

function saveHistory(history) {
  try {
    // keep last 100 entries
    history.slice(-100);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch (err) { /* ignore */ }
}

function addHistoryEntry(host, url, oldStatus, newStatus) {
  const history = loadHistory();
  history.unshift({
    at: new Date().toISOString(),
    host,
    url,
    oldStatus,
    newStatus,
    quiet: isQuietTime(),
  });
  saveHistory(history);
  renderHistory();
}

/* ---------- Rendering ---------- */
function renderEndpoints(results) {
  endpointsBody.innerHTML = '';
  let anyEndpoints = false;

  for (const [url, entries] of Object.entries(results)) {
    if (!Array.isArray(entries) || entries.length === 0) continue;
    anyEndpoints = true;
    const latest = entries[entries.length - 1];
    const host = latest.host || url;

    // Determine current state for this URL
    let currentState = latest.status || 'unknown';
    if (latest.reachable === false) currentState = 'unknown';

    // Check for flip
    const prevState = lastKnownState.get(url);
    if (prevState !== undefined && prevState !== currentState) {
      handleFlip(url, host, prevState, currentState);
    }
    lastKnownState.set(url, currentState);

    const tr = document.createElement('tr');
    tr.className = 'endpoint-row ' + currentState;
    const alertCount = countAlertsForUrl(url);
    tr.innerHTML = `
      <td><strong>${escapeHtml(host)}</strong></td>
      <td><span class="url">${escapeHtml(url)}</span></td>
      <td><span class="status ${currentState}">
        <span class="status-dot"></span>${currentState}
      </span></td>
      <td><span class="last-checked">${latest.checkedAt ? formatRelative(latest.checkedAt) : '—'}</span></td>
      <td><span class="alerts-count">${alertCount}</span></td>
    `;
    endpointsBody.appendChild(tr);
  }

  noEndpoints.style.display = anyEndpoints ? 'none' : 'block';
}

function countAlertsForUrl(url) {
  const history = loadHistory();
  return history.filter((h) => h.url === url).length;
}

function renderHistory() {
  const history = loadHistory();
  if (history.length === 0) {
    historyBox.innerHTML = '<div class="history-empty">No alerts yet. State changes will appear here.</div>';
    return;
  }
  historyBox.innerHTML = history.map((h) => {
    const at = new Date(h.at).toLocaleString();
    const quietBadge = h.quiet ? ' <span style="font-size:10px;color:#93a3c2">(quiet)</span>' : '';
    const changeClass = h.newStatus === 'up' ? 'up' : 'down';
    return `
      <div class="history-item">
        <div class="history-time">${escapeHtml(at)}${escapeHtml(quietBadge)}</div>
        <div class="history-host">${escapeHtml(h.host || h.url)}</div>
        <div class="history-change ${changeClass}">${h.oldStatus} → ${h.newStatus}</div>
      </div>
    `;
  }).join('');
}

/* ---------- Flip handling ---------- */
async function handleFlip(url, host, oldStatus, newStatus) {
  if (isQuietTime()) {
    // Still record in history, but don't notify
    addHistoryEntry(host, url, oldStatus, newStatus);
    return;
  }

  if (notificationPermission === 'granted') {
    const title = newStatus === 'up' ? '✅ Back Online' : '🔴 Down';
    const body = `${host}\n${url}\n${oldStatus} → ${newStatus}`;
    try {
      new Notification(title, { body, tag: url, renotify: false });
    } catch (err) { /* notification failed, silent */ }
  }

  addHistoryEntry(host, url, oldStatus, newStatus);
}

/* ---------- Poll loop ---------- */
async function poll() {
  const results = loadResults();
  renderEndpoints(results);
}

/* ---------- Init ---------- */
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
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

function startPolling() {
  if (timer) clearInterval(timer);
  poll();
  timer = setInterval(poll, POLL_INTERVAL_MS);
}

function stopPolling() {
  if (timer) clearInterval(timer);
  timer = null;
}

document.addEventListener('DOMContentLoaded', () => {
  updatePermissionUI();
  loadQuietConfig();

  permBtn.addEventListener('click', () => {
    if (Notification.permission === 'granted') return;
    requestPermission();
  });

  quietEnableEl.addEventListener('change', (e) => {
    quietEnable = e.target.checked;
    saveQuietConfig();
  });

  quietFromEl.addEventListener('change', (e) => {
    quietFrom = e.target.value || null;
    saveQuietConfig();
  });

  quietToEl.addEventListener('change', (e) => {
    quietTo = e.target.value || null;
    saveQuietConfig();
  });

  clearHistoryBtn.addEventListener('click', () => {
    saveHistory([]);
    renderHistory();
  });

  // Initial render
  renderHistory();
  startPolling();
});
