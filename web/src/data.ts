// Loads the five KPI result CSVs. Every number on the page comes from these files.
import { csvParse } from "d3-dsv";

export interface Month {
  month: Date; // first day of the month, UTC
  revenue: number;
  orders: number;
  units: number;
  averageOrderValue: number;
}

export interface CountryRow {
  country: string;
  revenue: number;
  orders: number;
  sharePct: number;
}

export interface Product {
  code: string;
  description: string;
  revenue: number;
  units: number;
}

export interface Data {
  months: Month[];
  countries: CountryRow[];
  products: Product[];
  customers: { customers: number; repeatCustomers: number; repeatRatePct: number };
  cancellations: { invoices: number; cancelled: number; cancellationRatePct: number };
}

async function load(file: string) {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${file}`);
  if (!response.ok) throw new Error(`Could not load ${file} (${response.status})`);
  return csvParse(await response.text());
}

/** Parses a number and fails loudly instead of showing a wrong value. */
function num(row: Record<string, string | undefined>, column: string, file: string): number {
  const value = Number(row[column]);
  if (row[column] === undefined || row[column] === "" || Number.isNaN(value)) {
    throw new Error(`${file}: column "${column}" has a missing or non-numeric value`);
  }
  return value;
}

function single<T>(rows: T[], file: string): T {
  if (rows.length !== 1) throw new Error(`${file}: expected one row, found ${rows.length}`);
  return rows[0];
}

export async function loadData(): Promise<Data> {
  const [m, c, p, cu, ca] = await Promise.all([
    load("01_monthly_revenue.csv"),
    load("02_revenue_by_country.csv"),
    load("03_top_products.csv"),
    load("04_customer_repeat_rate.csv"),
    load("05_cancellation_rate.csv"),
  ]);

  const months = m.map((r) => ({
    month: new Date(`${r.month}T00:00:00Z`),
    revenue: num(r, "revenue", "01_monthly_revenue.csv"),
    orders: num(r, "orders", "01_monthly_revenue.csv"),
    units: num(r, "units", "01_monthly_revenue.csv"),
    averageOrderValue: num(r, "average_order_value", "01_monthly_revenue.csv"),
  })).sort((a, b) => +a.month - +b.month);

  const countries = c.map((r) => ({
    country: r.country!,
    revenue: num(r, "revenue", "02_revenue_by_country.csv"),
    orders: num(r, "orders", "02_revenue_by_country.csv"),
    sharePct: num(r, "share_pct", "02_revenue_by_country.csv"),
  })).sort((a, b) => b.revenue - a.revenue);

  const products = p.map((r) => ({
    code: r.stock_code!.trim(),
    description: r.description!.trim(), // the source pads some descriptions with spaces
    revenue: num(r, "revenue", "03_top_products.csv"),
    units: num(r, "units", "03_top_products.csv"),
  })).sort((a, b) => b.revenue - a.revenue);

  const cuRow = single(cu, "04_customer_repeat_rate.csv");
  const caRow = single(ca, "05_cancellation_rate.csv");

  return {
    months,
    countries,
    products,
    customers: {
      customers: num(cuRow, "customers", "04_customer_repeat_rate.csv"),
      repeatCustomers: num(cuRow, "repeat_customers", "04_customer_repeat_rate.csv"),
      repeatRatePct: num(cuRow, "repeat_rate_pct", "04_customer_repeat_rate.csv"),
    },
    cancellations: {
      invoices: num(caRow, "invoices", "05_cancellation_rate.csv"),
      cancelled: num(caRow, "cancelled", "05_cancellation_rate.csv"),
      cancellationRatePct: num(caRow, "cancellation_rate_pct", "05_cancellation_rate.csv"),
    },
  };
}
