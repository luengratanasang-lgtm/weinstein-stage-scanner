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

export const STAGE: Record<Stage, { th: string; en: string; color: string; tint: string }> = {
  1: { th: "ฐาน", en: "Basing", color: "var(--s1)", tint: "var(--s1-tint)" },
  2: { th: "ขาขึ้น", en: "Advancing", color: "var(--s2)", tint: "var(--s2-tint)" },
  3: { th: "ทำยอด", en: "Top", color: "var(--s3)", tint: "var(--s3-tint)" },
  4: { th: "ขาลง", en: "Declining", color: "var(--s4)", tint: "var(--s4-tint)" },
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

let scanPromise: Promise<Scan> | null = null;

export function loadScan(): Promise<Scan> {
  if (!scanPromise) {
    scanPromise = fetch(`${BASE}/data/scan.json`).then((r) => {
      if (!r.ok) throw new Error(`โหลด scan.json ไม่ได้ (${r.status})`);
      return r.json();
    });
  }
  return scanPromise;
}

export async function loadSeries(symbol: string): Promise<Series | null> {
  const file = symbol.startsWith("^") || isMarketSymbol(symbol) ? "_market" : shardKey(symbol);
  const r = await fetch(`${BASE}/data/stocks/${file}.json`);
  if (!r.ok) return null;
  const data = (await r.json()) as Record<string, Series>;
  return data[symbol] ?? null;
}

const MARKET = new Set(["^GSPC", "XLK", "XLF", "XLV", "XLY", "XLP", "XLE", "XLI", "XLB", "XLU", "XLRE", "XLC"]);
export function isMarketSymbol(s: string) {
  return MARKET.has(s);
}

export function fmtNum(x: number | null | undefined, digits = 1, sign = false): string {
  if (x === null || x === undefined) return "–";
  const s = x.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return sign && x > 0 ? `+${s}` : s;
}

export function fmtPrice(x: number | null | undefined): string {
  if (x === null || x === undefined) return "–";
  return x >= 10 ? fmtNum(x, 2) : fmtNum(x, x >= 1 ? 2 : 4);
}

export function fmtMoney(x: number | null | undefined): string {
  if (x === null || x === undefined) return "–";
  if (x >= 1e9) return `$${(x / 1e9).toFixed(1)}B`;
  if (x >= 1e6) return `$${(x / 1e6).toFixed(1)}M`;
  if (x >= 1e3) return `$${(x / 1e3).toFixed(0)}K`;
  return `$${x.toFixed(0)}`;
}

export function fmtDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
