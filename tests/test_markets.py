import datetime as dt
import io
import json

import pandas as pd
import pytest

import scanner.run as run_mod
from scanner import markets
from scanner.universe import filter_etf, parse_listing
from tests.test_run import fake_daily


@pytest.mark.parametrize(
    "raw, suffix, expected",
    [
        ("TYO: 7203", ".T", "7203.T"),
        ("7203.T", ".T", "7203.T"),
        ("SEHK: 5", ".HK", "0005.HK"),
        ("0700", ".HK", "0700.HK"),
        ("BT.A", ".L", "BT-A.L"),
        ("ADS.DE", ".DE", "ADS.DE"),
        ("NSE: RELIANCE", ".NS", "RELIANCE.NS"),
        ("BAM.A", ".TO", "BAM-A.TO"),
        ("D05", ".SI", "D05.SI"),
        ("AIR.PA", ".DE", "AIR.PA"),
        ("MT.AS", ".PA", "MT.AS"),
        ("", ".L", None),
        ("nan", ".L", None),
    ],
)
def test_clean_ticker(raw, suffix, expected):
    assert markets.clean_ticker(raw, suffix) == expected


def test_members_from_tables_picks_the_constituents_table():
    html = """
    <table><tr><th>Year</th><th>Close</th></tr><tr><td>2024</td><td>1</td></tr></table>
    <table>
      <tr><th>Company</th><th>Ticker</th><th>Sector</th></tr>
      <tr><td>Anglo American</td><td>AAL</td><td>Mining</td></tr>
      <tr><td>BT Group</td><td>BT.A</td><td>Telecom</td></tr>
      <tr><td>BT Group dup</td><td>BT.A</td><td>Telecom</td></tr>
    </table>"""
    df = markets.members_from_tables(pd.read_html(io.StringIO(html)), ".L", "London")
    assert df["symbol"].tolist() == ["AAL.L", "BT-A.L"]
    assert df["name"].tolist() == ["Anglo American", "BT Group"]


def test_members_from_list_items():
    html = """<ul>
      <li><a href="/x">Toyota Motor Corp.</a> (<a>TYO</a>: <a>7203</a>)</li>
      <li>Sony Group Corp. (TYO: 6758)</li>
      <li>Not a member</li></ul>"""
    df = markets.members_from_list_items(html, r"(?:TYO|TSE)\s*:\s*(\d{4}[A-Z]?)", ".T", "Tokyo")
    assert df["symbol"].tolist() == ["7203.T", "6758.T"]
    assert df["name"].tolist()[0] == "Toyota Motor Corp."


def test_pick_coins_skips_stablecoins_and_wrapped_tokens():
    coins = [
        {"id": "bitcoin", "symbol": "btc", "name": "Bitcoin", "current_price": 90000},
        {"id": "tether", "symbol": "usdt", "name": "Tether", "current_price": 1.0},
        {"id": "ethereum", "symbol": "eth", "name": "Ethereum", "current_price": 3000},
        {"id": "wrapped-bitcoin", "symbol": "wbtc", "name": "Wrapped Bitcoin", "current_price": 90000},
        {"id": "lido-staked-ether", "symbol": "steth", "name": "Lido Staked Ether", "current_price": 3000},
        {"id": "hyperliquid", "symbol": "hype", "name": "Hyperliquid", "current_price": 30},
        {"id": "dai", "symbol": "dai", "name": "Dai", "current_price": 1.0},
        {"id": "neuron", "symbol": "nrn", "name": "Neuron", "current_price": 0.1},
        {"id": "ousg", "symbol": "ousg", "name": "OUSG (Ondo Short-Term US Government Treasuries)", "current_price": 112},
        {"id": "janus-henderson-anemoy-aaa-clo-fund", "symbol": "jaaa", "name": "Janus Henderson Anemoy AAA CLO Fund", "current_price": 1.02},
    ]
    df = markets.pick_coins(coins)
    assert df["symbol"].tolist() == ["BTC-USD", "ETH-USD", "HYPE-USD", "NRN-USD"]


def test_parse_set_listing_with_title_row():
    html = """<table>
      <tr><td>List of Listed Companies &amp; Contact Information</td><td></td><td></td></tr>
      <tr><td>Symbol</td><td>Company</td><td>Market</td></tr>
      """ + "".join(f"<tr><td>S{i}</td><td>Co {i}</td><td>{'mai' if i % 2 else 'SET'}</td></tr>" for i in range(60)) + """
      <tr><td>XYZ</td><td>Fund</td><td>TFEX</td></tr>
    </table>"""
    df = markets.parse_set_listing(pd.read_html(io.StringIO(html)))
    assert len(df) == 60
    assert df["symbol"].iloc[0] == "S0.BK"
    assert set(df["exchange"]) == {"SET", "mai"}


