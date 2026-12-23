/* Daily build: posbook — Adeyanju Adeola — 2026-12-23 */
'use strict';

const STORAGE_KEY = 'posbook:v1';
const MAX_AMOUNT = 1_000_000_000;
const MAX_NOTE = 80;
const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
const MAX_DAYS = 3700;
const MAX_TRANSACTIONS = 100000;

const TYPES = {
  withdrawal: {
    label: 'Cash withdrawal',
    badge: 'W',
    tone: 'out',
    dir: -1,
    fee: true,
    feeCash: false,
    profit: 'fee',
    hint: 'You handed cash to a customer; their transfer (amount + fee) went to your bank. The cash box goes down by the amount.',
  },
  transfer: {
    label: 'Customer transfer',
    badge: 'T',
    tone: 'in',
    dir: 1,
    fee: true,
    feeCash: true,
    profit: 'fee',
    hint: 'The customer gave you cash and you sent the transfer from your bank. Their fee normally stays in the cash box.',
  },
  airtime: {
    label: 'Airtime / data',
    badge: 'A',
    tone: 'in',
    dir: 1,
    fee: true,
    feeCash: false,
    profit: 'fee',
    hint: 'The customer paid cash; you funded the airtime from your wallet. Commission is profit, not cash unless you tick the box.',
  },
  bills: {
    label: 'Bill payment',
    badge: 'B',
    tone: 'in',
    dir: 1,
    fee: true,
    feeCash: false,
    profit: 'fee',
    hint: 'The customer paid cash; you paid the bill from your bank or wallet. Fee or commission counts as profit.',
  },
  expense: {
    label: 'Business expense',
    badge: 'E',
    tone: 'expense',
    dir: -1,
    fee: false,
    feeCash: false,
    profit: 'expense',
    hint: 'Cash paid out for the business, such as transport or data. It lowers cash and counts against profit.',
  },
  float_in: {
    label: 'Cash top-up',
    badge: '+',
    tone: 'float',
    dir: 1,
    fee: false,
    feeCash: false,
    profit: 'none',
    hint: 'Cash you added to the box from outside. It raises cash but is not income or profit.',
  },
  float_out: {
    label: 'Cash removed',
    badge: '−',
    tone: 'float',
    dir: -1,
    fee: false,
    feeCash: false,
    profit: 'none',
    hint: 'Cash you took out of the box — for example to bank it. It lowers cash but is not an expense.',
  },
};

/* ---------- small helpers ---------- */
function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

const moneyFmt = new Intl.NumberFormat('en-NG', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function fmtMoney(n) {
  const value = round2(n);
  const abs = Math.abs(value);
  const body = '₦' + moneyFmt.format(abs);
  return value < 0 ? '−' + body : body;
}

function fmtSigned(n) {
  const value = round2(n);
  if (value === 0) return fmtMoney(0);
  return (value > 0 ? '+' : '') + fmtMoney(value);
}

const dayTitleFmt = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const timeFmt = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function dateKeyOf(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
function todayKey() {
  return dateKeyOf(new Date());
}
function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}
function validDateKey(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}
function addDays(key, delta) {
  const d = parseKey(key);
  d.setDate(d.getDate() + delta);
  return dateKeyOf(d);
}
function fmtDayTitle(key) {
  return dayTitleFmt.format(parseKey(key));
}
function fmtTime(at) {
  if (typeof at !== 'number' || !Number.isFinite(at)) return '';
  try { return timeFmt.format(new Date(at)); } catch { return ''; }
}
function newId() {
  return 't' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}
function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}
function cleanMoneyString(raw) {
  return String(raw == null ? '' : raw).trim().replace(/[₦,\s]/g, '');
}

/* Build elements safely (text never goes through innerHTML). */
function h(tag, props, ...kids) {
  const node = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'className') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'dataset') Object.assign(node.dataset, v);
      else if (k === 'htmlFor') node.htmlFor = v;
      else if (k in node) {
        try { node[k] = v; } catch { node.setAttribute(k, String(v)); }
      } else node.setAttribute(k, String(v));
    }
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

/* ---------- state ---------- */
let data = { version: 1, days: {} };
let currentDay = todayKey();
let activeView = 'day';
let editingId = null;
let pendingDeleteId = null;
let banners = [];
let dialogAction = null;

/* ---------- calculations ---------- */
function txCashEffect(tx) {
  const cfg = TYPES[tx.type];
  if (!cfg) return 0;
  let effect = cfg.dir * tx.amount;
  if (cfg.fee && tx.feeCash) effect += tx.fee;
  return round2(effect);
}

function txProfit(tx) {
  const cfg = TYPES[tx.type];
  if (!cfg) return 0;
  if (cfg.profit === 'fee') return round2(tx.fee);
  if (cfg.profit === 'expense') return round2(-tx.amount);
  return 0;
}

function summarizeDay(day) {
  const opening = day && Number.isFinite(day.opening) ? round2(day.opening) : 0;
  const txs = day && Array.isArray(day.transactions) ? day.transactions : [];
  let cashIn = 0;
  let cashOut = 0;
  let commission = 0;
  let expenses = 0;
  let inCount = 0;
  let outCount = 0;

  for (const tx of txs) {
    const cfg = TYPES[tx.type];
    if (!cfg) continue;
    const effect = txCashEffect(tx);
    if (effect > 0) {
      cashIn = round2(cashIn + effect);
      inCount += 1;
    } else if (effect < 0) {
      cashOut = round2(cashOut - effect);
      outCount += 1;
    }
    if (cfg.profit === 'fee') commission = round2(commission + tx.fee);
    else if (cfg.profit === 'expense') expenses = round2(expenses + tx.amount);
  }

  const expected = round2(opening + cashIn - cashOut);
  const counted = day && day.counted != null && Number.isFinite(day.counted) ? round2(day.counted) : null;
  let variance = null;
  let status = 'uncounted';
  if (counted != null) {
    variance = round2(counted - expected);
    if (Math.abs(variance) < 0.005) status = 'balanced';
    else status = variance > 0 ? 'over' : 'short';
  }
  const netProfit = round2(commission - expenses);

  return {
    opening, cashIn, cashOut, commission, expenses, expected, counted,
    variance, status, netProfit, inCount, outCount, count: txs.length,
  };
}

