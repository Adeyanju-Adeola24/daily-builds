# API Docs

Turn an OpenAPI or Swagger file into a reference you can actually read.

Daily build for **13 December 2026**.

## Use it

Open `index.html` in a browser — no build step, no server, no network calls.
Works from `file://` and from GitHub Pages.

1. Drop an OpenAPI 3 or Swagger 2 file anywhere on the page, or use
   **Open file…**, or paste the document into the **Paste spec** panel.
2. Every endpoint appears in the sidebar, grouped by tag.
3. Click an endpoint to jump to it: parameters, request body, responses,
   the auth scheme and a `curl` command you can copy.
4. Use the search box and the method chips to narrow the list.

Two sample documents ship with the page: **OpenAPI 3 sample** (a ledger API)
and **Swagger 2 sample** (a task queue). The same files are in `samples/` if
you want to drag one in.

## What it shows you

- **Every endpoint, grouped by tag** — method badge, path and one-line summary
  in the sidebar, with the full operation on the page.
- **Parameters** — path, query, header and cookie parameters in one table,
  with the type, whether it is required, the example value and the description.
- **Request body** — the schema flattened into a field table: name, type,
  required, example, default, enum and description. Nested objects and arrays
  of objects are indented, so `customer.address.city` is visible as its own row.
- **Responses** — every status code with its description and its response
  schema, shown the same way as the request body.
- **Authentication** — the security scheme for each operation: bearer token,
  basic auth, API key in a header, query or cookie, OAuth 2.0 — spelled out
  with the scopes it needs.
- **A copyable `curl` command** — built from the real server URL and path, with
  the example value of every required path and query parameter, the auth
  header and a JSON body generated from the request schema.
- **Example values** — the spec's own `example` or `examples` are used when
  they exist; otherwise a sane placeholder is generated from the type, the
  format and the field name (`email` becomes `user@example.com`, a `date`
  becomes `2026-01-01`, and so on).

## Schema handling

`type`, `format`, `enum`, `default`, `items`, `properties`, `required`,
`$ref`, nested objects, arrays of objects, and `oneOf` / `anyOf` / `allOf`
rendered as a readable "one of" list rather than a crash.

`$ref` is resolved for local references only — `#/components/schemas/...` in
OpenAPI 3 and `#/definitions/...` in Swagger 2 — which is where every real
reference lives. A self-referencing schema stops at three levels instead of
looping forever.

## Both formats, and YAML too

- **OpenAPI 3.x** — servers, components, security schemes, request bodies,
  `content` with a media type, and per-operation `security`.
- **Swagger 2.0** — `host` + `basePath` + `schemes` for the base URL,
  `definitions`, `securityDefinitions`, `body` parameters, and `schema` on a
  response.
- **YAML** — a small parser handles the subset OpenAPI files actually use:
  nested maps, lists, quoted and unquoted scalars, inline flow collections,
  comments and block scalars. JSON is parsed with `JSON.parse`.

## When a spec is broken

An unreadable file shows a readable error naming the problem — invalid JSON,
invalid YAML, or a document with no `openapi` and no `swagger` key — in the
panel where you loaded it. Nothing crashes and the page never goes blank.

## Privacy

There is no `fetch`, no CDN, no analytics and no API key. The only thing
written to `localStorage` is the last spec you read and the last method
filter you set.

## Technical notes

- Dark palette matching the Daily Builds gallery, responsive from 320px with
  no horizontal scroll, `prefers-reduced-motion` respected.
- Zero dependencies. `index.html` + `style.css` + `script.js` + `samples.js`.
- Method badges are colour-coded: green GET, amber POST, blue PUT, violet
  PATCH, red DELETE.

## Files

| File | What it is |
|---|---|
| `index.html` | Markup: toolbar, paste panel, sidebar, endpoint area |
| `style.css` | Dark palette, layout, method badges, tables, response cards |
| `script.js` | YAML subset parser, OpenAPI/Swagger normaliser, renderers, filters |
| `samples.js` | The two built-in sample documents |
| `samples/openapi3.json` | The OpenAPI 3 sample as a file you can drag in |
| `samples/swagger2.json` | The Swagger 2 sample as a file you can drag in |
| `meta.json` | Gallery metadata |
