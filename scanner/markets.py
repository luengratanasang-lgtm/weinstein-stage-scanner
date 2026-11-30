"""Markets the scanner covers, where their symbol lists come from, and their benchmarks.

Every loader returns a frame with columns symbol (Yahoo form), name, exchange.
A loader that fails only drops its own market from that week's scan.
"""

from __future__ import annotations

import io
import json
import logging
import re
import urllib.request
from dataclasses import dataclass, field
from typing import Callable

import pandas as pd

from .config import INDEX_NAME, INDEX_SYMBOL, SECTOR_ETFS

log = logging.getLogger(__name__)

UA = "Mozilla/5.0 (compatible; stage-scanner/1.0; personal weekly scan)"


def _get(url: str, timeout: int = 60) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="replace")


# --------------------------------------------------------------------------- US


def load_us() -> pd.DataFrame:
    from .universe import load_universe

    return load_universe()


def load_etf() -> pd.DataFrame:
    from .universe import NASDAQ_URL, OTHER_URL, filter_etf, parse_listing

    return filter_etf(parse_listing(_get(NASDAQ_URL)), parse_listing(_get(OTHER_URL)))


# ----------------------------------------------------------------------- crypto

COINGECKO_URL = (
    "https://api.coingecko.com/api/v3/coins/markets"
    "?vs_currency=usd&order=market_cap_desc&per_page=250&page=1"
)

# Used when CoinGecko cannot be reached: large coins with long Yahoo histories.
FALLBACK_COINS = {
    "BTC": "Bitcoin", "ETH": "Ethereum", "XRP": "XRP", "BNB": "BNB", "SOL": "Solana",
    "DOGE": "Dogecoin", "TRX": "TRON", "ADA": "Cardano", "LINK": "Chainlink", "XLM": "Stellar",
    "BCH": "Bitcoin Cash", "AVAX": "Avalanche", "HBAR": "Hedera", "LTC": "Litecoin",
    "SHIB": "Shiba Inu", "DOT": "Polkadot", "XMR": "Monero", "ETC": "Ethereum Classic",
    "NEAR": "NEAR Protocol", "ICP": "Internet Computer", "ATOM": "Cosmos", "AAVE": "Aave",
    "ALGO": "Algorand", "FIL": "Filecoin", "VET": "VeChain", "XTZ": "Tezos", "EOS": "EOS",
    "THETA": "Theta Network", "HNT": "Helium", "SAND": "The Sandbox", "MANA": "Decentraland",
    "AXS": "Axie Infinity", "EGLD": "MultiversX", "ZEC": "Zcash", "DASH": "Dash",
    "NEO": "NEO", "IOTA": "IOTA", "KCS": "KuCoin Token", "CRO": "Cronos", "QNT": "Quant",
    "MKR": "Maker", "CHZ": "Chiliz", "GRT": "The Graph", "LDO": "Lido DAO", "INJ": "Injective",
    "STX": "Stacks", "IMX": "Immutable", "RUNE": "THORChain", "FLOW": "Flow", "KAVA": "Kava",
}

# Stablecoins and gold tokens (by symbol) and wrapped or staked copies (by name)
# do not trend on their own.
STABLE = re.compile(r"USD|EUR|^DAI$|^GHO$|FRAX|^UST|XAUT|PAXG", re.IGNORECASE)
WRAPPED = re.compile(r"wrapped|staked|bridged|restaking|liquid staking|\bdollar\b|\beuro\b", re.IGNORECASE)


# Tokenized funds, bonds and commodities are listed as coins but are not crypto.
RWA = re.compile(r"treasur|government|t-?bill|\bfund\b|yield|money market|tokenized|\bgold\b|\bsilver\b|\bcredit\b|\bclo\b", re.IGNORECASE)


def pick_coins(coins: list[dict], top: int = 150) -> pd.DataFrame:
    """Top coins by market cap, without stablecoins, wrapped or staked tokens.

    More than 100 are listed because Yahoo has no daily prices for a good share
    of newer coins; about 100 end up on the site.
    """
    out = []
    for c in coins:
        sym = str(c.get("symbol", "")).upper()
        name = str(c.get("name", ""))
        if not sym or not re.fullmatch(r"[A-Z0-9]{2,10}", sym):
            continue
        if STABLE.search(sym) or WRAPPED.search(name) or RWA.search(name) or re.search(r"\bUSD\b", name):
            continue
        price = c.get("current_price")
        out.append({"symbol": f"{sym}-USD", "name": name, "exchange": "Crypto", "price": price})
        if len(out) >= top:
            break
    df = pd.DataFrame(out, columns=["symbol", "name", "exchange", "price"])
    return df.drop_duplicates("symbol").reset_index(drop=True)


