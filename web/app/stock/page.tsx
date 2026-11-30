"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import StageBadge from "@/components/StageBadge";
import StageCard from "@/components/StageCard";
import StageChart from "@/components/StageChart";
import { useMarkets, useScan } from "@/components/useScan";
import IndicatorPicker, { useIndicators } from "@/components/IndicatorPicker";
import TradingViewWidget, { tvSymbol } from "@/components/TradingViewWidget";
import WatchStar from "@/components/WatchStar";
import {
  fmtDate,
  fmtMoney,
  fmtNum,
  fmtPrice,
  loadSeries,
  NOTE_TH,
  SIGNAL_TH,
  STAGE,
  type Row,
  type Series,
  type Stage,
} from "@/lib/data";

function stageHistory(s: Series) {
  const out: { from: string; to: string; st: Stage; weeks: number }[] = [];
  s.st.forEach((st, i) => {
    if (!st) return;
    const last = out[out.length - 1];
    if (last && last.st === st) {
      last.to = s.w[i];
      last.weeks += 1;
    } else {
      out.push({ from: s.w[i], to: s.w[i], st, weeks: 1 });
    }
  });
  return out.reverse();
}

type Tab = "stage" | "tv" | "company";
const TABS: [Tab, string][] = [
  ["stage", "กราฟ Stage + indicator"],
  ["tv", "กราฟ TradingView"],
  ["company", "ข้อมูลบริษัท"],
];
const TAB_KEY = "stock-tab-v1";

/** Selected tab, remembered in this browser only. */
function useTab(): [Tab, (t: Tab) => void] {
  const [tab, setTab] = useState<Tab>("stage");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(TAB_KEY) as Tab | null;
      if (saved && TABS.some(([k]) => k === saved)) setTab(saved);
    } catch {
      // storage unavailable
    }
  }, []);
  const pick = (t: Tab) => {
    setTab(t);
    try {
      localStorage.setItem(TAB_KEY, t);
    } catch {
      // ignore
    }
  };
  return [tab, pick];
}

