"use client";

import { useEffect, useState } from "react";
import { loadMarkets, loadScan, US_MARKET, type MarketInfo, type Scan } from "@/lib/data";

export function useScan(market = "us") {
  const [scan, setScan] = useState<Scan | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setScan(null);
    setError(null);
    loadScan(market)
      .then((s) => live && setScan(s))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [market]);
  return { scan, error };
}

/** The markets list, plus the entry for ``market`` (US until the list loads). */
export function useMarkets(market = "us") {
  const [markets, setMarkets] = useState<MarketInfo[]>([US_MARKET]);
  useEffect(() => {
    loadMarkets().then(setMarkets);
  }, []);
  const info = markets.find((m) => m.id === market) ?? (market === "us" ? US_MARKET : null);
  return { markets, info };
}
