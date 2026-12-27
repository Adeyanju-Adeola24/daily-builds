# habitheat

Track daily habits and see your consistency as a 12-week heatmap. Add up to 12 habits, tick them off each day, and tap any square in the heatmap to see or fill in that day.

Single self-contained `index.html`. Zero dependencies, no network calls, runs from `file://` and from GitHub Pages.

## Live

https://adeyanju-adeola24.github.io/daily-builds/projects/2026-12-27-habitheat/index.html

## How to use

1. Type a habit, press **Add habit** (or tap a suggestion chip). Up to 12 habits, 40 characters each.
2. Tick habits in the **Today** list. Each row shows that habit's current streak.
3. The **Last 12 weeks** heatmap shades each day by how many habits you completed: darker orange means more done, full orange means every habit done that day.
4. Tap any square to open **Selected day** and tick or untick habits for that past day. **Back to today** returns.
5. Stats: today's progress, current streak, best streak, and 30-day completion rate. A streak counts consecutive days where every habit was done.
6. Remove a habit with its ✕ button (it is removed from history too). **Clear all data** asks for a second tap before wiping everything.

State is saved in `localStorage` under `habitheat:v1` — nothing leaves the browser.

## Details

- Heatmap grid is 12 weeks × 7 days, Sunday to Saturday, ending with the current week.
- Future days in the current week are blank and disabled.
- Streaks still count if today is not finished yet (they end yesterday until you complete today).
- Corrupt or partial stored data is ignored safely.
- Works at 320px wide; the heatmap scrolls horizontally if needed inside its own container.
- Reduced-motion preference respected; checkboxes, buttons and cells are keyboard operable with visible focus.
