/* =====================================================================
   src/server.js — uptime-api HTTP API server.
   
   Zero dependencies — Node.js built-ins only (node:http, node:fs).
   
   Endpoints:
     GET  /health                                service health check
     GET  /status?host=<url>                     latest status for a host
     GET  /history?host=<url>                    flip history for a host
     POST  /results                              ingest statuspage results
   ===================================================================== */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.join(process.cwd(), 'data');
const RESULTS_FILE = path.join(DATA_DIR, 'results.json');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');
const DEFAULT_PORT = 4124;

function ensureDataDir() {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (err) { /* ignore */ }
}

function readJsonFile(file, fallback) {
  try {
    const raw = fs.readFileSync(file, 'utf8');
    return raw ? JSON.parse(raw) : fallback;
  } catch (err) {
    return fallback;
  }
}

function writeJsonFile(file, data) {
  try {
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
  } catch (err) { /* ignore */ }
}

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'x-content-type-options': 'nosniff',
  });
  res.end(body);
}

function error(res, status, code, message) {
  json(res, status, { error: { code, message } });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '', 'http://uptime-api.local');
    const pathname = url.pathname;
    const params = url.searchParams;

    /* ---------- GET /health ---------- */
    if (req.method === 'GET' && pathname === '/health') {
      return json(res, 200, { ok: true, service: 'uptime-api', version: '1.0.0' });
    }

    /* ---------- GET /status ---------- */
    if (req.method === 'GET' && pathname === '/status') {
      const host = params.get('host');
      if (!host) return error(res, 400, 'missing-host', 'host query parameter is required');

      ensureDataDir();
      const results = readJsonFile(RESULTS_FILE, {});
      const entries = results[host];
      if (!entries || entries.length === 0) {
        return error(res, 404, 'no-data', 'No status data for host: ' + host);
      }

      const latest = entries[entries.length - 1];
      return json(res, 200, {
        host,
        url: latest.url || host,
        status: latest.status || 'unknown',
        reachable: latest.reachable !== false,
        responseTime: latest.responseTime || null,
        checkedAt: latest.checkedAt || null,
      });
    }

    /* ---------- GET /history ---------- */
    if (req.method === 'GET' && pathname === '/history') {
      const host = params.get('host');
      if (!host) return error(res, 400, 'missing-host', 'host query parameter is required');

      ensureDataDir();
      const history = readJsonFile(HISTORY_FILE, []);
      const filtered = history.filter((h) => h.url === host || h.host === host);
      return json(res, 200, {
        host,
        count: filtered.length,
        history: filtered.slice(-50),
      });
    }

    /* ---------- POST /results ---------- */
    if (req.method === 'POST' && pathname === '/results') {
      let body = '';
      for await (const chunk of req) body += chunk;

      let parsed;
      try { parsed = JSON.parse(body); } catch (err) {
        return error(res, 400, 'invalid-json', 'Request body is not valid JSON');
      }

      ensureDataDir();
      const results = readJsonFile(RESULTS_FILE, {});
      const history = readJsonFile(HISTORY_FILE, []);

      for (const [urlKey, entries] of Object.entries(parsed)) {
        if (!Array.isArray(entries)) continue;
        if (!results[urlKey]) results[urlKey] = [];

        // Capture last known state before adding new entries
        const existingEntries = results[urlKey];
        let lastKnownState = existingEntries.length
          ? existingEntries[existingEntries.length - 1]
          : null;

        results[urlKey].push(...entries);

        // Detect flips between consecutive entries
        for (const e of entries) {
          if (lastKnownState && lastKnownState.status !== e.status) {
            history.push({
              at: e.checkedAt || new Date().toISOString(),
              host: e.host || urlKey,
              url: urlKey,
              oldStatus: lastKnownState.status,
              newStatus: e.status,
            });
          }
          lastKnownState = e;
        }

        const cutoff = Date.now() - 24 * 60 * 60 * 1000 - 3600000;
        results[urlKey] = results[urlKey].filter(
          (e) => new Date(e.checkedAt).getTime() > cutoff
        );
      }

      writeJsonFile(RESULTS_FILE, results);
      writeJsonFile(HISTORY_FILE, history.slice(-500));
      return json(res, 200, { ok: true, ingested: Object.keys(parsed).length });
    }

    return error(res, 404, 'not-found', 'Unknown endpoint: ' + req.method + ' ' + pathname);
  } catch (err) {
    error(res, 500, 'internal', String(err.message || err));
  }
});

function listen(port, host) {
  return new Promise((resolve) => {
    server.listen(port, host, () => resolve(server.address()));
  });
}

function close() {
  return new Promise((resolve) => server.close(() => resolve()));
}

export { server, listen, close };

if (process.argv[1] && process.argv[1].endsWith('src/server.js')) {
  const port = Number(process.env.PORT || DEFAULT_PORT);
  const h = process.env.HOST || '127.0.0.1';
  listen(port, h).then((addr) => {
    process.stdout.write('uptime-api listening on ' + addr.address + ':' + addr.port + '\n');
  });
}
