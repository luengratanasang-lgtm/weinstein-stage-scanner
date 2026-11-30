"""Thresholds for the Weinstein stage rules.

Every number here is a starting guess from the v1 plan. Change them here only;
the rest of the code reads from this module.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Params:
    # Moving average of weekly closes (Weinstein's 30-week MA).
    ma_weeks: int = 30
    # Slope = % change of the MA over this many weeks.
    slope_weeks: int = 4
    # |slope| below this (in %) counts as a flat MA.
    flat_slope_pct: float = 1.0
    # Mansfield RS: RS line divided by its own SMA over this many weeks.
    rs_ma_weeks: int = 52
    # A new stage must hold this many consecutive weeks before the label changes
    # (breakouts and breakdowns switch immediately).
    confirm_weeks: int = 2
    # Base used for breakout / breakdown levels: highest high / lowest low of the
    # weeks before the current one.
    base_weeks: int = 26
    # Breakout volume must be at least this multiple of the prior average.
    breakout_volume_mult: float = 2.0
    volume_avg_weeks: int = 4
    # Stocks with fewer weekly bars than this get no stage ("not enough data").
    min_weeks: int = 60
    # How many weeks of history are written out for each stock's chart.
    chart_weeks: int = 156


DEFAULT = Params()

# Benchmark for relative strength and the market overview.
INDEX_SYMBOL = "^GSPC"
INDEX_NAME = "S&P 500"

# SPDR sector ETFs shown on the market overview.
SECTOR_ETFS = {
    "XLK": "Technology",
    "XLF": "Financials",
    "XLV": "Health Care",
    "XLY": "Consumer Discretionary",
    "XLP": "Consumer Staples",
    "XLE": "Energy",
    "XLI": "Industrials",
    "XLB": "Materials",
    "XLU": "Utilities",
    "XLRE": "Real Estate",
    "XLC": "Communication Services",
}
