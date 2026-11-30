"""List of NYSE + Nasdaq common stocks from the Nasdaq Trader symbol directory."""

from __future__ import annotations

import io
import re
import urllib.request

import pandas as pd

NASDAQ_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt"
OTHER_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt"

# otherlisted.txt exchange codes: N = NYSE, A = NYSE American.
NYSE_CODES = {"N", "A"}

# Security names that are not common stock.
EXCLUDE_NAME = re.compile(
    r"\b(?:warrants?|rights?|units?|preferred|preference|notes? due|debentures?|"
    r"subordinated|depositary shares? representing|% )",
    re.IGNORECASE,
)


def _read(url: str) -> pd.DataFrame:
    req = urllib.request.Request(url, headers={"User-Agent": "stage-scanner/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        text = resp.read().decode("utf-8", errors="replace")
    return parse_listing(text)


def parse_listing(text: str) -> pd.DataFrame:
    """Parse a pipe-delimited symbol file, dropping its 'File Creation Time' footer."""
    lines = [ln for ln in text.splitlines() if ln and not ln.startswith("File Creation Time")]
    return pd.read_csv(io.StringIO("\n".join(lines)), sep="|", dtype=str, keep_default_na=False)


def to_yahoo(symbol: str) -> str:
    """BRK.B -> BRK-B (Yahoo uses a dash for share classes)."""
    return symbol.replace(".", "-")


def filter_common(nasdaq: pd.DataFrame, other: pd.DataFrame) -> pd.DataFrame:
    """Return columns symbol, name, exchange for common stocks only."""
    n = nasdaq[(nasdaq["Test Issue"] == "N") & (nasdaq["ETF"] == "N")]
    n = pd.DataFrame({"symbol": n["Symbol"], "name": n["Security Name"], "exchange": "NASDAQ"})

    o = other[
        (other["Test Issue"] == "N") & (other["ETF"] == "N") & (other["Exchange"].isin(NYSE_CODES))
    ]
    o = pd.DataFrame(
        {
            "symbol": o["ACT Symbol"],
            "name": o["Security Name"],
            "exchange": o["Exchange"].map({"N": "NYSE", "A": "NYSE American"}),
        }
    )

    allc = pd.concat([n, o], ignore_index=True)
    allc = allc[~allc["symbol"].str.contains(r"[\$\^]", regex=True)]
    allc = allc[~allc["name"].str.contains(EXCLUDE_NAME)]
    allc["symbol"] = allc["symbol"].map(to_yahoo)
    allc["name"] = allc["name"].str.replace(r"\s+-\s+(Class [A-Z] )?Common Stock.*$", "", regex=True)
    return allc.drop_duplicates("symbol").sort_values("symbol").reset_index(drop=True)


def filter_etf(nasdaq: pd.DataFrame, other: pd.DataFrame) -> pd.DataFrame:
    """Return columns symbol, name, exchange for exchange-traded funds on any US exchange."""
    n = nasdaq[(nasdaq["Test Issue"] == "N") & (nasdaq["ETF"] == "Y")]
    n = pd.DataFrame({"symbol": n["Symbol"], "name": n["Security Name"], "exchange": "NASDAQ"})
    o = other[(other["Test Issue"] == "N") & (other["ETF"] == "Y")]
    codes = {"N": "NYSE", "A": "NYSE American", "P": "NYSE Arca", "Z": "Cboe BZX", "V": "IEX"}
    o = pd.DataFrame(
        {"symbol": o["ACT Symbol"], "name": o["Security Name"], "exchange": o["Exchange"].map(codes).fillna("")}
    )
    allc = pd.concat([n, o], ignore_index=True)
    allc = allc[~allc["symbol"].str.contains(r"[\$\^]", regex=True)]
    allc["symbol"] = allc["symbol"].map(to_yahoo)
    return allc.drop_duplicates("symbol").sort_values("symbol").reset_index(drop=True)


def load_universe() -> pd.DataFrame:
    return filter_common(_read(NASDAQ_URL), _read(OTHER_URL))
