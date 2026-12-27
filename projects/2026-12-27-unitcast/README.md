# unitcast

Quick unit converter for eight categories — length, mass, temperature, time, area, volume, speed and data — with every unit in the category listed at once.

Single self-contained `index.html`. Zero dependencies, no network calls, runs from `file://` and from GitHub Pages.

## Live

https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-27-unitcast/index.html

## How to use

1. Pick a category chip. Each category opens with a sensible pair (m → km, kg → lb, °C → °F, h → min, m² → ft², L → US gal, km/h → mph, GB → MB).
2. Type an amount and choose **From** and **To**. The big result and the full **All units** table update instantly.
3. **⇄** swaps the units and carries the current result over as the new amount.
4. **Copy result** copies the formatted value and symbol.
5. Last category, units and amount are saved in `localStorage` (`unitcast:v1`).

## Details

- Length: m, km, cm, mm, mi, yd, ft, in, nmi
- Mass: kg, g, mg, t, lb, oz, st
- Temperature: °C, °F, K (negative values allowed; below absolute zero is rejected)
- Time: ms, s, min, h, day, week
- Area: m², km², cm², ha, acre, ft², in², mi²
- Volume: L, mL, m³, cm³, US gal, US qt, US pt, US fl oz, US cup
- Speed: m/s, km/h, mph, knot, ft/s
- Data: B, bit, decimal KB/MB/GB/TB and binary KiB/MiB/GiB
- Uses exact standard factors (1 in = 2.54 cm, 1 lb = 0.45359237 kg, 1 mi = 1609.344 m, etc.) and rounds display to 10 significant digits.
- Readable errors for empty or non-numeric input, negative values outside temperature, and below-absolute-zero temperatures.
- Responsive down to 320px; the units table scrolls horizontally inside its own container.
