import assert from 'node:assert/strict';
import http from 'node:http';
import { listen, close, server } from '../src/server.js';

let PORT = 0;

async function req(method, pathname, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const r = http.request({
      hostname: '127.0.0.1', port: PORT, method, path: pathname,
      headers: data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}
    }, (res) => {
      let chunks = '';
      res.on('data', (c) => chunks += c);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: chunks }));
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

(async () => {
  const addr = await listen(0, '127.0.0.1');
  PORT = addr.port;

  // /health
  const h = await req('GET', '/health');
  assert.strictEqual(h.status, 200, 'health 200');
  const hj = JSON.parse(h.body);
  assert.ok(hj.ok, 'health ok');
  assert.strictEqual(hj.service, 'uptime-api');

  // GET /status with no host -> 400
  const noHost = await req('GET', '/status');
  assert.strictEqual(noHost.status, 400, 'no host -> 400');
  const noHostJ = JSON.parse(noHost.body);
  assert.ok(noHostJ.error && noHostJ.error.code === 'missing-host');

  // POST /results with data
  const postRes = await req('POST', '/results', {
    'https://example.com/': [
      { host: 'example.com', url: 'https://example.com/', status: 'up', reachable: true, responseTime: 120, checkedAt: new Date().toISOString() },
      { host: 'example.com', url: 'https://example.com/', status: 'down', reachable: true, responseTime: 9999, checkedAt: new Date().toISOString() },
    ],
    'https://google.com/': [
      { host: 'google.com', url: 'https://google.com/', status: 'up', reachable: true, responseTime: 80, checkedAt: new Date().toISOString() },
    ],
  });
  assert.strictEqual(postRes.status, 200, 'POST /results 200');
  const postJ = JSON.parse(postRes.body);
  assert.ok(postJ.ok, 'post ok');
  assert.strictEqual(postJ.ingested, 2, '2 hosts ingested');

  // GET /status for example.com (should be down - last entry)
  const status = await req('GET', '/status?host=https://example.com/');
  assert.strictEqual(status.status, 200, 'status 200');
  const statusJ = JSON.parse(status.body);
  assert.strictEqual(statusJ.status, 'down', 'example.com is down');
  assert.strictEqual(statusJ.host, 'https://example.com/');

  // GET /status for google.com (should be up)
  const statusGoogle = await req('GET', '/status?host=https://google.com/');
  assert.strictEqual(statusGoogle.status, 200, 'status google 200');
  const statusGoogleJ = JSON.parse(statusGoogle.body);
  assert.strictEqual(statusGoogleJ.status, 'up', 'google.com is up');

  // GET /history for example.com (should have 1 flip: up->down)
  const hist = await req('GET', '/history?host=https://example.com/');
  assert.strictEqual(hist.status, 200, 'history 200');
  const histJ = JSON.parse(hist.body);
  assert.ok(histJ.count >= 1, 'at least 1 history entry');
  assert.ok(histJ.history.some((h) => h.oldStatus === 'up' && h.newStatus === 'down'), 'flip recorded');

  // GET /history with no host -> 400
  const noHostHist = await req('GET', '/history');
  assert.strictEqual(noHostHist.status, 400, 'no host history -> 400');

  // Unknown endpoint -> 404
  const unk = await req('GET', '/nope');
  assert.strictEqual(unk.status, 404, 'unknown endpoint 404');

  await close();
  console.log('All uptime-api tests passed.');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
