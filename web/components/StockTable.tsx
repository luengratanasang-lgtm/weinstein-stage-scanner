"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import StageBadge from "./StageBadge";
import { StarButton } from "./WatchStar";
import { fmtMoney, fmtNum, fmtPrice, NOTE_TH, SIGNAL_TH, stockHref, type Row } from "@/lib/data";
import { useWatchlist, watchKey } from "@/lib/watchlist";

type Key = "t" | "st" | "wk" | "c" | "d" | "sl" | "rs" | "vr" | "dv";

const COLS: { key: Key; label: string; title?: string; left?: boolean }[] = [
  { key: "t", label: "หุ้น", left: true },
  { key: "st", label: "Stage", left: true },
  { key: "wk", label: "สัปดาห์", title: "จำนวนสัปดาห์ที่อยู่ใน Stage นี้" },
  { key: "c", label: "ราคา" },
  { key: "d", label: "ห่าง MA30 (%)", title: "ราคาปิดเทียบ MA 30 สัปดาห์" },
  { key: "sl", label: "ความชัน MA (%)", title: "MA30 เปลี่ยนไปกี่ % ใน 4 สัปดาห์" },
  { key: "rs", label: "RS", title: "Mansfield RS เทียบดัชนีของตลาดนั้น (มากกว่า 0 = แข็งกว่าตลาด)" },
  { key: "vr", label: "วอลุ่ม ×", title: "วอลุ่มสัปดาห์นี้เทียบค่าเฉลี่ย 4 สัปดาห์ก่อน" },
  { key: "dv", label: "มูลค่า/วัน", title: "มูลค่าซื้อขายเฉลี่ยต่อวัน 4 สัปดาห์ล่าสุด" },
];

type SortState = { key: Key; desc: boolean } | null;
interface Saved {
  sort: SortState;
  page: number;
  sig: string; // which rows the page number belongs to
}