function StockView() {
  const params = useSearchParams();
  const symbol = (params.get("t") ?? "").toUpperCase();
  const market = params.get("m") || "us";
  const { scan } = useScan(market);
  const cur = useMarkets(market).info?.cur ?? "$";
  const [series, setSeries] = useState<Series | null | undefined>(undefined);
  const [ind, setInd] = useIndicators();
  const [tab, pickTab] = useTab();

  useEffect(() => {
    if (!symbol) return;
    setSeries(undefined);
    loadSeries(symbol, market).then(setSeries).catch(() => setSeries(null));
  }, [symbol, market]);

  const row: Row | undefined = useMemo(() => {
    if (!scan) return undefined;
    const own = scan.rows.find((r) => r.t === symbol);
    if (own) return own; // Bitcoin is both a crypto row and the crypto benchmark
    if (scan.market.index.t === symbol) return scan.market.index;
    return scan.market.sectors.find((r) => r.t === symbol);
  }, [scan, symbol]);

  // Wait for the scan so the exchange prefix is known before loading TradingView.
  const tvSym = scan ? tvSymbol(symbol, row?.x) : "";

  if (!symbol) return <div className="empty">ไม่ได้ระบุหุ้น</div>;
  if (series === null) return <div className="empty">ไม่พบข้อมูลของ {symbol}</div>;

  return (
    <>
      <h1>
        <WatchStar t={symbol} m={market} st={row?.st ?? null} />
        {symbol} {row ? <StageBadge stage={row.st} strong={row.rs === null ? undefined : row.rs > 0} /> : null}
      </h1>
      <p className="sub">
        {row?.n} {row?.x ? `· ${row.x}` : ""} {row ? `· สัปดาห์ที่ปิด ${fmtDate(row.date)}` : ""}
      </p>

      {row ? (
        <div className="stagegrid">
          <StageCard
            row={row}
            series={series}
            params={scan?.params}
            // Bitcoin is the crypto benchmark and is itself measured against the S&P 500.
            indexName={scan && row.t !== scan.market.index.t ? scan.market.index.n : "S&P 500"}
          />
          <div className="facts">
          {[
            ["ราคาปิด", `${cur}${fmtPrice(row.c)}`],
            ["อยู่ใน Stage นี้", row.wk ? `${row.wk} สัปดาห์` : "–"],
            ["ห่าง MA30", `${fmtNum(row.d, 1, true)}%`],
            ["ความชัน MA30 (4 สัปดาห์)", `${fmtNum(row.sl, 2, true)}%`],
            ["Mansfield RS", fmtNum(row.rs, 1, true)],
            ["วอลุ่มเทียบเฉลี่ย", `${fmtNum(row.vr, 1)}×`],
            ["มูลค่าซื้อขาย/วัน", fmtMoney(row.dv, cur)],
          ].map(([k, v]) => (
              <div key={k} className="panel fact">
                <div className="k">{k}</div>
                <div className="v">{v}</div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {scan?.rows.some((r) => r.t === symbol) ? (
        <p>
          <Link href={`/size/?t=${encodeURIComponent(symbol)}${market !== "us" ? `&m=${market}` : ""}`}>คำนวณว่าควรซื้อกี่หุ้น →</Link>
        </p>
      ) : null}
      {row?.sig || row?.note ? (
        <p>
          {row.sig ? <span className={`sig ${row.sig}`}>{SIGNAL_TH[row.sig]} สัปดาห์นี้</span> : null}{" "}
          {row.note ? <span className="note">{NOTE_TH[row.note] ?? row.note}</span> : null}
        </p>
      ) : null}

      <div className="tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => pickTab(k)}>
            {label}
          </button>
        ))}
      </div>

      {tab === "stage" ? (
        <div className="panel">
          <IndicatorPicker ind={ind} onChange={setInd} />
          {series ? <StageChart data={series} ind={ind} /> : <div className="chart empty">กำลังโหลดกราฟ…</div>}
          <div className="legend">
            {([1, 2, 3, 4] as Stage[]).map((s) => (
              <span key={s}>
                <i style={{ background: STAGE[s].tint, outline: `1px solid ${STAGE[s].color}` }} />
                Stage {s} {STAGE[s].th}
              </span>
            ))}
            <span>เส้นสีน้ำเงิน = MA30 · กราฟกลาง = วอลุ่ม · กราฟล่าง = Mansfield RS (สีตาม Stage) · BO/BD = breakout/breakdown</span>
          </div>
        </div>
      ) : null}

      {tab !== "stage" && !tvSym ? <div className="panel empty">กำลังโหลด…</div> : null}

      {tab === "tv" && tvSym ? (
        <div className="panel">
          <TradingViewWidget
            widget="advanced-chart"
            symbol={tvSym}
            height={760}
            phoneHeight={560}
            options={{
              interval: "W",
              timezone: "America/New_York",
              style: "1",
              allow_symbol_change: true,
              withdateranges: true,
              hide_side_toolbar: false,
              calendar: false,
              support_host: "https://www.tradingview.com",
            }}
          />
          <p className="legend">
            กดปุ่ม “Indicators” (fx) บนกราฟเพื่อเพิ่ม indicator ได้ทุกตัวของ TradingView และวาดเส้นได้จากแถบซ้าย ·
            ข้อมูลและกราฟจาก{" "}
            <a href={`https://www.tradingview.com/symbols/${tvSym.replace(":", "-")}/`} rel="noopener nofollow" target="_blank">
              TradingView
            </a>{" "}
            ไม่ใช่ข้อมูลที่เว็บนี้ใช้คำนวณ Stage · indicator ที่ใส่จะไม่ถูกจำไว้เมื่อโหลดหน้าใหม่
          </p>
        </div>
      ) : null}

      {tab === "company" && tvSym ? (
        <>
          <div className="panel">
            <TradingViewWidget widget="symbol-info" symbol={tvSym} height={220} phoneHeight={320} />
          </div>
          <div className="panel tvinfo">
            <TradingViewWidget widget="symbol-profile" symbol={tvSym} height={560} phoneHeight={640} />
          </div>
          <div className="panel tvinfo">
            <TradingViewWidget
              widget="financials"
              symbol={tvSym}
              height={900}
              phoneHeight={1000}
              options={{ displayMode: "regular" }}
            />
          </div>
          <p className="legend">
            ข้อมูลบริษัทและงบการเงินจาก{" "}
            <a href={`https://www.tradingview.com/symbols/${tvSym.replace(":", "-")}/`} rel="noopener nofollow" target="_blank">
              TradingView
            </a>{" "}
            (วิดเจ็ตฟรี) · กองทุน ETF อาจไม่มีงบการเงิน
          </p>
        </>
      ) : null}

      {series ? (
        <>
          <h2>ประวัติ Stage (3 ปีล่าสุด)</h2>
          <div className="panel table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="l">Stage</th>
                  <th className="l">ตั้งแต่</th>
                  <th className="l">ถึง</th>
                  <th>สัปดาห์</th>
                </tr>
              </thead>
              <tbody>
                {stageHistory(series).map((h) => (
                  <tr key={h.from}>
                    <td className="l">
                      <StageBadge stage={h.st} />
                    </td>
                    <td className="l">{fmtDate(h.from)}</td>
                    <td className="l">{fmtDate(h.to)}</td>
                    <td>{h.weeks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </>
  );
}

export default function StockPage() {
  return (
    <Suspense fallback={<div className="empty">กำลังโหลด…</div>}>
      <StockView />
    </Suspense>
  );
}
