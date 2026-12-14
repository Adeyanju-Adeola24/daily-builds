# Join Lab

Learn SQL JOINs by watching them happen.

Daily build for **14 December 2026**.

## Use it

Open `index.html` in a browser — no build step, no server, no network calls.
Works from `file://` and from GitHub Pages.

1. Pick a dataset, pick a join type, pick the two key columns.
2. Press **Next match**. The page tests the first left row against every
   right row, shows you which ones matched, and adds the matching pairs to
   the result table.
3. Keep stepping until the join is finished — or press **Play** and watch it
   run.
4. Read the SQL that produced what you just saw, and copy it.

## What it shows you

- **The two source tables**, side by side, with the row being tested
  highlighted and every right row marked **✓ matches** or **✗ no match**.
- **The result table**, filling in as you step. Matched rows are green; rows
  padded with `NULL` by an outer join are amber.
- **Counts** — left rows, right rows, matched pairs, result rows so far, and
  the right rows that matched nothing (the records an INNER JOIN drops
  without telling you).
- **The SQL**, updated live with your join type and key columns:
  ```sql
  SELECT c.name, o.total
  FROM customers AS c
  INNER JOIN orders AS o
    ON c.id = o.customer_id
  ```
- **A "watch for" panel** that changes with the join type — what an INNER
  JOIN silently drops, what a LEFT JOIN turns into `NULL`, how a RIGHT JOIN
  is a LEFT JOIN with the tables swapped, when a FULL OUTER is the right
  tool, and why a CROSS JOIN can melt a database.

## Join types

| Type | Keeps | NULL-padded rows |
|---|---|---|
| `INNER` | only matching pairs | none |
| `LEFT` | every left row | left rows with no match |
| `RIGHT` | every right row | right rows with no match |
| `FULL OUTER` | every row on both sides | both sides |
| `CROSS` | every possible pair | none |

## Datasets

- **Customers × Orders** — five customers, six orders. One customer has
  three orders, one order belongs to a customer who does not exist.
- **Students × Courses** — three students, five course records. One student
  sits SQL twice, which is where a join multiplies rows, and one record
  points at a student who does not exist.
- **Products × Order Items** — three products, four order lines. One line
  points at a deleted product, so it never joins.

## Edit the data

Every cell in either table is editable. Change a key value and the join
re-runs on the new data — break one link and watch an INNER JOIN drop a row
the moment you do it.

## Privacy

There is no `fetch`, no CDN, no analytics and no API key. The only thing
written to `localStorage` is the last dataset you opened and the last join
type you chose.

## Technical notes

- Dark palette matching the Daily Builds gallery, responsive from 320px with
  no horizontal scroll, `prefers-reduced-motion` respected.
- Zero dependencies. `index.html` + `style.css` + `script.js`.

## Files

| File | What it is |
|---|---|
| `index.html` | Markup: toolbar, controls, the two source tables, the step panel, the result and the SQL |
| `style.css` | Dark palette, controls, table states (current, hit, miss, null-padded) |
| `script.js` | The three datasets, the join planner, the stepper, the SQL writer |
| `meta.json` | Gallery metadata |
