import "./style.css";
import { rankChart, revenueChart, smallMonthlyChart } from "./charts";
import type { Data, Month } from "./data";
import { loadData } from "./data";
import { gbp, gbpTick, int, monthName, pct } from "./format";
import { readTokens } from "./tokens";

// The workbook ends part-way through its last month (9 December 2011, see the README), so the last
// month in 01_monthly_revenue.csv is incomplete. It is drawn hollow and left out of the median and peaks.
const LAST_MONTH_IS_PARTIAL = true;

// Stock codes among the top ten that are not products (their descriptions in the CSV are "Manual",
// "DOTCOM POSTAGE" and "POSTAGE"). They stay in the totals, as in the SQL, but are drawn grey.
const NON_PRODUCT_CODES: Record<string, string> = {
  M: "manual adjustment",
  DOT: "postage",
  POST: "postage",
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, children: (Node | string)[] = []) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function strong(text: string) {
  return el("strong", { textContent: text });
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Fills a <tbody> from rows of cells; cells that are numbers are right-aligned. */
function fillTable(id: string, rows: { cells: string[]; numeric: boolean[]; className?: string }[]) {
  $(id).querySelector("tbody")!.replaceChildren(
    ...rows.map((r) =>
      el("tr", { className: r.className ?? "" }, r.cells.map((c, i) => el("td", { className: r.numeric[i] ? "num" : "", textContent: c }))),
    ),
  );
}

function main(data: Data) {
  const t = readTokens();
  const { months, countries, products, customers, cancellations } = data;
  const complete = LAST_MONTH_IS_PARTIAL ? months.slice(0, -1) : months;
  const last = months[months.length - 1];
  const totalRevenue = months.reduce((s, m) => s + m.revenue, 0);
  const totalOrders = months.reduce((s, m) => s + m.orders, 0);
  const medianRevenue = median(complete.map((m) => m.revenue));
  const top2 = [...complete].sort((a, b) => b.revenue - a.revenue).slice(0, 2);

  // Headline
  $("period").textContent = `${monthName(months[0].month)} to ${monthName(last.month)}`;
  $("headline").replaceChildren(
    strong(gbp(totalRevenue)), ` of revenue from ${int(totalOrders)} orders, ${monthName(months[0].month)} to ${monthName(last.month)}. `,
    `The two highest months are ${top2.map((m) => `${monthName(m.month)} (${gbp(m.revenue)})`).join(" and ")}, `,
    `against a median month of ${gbp(medianRevenue)}.`,
  );

  // Monthly section text
  $("monthly-lead").textContent =
    `The dotted line is the median of the ${complete.length} complete months.` +
    (LAST_MONTH_IS_PARTIAL
      ? ` ${monthName(last.month)} is drawn hollow and dashed: the data ends part-way through that month, so its ${gbp(last.revenue)} is not a full month.`
      : "");

  fillTable("monthly-table", months.map((m) => ({
    cells: [monthName(m.month) + (LAST_MONTH_IS_PARTIAL && m === last ? " (incomplete)" : ""), gbp(m.revenue), int(m.orders), int(m.units), gbp(m.averageOrderValue)],
    numeric: [false, true, true, true, true],
  })));

  // Countries
  const [first, second] = countries;
  $("country-lead").textContent =
    `${first.country}: ${pct(first.sharePct)} of revenue (${gbp(first.revenue)}). ` +
    `The next largest, ${second.country}, has ${pct(second.sharePct)}. ` +
    `${countries.length} countries in all, as named in the source data. The chart leaves out ${first.country} by default, because its revenue would squeeze all the others against zero.`;
  const excludeTop = $<HTMLInputElement>("exclude-top");
  $("exclude-top-label").textContent = `Leave out ${first.country}, to compare the other countries`;

  fillTable("country-table", countries.map((c) => ({
    cells: [c.country, gbp(c.revenue), int(c.orders), pct(c.sharePct)],
    numeric: [false, true, true, true],
  })));

  // Products
  const nonProducts = products.filter((p) => p.code in NON_PRODUCT_CODES);
  const realProducts = products.filter((p) => !(p.code in NON_PRODUCT_CODES));
  const productLead = [`The ${products.length} stock codes with the highest revenue.`];
  if (nonProducts.length) {
    productLead.push(
      `${nonProducts.length} of them are not products and are drawn grey: ` +
      nonProducts.map((p) => `${p.code} (${p.description}, ${NON_PRODUCT_CODES[p.code]})`).join(", ") + ".",
    );
  }
  if (realProducts.length) productLead.push(`The highest-revenue product is ${realProducts[0].description}, with ${gbp(realProducts[0].revenue)}.`);
  $("product-lead").textContent = productLead.join(" ");

  fillTable("product-table", products.map((p) => ({
    cells: [p.code, p.description + (p.code in NON_PRODUCT_CODES ? " (not a product)" : ""), gbp(p.revenue), int(p.units)],
    numeric: [false, false, true, true],
    className: p.code in NON_PRODUCT_CODES ? "muted" : "",
  })));

  // Customers and cancellations: plain sentences, no KPI cards
  $("customers-text").replaceChildren(
    strong(pct(customers.repeatRatePct)),
    ` of identified customers ordered more than once: ${int(customers.repeatCustomers)} of ${int(customers.customers)}. `,
    "Customers without an ID in the data are not counted here.",
  );
  $("cancellations-text").replaceChildren(
    strong(pct(cancellations.cancellationRatePct)),
    ` of invoices were cancellations: ${int(cancellations.cancelled)} of ${int(cancellations.invoices)}. `,
    "Cancelled invoices are counted from the raw data, before cleaning removes them.",
  );

  // Charts (re-drawn when the column width changes)
  let lastWidth = 0;
  const render = () => {
    const width = $("revenue-chart").clientWidth;
    lastWidth = width;
    $("revenue-chart").replaceChildren(
      revenueChart({ months, partialLast: LAST_MONTH_IS_PARTIAL, highlight: top2, median: medianRevenue, width, t }),
    );

    const smallWidth = $("small-orders").clientWidth;
    const small = (id: string, value: (m: Month) => number, label: string, format: (v: number) => string, tickFormat: (v: number) => string) =>
      $(id).replaceChildren(smallMonthlyChart({ months, partialLast: LAST_MONTH_IS_PARTIAL, value, label, format, tickFormat, width: smallWidth, t }));
    small("small-orders", (m) => m.orders, "Orders", int, (v) => int(v));
    small("small-units", (m) => m.units, "Units sold", int, (v) => (v >= 1000 ? `${v / 1000}k` : String(v)));
    small("small-aov", (m) => m.averageOrderValue, "Average order value", gbp, gbpTick);

    const shown = excludeTop.checked ? countries.slice(1) : countries;
    $("country-chart").replaceChildren(rankChart({
      rows: shown.map((c) => ({
        label: c.country,
        value: c.revenue,
        tip: `${c.country}\nRevenue: ${gbp(c.revenue)}\nShare of revenue: ${pct(c.sharePct)}\nOrders: ${int(c.orders)}`,
      })),
      axisLabel: "Revenue",
      format: gbp,
      labelsAbove: false,
      showValues: false,
      ariaLabel: "Revenue by country, highest first",
      width,
      t,
    }));

    $("product-chart").replaceChildren(rankChart({
      rows: products.map((p) => ({
        label: `${p.description} (${p.code})`,
        value: p.revenue,
        muted: p.code in NON_PRODUCT_CODES,
        tip: `${p.description} (${p.code})${p.code in NON_PRODUCT_CODES ? `\nNot a product: ${NON_PRODUCT_CODES[p.code]}` : ""}\nRevenue: ${gbp(p.revenue)}\nUnits: ${int(p.units)}`,
      })),
      axisLabel: "Revenue",
      format: gbp,
      labelsAbove: true,
      showValues: width >= 560,
      ariaLabel: "The ten stock codes with the highest revenue",
      width,
      t,
    }));
  };

  excludeTop.addEventListener("change", render);
  new ResizeObserver(() => {
    if ($("revenue-chart").clientWidth !== lastWidth) render();
  }).observe($("revenue-chart"));
  render();
}

loadData()
  .then(main)
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    $("app").prepend(el("p", { className: "error", role: "alert", textContent: `The data could not be loaded: ${message}` }));
    console.error(error);
  });