function peekDay(key) {
  return Object.prototype.hasOwnProperty.call(data.days, key) ? data.days[key] : null;
}

/* Carry the previous day's closing cash into a new day. */
function suggestedOpening(key) {
  const earlier = Object.keys(data.days).filter((k) => k < key && validDateKey(k)).sort();
  if (!earlier.length) return 0;
  const prev = peekDay(earlier[earlier.length - 1]);
  if (!prev) return 0;
  const s = summarizeDay(prev);
  const carried = s.counted != null ? s.counted : s.expected;
  return carried > 0 ? round2(carried) : 0;
}

function ensureDay(key) {
  if (!validDateKey(key)) return null;
  if (!Object.prototype.hasOwnProperty.call(data.days, key)) {
    data.days[key] = {
      opening: suggestedOpening(key),
      counted: null,
      transactions: [],
    };
  }
  return data.days[key];
}

function statusMeta(status) {
  if (status === 'balanced') return { text: 'Balanced', className: 'badge ok' };
  if (status === 'over') return { text: 'Over', className: 'badge warn' };
  if (status === 'short') return { text: 'Short', className: 'badge bad' };
  return { text: 'Not counted', className: 'badge' };
}

/* ---------- validation / normalization ---------- */
function normalizeDays(rawDays, { strict }) {
  const fail = (error) => ({ ok: false, error });
  if (!isPlainObject(rawDays)) return fail('there is no "days" object');
  const keys = Object.keys(rawDays);
  if (keys.length > MAX_DAYS) return fail(`too many days (max ${MAX_DAYS})`);

  const days = {};
  let dayCount = 0;
  let txCount = 0;

  for (const key of keys) {
    const rawDay = rawDays[key];
    if (!validDateKey(key)) {
      if (strict) return fail(`"${key}" is not a valid date`);
      continue;
    }
    if (!isPlainObject(rawDay)) {
      if (strict) return fail(`day ${key} is not an object`);
      continue;
    }

    let opening = 0;
    if (rawDay.opening != null) {
      if (typeof rawDay.opening !== 'number' || !Number.isFinite(rawDay.opening) || rawDay.opening < 0 || rawDay.opening > MAX_AMOUNT) {
        if (strict) return fail(`day ${key} has an invalid opening cash value`);
        opening = 0;
      } else {
        opening = round2(rawDay.opening);
      }
    }

    let counted = null;
    if (rawDay.counted != null) {
      if (typeof rawDay.counted !== 'number' || !Number.isFinite(rawDay.counted) || rawDay.counted < 0 || rawDay.counted > MAX_AMOUNT) {
        if (strict) return fail(`day ${key} has an invalid counted cash value`);
      } else {
        counted = round2(rawDay.counted);
      }
    }

    if (!Array.isArray(rawDay.transactions)) {
      if (strict) return fail(`day ${key} has no transactions list`);
      // tolerate missing list on stored data
      days[key] = { opening, counted, transactions: [] };
      dayCount += 1;
      continue;
    }
    if (rawDay.transactions.length > MAX_TRANSACTIONS) {
      return fail(`day ${key} has too many transactions`);
    }

    const txs = [];
    const ids = new Set();
    for (let i = 0; i < rawDay.transactions.length; i += 1) {
      const rawTx = rawDay.transactions[i];
      const where = `day ${key}, transaction ${i + 1}`;
      if (!isPlainObject(rawTx)) {
        if (strict) return fail(`${where} is not an object`);
        continue;
      }
      const cfg = TYPES[rawTx.type];
      if (!cfg) {
        if (strict) return fail(`${where} has an unknown type`);
        continue;
      }
      if (typeof rawTx.amount !== 'number' || !Number.isFinite(rawTx.amount) || rawTx.amount <= 0 || rawTx.amount > MAX_AMOUNT) {
        if (strict) return fail(`${where} has an invalid amount`);
        continue;
      }
      let fee = cfg.fee ? rawTx.fee : 0;
      if (cfg.fee) {
        if (typeof fee !== 'number' || !Number.isFinite(fee) || fee < 0 || fee > MAX_AMOUNT) {
          if (strict) return fail(`${where} has an invalid fee`);
          fee = 0;
        } else {
          fee = round2(fee);
        }
      } else {
        fee = 0;
      }
      let feeCash = false;
      if (cfg.fee) {
        if (typeof rawTx.feeCash === 'boolean') feeCash = rawTx.feeCash;
        else if (strict && rawTx.feeCash != null) return fail(`${where} has an invalid fee-in-cash flag`);
        else feeCash = false;
      }
      let note = typeof rawTx.note === 'string' ? rawTx.note.trim() : '';
      if (note.length > 200) {
        if (strict) return fail(`${where} has a note longer than 200 characters`);
        note = note.slice(0, 200);
      }
      let id = typeof rawTx.id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(rawTx.id) ? rawTx.id : '';
      if (!id || ids.has(id)) id = newId();
      while (ids.has(id)) id = newId();
      let at = Date.now();
      if (typeof rawTx.at === 'number' && Number.isFinite(rawTx.at)) at = rawTx.at;
      else if (typeof rawTx.at === 'string' && !Number.isNaN(Date.parse(rawTx.at))) at = Date.parse(rawTx.at);
      else if (strict && rawTx.at != null) return fail(`${where} has an invalid timestamp`);

      ids.add(id);
      txs.push({
        id,
        type: rawTx.type,
        amount: round2(rawTx.amount),
        fee,
        feeCash,
        note,
        at,
      });
      txCount += 1;
    }

    days[key] = { opening, counted, transactions: txs };
    dayCount += 1;
  }

  return { ok: true, days, dayCount, txCount };
}

