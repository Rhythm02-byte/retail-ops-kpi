// Display helpers. Values in the CSVs have at most 2 decimals, so these never hide precision.

const gbpFormat = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const intFormat = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const monthFormat = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const shortMonthFormat = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

/** £1,234,567.89 */
export const gbp = (v: number): string => gbpFormat.format(v);

/** 40,077 */
export const int = (v: number): string => intFormat.format(v);

/** 85.03% */
export const pct = (v: number): string => `${v.toFixed(2)}%`;

/** November 2010 */
export const monthName = (d: Date): string => monthFormat.format(d);

/** Nov 2010 */
export const monthShort = (d: Date): string => shortMonthFormat.format(d);

/** Axis tick labels only (the values themselves are shown in full elsewhere): £0, £500k, £1.5m */
export function gbpTick(v: number): string {
  if (v === 0) return "£0";
  if (Math.abs(v) >= 1e6) return `£${+(v / 1e6).toFixed(2)}m`;
  if (Math.abs(v) >= 1e3) return `£${+(v / 1e3).toFixed(1)}k`;
  return `£${v}`;
}
