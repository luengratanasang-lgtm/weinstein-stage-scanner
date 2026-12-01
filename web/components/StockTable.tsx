"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import StageBadge from "./StageBadge";
import { StarButton } from "./WatchStar";
import { fmtMoney, fmtNum, fmtPrice, isNum, NOTE_TH, SIGNAL_TH, STAGE, stockHref, type Row } from "@/lib/data";
import { Change, Icon } from "./ui";
import { useWatchlist, watchKey } from "@/lib/watchlist";

type Key = "t" | "st" | "wk" | "c" | "d" | "sl" | "rs" | "vr" | "dv";

const COLS: { key: Key; label: string; title?: string; left?: boolean }[] = [
  { key: "t", label: "หุ้น", left: true },
  { key: "st", label: "สเตจ", left: true },
  { key: "wk", label: "สัปดาห์", title: "จำนวนสัปดาห์ที่อยู่ใน Stage นี้" },
  { key: "c", label: "ราคา" },
  { key: "d", label: "ห่าง MA30 (%)", title: "ราคาปิดเทียบ MA 30 สัปดาห์" },
  { key: "sl", label: "ความชัน MA (%)", title: "MA30 เปลี่ยนไปกี่ % ใน 4 สัปดาห์" },
  { key: "rs", label: "RS", title: "Mansfield RS เทียบดัชนีของตลาดนั้น (มากกว่า 0 = แข็งกว่าตลาด)" },
  { key: "vr", label: "Vol / เฉลี่ย", title: "วอลุ่มสัปดาห์นี้เทียบค่าเฉลี่ย 4 สัปดาห์ก่อน" },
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

  const signCell = (x: number | null, digits: number, pct = true) => (
    <td className="is-right">
      <Change value={x} digits={digits} percent={pct} />
    </td>
  );

  return (
    <>
      <div className="ss-table-wrap">
        <table className="ss-table">
          <thead>
            <tr>
              {COLS.map((c) => {
                const on = sort?.key === c.key;
                return (
                  <th
                    key={c.key}
                    className={c.left ? undefined : "is-right"}
                    title={c.title}
                    aria-sort={on ? (sort.desc ? "descending" : "ascending") : undefined}
                  >
                    <button type="button" onClick={() => clickSort(c.key)}>
                      {c.label}
                      {c.key === "c" && !curByMarket ? ` (${cur})` : ""}
                      <span className={`ss-sort${on ? " is-active" : ""}`}>
                        <Icon name={on && !sort.desc ? "sort-asc" : "sort-desc"} size={14} />
                      </span>
                    </button>
                  </th>
                );
              })}
              <th>สัญญาณ / หมายเหตุ</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={`${r.m ?? market}:${r.t}`} className={highlight?.(r) ? "is-hl" : undefined}>
                <td>
                  <div className="ss-sym">
                    <StarButton
                      t={r.t}
                      on={watched.has(watchKey(r.t, r.m ?? market))}
                      onToggle={() => watch.toggle(r.t, r.m ?? market, r.st)}
                    />
                    <span className="ss-sym__text">
                      <span>
                        <Link href={stockHref(r.t, r.m ?? market)} className="ss-sym__code">
                          {r.t}
                        </Link>
                        {r.m && curByMarket ? <span className="ss-tag">{r.m.toUpperCase()}</span> : null}
                      </span>
                      <span className="ss-sym__name" title={r.n}>
                        {r.n}
                      </span>
                    </span>
                  </div>
                </td>
                <td>
                  <StageBadge stage={r.st} strong={r.rs === null ? undefined : r.rs > 0} />
                </td>
                <td className="is-right is-num">{r.wk ?? "–"}</td>
                <td className="is-right is-num">{fmtPrice(r.c)}</td>
                {signCell(r.d, 1)}
                {signCell(r.sl, 2)}
                {signCell(r.rs, 1, false)}
                <td className="is-right is-num">{isNum(r.vr) ? `${fmtNum(r.vr, 1)}×` : "–"}</td>
                <td className="is-right is-num">{fmtMoney(r.dv, curOf(r))}</td>
                <td>
                  <span className="notes">
                    {r.sig ? <span className={`ss-sig ss-sig--${r.sig}`}>{SIGNAL_TH[r.sig]}</span> : null}
                    {r.chg && r.prev ? <span className="note">จาก {STAGE[r.prev].code}</span> : null}
                    {r.note ? <span className="note">{NOTE_TH[r.note] ?? r.note}</span> : null}
                    {extra ? extra(r) : null}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ss-pager">
        <span className="ss-pager__info">
          {sorted.length.toLocaleString()} ตัว · หน้า {current + 1}/{pages}
        </span>
        <button
          type="button"
          className="ss-btn ss-btn--secondary ss-btn--sm"
          disabled={current === 0}
          onClick={() => setPage(current - 1)}
        >
          <Icon name="chevron-left" size={14} />
          ก่อนหน้า
        </button>
        <button
          type="button"
          className="ss-btn ss-btn--secondary ss-btn--sm"
          disabled={current >= pages - 1}
          onClick={() => setPage(current + 1)}
        >
          ถัดไป
          <Icon name="chevron-right" size={14} />
        </button>
      </div>
    </>
  );
}