function parseBackup(parsed) {
  if (!isPlainObject(parsed)) return { ok: false, error: 'the file does not contain a JSON object' };
  if (parsed.app != null && parsed.app !== 'posbook') return { ok: false, error: 'it is not a posbook backup' };
  if (parsed.version != null && parsed.version !== 1) return { ok: false, error: 'it was made by an unsupported posbook version' };
  return normalizeDays(parsed.days, { strict: true });
}

/* ---------- DOM references ---------- */
const el = (id) => document.getElementById(id);
const els = {
  banner: el('storage-warning'),
  toasts: el('toasts'),
  tabDay: el('tab-day'),
  tabHistory: el('tab-history'),
  viewDay: el('view-day'),
  viewHistory: el('view-history'),
  prevDay: el('prev-day'),
  nextDay: el('next-day'),
  dayDate: el('day-date'),
  dayTitle: el('day-title'),
  todayBtn: el('today-btn'),
  opening: el('opening'),
  counted: el('counted'),
  expected: el('expected-cash'),
  varianceBadge: el('variance-badge'),
  varianceLabel: el('variance-label'),
  varianceValue: el('variance-value'),
  varianceSub: el('variance-sub'),
  reconError: el('recon-error'),
  statIn: el('stat-in'),
  statInSub: el('stat-in-sub'),
  statOut: el('stat-out'),
  statOutSub: el('stat-out-sub'),
  statCommission: el('stat-commission'),
  statProfit: el('stat-profit'),
  statProfitSub: el('stat-profit-sub'),
  form: el('tx-form'),
  entryTitle: el('entry-title'),
  typeHint: el('type-hint'),
  txType: el('tx-type'),
  txAmount: el('tx-amount'),
  txFee: el('tx-fee'),
  feeField: el('fee-field'),
  feeCashField: el('fee-cash-field'),
  txFeeCash: el('tx-fee-cash'),
  feeCashHelp: el('fee-cash-help'),
  amountError: el('amount-error'),
  feeError: el('fee-error'),
  txNote: el('tx-note'),
  txPreview: el('tx-preview'),
  formError: el('form-error'),
  txSubmit: el('tx-submit'),
  txCancel: el('tx-cancel'),
  txCount: el('tx-count'),
  txList: el('tx-list'),
  btnCsv: el('btn-csv'),
  btnCsvAll: el('btn-csv-all'),
  btnBackup: el('btn-backup'),
  btnRestore: el('btn-restore'),
  restoreFile: el('restore-file'),
  btnErase: el('btn-erase'),
  histDays: el('hist-days'),
  histProfit: el('hist-profit'),
  histCommission: el('hist-commission'),
  historyList: el('history-list'),
  dialog: el('dialog'),
  dialogTitle: el('dialog-title'),
  dialogText: el('dialog-text'),
  dialogConfirm: el('dialog-confirm'),
  dialogCancel: el('dialog-cancel'),
};

/* ---------- banners, storage, toasts, dialog ---------- */
function addBanner(text) {
  if (!banners.includes(text)) banners.push(text);
  els.banner.textContent = banners.join(' ');
  els.banner.hidden = banners.length === 0;
}

function loadData() {
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    addBanner('This browser blocked local storage, so changes will not survive a reload. Use Backup before closing.');
    return;
  }
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    const res = normalizeDays(parsed && parsed.days, { strict: false });
    if (!res.ok) throw new Error(res.error);
    data = { version: 1, days: res.days };
  } catch {
    try { localStorage.setItem(STORAGE_KEY + ':recovered', raw); } catch { /* ignore */ }
    data = { version: 1, days: {} };
    addBanner('Saved data could not be read, so posbook started with an empty book. The unreadable copy was kept separately in this browser.');
  }
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, days: data.days }));
    return true;
  } catch {
    addBanner('This browser blocked local storage or is out of space — save a Backup before closing.');
    return false;
  }
}

function showToast(message, opts) {
  const error = !!(opts && opts.error);
  while (els.toasts.children.length >= 3) els.toasts.firstElementChild.remove();
  const node = h('div', { className: 'toast' + (error ? ' error' : ''), text: message });
  els.toasts.append(node);
  setTimeout(() => {
    node.classList.add('leaving');
    setTimeout(() => node.remove(), 220);
  }, 3200);
}

