"""Weekly scan: download prices, classify every stock, write JSON for the website.

    python -m scanner.run --out web/public/data            # whole market
    python -m scanner.run --out /tmp/data --limit 50        # quick test
    python -m scanner.run --out /tmp/data --symbols AAPL,MSFT
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import logging
import re
from collections import defaultdict
from pathlib import Path

import pandas as pd

from . import breadth
from .analyze import analyze, chart, summary
from .config import DEFAULT, INDEX_NAME, INDEX_SYMBOL, SECTOR_ETFS
from .fetch import download_daily
from .indicators import to_weekly

log = logging.getLogger("scanner")


def shard_key(symbol: str) -> str:
    """Two-character file key used by the website to find a stock's chart."""
    return re.sub(r"[^A-Z0-9]", "_", symbol.upper()[:2]).ljust(2, "_")


def _write(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, separators=(",", ":"), allow_nan=False))


def run(out: Path, universe: pd.DataFrame, period: str = "4y", today: dt.date | None = None):
    p = DEFAULT
    today = today or dt.date.today()

    market_syms = [INDEX_SYMBOL, *SECTOR_ETFS]
    log.info("downloading index and sector ETFs")
    market = download_daily(market_syms, period=period)
    if INDEX_SYMBOL not in market:
        raise SystemExit(f"could not download {INDEX_SYMBOL}; aborting")
    index_close = to_weekly(market[INDEX_SYMBOL], today=today)["close"]

    market_out = {}
    for sym in market_syms:
        if sym not in market:
            continue
        df = analyze(market[sym], None if sym == INDEX_SYMBOL else index_close, p, today)
        name = INDEX_NAME if sym == INDEX_SYMBOL else SECTOR_ETFS[sym]
        market_out[sym] = {"t": sym, "n": name, **summary(df, p), "chart": chart(df, p)}

    symbols = universe["symbol"].tolist()
    names = dict(zip(universe["symbol"], universe["name"]))
    exchanges = dict(zip(universe["symbol"], universe["exchange"]))
    log.info("downloading %d stocks", len(symbols))
    prices = download_daily(symbols, period=period)

    rows = []
    shards: dict[str, dict] = defaultdict(dict)
    counts_by_week: dict[str, dict] = defaultdict(lambda: {"s": [0, 0, 0, 0], "n": 0, "a": 0, "r": 0})
    failed = []
    for sym in symbols:
        daily = prices.get(sym)
        if daily is None or len(daily) < 10:
            failed.append(sym)
            continue
        try:
            df = analyze(daily, index_close, p, today)
        except Exception as exc:  # one bad series should not stop the scan
            log.warning("%s: %s", sym, exc)
            failed.append(sym)
            continue
        if df.empty:
            failed.append(sym)
            continue
        row = {"t": sym, "n": names.get(sym, ""), "x": exchanges.get(sym, ""), **summary(df, p)}
        rows.append(row)
        shards[shard_key(sym)][sym] = chart(df, p)
        if len(df) >= p.min_weeks:
            # 52 weeks for the chart plus enough earlier weeks for the momentum part.
            tail = df.tail(52 + breadth.BREADTH.momentum_weeks)
            for date, st, close, ma, rs in zip(
                tail.index, tail["stage"], tail["close"], tail["ma"], tail["rs"]
            ):
                if pd.isna(st):
                    continue
                wk = counts_by_week[date.strftime("%Y-%m-%d")]
                wk["s"][int(st) - 1] += 1
                wk["n"] += 1
                wk["a"] += int(pd.notna(ma) and close > ma)
                wk["r"] += int(pd.notna(rs) and rs > 0)

    as_of = market_out[INDEX_SYMBOL]["date"]
    # Stocks with no bar in the latest week (halted or delisted) are left out.
    stale = [r["t"] for r in rows if r["date"] != as_of]
    rows = [r for r in rows if r["date"] == as_of]
    failed.extend(stale)
    counts = [0, 0, 0, 0]
    for r in rows:
        if r["st"]:
            counts[r["st"] - 1] += 1
    history = [{"w": w, **c} for w, c in sorted(counts_by_week.items()) if w <= as_of]
    breadth.add_scores(history)
    history = history[-52:]

    index_entry = {k: v for k, v in market_out[INDEX_SYMBOL].items() if k != "chart"}
    sectors = [
        {k: v for k, v in market_out[s].items() if k != "chart"}
        for s in SECTOR_ETFS
        if s in market_out
    ]
    health = breadth.summary(history)
    scan = {
        "as_of": as_of,
        "generated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "params": p.__dict__,
        "market": {
            "index": index_entry,
            "sectors": sectors,
            "counts": counts,
            "history": history,
            "health": health,
            "rotation": breadth.rotation(sectors),
        },
        "rows": rows,
        "missing": len(failed),
    }
    _write(out / "scan.json", scan)
    _write(out / "stocks" / "_market.json", {s: m["chart"] for s, m in market_out.items()})
    for key, data in shards.items():
        _write(out / "stocks" / f"{key}.json", data)
    log.info("wrote %d stocks (%d missing) as of %s", len(rows), len(failed), as_of)
    return scan


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=Path("web/public/data"))
    ap.add_argument("--limit", type=int, help="scan only the first N symbols")
    ap.add_argument("--symbols", help="comma-separated symbols instead of the full market")
    ap.add_argument("--period", default="4y")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    if args.symbols:
        syms = [s.strip().upper() for s in args.symbols.split(",") if s.strip()]
        universe = pd.DataFrame({"symbol": syms, "name": "", "exchange": ""})
    else:
        from .universe import load_universe

        universe = load_universe()
        log.info("universe: %d common stocks", len(universe))
    if args.limit:
        universe = universe.head(args.limit)
    run(args.out, universe, period=args.period)


if __name__ == "__main__":
    main()
