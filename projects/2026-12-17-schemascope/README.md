# SchemaScope

**See the shape of your database — and what is wrong with it.**

Paste your `CREATE TABLE` statements. SchemaScope draws the ER diagram,
then reviews the schema the way a careful engineer would: every table needs
a primary key, every foreign key needs an index, a `UNIQUE` column that is
still nullable will happily accept two NULLs, and money in a `FLOAT` is
money you will lose.

Everything runs in the browser. The schema is never uploaded and never
stored on disk.

Live: <https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-17-schemascope/index.html>

## The idea

Every backend project starts with a schema, and every schema starts with
mistakes nobody notices until production. The SQL is right — it runs, the
tables exist, the demo works — and then:

- a table has no primary key, so a duplicate row lands in it;
- a foreign key has no index, so every join scans the table;
- a `UNIQUE` email column is nullable, so two accounts arrive with no email;
- the balance is a `FLOAT`, so the totals drift by a kobo a week.

SchemaScope reads the DDL you already have and tells you those things in
ten seconds, before the database is created.

## What it does

- **Paste the DDL, drop a `.sql` file, or load one of three samples** — a
  clean commerce schema, a point-of-sale schema with a few soft problems,
  and a deliberately messy legacy schema.
- **A real DDL parser**, not a regex over the file. It reads
  `CREATE TABLE` (with `IF NOT EXISTS`, schema-qualified and quoted names),
  column constraints (`PRIMARY KEY`, `NOT NULL`, `UNIQUE`, `DEFAULT`,
  `REFERENCES`, `CHECK`, `AUTO_INCREMENT`, `GENERATED ... AS IDENTITY`),
  table constraints (`PRIMARY KEY (...)`, `UNIQUE (...)`,
  `FOREIGN KEY (...) REFERENCES ...`, `CHECK (...)`), `ALTER TABLE ... ADD
  CONSTRAINT`, `CREATE INDEX`, `CREATE VIEW`, `CREATE TABLE ... AS SELECT`,
  and `--` plus `/* */` comments.
- **An ER diagram on a canvas** — one box per table with the columns, their
  types, `PK` and `FK` marks; relationship lines labelled `1:N` or `1:1`.
  Drag to pan, scroll or use the buttons to zoom, **Fit** shows the whole
  diagram, **Reset layout** re-runs the layout.
- **Click a table** to select it — the box and its relationships highlight,
  everything else dims, and the detail panel lists the columns, the
  indexes and the references.
- **Twelve real checks**, each with a severity, the table and column it
  belongs to, and the fix:
  - a table with **no primary key**;
  - a **foreign key pointing at a table that does not exist**;
  - a **foreign key column with no index**;
  - a **UNIQUE constraint that still accepts NULLs**;
  - **money in `FLOAT`/`DOUBLE`/`REAL`**;
  - **mixed column naming** (`camelCase` in one table, `snake_case` in
    another);
  - a table with **no `created_at`** or **no `updated_at`**;
  - **engine-specific types** (`JSONB`, `SERIAL`, `ENUM`, `DATETIME2`,
    `TINYTINT(1)`, `LONGTEXT`, `AUTO_INCREMENT`) — it says which engine it
    assumes;
  - a **duplicate column name** in one table;
  - a **table wider than 30 columns**;
  - an **unbounded `TEXT` column used as a foreign key**;
  - a table with **no index other than its primary key**.
- **A score out of 100** with a letter grade, the error/warning/info
  counts, and the top three things to fix first. The score is computed
  from the findings — it is not a label.
- **Exports that work:** **Download diagram** writes a PNG of the diagram,
  **Copy report** puts the Markdown review on the clipboard, **Download
  report** writes the same report as `.md`.
- **A table list** with the column count and the number of findings per
  table. Views are listed separately.
- Impossible states — no schema, an unterminated `CREATE TABLE`, a file
  with no tables — give a readable inline message, never a blank page and
  never a crash.
- `localStorage` keeps only the last sample id — **never the pasted DDL**.

## Files

```
index.html   the page
style.css    the dark gallery styling
script.js    the parser, the checks, the diagram and the exports
samples.js   the three built-in sample schemas
meta.json    gallery metadata
```

## Run it

Open `index.html` straight from disk — it works from `file://` with no
build step, no server and no dependencies.

```bash
python3 -m http.server 8123 --bind 127.0.0.1
# then open http://127.0.0.1:8123/projects/2026-12-17-schemascope/index.html
```

## Privacy

The DDL is parsed in the page with the browser's own JavaScript. It is
never uploaded, and it is never written to `localStorage` — the only thing
kept between visits is the id of the sample you last loaded.

---

A daily build by Adeyanju Adeola — 2026-12-17.