function openDialog(opts) {
  els.dialogTitle.textContent = opts.title;
  els.dialogText.textContent = opts.text;
  els.dialogConfirm.textContent = opts.confirmLabel || 'Confirm';
  els.dialogConfirm.classList.toggle('danger', !!opts.danger);
  els.dialogCancel.hidden = opts.showCancel === false;
  els.dialogCancel.textContent = opts.cancelLabel || 'Cancel';
  dialogAction = opts.onConfirm || null;
  if (els.dialog.open) els.dialog.close();
  els.dialog.showModal();
  if (opts.showCancel !== false && opts.danger) els.dialogCancel.focus();
  else els.dialogConfirm.focus();
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- input parsing ---------- */
function parsePositiveMoney(raw) {
  const s = cleanMoneyString(raw);
  if (s === '') return { ok: false, error: 'Enter an amount.' };
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return { ok: false, error: 'Use numbers only, up to 2 decimal places.' };
  const value = round2(Number(s));
  if (!Number.isFinite(value) || value <= 0) return { ok: false, error: 'Amount must be greater than zero.' };
  if (value > MAX_AMOUNT) return { ok: false, error: 'Amount is too large (max ₦1,000,000,000).' };
  return { ok: true, value };
}

function parseFeeMoney(raw) {
  const s = cleanMoneyString(raw);
  if (s === '') return { ok: true, value: 0 };
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return { ok: false, error: 'Use numbers only, up to 2 decimal places.' };
  const value = round2(Number(s));
  if (!Number.isFinite(value) || value < 0) return { ok: false, error: 'Fee cannot be negative.' };
  if (value > MAX_AMOUNT) return { ok: false, error: 'Fee is too large.' };
  return { ok: true, value };
}

function parseBalanceMoney(raw) {
  const s = cleanMoneyString(raw);
  if (s === '') return { ok: true, empty: true, value: null };
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return { ok: false, error: 'Use numbers only, up to 2 decimal places.' };
  const value = round2(Number(s));
  if (!Number.isFinite(value) || value < 0) return { ok: false, error: 'Enter zero or more.' };
  if (value > MAX_AMOUNT) return { ok: false, error: 'Amount is too large (max ₦1,000,000,000).' };
  return { ok: true, empty: false, value };
}

/* ---------- day rendering ---------- */
function viewDay() {
  const day = peekDay(currentDay);
  if (day) return day;
  return { opening: suggestedOpening(currentDay), counted: null, transactions: [] };
}

function updateComputed() {
  const s = summarizeDay(viewDay());
  els.expected.textContent = fmtMoney(s.expected);

  const meta = statusMeta(s.status);
  els.varianceBadge.textContent = meta.text;
  els.varianceBadge.className = meta.className;

  if (s.status === 'uncounted') {
    els.varianceLabel.textContent = 'Variance';
    els.varianceValue.textContent = '—';
    els.varianceValue.className = 'calc-value';
    els.varianceSub.textContent = 'Counted − expected';
  } else if (s.status === 'balanced') {
    els.varianceLabel.textContent = 'Variance';
    els.varianceValue.textContent = fmtMoney(0);
    els.varianceValue.className = 'calc-value balanced';
    els.varianceSub.textContent = 'Cash ties out';
  } else if (s.status === 'over') {
    els.varianceLabel.textContent = 'Variance';
    els.varianceValue.textContent = fmtSigned(s.variance);
    els.varianceValue.className = 'calc-value over';
    els.varianceSub.textContent = 'Counted is higher than expected';
  } else {
    els.varianceLabel.textContent = 'Variance';
    els.varianceValue.textContent = fmtSigned(s.variance);
    els.varianceValue.className = 'calc-value short';
    els.varianceSub.textContent = 'Counted is lower than expected';
  }

  els.statIn.textContent = fmtMoney(s.cashIn);
  els.statInSub.textContent = s.inCount + (s.inCount === 1 ? ' entry' : ' entries');
  els.statOut.textContent = fmtMoney(s.cashOut);
  els.statOutSub.textContent = s.outCount + (s.outCount === 1 ? ' entry' : ' entries');
  els.statCommission.textContent = fmtMoney(s.commission);
  els.statProfit.textContent = fmtMoney(s.netProfit);
  els.statProfit.classList.toggle('negative', s.netProfit < 0);
  els.statProfitSub.textContent = s.expenses > 0
    ? 'After ' + fmtMoney(s.expenses) + ' expenses'
    : 'Fees − expenses';
}

function buildTxRow(tx) {
  const cfg = TYPES[tx.type];
  const effect = txCashEffect(tx);
  const meta = [];

  if (cfg.fee && tx.fee > 0) {
    meta.push(h('span', { text: 'Fee ' + fmtMoney(tx.fee) + (tx.feeCash ? ' (cash)' : '') }));
  }
  if (cfg.profit === 'expense') meta.push(h('span', { text: 'Counts as expense' }));
  if (cfg.profit === 'none') meta.push(h('span', { text: 'Not income' }));
  const time = fmtTime(tx.at);
  if (time) meta.push(h('span', { text: time }));
  if (tx.note) meta.push(h('span', { text: tx.note }));

  const body = h('div', { className: 'tx-body' },
    h('div', { className: 'tx-top' },
      h('strong', { className: 'tx-title', text: cfg.label }),
      h('span', { className: 'tx-amount ' + (effect >= 0 ? 'in' : 'out'), text: fmtSigned(effect) }),
    ),
    meta.length ? h('div', { className: 'tx-meta' }, ...meta) : null,
  );

  if (pendingDeleteId === tx.id) {
    body.append(h('div', { className: 'tx-confirm' },
      h('span', { text: 'Delete this transaction?' }),
      h('button', { type: 'button', className: 'btn primary confirm-delete', dataset: { confirmDelete: tx.id }, text: 'Delete' }),
      h('button', { type: 'button', className: 'btn ghost', dataset: { cancelDelete: tx.id }, text: 'Keep' }),
    ));
  } else {
    body.append(h('div', { className: 'tx-actions' },
      h('button', {
        type: 'button', className: 'link-btn', dataset: { edit: tx.id },
        'aria-label': 'Edit ' + cfg.label + ' of ' + fmtMoney(tx.amount), text: 'Edit',
      }),
      h('button', {
        type: 'button', className: 'link-btn danger', dataset: { delete: tx.id },
        'aria-label': 'Delete ' + cfg.label + ' of ' + fmtMoney(tx.amount), text: 'Delete',
      }),
    ));
  }

  return h('article', { className: 'tx' },
    h('span', { className: 'tx-badge ' + cfg.tone, 'aria-hidden': 'true', text: cfg.badge }),
    body,
  );
}

function renderList() {
  const day = viewDay();
  const txs = day.transactions;
  els.txCount.textContent = String(txs.length);
  els.txList.textContent = '';

  if (!txs.length) {
    const addBtn = h('button', { type: 'button', className: 'btn ghost small', text: 'Add first transaction' });
    addBtn.addEventListener('click', () => els.txAmount.focus());
    els.txList.append(h('div', { className: 'empty' },
      h('div', { className: 'empty-icon', 'aria-hidden': 'true', text: '＋' }),
      h('strong', { text: 'No transactions on this day yet' }),
      h('span', { text: 'Record each cash movement as it happens. The form is right beside this list.' }),
      h('div', { className: 'empty-action' }, addBtn),
    ));
    return;
  }

  for (let i = txs.length - 1; i >= 0; i -= 1) {
    els.txList.append(buildTxRow(txs[i]));
  }

  if (pendingDeleteId) {
    const btn = els.txList.querySelector('[data-confirm-delete="' + pendingDeleteId + '"]');
    if (btn) btn.focus();
  }
}

function renderDay() {
  els.dayDate.value = currentDay;
  els.dayTitle.textContent = fmtDayTitle(currentDay);
  els.todayBtn.disabled = currentDay === todayKey();

  const day = viewDay();
  els.opening.value = String(day.opening);
  els.counted.value = day.counted != null ? String(day.counted) : '';
  els.reconError.hidden = true;
  els.reconError.textContent = '';
  els.opening.removeAttribute('aria-invalid');
  els.counted.removeAttribute('aria-invalid');

  updateComputed();
  renderList();
}

/* ---------- history ---------- */
function recordedKeys() {
  return Object.keys(data.days).filter(validDateKey).sort();
}

function historyMetric(label, value, cls) {
  const dd = h('dd', { text: value });
  if (cls) dd.className = cls;
  return h('div', {}, h('dt', { text: label }), dd);
}

function buildHistoryCard(key) {
  const day = peekDay(key);
  const s = summarizeDay(day);
  const meta = statusMeta(s.status);
  const varClass = s.status === 'over' ? 'warn' : s.status === 'short' ? 'bad' : s.status === 'balanced' ? 'ok' : '';

  const openBtn = h('button', { type: 'button', className: 'btn ghost small', dataset: { openDay: key }, text: 'Open day →' });

  return h('article', { className: 'hist-day', dataset: { day: key } },
    h('div', { className: 'hist-head' },
      h('div', {},
        h('h3', { text: fmtDayTitle(key) }),
        h('span', { className: 'hist-sub', text: s.count + (s.count === 1 ? ' transaction' : ' transactions') }),
      ),
      h('span', { className: meta.className, text: meta.text }),
    ),
    h('dl', { className: 'hist-grid' },
      historyMetric('Opening', fmtMoney(s.opening)),
      historyMetric('Cash in', fmtMoney(s.cashIn)),
      historyMetric('Cash out', fmtMoney(s.cashOut)),
      historyMetric('Expected', fmtMoney(s.expected)),
      historyMetric('Counted', s.counted != null ? fmtMoney(s.counted) : '—'),
      historyMetric('Variance', s.variance != null ? fmtSigned(s.variance) : '—', varClass),
    ),
    h('div', { className: 'hist-foot' },
      h('span', { className: 'hist-profit' }, 'Net profit ', h('b', { text: fmtMoney(s.netProfit) })),
      openBtn,
    ),
  );
}

function renderHistory() {
  const keys = recordedKeys();
  let commission = 0;
  let profit = 0;
  for (const key of keys) {
    const s = summarizeDay(peekDay(key));
    commission = round2(commission + s.commission);
    profit = round2(profit + s.netProfit);
  }
  els.histDays.textContent = String(keys.length);
  els.histCommission.textContent = fmtMoney(commission);
  els.histProfit.textContent = fmtMoney(profit);

  els.historyList.textContent = '';
  if (!keys.length) {
    els.historyList.append(h('div', { className: 'empty' },
      h('div', { className: 'empty-icon', 'aria-hidden': 'true', text: '▤' }),
      h('strong', { text: 'No days recorded yet' }),
      h('span', { text: 'Once you add a transaction or count the cash box, the day appears here with its totals.' }),
    ));
    return;
  }

  for (let i = keys.length - 1; i >= 0; i -= 1) {
    els.historyList.append(buildHistoryCard(keys[i]));
  }
}

function renderAll() {
  renderDay();
  renderHistory();
}

/* ---------- form ---------- */
function currentCfg() {
  return TYPES[els.txType.value] || TYPES.withdrawal;
}

function clearFieldErrors() {
  els.amountError.hidden = true;
  els.amountError.textContent = '';
  els.feeError.hidden = true;
  els.feeError.textContent = '';
  els.formError.hidden = true;
  els.formError.textContent = '';
  els.txAmount.removeAttribute('aria-invalid');
  els.txFee.removeAttribute('aria-invalid');
}

function showFieldError(node, message, input) {
  node.textContent = message;
  node.hidden = false;
  input.setAttribute('aria-invalid', 'true');
}

function updatePreview() {
  const cfg = currentCfg();
  const amount = parsePositiveMoney(els.txAmount.value);
  const fee = parseFeeMoney(els.txFee.value);
  const preview = els.txPreview;
  preview.textContent = '';
  preview.className = 'preview';

  if (!amount.ok || !fee.ok) {
    preview.textContent = cleanMoneyString(els.txAmount.value) === ''
      ? 'Enter an amount to see the cash effect.'
      : 'Enter a valid amount to see the cash effect.';
    return;
  }

  const feeValue = cfg.fee ? fee.value : 0;
  const feeCash = cfg.fee && els.txFeeCash.checked;
  const effect = round2(cfg.dir * amount.value + (feeCash ? feeValue : 0));
  preview.classList.add(effect >= 0 ? 'in' : 'out');

  if (effect >= 0) preview.append(document.createTextNode('Cash in '));
  else preview.append(document.createTextNode('Cash out '));
  preview.append(h('b', { text: fmtSigned(effect) }));
  preview.append(document.createTextNode(' · '));

  if (cfg.profit === 'fee') {
    preview.append(document.createTextNode('profit '), h('b', { text: fmtMoney(feeValue) }));
  } else if (cfg.profit === 'expense') {
    preview.append(document.createTextNode('expense '), h('b', { text: fmtMoney(amount.value) }));
  } else {
    preview.append(document.createTextNode('not income or expense'));
  }
}

function applyTypeUI(resetFeeCash) {
  const cfg = currentCfg();
  els.typeHint.textContent = cfg.hint;
  els.feeField.hidden = !cfg.fee;
  els.feeCashField.hidden = !cfg.fee;
  if (!cfg.fee) {
    els.txFee.value = '';
    els.txFeeCash.checked = false;
  } else if (resetFeeCash) {
    els.txFeeCash.checked = cfg.feeCash;
  }
  clearFieldErrors();
  updatePreview();
}

function resetForm() {
  editingId = null;
  els.txAmount.value = '';
  els.txFee.value = '';
  els.txNote.value = '';
  els.txFeeCash.checked = currentCfg().fee ? currentCfg().feeCash : false;
  els.entryTitle.textContent = 'Add transaction';
  els.txSubmit.textContent = 'Add transaction';
  els.txCancel.hidden = true;
  clearFieldErrors();
  applyTypeUI(false);
  updatePreview();
}

function startEdit(id) {
  const day = peekDay(currentDay);
  if (!day) return;
  const tx = day.transactions.find((item) => item.id === id);
  if (!tx) return;

  editingId = id;
  pendingDeleteId = null;
  els.txType.value = tx.type;
  applyTypeUI(false);
  els.txFeeCash.checked = tx.feeCash;
  els.txAmount.value = String(tx.amount);
  els.txFee.value = tx.fee > 0 ? String(tx.fee) : '';
  els.txNote.value = tx.note || '';
  els.entryTitle.textContent = 'Edit transaction';
  els.txSubmit.textContent = 'Save changes';
  els.txCancel.hidden = false;
  clearFieldErrors();
  updatePreview();
  renderList();
  els.txAmount.focus();
  if (els.form.scrollIntoView) els.form.scrollIntoView({ block: 'nearest' });
}

function handleSubmit(event) {
  event.preventDefault();
  clearFieldErrors();

  const cfg = currentCfg();
  const amount = parsePositiveMoney(els.txAmount.value);
  let fee = { ok: true, value: 0 };
  let firstInvalid = null;

  if (!amount.ok) {
    showFieldError(els.amountError, amount.error, els.txAmount);
    firstInvalid = els.txAmount;
  }
  if (cfg.fee) {
    fee = parseFeeMoney(els.txFee.value);
    if (!fee.ok) {
      showFieldError(els.feeError, fee.error, els.txFee);
      if (!firstInvalid) firstInvalid = els.txFee;
    }
  }
  if (firstInvalid) {
    els.formError.textContent = 'Please fix the highlighted field above.';
    els.formError.hidden = false;
    firstInvalid.focus();
    return;
  }

  const feeValue = cfg.fee ? fee.value : 0;
  const feeCash = cfg.fee ? els.txFeeCash.checked : false;
  const note = els.txNote.value.trim().slice(0, MAX_NOTE);
  const day = ensureDay(currentDay);
  if (!day) return;

  if (editingId) {
    const idx = day.transactions.findIndex((item) => item.id === editingId);
    if (idx === -1) {
      showToast('That transaction no longer exists.', { error: true });
      resetForm();
      renderAll();
      return;
    }
    const old = day.transactions[idx];
    day.transactions[idx] = {
      id: old.id,
      type: els.txType.value,
      amount: amount.value,
      fee: feeValue,
      feeCash,
      note,
      at: old.at,
    };
    saveData();
    resetForm();
    renderAll();
    showToast('Transaction updated.');
    els.txAmount.focus();
    return;
  }

  day.transactions.push({
    id: newId(),
    type: els.txType.value,
    amount: amount.value,
    fee: feeValue,
    feeCash,
    note,
    at: Date.now(),
  });
  saveData();
  resetForm();
  renderAll();
  showToast(cfg.label + ' added.');
  els.txAmount.focus();
}

function cancelDelete(id) {
  pendingDeleteId = null;
  renderList();
  const btn = els.txList.querySelector('[data-delete="' + id + '"]');
  if (btn) btn.focus();
}

function confirmDelete(id) {
  const day = peekDay(currentDay);
  if (!day) return;
  const idx = day.transactions.findIndex((item) => item.id === id);
  if (idx !== -1) day.transactions.splice(idx, 1);
  if (editingId === id) resetForm();
  pendingDeleteId = null;
  pruneDayIfEmpty(currentDay);
  saveData();
  renderDay();
  renderHistory();
  showToast('Transaction deleted.');
  els.txAmount.focus();
}

function pruneDayIfEmpty(key) {
  const day = peekDay(key);
  if (!day) return;
  if (day.transactions.length === 0 && day.counted == null && day.opening === suggestedOpening(key)) {
    delete data.days[key];
  }
}

/* ---------- opening / counted inputs ---------- */
els.opening.addEventListener('input', () => {
  const res = parseBalanceMoney(els.opening.value);
  if (!res.ok) {
    els.opening.setAttribute('aria-invalid', 'true');
    els.reconError.textContent = 'Opening cash: ' + res.error;
    els.reconError.hidden = false;
    return;
  }
  els.opening.removeAttribute('aria-invalid');
  els.reconError.hidden = true;
  els.reconError.textContent = '';
  const day = ensureDay(currentDay);
  if (day) {
    day.opening = res.empty ? 0 : res.value;
    saveData();
  }
  updateComputed();
});

els.opening.addEventListener('change', () => {
  if (!parseBalanceMoney(els.opening.value).ok) {
    showToast('Opening cash was not changed — use numbers only.', { error: true });
  }
  els.reconError.hidden = true;
  els.opening.removeAttribute('aria-invalid');
  els.opening.value = String(viewDay().opening);
  updateComputed();
});

els.counted.addEventListener('input', () => {
  const res = parseBalanceMoney(els.counted.value);
  if (!res.ok) {
    els.counted.setAttribute('aria-invalid', 'true');
    els.reconError.textContent = 'Counted cash: ' + res.error;
    els.reconError.hidden = false;
    return;
  }
  els.counted.removeAttribute('aria-invalid');
  els.reconError.hidden = true;
  els.reconError.textContent = '';
  if (res.empty) {
    const day = peekDay(currentDay);
    if (day) {
      day.counted = null;
      pruneDayIfEmpty(currentDay);
      saveData();
    }
  } else {
    const day = ensureDay(currentDay);
    if (day) {
      day.counted = res.value;
      saveData();
    }
  }
  updateComputed();
});

els.counted.addEventListener('change', () => {
  const res = parseBalanceMoney(els.counted.value);
  if (!res.ok) {
    showToast('Counted cash was not changed — use numbers only.', { error: true });
  }
  els.reconError.hidden = true;
  els.counted.removeAttribute('aria-invalid');
  const day = peekDay(currentDay);
  els.counted.value = day && day.counted != null ? String(day.counted) : '';
  updateComputed();
});

/* ---------- form + list events ---------- */
els.txType.addEventListener('change', () => applyTypeUI(true));
els.txAmount.addEventListener('input', () => {
  els.amountError.hidden = true;
  els.formError.hidden = true;
  els.txAmount.removeAttribute('aria-invalid');
  updatePreview();
});
els.txFee.addEventListener('input', () => {
  els.feeError.hidden = true;
  els.formError.hidden = true;
  els.txFee.removeAttribute('aria-invalid');
  updatePreview();
});
els.txFeeCash.addEventListener('change', () => {
  updatePreview();
});
els.form.addEventListener('submit', handleSubmit);
els.txCancel.addEventListener('click', () => {
  resetForm();
  renderList();
  els.txAmount.focus();
});

els.txList.addEventListener('click', (event) => {
  const btn = event.target.closest('button');
  if (!btn) return;
  if (btn.dataset.edit) startEdit(btn.dataset.edit);
  else if (btn.dataset.delete) {
    pendingDeleteId = btn.dataset.delete;
    renderList();
  } else if (btn.dataset.cancelDelete) cancelDelete(btn.dataset.cancelDelete);
  else if (btn.dataset.confirmDelete) confirmDelete(btn.dataset.confirmDelete);
});

/* ---------- day navigation ---------- */
function setCurrentDay(key) {
  if (!validDateKey(key)) return;
  if (key !== currentDay) {
    editingId = null;
    pendingDeleteId = null;
    resetForm();
  }
  currentDay = key;
  renderDay();
}

els.prevDay.addEventListener('click', () => setCurrentDay(addDays(currentDay, -1)));
els.nextDay.addEventListener('click', () => setCurrentDay(addDays(currentDay, 1)));
els.todayBtn.addEventListener('click', () => setCurrentDay(todayKey()));
els.dayDate.addEventListener('change', () => {
  if (validDateKey(els.dayDate.value)) setCurrentDay(els.dayDate.value);
  else els.dayDate.value = currentDay;
});

/* ---------- tabs ---------- */
function switchView(view) {
  const showHistory = view === 'history';
  activeView = showHistory ? 'history' : 'day';
  els.tabDay.setAttribute('aria-selected', String(!showHistory));
  els.tabHistory.setAttribute('aria-selected', String(showHistory));
  els.tabDay.tabIndex = showHistory ? -1 : 0;
  els.tabHistory.tabIndex = showHistory ? 0 : -1;
  els.viewDay.hidden = showHistory;
  els.viewHistory.hidden = !showHistory;

  if (showHistory) {
    if (editingId || pendingDeleteId) {
      editingId = null;
      pendingDeleteId = null;
      resetForm();
    }
    renderHistory();
  } else {
    renderDay();
  }
}

els.tabDay.addEventListener('click', () => switchView('day'));
els.tabHistory.addEventListener('click', () => switchView('history'));
document.querySelector('.tabs').addEventListener('keydown', (event) => {
  const tabs = [els.tabDay, els.tabHistory];
  const idx = tabs.indexOf(document.activeElement);
  if (idx === -1) return;
  let next = null;
  if (event.key === 'ArrowRight') next = (idx + 1) % tabs.length;
  else if (event.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = tabs.length - 1;
  if (next == null) return;
  event.preventDefault();
  tabs[next].focus();
  switchView(next === 0 ? 'day' : 'history');
});

els.historyList.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-open-day]');
  if (!btn) return;
  const key = btn.dataset.openDay;
  if (!validDateKey(key)) return;
  editingId = null;
  pendingDeleteId = null;
  resetForm();
  currentDay = key;
  switchView('day');
  els.tabDay.focus();
  if (window.scrollTo) window.scrollTo(0, 0);
});