def load_crypto() -> pd.DataFrame:
    try:
        coins = json.loads(_get(COINGECKO_URL))
        df = pick_coins(coins)
        if len(df) >= 30:
            return df
        log.warning("CoinGecko returned only %d coins; using the fallback list", len(df))
    except Exception as exc:
        log.warning("CoinGecko failed (%s); using the fallback list", exc)
    return pd.DataFrame(
        {
            "symbol": [f"{s}-USD" for s in FALLBACK_COINS],
            "name": list(FALLBACK_COINS.values()),
            "exchange": "Crypto",
            "price": None,
        }
    )


# ------------------------------------------------------------------- Thailand

SET_XLS_URL = "https://www.set.or.th/dat/eod/listedcompany/static/listedCompanies_en_US.xls"
SET_API_URL = "https://www.set.or.th/api/set/stock/list"
SET50_WIKI = "https://en.wikipedia.org/wiki/SET50_Index_and_SET100_Index"


def thai_symbol(sym: str) -> str:
    return re.sub(r"\s+", "", sym.strip().upper()) + ".BK"


def parse_set_listing(tables: list[pd.DataFrame]) -> pd.DataFrame:
    """The SET 'listed companies' file: find the table with Symbol and Market columns."""
    for t in tables:
        t = _flatten(t)
        cols = {c.lower(): c for c in t.columns}
        sym = next((cols[c] for c in cols if c.strip() == "symbol"), None)
        if sym is None:
            # The file starts with title rows; the real header is a later row.
            for i in range(min(5, len(t))):
                head = [str(x).strip() for x in t.iloc[i]]
                if "symbol" in [h.lower() for h in head]:
                    t = t.iloc[i + 1 :].set_axis(head, axis=1)
                    cols = {c.lower(): c for c in t.columns}
                    sym = cols.get("symbol")
                    break
        if sym is None:
            continue
        name = next((cols[c] for c in cols if c.startswith("company")), None)
        market = next((cols[c] for c in cols if c.strip() == "market"), None)
        df = pd.DataFrame(
            {
                "symbol": t[sym].astype(str).map(thai_symbol),
                "name": t[name].astype(str) if name else "",
                "exchange": t[market].astype(str).str.strip() if market else "SET",
            }
        )
        df = df[df["symbol"].str.fullmatch(r"[A-Z0-9&\-]+\.BK")]
        df = df[df["exchange"].str.upper().isin({"SET", "MAI"})]
        if len(df) > 50:
            return df.drop_duplicates("symbol").reset_index(drop=True)
    raise ValueError("no SET listing table found")


def load_thai() -> pd.DataFrame:
    try:
        return parse_set_listing(pd.read_html(io.StringIO(_get(SET_XLS_URL))))
    except Exception as exc:
        log.warning("SET listed-companies file failed (%s)", exc)
    try:
        data = json.loads(_get(SET_API_URL))
        items = data.get("securitySymbols", data) if isinstance(data, dict) else data
        rows = [
            {"symbol": thai_symbol(i["symbol"]), "name": i.get("nameEN", ""), "exchange": i.get("market", "SET")}
            for i in items
            if i.get("securityType", "S") == "S" and str(i.get("market", "SET")).upper() in {"SET", "MAI"}
        ]
        if len(rows) > 50:
            return pd.DataFrame(rows).drop_duplicates("symbol").reset_index(drop=True)
    except Exception as exc:
        log.warning("SET stock-list API failed (%s)", exc)
    log.warning("falling back to SET100 members from Wikipedia")
    return index_members(SET50_WIKI, ".BK", "SET")


# ------------------------------------------------------- world index members


def _flatten(t: pd.DataFrame) -> pd.DataFrame:
    if isinstance(t.columns, pd.MultiIndex):
        t = t.copy()
        t.columns = [" ".join(str(x) for x in c if not str(x).startswith("Unnamed")).strip() for c in t.columns]
    else:
        t = t.rename(columns=lambda c: str(c).strip())
    return t


TICKER_COL = re.compile(r"^(ticker|symbol|code|epic|stock code|stock symbol|ticker symbol|sgx code|asx code|nse symbol)\b", re.I)
NAME_COL = re.compile(r"^(company|name|constituent|company name|security|stock)\b", re.I)


