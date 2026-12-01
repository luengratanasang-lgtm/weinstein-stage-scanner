// Types and loaders for the JSON files written by `python -m scanner.run`.

export type Stage = 1 | 2 | 3 | 4;
export type Signal = "breakout" | "breakdown" | null;

export interface Row {
  t: string; // ticker
  n: string; // name
  x?: string; // exchange
  date: string;
  st: Stage | null;
  prev: Stage | null;
  chg: boolean;
  wk: number | null;
  c: number | null;
  d: number | null; // % from MA30
  sl: number | null; // MA30 slope, % over 4 weeks
  rs: number | null; // Mansfield RS
  vr: number | null; // volume vs 4-week average
  dv: number | null; // average daily dollar volume, last 4 weeks
  sig: Signal;
  note: string | null;
  weeks: number;
  m?: string; // market id, set on the client when rows of several markets are mixed
}

export interface MarketInfo {
  id: string;
  label: string;
  group: string;
  path: string; // "" for US stocks, else the folder under /data/
  benchmark: string;
  benchmark_name: string;
  currency: string;
  cur: string; // currency sign
  min_price: number;
  min_value_m: number;
  count: number;
  as_of: string;
}

export interface Scan {
  as_of: string;
  generated: string;
  params: Record<string, number>;
  market: {
    index: Row;
    sectors: Row[];
    counts: [number, number, number, number];
    history: HistoryWeek[];
    health?: Health | null;
    rotation?: Rotation | null;
  };
  rows: Row[];
  missing: number;
}

export interface HistoryWeek {
  w: string;
  s: [number, number, number, number]; // stocks in stage 1..4
  n?: number; // stocks with a stage
  a?: number; // stocks closing above MA30
  r?: number; // stocks with Mansfield RS above 0
  sc?: number | null; // market health score that week
}

export interface Health {
  score: number;
  zone: "healthy" | "neutral" | "weak";
  parts: { above: number; net: number; rs: number; momentum: number | null };
  change: number | null;
  healthy: number;
  weak: number;
}

export interface Rotation {
  cyclical: number;
  defensive: number;
  lead: "cyclical" | "defensive";
  groups: { cyclical: string[]; defensive: string[] };
}

export interface Series {
  w: string[];
  o: (number | null)[];
  h: (number | null)[];
  l: (number | null)[];
  c: (number | null)[];
  v: (number | null)[];
  ma: (number | null)[];
  rs: (number | null)[];
  st: (Stage | null)[];
  sig: Signal[];
}

/** Stage labels, one set for the whole site (design system: Stage.STAGES). */
export const STAGE: Record<Stage, { code: string; th: string; en: string; color: string; tint: string }> = {
  1: { code: "S1", th: "สะสมฐาน", en: "Basing", color: "var(--stage-1)", tint: "var(--stage-1-soft)" },
  2: { code: "S2", th: "ขาขึ้น", en: "Advancing", color: "var(--stage-2)", tint: "var(--stage-2-soft)" },
  3: { code: "S3", th: "แจกจ่าย", en: "Topping", color: "var(--stage-3)", tint: "var(--stage-3-soft)" },
  4: { code: "S4", th: "ขาลง", en: "Declining", color: "var(--stage-4)", tint: "var(--stage-4-soft)" },
};

export const NOTE_TH: Record<string, string> = {
  below_ma: "หลุด MA30 ขณะ MA ยังขึ้น",
  above_ma: "ยืนเหนือ MA30 ขณะ MA ยังลง",
  pending_1: "อาจเปลี่ยนเป็น Stage 1",
  pending_2: "อาจเปลี่ยนเป็น Stage 2",
  pending_3: "อาจเปลี่ยนเป็น Stage 3",
  pending_4: "อาจเปลี่ยนเป็น Stage 4",
};

export const SIGNAL_TH: Record<string, string> = {
  breakout: "Breakout",
  breakdown: "Breakdown",
};

