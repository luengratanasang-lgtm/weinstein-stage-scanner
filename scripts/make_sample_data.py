"""Write made-up data so the website can be tried without downloading prices.

    python scripts/make_sample_data.py --out web/public/data

The prices are random walks with trend regimes, not real quotes.
"""

from __future__ import annotations

import argparse
import zlib
import datetime as dt
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import scanner.run as run_mod  # noqa: E402

END = pd.Timestamp("2026-11-27")


def fake(symbol: str) -> pd.DataFrame:
    rng = np.random.default_rng(zlib.crc32(symbol.encode()))
    idx = pd.bdate_range(END - pd.Timedelta(days=4 * 365), END)
    n = len(idx)
    drift = np.zeros(n)
    pos = 0
    while pos < n:
        span = int(rng.integers(120, 400))
        drift[pos : pos + span] = rng.choice([-0.0015, 0.0, 0.0, 0.002])
        pos += span
    if symbol == "^GSPC":
        drift[:] = 0.0004
    rets = drift + rng.normal(0, 0.018 if symbol != "^GSPC" else 0.009, n)
    close = float(rng.uniform(8, 300)) * np.exp(np.cumsum(rets))
    vol = rng.lognormal(13.5, 0.5, n)
    spike = rng.random(n) < 0.01
    vol[spike] *= 4
    return pd.DataFrame(
        {
            "open": close * (1 - rng.normal(0, 0.004, n)),
            "high": close * (1 + np.abs(rng.normal(0, 0.01, n))),
            "low": close * (1 - np.abs(rng.normal(0, 0.01, n))),
            "close": close,
            "volume": vol,
        },
        index=idx,
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=Path("web/public/data"))
    ap.add_argument("--count", type=int, default=300)
    args = ap.parse_args()
    letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    rng = np.random.default_rng(7)
    syms = sorted({"".join(rng.choice(list(letters), int(rng.integers(2, 5)))) for _ in range(args.count)})
    universe = pd.DataFrame(
        {"symbol": syms, "name": [f"Sample {s} Corp" for s in syms], "exchange": "NYSE"}
    )
    run_mod.download_daily = lambda symbols, period="4y": {s: fake(s) for s in symbols}
    run_mod.run(args.out, universe, today=dt.date(2026, 11, 28))


if __name__ == "__main__":
    main()
