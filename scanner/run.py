"""Weekly scan: download prices, classify every stock, write JSON for the website.

    python -m scanner.run --out web/public/data                 # every market
    python -m scanner.run --out /tmp/data --markets us,crypto    # some markets
    python -m scanner.run --out /tmp/data --limit 50             # first 50 of each market
    python -m scanner.run --out /tmp/data --symbols AAPL,MSFT     # US symbols only

US stocks are written to <out>/ (scan.json, stocks/), every other market to
<out>/<market id>/, and <out>/markets.json lists the markets that were written.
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


def run(
    out: Path,
    universe: pd.DataFrame,
    period: str = "4y",
    today: dt.date | None = None,
    *,
    index_symbol: str = INDEX_SYMBOL,
    index_name: str = INDEX_NAME,
    index_fallbacks: dict[str, str] | None = None,
    sectors: dict[str, str] | None = None,
    rs_benchmarks: dict[str, str] | None = None,
    volume_is_value: bool = False,
    days_per_week: int = 5,
):
    """Scan one market.

    ``index_fallbacks`` ({symbol: name}) are tried in order when the index has too
    little weekly history; ``rs_benchmarks`` maps a symbol to a benchmark other
    than the index.
    """
    p = DEFAULT
    today = today or dt.date.today()
    sectors = SECTOR_ETFS if sectors is None else sectors
    rs_benchmarks = rs_benchmarks or {}
    vol = {"volume_is_value": volume_is_value, "days_per_week": days_per_week}

    candidates = {index_symbol: index_name, **(index_fallbacks or {})}
    extra = sorted(set(rs_benchmarks.values()) - {*candidates, *sectors})
    market_syms = [*candidates, *sectors, *extra]
    log.info("downloading %s and %d other benchmarks", index_symbol, len(market_syms) - 1)
    market = download_daily(market_syms, period=period)
    for sym, name in candidates.items():
        daily = market.get(sym)
        n = len(to_weekly(daily, today=today)) if daily is not None else 0
        if n >= p.min_weeks:
            index_symbol, index_name = sym, name
            break
        span = f"{daily.index[0].date()}..{daily.index[-1].date()}, {len(daily)} days" if daily is not None else "no data"
        log.warning("benchmark %s has %d weekly bars (%s; need %d); trying the next", sym, n, span, p.min_weeks)
    else:
        raise RuntimeError(f"no usable benchmark among {', '.join(candidates)}")
    weekly_close = {s: to_weekly(market[s], today=today)["close"] for s in [index_symbol, *extra] if s in market}
    index_close = weekly_close[index_symbol]

    market_out = {}
    for sym in [index_symbol, *sectors]:
        if sym not in market:
            continue
        df = analyze(market[sym], None if sym == index_symbol else index_close, p, today)
        name = index_name if sym == index_symbol else sectors[sym]
        market_out[sym] = {"t": sym, "n": name, **summary(df, p, **vol), "chart": chart(df, p)}

    symbols = universe["symbol"].tolist()
    names = dict(zip(universe["symbol"], universe["name"]))
    exchanges = dict(zip(universe["symbol"], universe["exchange"]))
    # Reference prices (crypto list) catch a Yahoo symbol that points at another coin.
    ref_price = dict(zip(universe["symbol"], universe["price"])) if "price" in universe else {}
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
        ref = ref_price.get(sym)
        if ref and pd.notna(ref) and not 0.5 <= float(daily["close"].iloc[-1]) / float(ref) <= 2.0:
            log.warning("%s: Yahoo price %.4g far from list price %.4g; skipped", sym, daily["close"].iloc[-1], ref)
            failed.append(sym)
            continue
        bench = weekly_close.get(rs_benchmarks.get(sym, index_symbol), index_close)
        try:
            df = analyze(daily, bench, p, today)
        except Exception as exc:  # one bad series should not stop the scan
            log.warning("%s: %s", sym, exc)
            failed.append(sym)
            continue
        if df.empty:
            failed.append(sym)
            continue
        row = {"t": sym, "n": names.get(sym, ""), "x": exchanges.get(sym, ""), **summary(df, p, **vol)}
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

    as_of = market_out[index_symbol]["date"]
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

    index_entry = {k: v for k, v in market_out[index_symbol].items() if k != "chart"}
    sector_rows = [
        {k: v for k, v in market_out[s].items() if k != "chart"}
        for s in sectors
        if s in market_out
    ]
    health = breadth.summary(history)
    scan = {
        "as_of": as_of,
        "generated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "params": p.__dict__,
        "market": {
            "index": index_entry,
            "sectors": sector_rows,
            "counts": counts,
            "history": history,
            "health": health,
            "rotation": breadth.rotation(sector_rows),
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


def run_markets(out: Path, market_ids: list[str], limit: int | None = None, period: str = "4y", today=None):
    """Scan each market; one market failing does not stop the others."""
    from .markets import BY_ID, info

    written = []
    for mid in market_ids:
        m = BY_ID[mid]
        try:
            universe = m.load()
            log.info("[%s] universe: %d symbols", mid, len(universe))
            if limit:
                universe = universe.head(limit)
            scan = run(
                out if mid == "us" else out / mid,
                universe,
                period=period,
                today=today,
                index_symbol=m.benchmark,
                index_name=m.benchmark_name,
                index_fallbacks=m.benchmark_fallbacks,
                sectors=m.sectors,
                rs_benchmarks=m.rs_benchmarks,
                volume_is_value=m.volume_is_value,
                days_per_week=m.days_per_week,
            )
            written.append(info(m, scan))
        except Exception:
            log.exception("[%s] market failed; left out this week", mid)
    _write(out / "markets.json", written)
    log.info("markets written: %s", ", ".join(f"{w['id']}={w['count']}" for w in written) or "none")
    return written


def main(argv=None):
    from .markets import MARKETS

    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=Path("web/public/data"))
    ap.add_argument("--markets", help="comma-separated market ids (default: all): " + ",".join(m.id for m in MARKETS))
    ap.add_argument("--limit", type=int, help="scan only the first N symbols of each market")
    ap.add_argument("--symbols", help="comma-separated US symbols instead of the market lists")
    ap.add_argument("--period", default="4y")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    if args.symbols:
        from .markets import BY_ID, info

        syms = [s.strip().upper() for s in args.symbols.split(",") if s.strip()]
        universe = pd.DataFrame({"symbol": syms, "name": "", "exchange": ""})
        scan = run(args.out, universe, period=args.period)
        _write(args.out / "markets.json", [info(BY_ID["us"], scan)])
        return

    ids = [m.id for m in MARKETS]
    if args.markets:
        ids = [x.strip() for x in args.markets.split(",") if x.strip()]
        unknown = set(ids) - {m.id for m in MARKETS}
        if unknown:
            raise SystemExit(f"unknown market(s): {', '.join(sorted(unknown))}")
    written = run_markets(args.out, ids, limit=args.limit, period=args.period)
    if "us" in ids and not any(w["id"] == "us" for w in written):
        raise SystemExit("US stocks failed; not publishing")
    if not written:
        raise SystemExit("no market could be scanned")


if __name__ == "__main__":
    main()
