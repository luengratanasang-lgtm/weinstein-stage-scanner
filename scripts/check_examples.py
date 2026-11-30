"""Print the stage the rules give for well-known stocks at known points in time.

Expected stages are from widely reported price history, not from an
authoritative stage list; they are here to eyeball the rules, so a mismatch
prints a warning instead of failing.

    python scripts/check_examples.py
"""

from __future__ import annotations

import datetime as dt
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scanner.analyze import analyze  # noqa: E402
from scanner.config import INDEX_SYMBOL  # noqa: E402
from scanner.fetch import download_daily  # noqa: E402
from scanner.indicators import to_weekly  # noqa: E402

# (symbol, week ending, expected stage, why)
EXAMPLES = [
    ("NVDA", "2023-06-30", 2, "AI rally, steady new highs"),
    ("META", "2022-09-30", 4, "2022 bear market slide"),
    ("META", "2023-06-30", 2, "2023 recovery"),
    ("PYPL", "2022-06-24", 4, "long 2021-22 decline"),
    ("INTC", "2024-08-30", 4, "2024 collapse after earnings"),
    ("AAPL", "2019-12-27", 2, "2019 advance"),
]


def main() -> int:
    syms = sorted({s for s, *_ in EXAMPLES})
    data = download_daily([INDEX_SYMBOL, *syms], start="2017-01-01", pause=1.0)
    if INDEX_SYMBOL not in data:
        print("could not download index")
        return 1
    today = dt.date.today()
    index_close = to_weekly(data[INDEX_SYMBOL], today=today)["close"]
    mismatches = 0
    print(f"{'symbol':6} {'week':10} {'want':>4} {'got':>4} {'MA slope%':>9} {'vs MA%':>7} {'RS':>6}  note")
    for sym, week, want, why in EXAMPLES:
        if sym not in data:
            print(f"{sym:6} no data")
            mismatches += 1
            continue
        df = analyze(data[sym], index_close, today=today)
        row = df.loc[: pd.Timestamp(week)].iloc[-1]
        got = None if pd.isna(row["stage"]) else int(row["stage"])
        flag = "" if got == want else "  <-- MISMATCH"
        mismatches += got != want
        print(
            f"{sym:6} {week:10} {want:>4} {str(got):>4} {row['slope']:9.2f} {row['dist']:7.1f} "
            f"{row['rs']:6.1f}  {why}{flag}"
        )
    print(f"\n{len(EXAMPLES) - mismatches}/{len(EXAMPLES)} match")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