# Yahoo exchange suffixes. An index member listed on another exchange keeps its
# own suffix (Airbus is AIR.PA in the DAX table).
YAHOO_SUFFIXES = {
    "PA", "DE", "AS", "MI", "MC", "BR", "LS", "SW", "VI", "IR", "HE", "CO", "ST", "OL", "F",
    "L", "T", "HK", "NS", "BO", "AX", "TO", "SI", "BK", "KS", "TW", "SS", "SZ",
}


def clean_ticker(raw: str, suffix: str) -> str | None:
    """'TYO: 7203' / '7203.T' / 'BT.A' -> Yahoo symbol with ``suffix``."""
    s = str(raw).strip().upper()
    if not s or s == "NAN":
        return None
    s = s.split(":")[-1].strip()
    s = re.split(r"[\s\[\(]", s)[0]
    other = re.fullmatch(r"([A-Z0-9&\-]+)\.([A-Z]{1,2})", s)
    if other and other.group(2) in YAHOO_SUFFIXES and f".{other.group(2)}" != suffix:
        return s
    if s.endswith(suffix.upper()):
        s = s[: -len(suffix)]
    if suffix == ".HK":
        digits = re.sub(r"\D", "", s)
        return f"{int(digits):04d}.HK" if digits else None
    if suffix == ".T":
        m = re.match(r"^(\d{4}|\d{3}[A-Z])", s)
        return f"{m.group(1)}.T" if m else None
    if suffix == ".SI":
        return f"{s}.SI" if re.fullmatch(r"[A-Z0-9]{2,5}", s) else None
    s = s.replace(".", "-").replace("/", "-")
    if not re.fullmatch(r"[A-Z0-9&][A-Z0-9&\-]{0,14}", s):
        return None
    return s + suffix


def members_from_tables(tables: list[pd.DataFrame], suffix: str, exchange: str) -> pd.DataFrame:
    best = pd.DataFrame(columns=["symbol", "name", "exchange"])
    for t in tables:
        t = _flatten(t)
        tick = next((c for c in t.columns if TICKER_COL.match(c)), None)
        name = next((c for c in t.columns if NAME_COL.match(c) and c != tick), None)
        if tick is None or name is None:
            continue
        syms = t[tick].map(lambda x: clean_ticker(x, suffix))
        df = pd.DataFrame({"symbol": syms, "name": t[name].astype(str), "exchange": exchange}).dropna()
        df = df.drop_duplicates("symbol")
        if len(df) > len(best):
            best = df
    return best.reset_index(drop=True)


def members_from_list_items(html: str, code_re: str, suffix: str, exchange: str) -> pd.DataFrame:
    """Pages that list members as '<li>Company (TYO: 7203)</li>'."""
    rows = []
    for li in re.findall(r"<li[^>]*>(.*?)</li>", html, flags=re.S | re.I):
        text = re.sub(r"<[^>]+>", "", li)
        text = re.sub(r"&amp;", "&", text)
        m = re.search(code_re, text)
        if not m:
            continue
        sym = clean_ticker(m.group(1), suffix)
        if sym:
            rows.append({"symbol": sym, "name": text.split("(")[0].strip(), "exchange": exchange})
    df = pd.DataFrame(rows, columns=["symbol", "name", "exchange"])
    return df.drop_duplicates("symbol").reset_index(drop=True)


def index_members(url: str, suffix: str, exchange: str, code_re: str | None = None, min_count: int = 10):
    html = _get(url)
    df = pd.DataFrame(columns=["symbol", "name", "exchange"])
    try:
        df = members_from_tables(pd.read_html(io.StringIO(html)), suffix, exchange)
    except ValueError:  # page has no tables
        pass
    if code_re and len(df) < min_count:
        df = members_from_list_items(html, code_re, suffix, exchange)
    if len(df) < min_count:
        raise ValueError(f"found only {len(df)} members at {url}")
    return df


def wiki(page: str, suffix: str, exchange: str, code_re: str | None = None) -> Callable[[], pd.DataFrame]:
    return lambda: index_members(f"https://en.wikipedia.org/wiki/{page}", suffix, exchange, code_re)


# ---------------------------------------------------------------- the markets


