# FE-063: Add Recharts and one reusable bar chart

- **Status:** todo
- **Priority:** 3 (5 = very important … 1 = can hold; see [../README.md](../README.md#priority))
- **Workspace:** frontend
- **Epic:** [EPIC-002: Expenses](../../Epics/EPIC-002-expense-tracking-telegram.md) §5.7
- **Assigned agent / harness / model:**
- **Depends on:** none
- **Can run in parallel with:** every other ticket of this epic
- **PR target:** `feat/expenses-frontend`. Branch from it and open the pull request against it, never against `main`
- **Review size:** ~130 lines, 4 files plus tests, ~15 min

## Goal

The app has one bar chart component that looks like the rest of the app, in light and dark.

## Why this ticket exists

A chart library brings its own look. This ticket settles style, themes, size and accessibility once, with made-up data, so the real graphs only pass in numbers.

## Read first

- `DESIGN.md`: The Two Inks Rule, The Line Ink Rule, The Flat Plate Rule, Motion.
- The design: [notes](../../Epics/assets/EPIC-002-design/README.md), [dark](../../Epics/assets/EPIC-002-design/dashboard-dark.png), [light](../../Epics/assets/EPIC-002-design/dashboard-light.png) and [phone](../../Epics/assets/EPIC-002-design/dashboard-phone.png). All three graphs on it use this one component.
- `web/src/index.css`: `--color-chart-1` is mapped in the theme, but `--chart-1` has no value yet.
- The Recharts docs for `BarChart`, `ResponsiveContainer` and `accessibilityLayer`: https://recharts.org/. Check the current names; don't write them from memory.

## Design

- **Pattern:** a facade. Only this folder imports `recharts`.

## Packages

| Package | New? | Used for | Why this one |
|---|---|---|---|
| `recharts` | **new** | Bar charts | 3.11.3, MIT, supports React 19 (npm, checked 2026-12-27). Chosen by Nacho over EvilCharts |

It needs `react-is` as a peer; install the version that matches our React.

## Details

**`web/src/components/chart/BarChart.tsx`** (new), presentational:

```ts
interface BarDatum { readonly key: string; readonly label: string; readonly value: number; readonly note?: string } // note: "so far"
interface BarChartProps {
  readonly data: readonly BarDatum[]
  readonly layout?: 'columns' | 'rows'      // rows = ranked, horizontal
  readonly format: (value: number) => string
  readonly summary: string                  // the text for screen readers
  readonly highlightedKey?: string          // the others use --chart-rest; without it, all use --chart-1
  readonly valueLabels?: 'none' | 'highest' | 'all'
  readonly showScale?: boolean              // the value scale and its grid
  readonly onSelect?: (key: string) => void
}
```

- **Colour:** define `--chart-1` as a light and dark pair in `index.css`, in all three theme blocks. It must differ from the four line inks and the state colours, with at least 3:1 contrast against the card. Record it in `DESIGN.md` as the chart ink. Use the values of `--chart-1` and `--chart-rest` in the design notes: both pass 3:1. If FE-057 already added `--chart-1`, keep it.
- **Style:** flat bars with 4px outer corners, hairline horizontal grid, no vertical grid, muted tabular tick labels, no legend, gradient or shadow.
- **Tooltip:** our popover style, with the label and the formatted value.
- **Keyboard:** the chart is one tab stop. The arrow keys move between bars and show the tooltip, and Enter selects. A month must never add 31 tab stops.
- **Touch:** at 390px a day's bar is about 9px wide, too narrow to hit. A tap anywhere in the plot picks the nearest bar above zero.
- **Accessibility:** `summary` is always in the page, visually hidden, together with a table of the values.
- **Motion:** bars grow over 300 ms, and not at all under `prefers-reduced-motion`.
- **All zeros:** a flat baseline, never a broken scale.

**`web/src/components/chart/ticks.ts`** (new, pure): which labels to show when there isn't room, such as 1, 5, 10… for a month.

**Size:** export it with `React.lazy`, so Recharts loads only with a screen that uses it.

**Preview:** a `devOnly` screen, `#chart-preview`, with a week, a month, ranked rows, all zeros and one very large value. Dev-only screens are already supported in `web/src/lib/screen.ts`.

## Steps

1. Install, and write down the size of the build before and after.
2. The colour pair.
3. The component and the preview screen.
4. Ticks, reduced motion and the text version.

## Tests

- `a month shows a readable number of labels and always the last day`
- `ticks never repeat`
- `an all-zero series has a valid scale`

## Acceptance criteria

- [ ] `recharts` is in its own build file and isn't loaded on `#bills`
- [ ] Only `web/src/components/chart/` imports `recharts`
- [ ] The values can be read without seeing the chart
- [ ] The chart is one tab stop, and a tap between two bars picks the nearest
- [ ] No gradient, glow or line ink
- [ ] Tests pass (`make web-test`) and the build passes (`make web-build`)
- [ ] The pull request says that the change was not checked in a browser, unless Nacho asked for it
- [ ] The diff stays within the review size above, or the ticket was split

## How to verify by hand

1. `make web-dev`, open `#chart-preview`, and look at it in light and dark and at phone width.
2. Turn on reduced motion and reload.
3. Tab into the chart and use the arrow keys.

## Review guide

1. `index.css`: a value in all three theme blocks?
2. `BarChart.tsx`: any Recharts type in the props? There shouldn't be.
3. The build sizes in the notes.

Should *not* be in the diff: expenses data.

## Out of scope

- Real data → [FE-064-show-spending-by-day](FE-064-show-spending-by-day.md).

## Notes / log
