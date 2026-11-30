import datetime as dt

import numpy as np
import pandas as pd
import pytest

from scanner.analyze import summary
from scanner.config import DEFAULT
from scanner.indicators import add_indicators, to_weekly
from scanner.run import shard_key
from scanner.stages import classify, raw_stage
from scanner.universe import filter_common, parse_listing


def weekly(closes, volumes=None, start="2020-01-03"):
    closes = np.asarray(closes, dtype=float)
    idx = pd.date_range(start, periods=len(closes), freq="W-FRI")
    opens = np.r_[closes[0], closes[:-1]]
    vol = np.full(len(closes), 1_000_000.0) if volumes is None else np.asarray(volumes, float)
    return pd.DataFrame(
        {
            "open": opens,
            "high": np.maximum(opens, closes) * 1.005,
            "low": np.minimum(opens, closes) * 0.995,
            "close": closes,
            "volume": vol,
        },
        index=idx,
    )


def flat_index(df):
    return pd.Series(100.0, index=df.index)


def run(closes, volumes=None):
    w = weekly(closes, volumes)
    return classify(add_indicators(w, flat_index(w)))


def wiggle(level, n):
    return [level * (1.01 if i % 2 else 0.99) for i in range(n)]


def test_steady_uptrend_is_stage_2_with_positive_rs():
    out = run([50 * 1.01**i for i in range(120)])
    assert out["stage"].iloc[-1] == 2
    assert out["rs"].iloc[-1] > 0


def test_steady_downtrend_is_stage_4():
    out = run([100 * 0.99**i for i in range(120)])
    assert out["stage"].iloc[-1] == 4


def test_flat_after_decline_is_stage_1():
    down = [100 * 0.985**i for i in range(80)]
    out = run(down + wiggle(down[-1], 60))
    assert out["stage"].iloc[-1] == 1


def test_flat_after_advance_is_stage_3():
    up = [50 * 1.015**i for i in range(80)]
    out = run(up + wiggle(up[-1], 60))
    assert out["stage"].iloc[-1] == 3


def test_breakout_on_volume_switches_to_stage_2_at_once():
    down = [100 * 0.985**i for i in range(70)]
    base = wiggle(down[-1], 45)
    closes = down + base + [down[-1] * 1.12]
    volumes = [1_000_000.0] * (len(closes) - 1) + [3_000_000.0]
    out = run(closes, volumes)
    assert out["stage"].iloc[-2] == 1
    assert out["signal"].iloc[-1] == "breakout"
    assert out["stage"].iloc[-1] == 2
    assert out["weeks_in_stage"].iloc[-1] == 1


def test_breakout_without_volume_is_not_a_signal():
    down = [100 * 0.985**i for i in range(70)]
    closes = down + wiggle(down[-1], 45) + [down[-1] * 1.12]
    out = run(closes)
    assert out["signal"].iloc[-1] is None


def test_breakdown_switches_to_stage_4_at_once():
    up = [50 * 1.015**i for i in range(70)]
    closes = up + wiggle(up[-1], 45) + [up[-1] * 0.85]
    out = run(closes)
    assert out["stage"].iloc[-2] == 3
    assert out["signal"].iloc[-1] == "breakdown"
    assert out["stage"].iloc[-1] == 4


def _frame(slopes, above=True):
    n = len(slopes)
    idx = pd.date_range("2020-01-03", periods=n, freq="W-FRI")
    return pd.DataFrame(
        {
            "close": [110.0 if above else 90.0] * n,
            "ma": [100.0] * n,
            "slope": slopes,
            "rs": [1.0] * n,
            "vol_ratio": [1.0] * n,
            "base_high": [np.nan] * n,
            "base_low": [np.nan] * n,
        },
        index=idx,
    )


def test_one_week_blip_does_not_change_stage():
    out = classify(_frame([5.0] * 5 + [0.0] + [5.0] * 3))
    assert list(out["stage"]) == [2] * 9
    assert out["note"].iloc[5] == "pending_3"


