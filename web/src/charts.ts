// Charts with Observable Plot. Conventions on this page:
//  - a hollow marker and a dashed segment = the incomplete last month (the data ends part-way through it)
//  - grey = context (stems, non-product stock codes); blue = the values being read
import * as Plot from "@observablehq/plot";
import type { Month } from "./data";
import { gbp, gbpTick, int, monthName, monthShort } from "./format";
import type { Tokens } from "./tokens";

function baseStyle(t: Tokens) {
  return { fontFamily: t.fontFamily, fontSize: t.fontXs, color: t.muted, background: "transparent", overflow: "visible" };
}

function textWidth(s: string, fontPx: number): number {
  return s.length * fontPx * 0.58; // rough average glyph width for a system sans-serif
}

function niceMax(max: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude / 2).find((s) => Math.ceil(max / s) <= 8) ?? magnitude;
  return Math.ceil(max / step) * step;
}

const tipStyle = (t: Tokens) => ({
  fontSize: t.fontSm,
  fill: t.bg,
  stroke: t.muted,
  pathFilter: "none", // Plot adds a drop shadow by default; the design rules ban shadows
});

/** Line through the months: solid between complete months, dashed into the incomplete last month. */
function monthMarks(months: Month[], y: (m: Month) => number, partialLast: boolean, color: string, width: number, t: Tokens) {
  const complete = partialLast ? months.slice(0, -1) : months;
  const last = months[months.length - 1];
  const tail = partialLast && months.length > 1 ? [months[months.length - 2], last] : [];
  return [
    Plot.line(complete, { x: "month", y, stroke: color, strokeWidth: width }),
    tail.length ? Plot.line(tail, { x: "month", y, stroke: color, strokeWidth: width, strokeDasharray: `${width * 2} ${width * 1.5}` }) : null,
    Plot.dot(complete, { x: "month", y, r: width, fill: color }),
    partialLast ? Plot.dot([last], { x: "month", y, r: width + 2, fill: t.bg, stroke: color, strokeWidth: 1.5 }) : null,
  ];
}

export interface RevenueChartInput {
  months: Month[];
  partialLast: boolean;
  /** Months to label on the chart (the highest complete months). */
  highlight: Month[];
  /** Median revenue of the complete months, drawn as a reference line. */
  median: number;
  width: number;
  t: Tokens;
}

export function revenueChart({ months, partialLast, highlight, median, width, t }: RevenueChartInput): Element {
  const narrow = width < 560;
  const yMax = niceMax(Math.max(...months.map((m) => m.revenue)));
  return Plot.plot({
    width,
    height: narrow ? t.chartHeightNarrow : t.chartHeight,
    marginTop: 32,
    marginBottom: 40,
    marginLeft: 56,
    marginRight: narrow ? 16 : 24,
    style: baseStyle(t),
    ariaLabel: "Revenue per month, December 2009 onwards",
    x: { type: "utc", label: null, tickFormat: (d: Date) => monthShort(d), ticks: narrow ? 4 : 8 },
    y: { label: "Revenue per month", labelArrow: "none", domain: [0, yMax], tickFormat: gbpTick, ticks: narrow ? 4 : 6, grid: true },
    marks: [
      Plot.ruleY([0], { stroke: t.muted, strokeWidth: 1 }),
      Plot.ruleY([median], { stroke: t.reference, strokeWidth: t.lineReference, strokeDasharray: "2 3" }),
      Plot.text([median], {
        // In the gap beside the y-axis, so it never collides with the line
        y: (d: number) => d, frameAnchor: "left", dx: -6, text: () => "Median", textAnchor: "end",
        fill: t.reference, fontSize: t.fontXs,
      }),
      ...monthMarks(months, (m) => m.revenue, partialLast, t.accent, t.lineMain, t),
      // Peak labels: right-aligned near the right edge so they never run off a narrow screen
      ...(["middle", "end"] as const).map((anchor) => {
        const nearEnd = (m: Month) => months.indexOf(m) >= months.length - 4;
        return Plot.text(highlight.filter((m) => (anchor === "end") === nearEnd(m)), {
          x: "month", y: "revenue", text: (m: Month) => (narrow ? monthShort(m.month) : monthName(m.month)),
          dy: -14, dx: anchor === "end" ? 6 : 0, textAnchor: anchor,
          fill: t.text, fontSize: t.fontXs, fontWeight: t.weightSemibold,
        });
      }),
      Plot.tip(months, Plot.pointerX({
        x: "month",
        y: "revenue",
        title: (m: Month) =>
          `${monthName(m.month)}${partialLast && m === months[months.length - 1] ? " (incomplete month)" : ""}\n` +
          `Revenue: ${gbp(m.revenue)}\nOrders: ${int(m.orders)}\nAverage order value: ${gbp(m.averageOrderValue)}`,
        ...tipStyle(t),
      })),
    ],
  });
}