@dataclass(frozen=True)
class Market:
    id: str
    label: str  # shown in the market picker
    group: str
    load: Callable[[], pd.DataFrame]
    benchmark: str
    benchmark_name: str
    currency: str
    cur_symbol: str
    min_price: float = 0.0  # site's default filters, in the market's currency
    min_value_m: float = 0.0  # millions of currency traded per day
    sectors: dict = field(default_factory=dict)
    # symbol -> its own benchmark (Bitcoin is measured against the S&P 500)
    rs_benchmarks: dict = field(default_factory=dict)
    volume_is_value: bool = False  # crypto volume on Yahoo is already in USD
    days_per_week: int = 5
    # Used in order when the benchmark has too little history on Yahoo.
    benchmark_fallbacks: dict = field(default_factory=dict)


MARKETS: list[Market] = [
    Market("us", "หุ้นสหรัฐ (NYSE + Nasdaq)", "สหรัฐ", load_us, INDEX_SYMBOL, INDEX_NAME, "USD", "$",
           5, 1, sectors=SECTOR_ETFS),
    Market("etf", "ETF / กองทุนในตลาดสหรัฐ", "สหรัฐ", load_etf, INDEX_SYMBOL, INDEX_NAME, "USD", "$", 5, 1),
    Market("crypto", "คริปโต (อันดับต้น ๆ ตามมูลค่าตลาด)", "คริปโต", load_crypto, "BTC-USD", "Bitcoin", "USD", "$",
           rs_benchmarks={"BTC-USD": INDEX_SYMBOL}, volume_is_value=True, days_per_week=7),
    Market("th", "หุ้นไทย (SET + mai)", "เอเชีย", load_thai, "^SET.BK", "SET Index", "THB", "฿",
           benchmark_fallbacks={"^SET50.BK": "SET50 Index", "TDEX.BK": "ThaiDEX SET50 ETF"}),
    Market("jp", "ญี่ปุ่น (Nikkei 225)", "เอเชีย", wiki("Nikkei_225", ".T", "Tokyo", r"(?:TYO|TSE)\s*:\s*(\d{4}[A-Z]?)"),
           "^N225", "Nikkei 225", "JPY", "¥"),
    Market("hk", "ฮ่องกง (Hang Seng)", "เอเชีย", wiki("Hang_Seng_Index", ".HK", "Hong Kong", r"SEHK\s*:\s*(\d{1,5})"),
           "^HSI", "Hang Seng", "HKD", "HK$"),
    Market("in", "อินเดีย (Nifty 50)", "เอเชีย", wiki("NIFTY_50", ".NS", "NSE"), "^NSEI", "Nifty 50", "INR", "₹"),
    Market("sg", "สิงคโปร์ (STI)", "เอเชีย", wiki("Straits_Times_Index", ".SI", "SGX", r"SGX\s*:\s*([A-Z0-9]{2,5})"),
           "^STI", "Straits Times", "SGD", "S$"),
    Market("au", "ออสเตรเลีย (ASX 200)", "เอเชียแปซิฟิก", wiki("S%26P/ASX_200", ".AX", "ASX"),
           "^AXJO", "S&P/ASX 200", "AUD", "A$"),
    Market("uk", "อังกฤษ (FTSE 100)", "ยุโรป", wiki("FTSE_100_Index", ".L", "London"),
           "^FTSE", "FTSE 100", "GBp", "p"),
    Market("de", "เยอรมนี (DAX)", "ยุโรป", wiki("DAX", ".DE", "XETRA"), "^GDAXI", "DAX", "EUR", "€"),
    Market("fr", "ฝรั่งเศส (CAC 40)", "ยุโรป", wiki("CAC_40", ".PA", "Euronext Paris"), "^FCHI", "CAC 40", "EUR", "€"),
    Market("ca", "แคนาดา (TSX 60)", "อเมริกา", wiki("S%26P/TSX_60", ".TO", "TSX"),
           "^GSPTSE", "S&P/TSX Composite", "CAD", "C$"),
]

BY_ID = {m.id: m for m in MARKETS}


def info(m: Market, scan: dict) -> dict:
    """Entry for markets.json, which the website reads to build the market picker."""
    return {
        "id": m.id,
        "label": m.label,
        "group": m.group,
        "path": "" if m.id == "us" else m.id,
        "benchmark": scan["market"]["index"]["t"],
        "benchmark_name": scan["market"]["index"]["n"],
        "currency": m.currency,
        "cur": m.cur_symbol,
        "min_price": m.min_price,
        "min_value_m": m.min_value_m,
        "count": len(scan["rows"]),
        "as_of": scan["as_of"],
    }
