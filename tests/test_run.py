import datetime as dt
import json

import numpy as np
import pandas as pd

import scanner.run as run_mod


def fake_daily(symbol: str) -> pd.DataFrame:
    idx = pd.bdate_range("2022-11-28", "2026-11-27")
    n = len(idx)
    t = np.arange(n)
    if symbol == "UP":
        close = 20 * 1.002**t
    elif symbol == "DOWN":
        close = 200 * 0.998**t
    elif symbol == "NEW":
        close = np.full(n, 10.0)
        idx, close = idx[-100:], close[-100:]
    else:
        close = 100 * (1 + 0.0004 * t)
    return pd.DataFrame(
        {"open": close, "high": close * 1.01, "low": close * 0.99, "close": close, "volume": 1e6},
        index=idx,
    )


def test_full_run_writes_scan_and_shards(tmp_path, monkeypatch):
    monkeypatch.setattr(
        run_mod, "download_daily", lambda syms, period="4y": {s: fake_daily(s) for s in syms}
    )
    universe = pd.DataFrame(
        {"symbol": ["UP", "DOWN", "NEW"], "name": ["Up Co", "Down Co", "New Co"], "exchange": "NYSE"}
    )
    scan = run_mod.run(tmp_path, universe, today=dt.date(2026, 11, 28))

    data = json.loads((tmp_path / "scan.json").read_text())
    assert data["as_of"] == "2026-11-27"
    by = {r["t"]: r for r in data["rows"]}
    assert by["UP"]["st"] == 2 and by["UP"]["rs"] > 0
    assert by["DOWN"]["st"] == 4 and by["DOWN"]["rs"] < 0
    assert by["NEW"]["st"] is None
    assert data["market"]["counts"] == [0, 1, 0, 1]
    assert len(data["market"]["sectors"]) == 11
    assert data["market"]["history"][-1]["w"] == "2026-11-27"
    last = data["market"]["history"][-1]
    assert last["n"] == 2 and last["a"] == 1 and last["r"] == 1
    assert len(data["market"]["history"]) == 52
    health = data["market"]["health"]
    assert 0 <= health["score"] <= 100 and health["parts"]["momentum"] is not None
    assert data["market"]["rotation"]["lead"] in ("cyclical", "defensive")

    up = json.loads((tmp_path / "stocks" / "UP.json").read_text())["UP"]
    assert len(up["w"]) == 156 and up["st"][-1] == 2
    market = json.loads((tmp_path / "stocks" / "_market.json").read_text())
    assert "^GSPC" in market
    assert scan["missing"] == 0
