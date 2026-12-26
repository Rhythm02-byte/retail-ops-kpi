"""Load a small workbook into PostgreSQL and check every KPI query against hand-worked numbers.

Loading empties the tables first, so these tests only use TEST_DATABASE_URL, never DATABASE_URL.
Point it at a throwaway database. Without it the tests are skipped, except in CI, where they fail.
"""
import datetime as dt
import os

import pandas as pd
import pytest

from retail_kpi.kpis import SQL_DIR, run_query
from retail_kpi.load import load

URL = os.environ.get("TEST_DATABASE_URL")
if not URL and not os.environ.get("CI"):
    pytest.skip("TEST_DATABASE_URL not set", allow_module_level=True)

COLUMNS = ["Invoice", "StockCode", "Description", "Quantity", "InvoiceDate", "Price", "Customer ID", "Country"]
JAN, FEB = dt.datetime(2010, 1, 5), dt.datetime(2010, 2, 3)
SHEET_1 = [
    ["1001", "MUG", "Mug", 2, JAN, 5.0, 10, "France"],           # 10.00
    ["1001", "PEN", "Pen", 10, JAN, 1.0, 10, "France"],          # 10.00, same order
    ["1002", "MUG", "Mug", 4, JAN, 5.0, 11, "Germany"],          # 20.00
    ["C1003", "MUG", "Mug", -4, JAN, 5.0, 11, "Germany"],        # cancelled
]
SHEET_2 = [
    ["1004", "MUG", "Mug", 8, FEB, 5.0, 10, "France"],           # 40.00, customer 10 returns
    ["1005", "PEN", "Pen", 20, FEB, 1.0, None, "Germany"],       # 20.00, no customer ID
]


@pytest.fixture(scope="module")
def loaded(tmp_path_factory):
    assert URL, "TEST_DATABASE_URL must be set in CI"
    path = tmp_path_factory.mktemp("data") / "retail.xlsx"
    with pd.ExcelWriter(path) as writer:
        pd.DataFrame(SHEET_1, columns=COLUMNS).to_excel(writer, sheet_name="Year 1", index=False)
        pd.DataFrame(SHEET_2, columns=COLUMNS).to_excel(writer, sheet_name="Year 2", index=False)
    return load(path, URL)


def rows(name):
    result = run_query(URL, (SQL_DIR / f"{name}.sql").read_text())
    return [tuple(r) for r in result.itertuples(index=False)]


def test_load_reads_both_sheets_and_drops_the_cancellation(loaded):
    assert loaded == (6, 5, 1)


def test_monthly_revenue(loaded):
    assert rows("01_monthly_revenue") == [
        (dt.date(2010, 1, 1), 40, 2, 16, 20),
        (dt.date(2010, 2, 1), 60, 2, 28, 30),
    ]


def test_revenue_by_country(loaded):
    assert rows("02_revenue_by_country") == [("France", 60, 2, 60), ("Germany", 40, 2, 40)]


def test_top_products(loaded):
    assert rows("03_top_products") == [("MUG", "Mug", 70, 14), ("PEN", "Pen", 30, 30)]


def test_repeat_rate_ignores_missing_customer_ids(loaded):
    assert rows("04_customer_repeat_rate") == [(2, 1, 50)]


def test_cancellation_rate_counts_cancelled_invoices(loaded):
    assert rows("05_cancellation_rate") == [(5, 1, 20)]
