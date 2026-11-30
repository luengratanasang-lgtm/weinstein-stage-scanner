"use client";

import { useEffect, useRef } from "react";

// Free embeddable widgets from TradingView (https://www.tradingview.com/widget-docs/).
// They load TradingView's own data in an iframe; nothing here feeds the Stage formula.

export type TvWidget = "advanced-chart" | "symbol-info" | "symbol-profile" | "financials";

/** Map our ticker and exchange to a TradingView symbol, e.g. BRK-B on NYSE -> NYSE:BRK.B. */
export function tvSymbol(ticker: string, exchange?: string): string {
  if (ticker === "^GSPC") return "SP:SPX";
  const t = ticker.toUpperCase().replace(/-/g, ".");
  const ex: Record<string, string> = { NASDAQ: "NASDAQ", NYSE: "NYSE", "NYSE American": "AMEX" };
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
  options = {},
}: {
  widget: TvWidget;
  symbol: string;
  height: number | string;
  options?: Record<string, unknown>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const optionsKey = JSON.stringify(options);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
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
      width: "100%",
      height: "100%",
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
  }, [widget, symbol, optionsKey]);

  return <div ref={ref} className="tradingview-widget-container" style={{ height, width: "100%" }} />;
}