def test_filter_etf_keeps_funds_only():
    nasdaq = parse_listing(
        "Symbol|Security Name|Market Category|Test Issue|Financial Status|Round Lot Size|ETF|NextShares\n"
        "AAPL|Apple Inc. - Common Stock|Q|N|N|100|N|N\n"
        "QQQ|Invesco QQQ Trust, Series 1|G|N|N|100|Y|N\n"
    )
    other = parse_listing(
        "ACT Symbol|Security Name|Exchange|CQS Symbol|ETF|Round Lot Size|Test Issue|NASDAQ Symbol\n"
        "SPY|SPDR S&P 500 ETF|P|SPY|Y|100|N|SPY\n"
        "BRK.B|Berkshire Hathaway Inc. Class B|N|BRK.B|N|100|N|BRK.B\n"
        "TST|Test ETF|P|TST|Y|100|Y|TST\n"
    )
    df = filter_etf(nasdaq, other)
    assert df["symbol"].tolist() == ["QQQ", "SPY"]
    assert df.set_index("symbol").loc["SPY", "exchange"] == "NYSE Arca"


def _patch_download(monkeypatch):
    def fake(syms, period="4y"):
        out = {}
        for s in syms:
            if s == "MISSING":
                continue
            d = fake_daily("UP" if s in ("BTC-USD", "ETH-USD") else s)
            out[s] = d
        return out

    monkeypatch.setattr(run_mod, "download_daily", fake)


def test_crypto_market_uses_its_own_benchmarks(tmp_path, monkeypatch):
    _patch_download(monkeypatch)
    universe = pd.DataFrame(
        {
            "symbol": ["BTC-USD", "ETH-USD", "BAD-USD"],
            "name": ["Bitcoin", "Ethereum", "Wrong coin"],
            "exchange": "Crypto",
            "price": [None, None, 5000.0],  # BAD-USD on Yahoo trades near 100: another coin
        }
    )
    m = markets.BY_ID["crypto"]
    scan = run_mod.run(
        tmp_path,
        universe,
        today=dt.date(2026, 11, 28),
        index_symbol=m.benchmark,
        index_name=m.benchmark_name,
        sectors=m.sectors,
        rs_benchmarks=m.rs_benchmarks,
        volume_is_value=True,
        days_per_week=7,
    )
    by = {r["t"]: r for r in scan["rows"]}
    assert set(by) == {"BTC-USD", "ETH-USD"}
    assert by["ETH-USD"]["rs"] == pytest.approx(0, abs=0.01)  # same series as BTC
    assert by["BTC-USD"]["rs"] > 0  # Bitcoin vs the S&P 500
    assert by["BTC-USD"]["dv"] == round(5e6 / 7)  # volume already in USD
    assert scan["market"]["sectors"] == []
    assert scan["missing"] == 1


def test_run_markets_writes_each_market_and_skips_failures(tmp_path, monkeypatch):
    _patch_download(monkeypatch)
    us = pd.DataFrame({"symbol": ["UP", "DOWN"], "name": ["Up", "Down"], "exchange": "NYSE"})
    jp = pd.DataFrame({"symbol": ["7203.T"], "name": ["Toyota"], "exchange": "Tokyo"})

    def broken():
        raise ValueError("page changed")

    monkeypatch.setitem(markets.BY_ID, "us", markets.BY_ID["us"].__class__(**{**markets.BY_ID["us"].__dict__, "load": lambda: us}))
    monkeypatch.setitem(markets.BY_ID, "jp", markets.BY_ID["jp"].__class__(**{**markets.BY_ID["jp"].__dict__, "load": lambda: jp}))
    monkeypatch.setitem(markets.BY_ID, "hk", markets.BY_ID["hk"].__class__(**{**markets.BY_ID["hk"].__dict__, "load": broken}))

    written = run_mod.run_markets(tmp_path, ["us", "jp", "hk"], today=dt.date(2026, 11, 28))
    assert [w["id"] for w in written] == ["us", "jp"]
    assert (tmp_path / "scan.json").exists()
    jp_scan = json.loads((tmp_path / "jp" / "scan.json").read_text())
    assert jp_scan["market"]["index"]["t"] == "^N225"
    assert [r["t"] for r in jp_scan["rows"]] == ["7203.T"]
    assert (tmp_path / "jp" / "stocks" / "72.json").exists()
    listed = json.loads((tmp_path / "markets.json").read_text())
    assert listed[1] == {**listed[1], "id": "jp", "path": "jp", "currency": "JPY", "count": 1}
    assert not (tmp_path / "hk").exists()


def test_benchmark_falls_back_when_the_index_has_little_history(tmp_path, monkeypatch):
    def fake(syms, period="4y"):
        out = {s: fake_daily("UP") for s in syms if s != "^SET.BK"}
        out["^SET.BK"] = fake_daily("UP").tail(5)  # Yahoo returns only a few days
        return out

    monkeypatch.setattr(run_mod, "download_daily", fake)
    uni = pd.DataFrame({"symbol": ["PTT.BK"], "name": ["PTT"], "exchange": "SET"})
    m = markets.BY_ID["th"]
    scan = run_mod.run(
        tmp_path, uni, today=dt.date(2026, 11, 28), index_symbol=m.benchmark,
        index_name=m.benchmark_name, index_fallbacks=m.benchmark_fallbacks, sectors={},
    )
    assert scan["market"]["index"]["t"] == "^SET50.BK"
    assert markets.info(m, scan)["benchmark_name"] == "SET50 Index"
    assert [r["t"] for r in scan["rows"]] == ["PTT.BK"]