/* ---------- CSV export ---------- */
function csvCell(value) {
  const s = String(value == null ? '' : value);
  if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function csvNoteCell(note) {
  const s = String(note || '');
  // Stop spreadsheet formula injection from free-text notes.
  return csvCell(/^[=+\-@\t\r]/.test(s) ? "'" + s : s);
}

function txCsvRow(key, tx) {
  const cfg = TYPES[tx.type];
  return [
    csvCell(key),
    csvCell(fmtTime(tx.at)),
    csvCell(cfg.label),
    tx.amount.toFixed(2),
    tx.fee.toFixed(2),
    tx.feeCash ? 'yes' : 'no',
    csvNoteCell(tx.note),
    txCashEffect(tx).toFixed(2),
    txProfit(tx).toFixed(2),
  ].join(',');
}

function exportCsv(keys, filename) {
  const rows = ['Date,Time,Type,Amount,Fee,Fee in cash,Note,Cash effect,Profit effect'];
  let count = 0;
  for (const key of keys) {
    const day = peekDay(key);
    if (!day) continue;
    for (const tx of day.transactions) {
      rows.push(txCsvRow(key, tx));
      count += 1;
    }
  }
  if (!count) {
    showToast('No transactions to export.', { error: true });
    return;
  }
  downloadFile(filename, '\uFEFF' + rows.join('\r\n') + '\r\n', 'text/csv;charset=utf-8');
  showToast('CSV exported.');
}

els.btnCsv.addEventListener('click', () => exportCsv([currentDay], 'posbook-' + currentDay + '.csv'));
els.btnCsvAll.addEventListener('click', () => exportCsv(recordedKeys(), 'posbook-all-' + todayKey() + '.csv'));

/* ---------- backup / restore / erase ---------- */
els.btnBackup.addEventListener('click', () => {
  const payload = {
    app: 'posbook',
    version: 1,
    exportedAt: new Date().toISOString(),
    days: data.days,
  };
  downloadFile('posbook-backup-' + todayKey() + '.json', JSON.stringify(payload, null, 2) + '\n', 'application/json');
  showToast('Backup downloaded.');
});

function showRestoreError(detail) {
  openDialog({
    title: "Couldn't restore backup",
    text: 'This file was not restored: ' + detail + '.',
    confirmLabel: 'Close',
    showCancel: false,
  });
}

els.btnRestore.addEventListener('click', () => els.restoreFile.click());
els.restoreFile.addEventListener('change', () => {
  const file = els.restoreFile.files && els.restoreFile.files[0];
  els.restoreFile.value = '';
  if (!file) return;
  if (file.size > MAX_BACKUP_BYTES) {
    showRestoreError('the file is larger than 5 MB');
    return;
  }
  file.text().then((text) => {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      showRestoreError('it is not valid JSON');
      return;
    }
    const res = parseBackup(parsed);
    if (!res.ok) {
      showRestoreError(res.error);
      return;
    }
    const curDays = recordedKeys().length;
    openDialog({
      title: 'Restore backup?',
      text: 'This replaces the current book (' + curDays + (curDays === 1 ? ' day' : ' days') +
        ') with the backup (' + res.dayCount + (res.dayCount === 1 ? ' day' : ' days') + ', ' +
        res.txCount + (res.txCount === 1 ? ' transaction' : ' transactions') + '). This can\'t be undone.',
      confirmLabel: 'Replace data',
      danger: true,
      onConfirm: () => {
        data = { version: 1, days: res.days };
        editingId = null;
        pendingDeleteId = null;
        resetForm();
        saveData();
        renderAll();
        showToast('Backup restored.');
      },
    });
  }).catch(() => showRestoreError('the file could not be read'));
});

