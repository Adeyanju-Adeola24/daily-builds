# uptime-api

Zero-dependency Node.js HTTP API that wraps uptime monitoring results for programmatic access.

## Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Service health check |
| `/status?host=<url>` | GET | Latest status for a monitored host |
| `/history?host=<url>` | GET | Flip history (up→down/down→up) for a host |
| `/results` | POST | Ingest statuspage results (batch) |

## Usage

```bash
# Start the server
npm start

# Check a host's status
curl "http://localhost:4124/status?host=https://example.com/"

# Get flip history
curl "http://localhost:4124/history?host=https://example.com/"

# Ingest results (from statuspage dashboard)
curl -X POST "http://localhost:4124/results" \
  -H "Content-Type: application/json" \
  -d '{"https://example.com/":[{"host":"example.com","url":"https://example.com/","status":"up","reachable":true,"responseTime":120,"checkedAt":"2026-12-22T08:00:00Z"}]}'
```

## Files

- `src/server.js` — HTTP API server
- `test/server.test.js` — Tests (all passing)
- `config/assets.json` — Example target configuration
- `scripts/build-docs.mjs` — Documentation generator

## License

MIT
