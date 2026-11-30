"use client";

import { useEffect, useRef, useState } from "react";

// Free embeddable widgets from TradingView (https://www.tradingview.com/widget-docs/).
// They load TradingView's own data in an iframe; nothing here feeds the Stage formula.

export type TvWidget = "advanced-chart" | "symbol-info" | "symbol-profile" | "financials";

/** Map our ticker and exchange to a TradingView symbol, e.g. BRK-B on NYSE -> NYSE:BRK.B. */
// Yahoo index symbols -> TradingView.
const TV_INDEX: Record<string, string> = {
  "^GSPC": "SP:SPX",
  "^N225": "TVC:NI225",
  "^HSI": "TVC:HSI",
  "^FTSE": "TVC:UKX",
  "^GDAXI": "XETR:DAX",
  "^FCHI": "TVC:CAC40",
  "^NSEI": "NSE:NIFTY",
  "^AXJO": "ASX:XJO",
  "^GSPTSE": "TSX:TSX",
  "^STI": "TVC:STI",
  "^SET.BK": "SET:SET",
  "^SET50.BK": "SET:SET50",
};

// Yahoo exchange suffix -> TradingView exchange prefix.
const TV_SUFFIX: Record<string, string> = {
  T: "TSE",
  HK: "HKEX",
  NS: "NSE",
  SI: "SGX",
  AX: "ASX",
  L: "LSE",
  DE: "XETR",
  PA: "EURONEXT",
  AS: "EURONEXT",
  TO: "TSX",
  BK: "SET",
};

export function tvSymbol(ticker: string, exchange?: string): string {
  const up = ticker.toUpperCase();
  if (TV_INDEX[up]) return TV_INDEX[up];
  const coin = up.match(/^([A-Z0-9]+)-USD$/);
  if (coin) return `CRYPTO:${coin[1]}USD`;
  const intl = up.match(/^(.+)\.([A-Z]{1,2})$/);
  if (intl && TV_SUFFIX[intl[2]]) {
    const code = intl[2] === "HK" ? String(Number(intl[1])) : intl[1].replace(/-/g, ".");
    return `${TV_SUFFIX[intl[2]]}:${code}`;
  }
  const t = up.replace(/-/g, ".");
  const ex: Record<string, string> = {
    NASDAQ: "NASDAQ",
    NYSE: "NYSE",
    "NYSE American": "AMEX",
    "NYSE Arca": "AMEX",
  };
  // The sector ETFs (XLK, ...) have no exchange in the scan and list on NYSE Arca.
  const prefix = exchange ? ex[exchange] : /^XL[A-Z]{1,2}$/.test(t) ? "AMEX" : undefined;
  return prefix ? `${prefix}:${t}` : t;
}

function isDark(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export default function TradingViewWidget({
  widget,
  symbol,
  height,
  phoneHeight,
  options = {},
}: {
  widget: TvWidget;
  symbol: string;
  /** Pixel height. Phones get the smaller value when one is given. */
  height: number;
  phoneHeight?: number;
  options?: Record<string, unknown>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const optionsKey = JSON.stringify(options);
  // Chosen after mount, so phones don't load the widget twice.
  const [px, setPx] = useState<number | null>(null);
  useEffect(() => {
    const phone = window.matchMedia("(max-width: 640px)");
    const update = () => setPx(phone.matches && phoneHeight ? phoneHeight : height);
    update();
    phone.addEventListener("change", update);
    return () => phone.removeEventListener("change", update);
  }, [height, phoneHeight]);

  useEffect(() => {
    const host = ref.current;
    if (!host || px === null) return;
    host.innerHTML = "";
    const inner = document.createElement("div");
    inner.className = "tradingview-widget-container__widget";
    inner.style.height = "100%";
    inner.style.width = "100%";
    host.appendChild(inner);

    const config = {
      symbol,
      locale: "th_TH",
      colorTheme: isDark() ? "dark" : "light",
      theme: isDark() ? "dark" : "light",
      isTransparent: true,
      // The embed script copies these onto the container. A "100%" height there
      // collapses the box to the iframe default (~150px), so use whole pixels.
      width: "100%",
      height: Math.round(px),
      autosize: false,
      ...JSON.parse(optionsKey),
    };
    const script = document.createElement("script");
    script.src = `https://s3.tradingview.com/external-embedding/embed-widget-${widget}.js`;
    script.async = true;
    script.type = "text/javascript";
    script.innerHTML = JSON.stringify(config);
    host.appendChild(script);

    return () => {
      host.innerHTML = "";
    };
  }, [widget, symbol, optionsKey, px]);

  return <div ref={ref} className="tradingview-widget-container" style={{ height: px ?? height, width: "100%" }} />;
}
