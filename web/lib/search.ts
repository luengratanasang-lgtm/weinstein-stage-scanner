// Stock search: by ticker or company name, ranked so the exact ticker comes first.
import type { Row } from "./data";

// Thai Kedmanee key -> the English key in the same place, so "ฟฟย(" typed with
// the Thai layout still finds "AAPL".
const THAI_KEYS: Record<string, string> = {
  ๆ: "q", ไ: "w", ำ: "e", พ: "r", ะ: "t", "ั": "y", "ี": "u", ร: "i", น: "o", ย: "p", บ: "[", ล: "]",
  ฟ: "a", ห: "s", ก: "d", ด: "f", เ: "g", "้": "h", "่": "j", า: "k", ส: "l", ว: ";", ง: "'",
  ผ: "z", ป: "x", แ: "c", อ: "v", "ิ": "b", "ื": "n", ท: "m", ม: ",", ใ: ".", ฝ: "/",
  "๐": "q", ฎ: "e", ฑ: "r", ธ: "t", "ํ": "y", "๊": "u", ณ: "i", ฯ: "o", ญ: "p", ฐ: "[",
  ฤ: "a", ฆ: "s", ฏ: "d", โ: "f", ฌ: "g", "็": "h", "๋": "j", ษ: "k", ศ: "l", ซ: ";",
  ฉ: "c", ฮ: "v", "ฺ": "b", "์": "n", ฒ: "m", ฬ: ",", ฦ: ".",
  ๅ: "1", ภ: "4", ถ: "5", "ุ": "6", "ึ": "7", ค: "8", ต: "9", จ: "0", ข: "-", ช: "=",
};

const THAI = /[\u0E00-\u0E7F]/;

/** The query as an upper-case key; Thai-layout typing is turned into the English keys. */
export function normalizeQuery(q: string): string {
  let s = q.trim();
  if (THAI.test(s)) s = [...s].map((ch) => THAI_KEYS[ch] ?? ch).join("");
  return s.toUpperCase().replace(/\s+/g, " ");
}

/** Ticker form used by the data: BRK.B / BRK/B / "BRK B" -> BRK-B. */
function tickerKey(q: string): string {
  return q.replace(/[./ ]/g, "-");
}

/** Rows matching the query, best match first. Empty query returns []. */
export function searchRows(rows: Row[], query: string, limit = 200, prefer?: string): Row[] {
  const q = normalizeQuery(query);
  if (!q) return [];
  const t = tickerKey(q);
  const scored: { r: Row; score: number }[] = [];
  for (const r of rows) {
    const name = r.n.toUpperCase();
    // Ticker without its exchange suffix: PTT.BK -> PTT, BTC-USD -> BTC.
    const base = r.t.replace(/(\.[A-Z]{1,3}|-USD)$/, "");
    let score = 0;
    if (r.t === t) score = 100;
    else if (base === t) score = 95;
    else if (r.t.startsWith(t)) score = 80 - Math.min(r.t.length - t.length, 10);
    else if (name.startsWith(q)) score = 60;
    else if (name.includes(` ${q}`)) score = 50;
    else if (q.length >= 2 && r.t.includes(t)) score = 40;
    else if (q.length >= 3 && name.includes(q)) score = 30;
    if (score && prefer && r.m === prefer) score += 3;
    if (score) scored.push({ r, score });
  }
  scored.sort((a, b) => b.score - a.score || (b.r.dv ?? 0) - (a.r.dv ?? 0));
  return scored.slice(0, limit).map((x) => x.r);
}