/** Sort and page for ``stateKey``, kept for this browser tab so "back" returns to them. */
function loadSaved(stateKey?: string): Saved | null {
  if (!stateKey) return null;
  try {
    const raw = sessionStorage.getItem(`table:${stateKey}`);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

function rowsSig(rows: Row[]): string {
  return `${rows.length}:${rows[0]?.t ?? ""}:${rows[rows.length - 1]?.t ?? ""}`;
}

function cmp(a: Row, b: Row, key: Key): number {
  const x = a[key];
  const y = b[key];
  if (x === y) return 0;
  if (x === null || x === undefined) return 1;
  if (y === null || y === undefined) return -1;
  return x < y ? -1 : 1;
}

export default function StockTable({
  rows,
  pageSize = 100,
  initialSort = "rs",
  emptyText = "ไม่มีหุ้นตามเงื่อนไขนี้",
  market = "us",
  cur = "$",
  curByMarket,
  stateKey,
  highlight,
  extra,
}: {
  rows: Row[];
  pageSize?: number;
  /** null keeps the order of `rows` until a column header is clicked. */
  initialSort?: Key | null;
  emptyText?: string;
  /** Market of the rows (rows that carry their own ``m`` override it). */
  market?: string;
  cur?: string;
  /** Currency sign per market id, for search results that mix markets. */
  curByMarket?: Record<string, string>;
  /** Remember sort and page under this name while the tab is open. */
  stateKey?: string;
  /** Rows to tint (e.g. stocks that changed stage). */
  highlight?: (r: Row) => boolean;
  /** Extra text at the end of the notes cell. */
  extra?: (r: Row) => ReactNode;
}) {
  const curOf = (r: Row) => (r.m && curByMarket?.[r.m]) ?? cur;
  const watch = useWatchlist();
  const watched = useMemo(() => new Set(watch.items.map((x) => watchKey(x.t, x.m))), [watch.items]);
  const [sort, setSort] = useState<SortState>(initialSort ? { key: initialSort, desc: true } : null);
  const [page, setPage] = useState(0);
  const restored = useRef(false);

  // Back from a stock page: put sort and page back as they were.
  useEffect(() => {
    const saved = loadSaved(stateKey);
    if (saved) {
      setSort(saved.sort);
      if (saved.sig === rowsSig(rows)) setPage(saved.page);
    }
    restored.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateKey]);

  // New rows (another filter) start from page 1, unless they are the rows the
  // saved page belongs to.
  const sig = rowsSig(rows);
  const lastSig = useRef(sig);
  useEffect(() => {
    if (lastSig.current === sig) return;
    lastSig.current = sig;
    const saved = loadSaved(stateKey);
    setPage(saved && saved.sig === sig ? saved.page : 0);
  }, [sig, stateKey]);

  useEffect(() => {
    if (!stateKey || !restored.current) return;
    try {
      sessionStorage.setItem(`table:${stateKey}`, JSON.stringify({ sort, page, sig } satisfies Saved));
    } catch {
      // storage unavailable
    }
  }, [stateKey, sort, page, sig]);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const out = [...rows].sort((a, b) => cmp(a, b, sort.key));
    if (sort.desc) out.reverse();
    // keep nulls last either way
    return [...out.filter((r) => r[sort.key] !== null), ...out.filter((r) => r[sort.key] === null)];
  }, [rows, sort]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pages - 1);
  const shown = sorted.slice(current * pageSize, (current + 1) * pageSize);

  const clickSort = (key: Key) => {
    setPage(0);
    setSort((s) => (s?.key === key ? { key, desc: !s.desc } : { key, desc: key !== "t" }));
  };

  if (!rows.length) return <div className="empty">{emptyText}</div>;

  return (
    <div className="panel">
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {COLS.map((c) => (
                <th key={c.key} className={c.left ? "l" : ""} title={c.title} onClick={() => clickSort(c.key)}>
                  {c.label}
                  {c.key === "c" && !curByMarket ? ` (${cur})` : ""}
                  {sort?.key === c.key ? (sort.desc ? " ▾" : " ▴") : ""}
                </th>
              ))}
              <th className="l">สัญญาณ / หมายเหตุ</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={`${r.m ?? market}:${r.t}`} className={highlight?.(r) ? "hl" : undefined}>
                <td className="l">
                  <StarButton
                    t={r.t}
                    on={watched.has(watchKey(r.t, r.m ?? market))}
                    onToggle={() => watch.toggle(r.t, r.m ?? market, r.st)}
                  />
                  <Link href={stockHref(r.t, r.m ?? market)}>
                    <strong>{r.t}</strong>
                  </Link>
                  {r.m && curByMarket ? <span className="mkt">{r.m.toUpperCase()}</span> : null}
                  <span className="tname" title={r.n}>
                    {r.n}
                  </span>
                </td>
                <td className="l">
                  <StageBadge stage={r.st} strong={r.rs === null ? undefined : r.rs > 0} />
                </td>
                <td>{r.wk ?? "–"}</td>
                <td>{fmtPrice(r.c)}</td>
                <td className={r.d !== null && r.d > 0 ? "pos" : r.d !== null && r.d < 0 ? "neg" : ""}>
                  {fmtNum(r.d, 1, true)}
                </td>
                <td className={r.sl !== null && r.sl > 0 ? "pos" : r.sl !== null && r.sl < 0 ? "neg" : ""}>
                  {fmtNum(r.sl, 2, true)}
                </td>
                <td className={r.rs !== null && r.rs > 0 ? "pos" : r.rs !== null && r.rs < 0 ? "neg" : ""}>
                  {fmtNum(r.rs, 1, true)}
                </td>
                <td>{fmtNum(r.vr, 1)}</td>
                <td>{fmtMoney(r.dv, curOf(r))}</td>
                <td className="l">
                  {r.sig ? <span className={`sig ${r.sig}`}>{SIGNAL_TH[r.sig]}</span> : null}{" "}
                  {r.chg && r.prev ? <span className="note">จาก Stage {r.prev}</span> : null}{" "}
                  {r.note ? <span className="note">{NOTE_TH[r.note] ?? r.note}</span> : null}
                  {extra ? <> {extra(r)}</> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="pager">
        <span>
          {sorted.length.toLocaleString()} ตัว · หน้า {current + 1}/{pages}
        </span>
        <button disabled={current === 0} onClick={() => setPage(current - 1)}>
          ก่อนหน้า
        </button>
        <button disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>
          ถัดไป
        </button>
      </div>
    </div>
  );
}
