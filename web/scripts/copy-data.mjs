// Copies the KPI results that the SQL pipeline writes (../results) into the site's static data folder.
// Runs automatically before `npm run dev` and `npm run build`, so the site always shows the latest results.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "..", "..", "results");
const target = join(here, "..", "public", "data");
const files = [
  "01_monthly_revenue.csv",
  "02_revenue_by_country.csv",
  "03_top_products.csv",
  "04_customer_repeat_rate.csv",
  "05_cancellation_rate.csv",
];

mkdirSync(target, { recursive: true });
for (const file of files) {
  const from = join(source, file);
  if (!existsSync(from)) {
    console.error(`Missing ${from}. Run the pipeline first: PYTHONPATH=src python -m retail_kpi.kpis`);
    process.exit(1);
  }
  copyFileSync(from, join(target, file));
}
console.log(`Copied ${files.length} CSVs from results/ to web/public/data/`);