export interface SmallMonthlyInput {
  months: Month[];
  partialLast: boolean;
  value: (m: Month) => number;
  label: string;
  format: (v: number) => string;
  tickFormat: (v: number) => string;
  width: number;
  t: Tokens;
}

export function smallMonthlyChart({ months, partialLast, value, label, format, tickFormat, width, t }: SmallMonthlyInput): Element {
  return Plot.plot({
    width,
    height: t.chartSmallHeight,
    marginTop: 20,
    marginBottom: 28,
    marginLeft: 48,
    marginRight: 12,
    style: baseStyle(t),
    ariaLabel: `${label} per month`,
    x: { type: "utc", label: null, tickFormat: (d: Date) => String(d.getUTCFullYear()), ticks: "year" },
    y: { label: null, domain: [0, niceMax(Math.max(...months.map(value)))], tickFormat, ticks: 3 },
    marks: [
      Plot.ruleY([0], { stroke: t.muted, strokeWidth: 1 }),
      ...monthMarks(months, value, partialLast, t.accent, t.lineSmall - 0.5, t),
      Plot.tip(months, Plot.pointerX({
        x: "month",
        y: value,
        title: (m: Month) => `${monthName(m.month)}\n${label}: ${format(value(m))}`,
        ...tipStyle(t),
      })),
    ],
  });
}

export interface RankRow {
  label: string;
  value: number;
  /** Drawn grey instead of blue (e.g. a stock code that is not a product). */
  muted?: boolean;
  tip: string;
}

export interface RankChartInput {
  rows: RankRow[];
  axisLabel: string;
  format: (v: number) => string;
  /** Long labels go on their own line above each row; short labels go in a column on the left. */
  labelsAbove: boolean;
  /** Print each value next to its dot. */
  showValues: boolean;
  ariaLabel: string;
  width: number;
  t: Tokens;
}

/** Ranked dot chart: one row per item, highest first, with a stem from zero. */
export function rankChart({ rows, axisLabel, format, labelsAbove, showValues, ariaLabel, width, t }: RankChartInput): Element {
  const fontPx = parseFloat(t.fontSm);
  const rowHeight = labelsAbove ? 40 : 20;
  const xMax = niceMax(Math.max(...rows.map((r) => r.value)));
  const marginLeft = labelsAbove ? 8 : Math.ceil(Math.max(...rows.map((r) => textWidth(r.label, parseFloat(t.fontXs))))) + 12;
  const marginRight = showValues ? Math.ceil(Math.max(...rows.map((r) => textWidth(format(r.value), fontPx)))) + 16 : 16;
  const plain = rows.filter((r) => !r.muted);
  const muted = rows.filter((r) => r.muted);

  return Plot.plot({
    width,
    height: 30 + 36 + rowHeight * rows.length,
    marginTop: 30,
    marginBottom: 36,
    marginLeft,
    marginRight,
    style: baseStyle(t),
    ariaLabel,
    x: { label: axisLabel, labelAnchor: "center", labelArrow: "none", domain: [0, xMax], tickFormat: gbpTick, ticks: width < 560 ? 3 : 6, grid: true },
    y: labelsAbove
      ? { type: "band", domain: rows.map((r) => r.label), axis: null, padding: 0 }
      : { type: "band", domain: rows.map((r) => r.label), label: null, tickSize: 0, tickPadding: 6, padding: 0 },
    marks: [
      Plot.ruleX([0], { stroke: t.muted, strokeWidth: 1 }),
      Plot.link(rows, { x1: 0, x2: "value", y1: "label", y2: "label", stroke: t.context, strokeWidth: 2, ...(labelsAbove ? { dy: 6 } : {}) }),
      Plot.dot(plain, { x: "value", y: "label", r: 5, fill: t.accent, ...(labelsAbove ? { dy: 6 } : {}) }),
      Plot.dot(muted, { x: "value", y: "label", r: 5, fill: t.context, stroke: t.muted, strokeWidth: 1, ...(labelsAbove ? { dy: 6 } : {}) }),
      labelsAbove
        ? Plot.text(rows, {
          x: 0, y: "label", text: "label", textAnchor: "start", dy: -9, fontSize: t.fontXs,
          fill: (r: RankRow) => (r.muted ? t.muted : t.text),
        })
        : null,
      showValues
        ? Plot.text(rows, {
          x: "value", y: "label", text: (r: RankRow) => format(r.value), textAnchor: "start", dx: 9, fontSize: t.fontXs,
          fill: (r: RankRow) => (r.muted ? t.muted : t.text), ...(labelsAbove ? { dy: 6 } : {}),
        })
        : null,
      Plot.tip(rows, Plot.pointerY({ x: "value", y: "label", title: "tip", ...tipStyle(t), ...(labelsAbove ? { dy: 6 } : {}) })),
    ],
  });
}
