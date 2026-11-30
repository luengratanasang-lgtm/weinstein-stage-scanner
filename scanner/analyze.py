"""Turn price data into per-stock summaries and chart series."""

from __future__ import annotations

import datetime as dt
import math

import pandas as pd

from .config import DEFAULT, Params
from .indicators import add_indicators, to_weekly
from .stages import classify


def analyze(
    daily: pd.DataFrame,
    index_close: pd.Series | None,
    p: Params = DEFAULT,
    today: dt.date | None = None,
) -> pd.DataFrame:
    """Daily OHLCV -> weekly frame with indicators and stages."""
    weekly = to_weekly(daily, today=today)
    if weekly.empty:
        return weekly
    return classify(add_indicators(weekly, index_close, p), p)


def _num(x, digits: int = 2):
    if x is None or pd.isna(x):
        return None
    x = float(x)
    if math.isinf(x):
        return None
    return round(x, digits)


def _price(x):
    if x is None or pd.isna(x):
        return None
    x = float(x)
    return round(x, 2 if abs(x) >= 10 else 4)


def _int(x):
    if x is None or pd.isna(x):
        return None
    return int(x)


def _str(x):
    return x if isinstance(x, str) else None


def summary(df: pd.DataFrame, p: Params = DEFAULT, volume_is_value: bool = False, days_per_week: int = 5) -> dict:
    """Latest-week summary row for the scan table.

    ``volume_is_value``: the volume column is already traded value (crypto on Yahoo).
    """
    last = df.iloc[-1]
    enough = len(df) >= p.min_weeks
    prev_stage = _int(df["stage"].iloc[-2]) if len(df) >= 2 else None
    stage = _int(last["stage"]) if enough else None
    recent = df.tail(4)
    traded = recent["volume"] if volume_is_value else recent["close"] * recent["volume"]
    dollar_vol = float(traded.mean()) / days_per_week
    return {
        "date": df.index[-1].strftime("%Y-%m-%d"),
        "st": stage,
        "prev": prev_stage if enough else None,
        "chg": bool(enough and prev_stage is not None and stage != prev_stage),
        "wk": _int(last["weeks_in_stage"]) if enough else None,
        "c": _price(last["close"]),
        "d": _num(last["dist"], 1),
        "sl": _num(last["slope"], 2),
        "rs": _num(last["rs"], 1),
        "vr": _num(last["vol_ratio"], 2),
        "dv": _num(dollar_vol, 0),
        "sig": _str(last["signal"]) if enough else None,
        "note": _str(last["note"]) if enough else None,
        "weeks": len(df),
    }


def chart(df: pd.DataFrame, p: Params = DEFAULT) -> dict:
    """Column-oriented weekly series for one stock's chart."""
    tail = df.tail(p.chart_weeks)
    return {
        "w": [d.strftime("%Y-%m-%d") for d in tail.index],
        "o": [_price(x) for x in tail["open"]],
        "h": [_price(x) for x in tail["high"]],
        "l": [_price(x) for x in tail["low"]],
        "c": [_price(x) for x in tail["close"]],
        "v": [_int(x) for x in tail["volume"]],
        "ma": [_price(x) for x in tail["ma"]],
        "rs": [_num(x, 1) for x in tail["rs"]],
        "st": [_int(x) for x in tail["stage"]],
        "sig": [x if isinstance(x, str) else None for x in tail["signal"]],
    }
