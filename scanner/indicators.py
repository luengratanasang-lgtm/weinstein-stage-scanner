"""Weekly bars and the indicators the stage rules read."""

from __future__ import annotations

import datetime as dt

import numpy as np
import pandas as pd

from .config import DEFAULT, Params

OHLCV = ["open", "high", "low", "close", "volume"]


def to_weekly(daily: pd.DataFrame, today: dt.date | None = None) -> pd.DataFrame:
    """Resample daily OHLCV into weeks ending Friday.

    The last week is dropped when it is still in progress: its Friday has not
    passed yet and the data does not reach that Friday.
    """
    if daily.empty:
        return daily.reindex(columns=OHLCV)
    daily = daily.sort_index()
    weekly = daily.resample("W-FRI").agg(
        {"open": "first", "high": "max", "low": "min", "close": "last", "volume": "sum"}
    )
    weekly = weekly.dropna(subset=["close"])
    if weekly.empty:
        return weekly
    today = today or dt.date.today()
    last_label = weekly.index[-1].date()
    last_day = daily.index[-1].date()
    if last_day < last_label and today <= last_label:
        weekly = weekly.iloc[:-1]
    return weekly


def add_indicators(
    weekly: pd.DataFrame, index_close: pd.Series | None, p: Params = DEFAULT
) -> pd.DataFrame:
    """Return a copy of ``weekly`` with MA, slope, distance, RS and volume columns."""
    df = weekly.copy()
    close = df["close"]
    df["ma"] = close.rolling(p.ma_weeks, min_periods=p.ma_weeks).mean()
    df["slope"] = (df["ma"] / df["ma"].shift(p.slope_weeks) - 1.0) * 100.0
    df["dist"] = (close / df["ma"] - 1.0) * 100.0

    if index_close is not None:
        idx = index_close.reindex(df.index).ffill()
        rs_raw = close / idx
        rs_ma = rs_raw.rolling(p.rs_ma_weeks, min_periods=p.rs_ma_weeks).mean()
        df["rs"] = (rs_raw / rs_ma - 1.0) * 100.0
    else:
        df["rs"] = np.nan

    vol_avg = df["volume"].shift(1).rolling(p.volume_avg_weeks, min_periods=1).mean()
    df["vol_ratio"] = df["volume"] / vol_avg.replace(0, np.nan)
    df["base_high"] = df["high"].shift(1).rolling(p.base_weeks, min_periods=p.base_weeks).max()
    df["base_low"] = df["low"].shift(1).rolling(p.base_weeks, min_periods=p.base_weeks).min()
    return df
