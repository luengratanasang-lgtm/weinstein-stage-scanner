"""Weinstein stage classification, week by week.

Decision table (price vs MA30 x MA30 direction):

    price above, MA rising   -> Stage 2
    price below, MA falling  -> Stage 4
    MA flat                  -> Stage 3 if the last trend stage was 2, else Stage 1
    price below, MA rising   -> Stage 2, note "below_ma" (warning)
    price above, MA falling  -> Stage 4, note "above_ma" (may be turning into 1)

A new stage must repeat for ``confirm_weeks`` weeks before the label changes,
except a breakout (switches to 2 at once) and a breakdown (switches to 4 at once).
"""

from __future__ import annotations

import math

import pandas as pd

from .config import DEFAULT, Params

STAGE_NAMES = {1: "Basing", 2: "Advancing", 3: "Top", 4: "Declining"}


def _isnan(x) -> bool:
    return x is None or (isinstance(x, float) and math.isnan(x))


def detect_signal(row: pd.Series, rs_prev: float, p: Params) -> str | None:
    """Return "breakout", "breakdown" or None for one weekly row."""
    close, ma, slope = row["close"], row["ma"], row["slope"]
    if _isnan(ma) or _isnan(slope):
        return None
    base_high, base_low = row["base_high"], row["base_low"]
    rs = row["rs"]
    if not _isnan(base_high) and close > base_high and close > ma and slope >= -p.flat_slope_pct:
        vol_ok = not _isnan(row["vol_ratio"]) and row["vol_ratio"] >= p.breakout_volume_mult
        rs_ok = (not _isnan(rs)) and (rs > 0 or (not _isnan(rs_prev) and rs > rs_prev))
        if vol_ok and rs_ok:
            return "breakout"
    if not _isnan(base_low) and close < base_low and close < ma and slope <= p.flat_slope_pct:
        return "breakdown"
    return None


def raw_stage(close: float, ma: float, slope: float, last_trend: int | None, p: Params):
    """Stage and note from the decision table, before confirmation."""
    above = close > ma
    if slope > p.flat_slope_pct:
        return (2, None) if above else (2, "below_ma")
    if slope < -p.flat_slope_pct:
        return (4, None) if not above else (4, "above_ma")
    return (3 if last_trend == 2 else 1), None


def classify(df: pd.DataFrame, p: Params = DEFAULT) -> pd.DataFrame:
    """Add stage, note, signal and weeks_in_stage columns to an indicator frame."""
    stages, notes, signals, weeks = [], [], [], []
    confirmed: int | None = None
    last_trend: int | None = None
    pending: int | None = None
    pending_count = 0
    in_stage = 0
    rs_hist = df["rs"].tolist()

    for i, (_, row) in enumerate(df.iterrows()):
        if _isnan(row["ma"]) or _isnan(row["slope"]):
            stages.append(None)
            notes.append(None)
            signals.append(None)
            weeks.append(None)
            continue

        rs_prev = rs_hist[i - 4] if i >= 4 else float("nan")
        signal = detect_signal(row, rs_prev, p)
        # A new high inside Stage 2 (or a new low inside Stage 4) continues the
        # trend; only the move out of another stage counts as a signal.
        if (signal == "breakout" and confirmed == 2) or (signal == "breakdown" and confirmed == 4):
            signal = None
        raw, note = raw_stage(row["close"], row["ma"], row["slope"], last_trend, p)
        forced = False
        if signal == "breakout":
            raw, note, forced = 2, None, True
        elif signal == "breakdown":
            raw, note, forced = 4, None, True

        previous = confirmed
        if confirmed is None or forced:
            confirmed = raw
            pending, pending_count = None, 0
        elif raw == confirmed:
            pending, pending_count = None, 0
        else:
            if raw == pending:
                pending_count += 1
            else:
                pending, pending_count = raw, 1
            if pending_count >= p.confirm_weeks:
                confirmed = raw
                pending, pending_count = None, 0

        if confirmed != previous:
            in_stage = 1
        else:
            in_stage += 1
        if confirmed in (2, 4):
            last_trend = confirmed
        if pending is not None and note is None:
            note = f"pending_{pending}"

        stages.append(confirmed)
        notes.append(note)
        signals.append(signal)
        weeks.append(in_stage)

    out = df.copy()
    out["stage"] = pd.array(stages, dtype="Int64")
    out["note"] = pd.Series(notes, index=df.index, dtype=object)
    out["signal"] = pd.Series(signals, index=df.index, dtype=object)
    out["weeks_in_stage"] = pd.array(weeks, dtype="Int64")
    return out