def test_two_flat_weeks_confirm_stage_3():
    out = classify(_frame([5.0] * 5 + [0.0, 0.0]))
    assert out["stage"].iloc[-2] == 2
    assert out["stage"].iloc[-1] == 3
    assert out["weeks_in_stage"].iloc[-1] == 1


@pytest.mark.parametrize(
    "close, slope, last_trend, expected",
    [
        (110, 3, None, (2, None)),
        (90, 3, 2, (2, "below_ma")),
        (90, -3, 4, (4, None)),
        (110, -3, 4, (4, "above_ma")),
        (105, 0.5, 2, (3, None)),
        (95, -0.5, 4, (1, None)),
        (95, 0.0, None, (1, None)),
    ],
)
def test_decision_table(close, slope, last_trend, expected):
    assert raw_stage(close, 100.0, slope, last_trend, DEFAULT) == expected


def test_not_enough_history_has_no_stage():
    w = weekly([50 * 1.01**i for i in range(45)])
    df = classify(add_indicators(w, flat_index(w)))
    s = summary(df)
    assert s["st"] is None
    assert s["weeks"] == 45


def _daily(start, end):
    idx = pd.bdate_range(start, end)
    return pd.DataFrame(
        {"open": 1.0, "high": 1.0, "low": 1.0, "close": np.arange(len(idx), dtype=float) + 1, "volume": 10.0},
        index=idx,
    )


def test_to_weekly_drops_week_in_progress():
    daily = _daily("2026-11-02", "2026-11-25")  # ends Wednesday
    w = to_weekly(daily, today=dt.date(2026, 11, 25))
    assert w.index[-1] == pd.Timestamp("2026-11-20")


def test_to_weekly_keeps_week_cut_short_by_holiday():
    daily = _daily("2026-11-02", "2026-11-25")
    w = to_weekly(daily, today=dt.date(2026, 11, 28))
    assert w.index[-1] == pd.Timestamp("2026-11-27")
    assert w["volume"].iloc[-1] == 30.0


def test_universe_filter_keeps_common_stock_only():
    nasdaq = parse_listing(
        "Symbol|Security Name|Market Category|Test Issue|Financial Status|Round Lot Size|ETF|NextShares\n"
        "AAPL|Apple Inc. - Common Stock|Q|N|N|100|N|N\n"
        "QQQ|Invesco QQQ Trust, Series 1|G|N|N|100|Y|N\n"
        "ABCDW|ABC Corp - Warrants|S|N|N|100|N|N\n"
        "ZZZT|Test Co|Q|Y|N|100|N|N\n"
        "File Creation Time: 1130202612:00|||||||\n"
    )
    other = parse_listing(
        "ACT Symbol|Security Name|Exchange|CQS Symbol|ETF|Round Lot Size|Test Issue|NASDAQ Symbol\n"
        "BRK.B|Berkshire Hathaway Inc. Class B Common Stock|N|BRK.B|N|100|N|BRK.B\n"
        "SPY|SPDR S&P 500 ETF|P|SPY|Y|100|N|SPY\n"
        "XYZ$A|XYZ Corp 6% Preferred|N|XYZpA|N|100|N|XYZ-A\n"
        "IEXC|Some IEX Co|V|IEXC|N|100|N|IEXC\n"
        "File Creation Time: 1130202612:00|||||||\n"
    )
    out = filter_common(nasdaq, other)
    assert out["symbol"].tolist() == ["AAPL", "BRK-B"]
    assert out.loc[out["symbol"] == "AAPL", "name"].item() == "Apple Inc."


def test_shard_key():
    assert shard_key("AAPL") == "AA"
    assert shard_key("F") == "F_"
    assert shard_key("BRK-B") == "BR"
    assert shard_key("^GSPC") == "_G"


def test_new_lows_inside_stage_4_are_not_breakdowns():
    out = run([100 * 0.99**i for i in range(120)])
    assert (out["signal"].tail(60) == "breakdown").sum() == 0


def test_new_highs_inside_stage_2_are_not_breakouts():
    out = run([50 * 1.01**i for i in range(120)], [1e6, 3e6] * 60)
    assert (out["signal"].tail(60) == "breakout").sum() == 0