export function shardKey(symbol: string): string {
  return symbol.toUpperCase().slice(0, 2).replace(/[^A-Z0-9]/g, "_").padEnd(2, "_");
}

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export const US_MARKET: MarketInfo = {
  id: "us",
  label: "หุ้นสหรัฐ (NYSE + Nasdaq)",
  group: "สหรัฐ",
  path: "",
  benchmark: "^GSPC",
  benchmark_name: "S&P 500",
  currency: "USD",
  cur: "$",
  min_price: 5,
  min_value_m: 1,
  count: 0,
  as_of: "",
};

/** Folder of a market's data: /data for US stocks, /data/<id> for the others. */
function dataDir(market = "us"): string {
  return market && market !== "us" ? `${BASE}/data/${market}` : `${BASE}/data`;
}

let marketsPromise: Promise<MarketInfo[]> | null = null;

/** Markets written by the last scan. Older scans have no markets.json: US only. */
export function loadMarkets(): Promise<MarketInfo[]> {
  if (!marketsPromise) {
    marketsPromise = fetch(`${BASE}/data/markets.json`)
      .then((r) => (r.ok ? r.json() : [US_MARKET]))
      .catch(() => [US_MARKET]);
  }
  return marketsPromise;
}

const scanCache: Record<string, Promise<Scan> | undefined> = {};

export function loadScan(market = "us"): Promise<Scan> {
  let p = scanCache[market];
  if (!p) {
    p = fetch(`${dataDir(market)}/scan.json`).then((r) => {
      if (!r.ok) throw new Error(`โหลดข้อมูลตลาดนี้ไม่ได้ (${r.status})`);
      return r.json();
    });
    // A failed load is retried next time instead of being remembered.
    p.catch(() => {
      scanCache[market] = undefined;
    });
    scanCache[market] = p;
  }
  return p;
}

export async function loadSeries(symbol: string, market = "us"): Promise<Series | null> {
  const file = symbol.startsWith("^") || isMarketSymbol(symbol) ? "_market" : shardKey(symbol);
  const r = await fetch(`${dataDir(market)}/stocks/${file}.json`);
  if (!r.ok) return null;
  const data = (await r.json()) as Record<string, Series>;
  return data[symbol] ?? null;
}

/** Link to a stock's page; the market is left out for US stocks. */
export function stockHref(symbol: string, market = "us"): string {
  const m = market && market !== "us" ? `&m=${encodeURIComponent(market)}` : "";
  return `/stock/?t=${encodeURIComponent(symbol)}${m}`;
}

const MARKET = new Set(["^GSPC", "XLK", "XLF", "XLV", "XLY", "XLP", "XLE", "XLI", "XLB", "XLU", "XLRE", "XLC"]);
export function isMarketSymbol(s: string) {
  return MARKET.has(s);
}

/** Real minus sign (U+2212), as the design system asks. */
export const MINUS = "\u2212";

export function isNum(x: number | null | undefined): x is number {
  return x !== null && x !== undefined && Number.isFinite(x);
}

export function fmtNum(x: number | null | undefined, digits = 1, sign = false): string {
  if (!isNum(x)) return "–";
  const s = Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (x < 0 && Number(s.replace(/,/g, "")) !== 0) return `${MINUS}${s}`;
  return sign && x > 0 ? `+${s}` : s;
}

/** Always with a sign: +1.25 / −0.40. */
export function fmtSigned(x: number | null | undefined, digits = 1): string {
  return fmtNum(x, digits, true);
}

export function fmtPrice(x: number | null | undefined): string {
  if (x === null || x === undefined) return "–";
  return x >= 10 ? fmtNum(x, 2) : fmtNum(x, x >= 1 ? 2 : 4);
}

export function fmtMoney(x: number | null | undefined, cur = "$"): string {
  if (x === null || x === undefined) return "–";
  if (x >= 1e12) return `${cur}${(x / 1e12).toFixed(1)}T`;
  if (x >= 1e9) return `${cur}${(x / 1e9).toFixed(1)}B`;
  if (x >= 1e6) return `${cur}${(x / 1e6).toFixed(1)}M`;
  if (x >= 1e3) return `${cur}${(x / 1e3).toFixed(0)}K`;
  return `${cur}${x.toFixed(0)}`;
}

export function fmtDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  // Short Thai date with a two-digit Buddhist year: "27 พ.ย. 69".
  return d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });
}
