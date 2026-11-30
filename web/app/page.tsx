"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import MarketPicker from "@/components/MarketPicker";
import StockTable from "@/components/StockTable";
import { useMarkets, useScan } from "@/components/useScan";
import { loadScan, STAGE, stockHref, type MarketInfo, type Row, type Stage } from "@/lib/data";
import { normalizeQuery, searchRows } from "@/lib/search";

type SigFilter = "all" | "breakout" | "breakdown" | "changed";

/** Rows of every market, tagged with their market id. Loaded only while searching. */
function useAllRows(enabled: boolean, markets: MarketInfo[]) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const ids = markets.map((m) => m.id).join(",");
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    Promise.all(
      markets.map((m) =>
        loadScan(m.id)
          .then((s) => s.rows.map((r) => ({ ...r, m: m.id })))
          .catch(() => [] as Row[]),
      ),
    ).then((parts) => live && setRows(parts.flat()));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ids]);
  return rows;
}

function ScanView() {
  const params = useSearchParams();
  const market = params.get("m") || "us";
  const { scan, error } = useScan(market);
  const { markets, info } = useMarkets(market);
  const router = useRouter();
  const cur = info?.cur ?? "$";

  // Filters live in the URL, so "back" from a stock page (or a bookmark) keeps
  // them. A filter left at its default is left out of the URL; the market's own
  // defaults apply to price and traded value.
  const num = (k: string, fallback: number) => {
    const v = params.get(k);
    return v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : fallback;
  };
  const stageParam = num("s", 2);
  const stage = ([0, 1, 2, 3, 4].includes(stageParam) ? stageParam : 2) as Stage | 0;
  const sigParam = params.get("sig");
  const sig: SigFilter = sigParam === "breakout" || sigParam === "breakdown" || sigParam === "changed" ? sigParam : "all";
  const minPrice = num("p", info?.min_price ?? 5);
  const minValue = num("v", info?.min_value_m ?? 1);
  const rsPositive = params.get("rs") === "1";
  const [query, setQueryState] = useState(() => params.get("q") ?? "");

  const setParams = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(changes)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    // replaceState updates useSearchParams without a page load or a new history entry.
    window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
  };
  const setStage = (s: Stage | 0) => setParams({ s: s === 2 ? null : String(s) });
  const setSig = (v: SigFilter) => setParams({ sig: v === "all" ? null : v });
  // An emptied box counts as 0 (as before), so the market default does not jump back in.
  const setMinPrice = (v: string) => setParams({ p: v === "" ? "0" : v });
  const setMinValue = (v: string) => setParams({ v: v === "" ? "0" : v });
  const setRsPositive = (on: boolean) => setParams({ rs: on ? "1" : null });
  const setQuery = (q: string) => {
    setQueryState(q);
    setParams({ q: q.trim() ? q : null });
  };
  // The market picker starts a fresh URL; keep a search that is still in the box.
  useEffect(() => {
    if (query.trim()) setParams({ q: query });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [market]);

  const liquid = useMemo(() => {
    if (!scan) return [];
    return scan.rows.filter((r) => (r.c ?? 0) >= minPrice && (r.dv ?? 0) >= minValue * 1e6);
  }, [scan, minPrice, minValue]);

  const counts = useMemo(() => {
    const c = [0, 0, 0, 0];
    for (const r of liquid) if (r.st) c[r.st - 1] += 1;
    return c;
  }, [liquid]);

  // A search looks through every market and ignores the filters below,
  // so a cheap or thinly traded stock can still be found.
  const searching = normalizeQuery(query) !== "";
  const allRows = useAllRows(searching, markets);
  const multi = markets.length > 1;
  const found = useMemo(() => {
    if (!searching) return [];
    if (multi && allRows) return searchRows(allRows, query, 200, market);
    return scan ? searchRows(scan.rows.map((r) => ({ ...r, m: market })), query) : [];
  }, [searching, multi, allRows, scan, query, market]);
  const curByMarket = useMemo(() => Object.fromEntries(markets.map((m) => [m.id, m.cur])), [markets]);

  const rows = useMemo(() => {
    return liquid.filter((r) => {
      if (stage && r.st !== stage) return false;
      if (sig === "breakout" && r.sig !== "breakout") return false;
      if (sig === "breakdown" && r.sig !== "breakdown") return false;
      if (sig === "changed" && !r.chg) return false;
      if (rsPositive && !(r.rs !== null && r.rs > 0)) return false;
      return true;
    });
  }, [liquid, stage, sig, rsPositive]);

  const openTop = () => {
    if (found.length) router.push(stockHref(found[0].t, found[0].m ?? market));
  };

  const picker = <MarketPicker markets={markets} value={market} />;
  if (error)
    return (
      <>
        {picker}
        <div className="empty">{error}. ตลาดนี้อาจยังไม่ถูกสแกนในรอบล่าสุด</div>
      </>
    );
  if (!scan)
    return (
      <>
        {picker}
        <div className="empty">กำลังโหลด…</div>
      </>
    );

  return (
    <>
      <h1>สแกน {info?.label ?? "หุ้น"}</h1>
      <p className="sub">
        แท่งรายสัปดาห์ · MA 30 สัปดาห์ · Mansfield RS เทียบ {info?.benchmark_name ?? scan.market.index.n} ·
        คลิกหัวคอลัมน์เพื่อเรียง
      </p>
      {picker}

      <div className="tiles">
        <button
          className={`tile ${stage === 0 && !searching ? "on" : ""}`}
          onClick={() => {
            setStage(0);
            setQuery("");
          }}
        >
          <div className="num">{liquid.length.toLocaleString()}</div>
          <div className="lbl">ทุก Stage (ผ่านตัวกรอง)</div>
        </button>
        {([1, 2, 3, 4] as Stage[]).map((s) => (
          <button
            key={s}
            className={`tile ${stage === s && !searching ? "on" : ""}`}
            onClick={() => {
              setStage(s);
              setQuery("");
            }}
            style={{ borderLeft: `4px solid ${STAGE[s].color}` }}
          >
            <div className="num">{counts[s - 1].toLocaleString()}</div>
            <div className="lbl">
              Stage {s} {STAGE[s].th}
            </div>
          </button>
        ))}
      </div>

      <div className="panel filters">
        <label>
          ค้นหา (ทุกตลาด)
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") openTop();
              if (e.key === "Escape") setQuery("");
            }}
            placeholder="เช่น AAPL, BTC, PTT, Toyota"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
          />
        </label>
        <label>
          สัญญาณ
          <select value={sig} onChange={(e) => setSig(e.target.value as SigFilter)}>
            <option value="all">ทั้งหมด</option>
            <option value="breakout">Breakout สัปดาห์นี้</option>
            <option value="breakdown">Breakdown สัปดาห์นี้</option>
            <option value="changed">เปลี่ยน Stage สัปดาห์นี้</option>
          </select>
        </label>
        <label>
          ราคาขั้นต่ำ ({cur})
          <input type="number" min={0} value={minPrice} onChange={(e) => setMinPrice(e.target.value)} />
        </label>
        <label>
          มูลค่าซื้อขาย/วัน ขั้นต่ำ (ล้าน {cur})
          <input
            type="number"
            min={0}
            step={0.5}
            value={minValue}
            onChange={(e) => setMinValue(e.target.value)}
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={rsPositive} onChange={(e) => setRsPositive(e.target.checked)} />
          RS มากกว่า 0 เท่านั้น
        </label>
      </div>

      {searching ? (
        <>
          <p className="sub">
            ผลค้นหา “{query.trim()}” จาก{multi ? "ทุกตลาด" : "หุ้นที่สแกนทั้งหมด"}{" "}
            {multi && !allRows ? "(กำลังโหลด…)" : `${found.length.toLocaleString()} ตัว`} (ไม่ใช้ตัวกรองด้านบน) · กด
            Enter เพื่อเปิดตัวแรก
          </p>
          <StockTable
            key="search"
            rows={found}
            initialSort={null}
            market={market}
            cur={cur}
            curByMarket={multi ? curByMarket : undefined}
            emptyText={
              multi && !allRows
                ? "กำลังโหลด…"
                : "ไม่พบ อาจเป็นหุ้นที่อยู่นอกรายชื่อที่เว็บสแกน (เช่น หุ้นต่างประเทศที่ไม่อยู่ในดัชนีหลัก หรือกองทุนรวม)"
            }
          />
        </>
      ) : (
        <StockTable key={`list-${market}`} rows={rows} market={market} cur={cur} stateKey={`scan-${market}`} />
      )}
      <p className="sub" style={{ marginTop: 12 }}>
        สแกน {scan.rows.length.toLocaleString()} ตัว · ดึงข้อมูลไม่ได้ {scan.missing.toLocaleString()} ตัว · อัปเดต{" "}
        {scan.generated}
      </p>
    </>
  );
}

export default function ScanPage() {
  return (
    <Suspense fallback={<div className="empty">กำลังโหลด…</div>}>
      <ScanView />
    </Suspense>
  );
}
