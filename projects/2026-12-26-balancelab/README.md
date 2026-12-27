# balancelab

Balance chemical equations in the browser. Type an unbalanced equation — for example `Fe + O2 -> Fe2O3` — and get the smallest whole-number coefficients, an element-by-element atom tally, and the working (one atom-count equation per element).

Single self-contained `index.html`. Zero dependencies, no network calls, runs from `file://` and from GitHub Pages.

## Live

https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-26-balancelab/index.html

## How to use

1. Type an equation in the box and press **Balance it** (or Enter). Any of `->`, `→`, `=>` or `=` works as the arrow.
2. State symbols such as `(s)`, `(l)`, `(g)` and `(aq)` are accepted and ignored.
3. Formulas support element symbols, numeric subscripts, nested brackets (`Ca(OH)2`, `Al2(SO4)3`) and hydrates (`CuSO4·5H2O`).
4. Leading coefficients in your input are allowed: if they already balance you get **Already balanced ✓**; if they share a common factor it tells you and shows the simplest form.
5. Use the preset chips for worked exam examples, or **Copy balanced equation** to paste the result.
6. The last valid equation is kept in `localStorage` (`balancelab:v1`).

## How it solves

- Each formula is parsed into element counts: brackets are multiplied out, hydrate parts become their own counts, subscripts multiply.
- Each element gives one linear equation: total atoms on the left = total atoms on the right.
- The system is put into reduced row-echelon form using exact `BigInt` fractions — no floating-point error.
- The null-space basis gives all solutions; a single basis vector is scaled to the smallest positive whole numbers. If there is more than one independent solution, a bounded integer search picks the smallest positive whole-number one.
- The answer is verified by recomputing both sides before it is shown.

## Readable errors

- Missing arrow, more than one arrow, or an empty side
- Empty term from a stray `+`
- Unknown element or stray lowercase letter, unexpected character, unexpected number
- Unclosed `(`, unmatched `)`, empty brackets, subscript or multiplier of `0`
- An element that appears only on one side (names the element and side)
- No positive whole-number solution

## Tests

Verified with a Playwright script: preset equations, already-balanced and non-simplest inputs, hydrates, state symbols, hard redox equations, every error case above, copy button, `localStorage` restore, and no horizontal overflow at 320 / 390 / 768 / 1280 px with zero console errors and zero network requests.