els.btnErase.addEventListener('click', () => {
  const keys = recordedKeys();
  if (!keys.length) {
    showToast('Nothing to erase.');
    return;
  }
  let txCount = 0;
  for (const key of keys) txCount += peekDay(key).transactions.length;
  openDialog({
    title: 'Erase all data?',
    text: 'This permanently removes ' + keys.length + (keys.length === 1 ? ' recorded day' : ' recorded days') +
      ' and ' + txCount + (txCount === 1 ? ' transaction' : ' transactions') +
      ' from this browser. Download a Backup first if you might need it.',
    confirmLabel: 'Erase everything',
    danger: true,
    onConfirm: () => {
      data = { version: 1, days: {} };
      editingId = null;
      pendingDeleteId = null;
      resetForm();
      saveData();
      renderAll();
      showToast('All data erased.');
    },
  });
});

/* ---------- dialog events ---------- */
els.dialogConfirm.addEventListener('click', () => {
  const action = dialogAction;
  dialogAction = null;
  els.dialog.close();
  if (action) action();
});
els.dialogCancel.addEventListener('click', () => {
  dialogAction = null;
  els.dialog.close();
});
els.dialog.addEventListener('close', () => {
  dialogAction = null;
  els.dialogConfirm.classList.remove('danger');
});
els.dialog.addEventListener('click', (event) => {
  if (event.target === els.dialog) {
    dialogAction = null;
    els.dialog.close();
  }
});

/* ---------- init ---------- */
loadData();
resetForm();
renderAll();
