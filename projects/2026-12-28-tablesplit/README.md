# tablesplit

Split a restaurant or shared bill by **what each person actually had** — not by an equal headcount.

Add people, add receipt items (name, unit price, quantity) and tap who shared each item. Add service charge % and an optional tip. Then see each person's items subtotal, their share of service and tip, a total rounded to the nearest naira, and a minimal "who pays whom" list to settle up.

## Use it

Open `index.html` in a browser — no build step, no server, no network. It runs from `file://` and on GitHub Pages.

1. Add or rename people in **People**.
2. In **Receipt**, add each item with its unit price and quantity, then pick who shared it (tap names, or **Everyone**).
3. Set **Service charge %** and **Tip (₦)** in **Extras**.
4. In **The split**, enter what each person has already paid — or tap **paid all** on the person who covered the bill. The **Settle up** box lists the transfers needed.

Every change is saved in `localStorage` (key `tablesplit:v1`) on this device only. **Load example** restores the sample bill; **Reset bill** clears everything.

## How the maths works

- Each item's total (unit price × quantity) is split equally among the people who shared it. All calculations use integer kobo, so there are no floating-point money errors.
- Service charge and tip are apportioned in proportion to each person's items subtotal.
- Each person's total is rounded to the nearest naira using largest-remainder rounding, so the displayed totals always add up to the bill total.
- Settlement is greedy: the largest debtor pays the largest creditor first until everyone is settled. If payments recorded do not match the bill, a shortfall/overpaid note explains the gap.
- Changing a name, item, price, quantity, share selection, service or tip recalculates immediately.

## Checks

- 132 Playwright checks: sample totals and transfers, kobo arithmetic, rounding (₦100 split three ways = 34/33/33), add/remove people and items, duplicate-name suffixing, inline validation for empty names/prices/quantities/no sharers/bad service/tip/paid values, paid-all and all-settled states, copy summary, localStorage restore + corrupt fallback, reset/example, 0 console errors, no external requests, no horizontal overflow at 320–1280px.

## Files

- `index.html` — the whole app (HTML, CSS, JS; no dependencies)
- `meta.json` — gallery metadata
