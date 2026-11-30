// Classic chart indicators, computed in the browser from the weekly series.
// Plain formulas only. Each function returns an array the same length as its
// input, with null where there is not enough data yet.

export type Num = number | null;

export interface IndicatorSettings {
  sma: { on: boolean; n: number };
  ema: { on: boolean; n: number };
  bb: { on: boolean; n: number; k: number };
  rsi: { on: boolean; n: number };
  macd: { on: boolean; fast: number; slow: number; signal: number };
}

// Weekly bars: SMA 10 ≈ 50-day, EMA 21 ≈ 100-day.
export const DEFAULT_INDICATORS: IndicatorSettings = {
  sma: { on: false, n: 10 },
  ema: { on: false, n: 21 },
  bb: { on: false, n: 20, k: 2 },
  rsi: { on: false, n: 14 },
  macd: { on: false, fast: 12, slow: 26, signal: 9 },
};

export function sma(xs: Num[], n: number): Num[] {
  const out: Num[] = new Array(xs.length).fill(null);
  let sum = 0;
  let count = 0; // consecutive non-null values in the window
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    if (x === null) {
      sum = 0;
      count = 0;
      continue;
    }
    sum += x;
    count += 1;
    if (count > n) sum -= xs[i - n] as number;
    if (count >= n) out[i] = sum / n;
  }
  return out;
}

/** EMA seeded with the SMA of the first n values (the usual charting convention). */
export function ema(xs: Num[], n: number): Num[] {
  const out: Num[] = new Array(xs.length).fill(null);
  const a = 2 / (n + 1);
  let prev: number | null = null;
  let seed: number[] = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    if (x === null) {
      prev = null;
      seed = [];
      continue;
    }
    if (prev === null) {
      seed.push(x);
      if (seed.length === n) {
        prev = seed.reduce((s, v) => s + v, 0) / n;
        out[i] = prev;
      }
      continue;
    }
    prev = a * x + (1 - a) * prev;
    out[i] = prev;
  }
  return out;
}

/** Bollinger Bands: SMA(n) ± k × population standard deviation over n bars. */
export function bollinger(xs: Num[], n: number, k: number): { mid: Num[]; up: Num[]; lo: Num[] } {
  const mid = sma(xs, n);
  const up: Num[] = new Array(xs.length).fill(null);
  const lo: Num[] = new Array(xs.length).fill(null);
  for (let i = 0; i < xs.length; i++) {
    const m = mid[i];
    if (m === null) continue;
    let ss = 0;
    for (let j = i - n + 1; j <= i; j++) ss += ((xs[j] as number) - m) ** 2;
    const sd = Math.sqrt(ss / n);
    up[i] = m + k * sd;
    lo[i] = m - k * sd;
  }
  return { mid, up, lo };
}

/** RSI with Wilder smoothing. */
export function rsi(xs: Num[], n: number): Num[] {
  const out: Num[] = new Array(xs.length).fill(null);
  let avgGain = 0;
  let avgLoss = 0;
  let seen = 0; // number of price changes since the last gap
  for (let i = 1; i < xs.length; i++) {
    const a = xs[i - 1];
    const b = xs[i];
    if (a === null || b === null) {
      seen = 0;
      avgGain = 0;
      avgLoss = 0;
      continue;
    }
    const ch = b - a;
    const gain = Math.max(ch, 0);
    const loss = Math.max(-ch, 0);
    seen += 1;
    if (seen <= n) {
      avgGain += gain / n;
      avgLoss += loss / n;
      if (seen < n) continue;
    } else {
      avgGain = (avgGain * (n - 1) + gain) / n;
      avgLoss = (avgLoss * (n - 1) + loss) / n;
    }
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export function macd(xs: Num[], fast: number, slow: number, signal: number): { line: Num[]; signal: Num[]; hist: Num[] } {
  const f = ema(xs, fast);
  const s = ema(xs, slow);
  const line = xs.map((_, i) => (f[i] === null || s[i] === null ? null : (f[i] as number) - (s[i] as number)));
  const sig = ema(line, signal);
  const hist = line.map((v, i) => (v === null || sig[i] === null ? null : v - (sig[i] as number)));
  return { line, signal: sig, hist };
}
