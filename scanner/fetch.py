"""Daily price download from Yahoo Finance (yfinance), in batches."""

from __future__ import annotations

import logging
import time
from typing import Iterable, Iterator

import pandas as pd

log = logging.getLogger(__name__)


def _batches(items: list[str], size: int) -> Iterator[list[str]]:
    for i in range(0, len(items), size):
        yield items[i : i + size]


def _normalise(df: pd.DataFrame) -> pd.DataFrame:
    df = df.rename(columns=str.lower)
    df = df[[c for c in ["open", "high", "low", "close", "volume"] if c in df.columns]]
    df = df.dropna(subset=["close"])
    if df.index.tz is not None:
        df.index = df.index.tz_localize(None)
    return df


def download_daily(
    symbols: Iterable[str],
    period: str = "4y",
    start: str | None = None,
    batch_size: int = 150,
    pause: float = 2.0,
) -> dict[str, pd.DataFrame]:
    """Return {symbol: daily OHLCV frame}. Symbols with no data are left out."""
    import yfinance as yf

    symbols = list(symbols)
    out: dict[str, pd.DataFrame] = {}
    for n, batch in enumerate(_batches(symbols, batch_size), start=1):
        kwargs = dict(
            interval="1d",
            auto_adjust=True,
            group_by="ticker",
            threads=True,
            progress=False,
        )
        if start:
            kwargs["start"] = start
        else:
            kwargs["period"] = period
        for attempt in range(3):
            try:
                data = yf.download(batch, **kwargs)
                break
            except Exception as exc:  # network hiccup or rate limit
                log.warning("batch %d attempt %d failed: %s", n, attempt + 1, exc)
                time.sleep(pause * (attempt + 2))
        else:
            continue
        if data is None or data.empty:
            continue
        for sym in batch:
            try:
                part = data[sym] if isinstance(data.columns, pd.MultiIndex) else data
            except KeyError:
                continue
            part = _normalise(part)
            if not part.empty:
                out[sym] = part
        log.info("batch %d: %d/%d symbols so far", n, len(out), len(symbols))
        time.sleep(pause)
    return out
