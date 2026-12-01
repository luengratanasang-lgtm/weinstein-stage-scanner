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
import { Change, Icon, PageHead, Panel, StatTile } from "@/components/ui";
import { useTheme } from "@/lib/theme";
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
  ["stage", "กราฟสเตจ + indicator"],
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
  const info = useMarkets(market).info;
  const cur = info?.cur ?? "$";
  const theme = useTheme();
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

  if (!symbol) return <div className="ss-panel empty">ไม่ได้ระบุหุ้น</div>;
  if (series === null) return <div className="ss-panel empty">ไม่พบข้อมูลของ {symbol}</div>;

  // Weekly change of the close, from the chart series.
  let weekChg: number | null = null;
  if (series) {
    const cs = series.c.filter((x): x is number => x !== null);
    if (cs.length >= 2) weekChg = (cs[cs.length - 1] / cs[cs.length - 2] - 1) * 100;
  }
  const tvLink = (
    <a href={`https://www.tradingview.com/symbols/${tvSym.replace(":", "-")}/`} rel="noopener nofollow" target="_blank">
      TradingView
    </a>
  );
  const sizeHref = `/size/?t=${encodeURIComponent(symbol)}${market !== "us" ? `&m=${market}` : ""}`;
  const indexName = scan && row && row.t !== scan.market.index.t ? scan.market.index.n : "S&P 500";

  return (
    <>
      <PageHead
        eyebrow={[info?.label, row?.x].filter(Boolean).join(" · ") || "หุ้นรายตัว"}
        title={symbol}
        meta={row ? <StageBadge stage={row.st} strong={row.rs === null ? undefined : row.rs > 0} size="lg" /> : null}
        subtitle={
          <>
            {row?.n}
            {row ? ` · ปิดตลาด ${fmtDate(row.date)}` : ""}
          </>
        }
        actions={
          <>
            <WatchStar t={symbol} m={market} st={row?.st ?? null} />
            {scan?.rows.some((r) => r.t === symbol) ? (
              <Link href={sizeHref} className="ss-btn ss-btn--secondary">
                <Icon name="calc" />
                คำนวณขนาดไม้
              </Link>
            ) : null}
          </>
        }
      />

      <div className="ss-page__body">
        {row ? (
          <div className="ss-grid ss-grid--4">
            <StatTile
              label={`ราคาปิด (${cur})`}
              value={fmtPrice(row.c)}
              sub={
                <>
                  <Change value={weekChg} />
                  <span>สัปดาห์นี้</span>
                </>
              }
            />
            <StatTile
              label="ห่าง MA 30 สัปดาห์"
              value={`${fmtNum(row.d, 1, true)}%`}
              sub={<span>ความชัน MA {fmtNum(row.sl, 2, true)}% ใน 4 สัปดาห์</span>}
            />
            <StatTile label="Mansfield RS" value={fmtNum(row.rs, 1, true)} sub={<span>เทียบ {indexName}</span>} />
            <StatTile
              label="วอลุ่มเทียบเฉลี่ย"
              value={`${fmtNum(row.vr, 1)}×`}
              sub={<span>มูลค่าซื้อขาย {fmtMoney(row.dv, cur)}/วัน</span>}
            />
          </div>
        ) : null}

        {row?.sig || row?.note ? (
          <div className="ss-toolbar">
            {row.sig ? <span className={`ss-sig ss-sig--${row.sig}`}>{SIGNAL_TH[row.sig]} สัปดาห์นี้</span> : null}
            {row.note ? <span className="note">{NOTE_TH[row.note] ?? row.note}</span> : null}
          </div>
        ) : null}

        <div className="ss-grid ss-grid--split">
          <section className="ss-panel">
            <div className="ss-tabs" role="tablist" aria-label="มุมมองกราฟ">
              {TABS.map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={tab === k}
                  className="ss-tab"
                  onClick={() => pickTab(k)}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === "stage" ? (
              <>
                <IndicatorPicker ind={ind} onChange={setInd} />
                {series ? <StageChart data={series} ind={ind} /> : <div className="chart empty">กำลังโหลดกราฟ…</div>}
                <div className="ss-legend">
                  {([1, 2, 3, 4] as Stage[]).map((s) => (
                    <span key={s} className="ss-legend__key">
                      <i className="ss-legend__box" style={{ background: STAGE[s].tint, outline: `1px solid ${STAGE[s].color}` }} />
                      {STAGE[s].code} {STAGE[s].th}
                    </span>
                  ))}
                  <span className="ss-legend__key">
                    <i className="ss-legend__swatch" style={{ background: "var(--chart-ma30)" }} />
                    MA30
                  </span>
                  <span>กราฟกลาง = วอลุ่ม · กราฟล่าง = Mansfield RS (สีตามสเตจ) · BO/BD = breakout/breakdown</span>
                </div>
              </>
            ) : null}

            {tab !== "stage" && !tvSym ? <div className="empty">กำลังโหลด…</div> : null}

            {tab === "tv" && tvSym ? (
              <>
                <TradingViewWidget
                  widget="advanced-chart"
                  symbol={tvSym}
                  height={760}
                  phoneHeight={560}
                  theme={theme}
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
                <p className="ss-legend">
                  <span>
                    กดปุ่ม “Indicators” (fx) บนกราฟเพื่อเพิ่ม indicator ได้ทุกตัวของ TradingView และวาดเส้นได้จากแถบซ้าย ·
                    ข้อมูลและกราฟจาก {tvLink} ไม่ใช่ข้อมูลที่เว็บนี้ใช้คำนวณสเตจ · indicator ที่ใส่จะไม่ถูกจำไว้เมื่อโหลดหน้าใหม่
                  </span>
                </p>
              </>
            ) : null}

            {tab === "company" && tvSym ? (
              <>
                <TradingViewWidget widget="symbol-info" symbol={tvSym} height={220} phoneHeight={320} theme={theme} />
                <div className="tv-sep">
                  <TradingViewWidget widget="symbol-profile" symbol={tvSym} height={560} phoneHeight={640} theme={theme} />
                </div>
                <div className="tv-sep">
                  <TradingViewWidget
                    widget="financials"
                    symbol={tvSym}
                    height={900}
                    phoneHeight={1000}
                    theme={theme}
                    options={{ displayMode: "regular" }}
                  />
                </div>
                <p className="ss-legend">
                  <span>ข้อมูลบริษัทและงบการเงินจาก {tvLink} (วิดเจ็ตฟรี) · กองทุน ETF อาจไม่มีงบการเงิน</span>
                </p>
              </>
            ) : null}
          </section>

          {row ? (
            <div className="first-on-phone">
              <StageCard row={row} series={series} params={scan?.params} indexName={indexName} />
            </div>
          ) : null}
        </div>

        {series ? (
          <Panel flush title="ประวัติสเตจ" subtitle="3 ปีล่าสุด ใหม่สุดอยู่บน">
            <div className="ss-table-wrap">
              <table className="ss-table ss-table--dense">
                <thead>
                  <tr>
                    <th>สเตจ</th>
                    <th>ตั้งแต่</th>
                    <th>ถึง</th>
                    <th className="is-right">จำนวนสัปดาห์</th>
                  </tr>
                </thead>
                <tbody>
                  {stageHistory(series).map((h) => (
                    <tr key={h.from}>
                      <td>
                        <StageBadge stage={h.st} size="sm" />
                      </td>
                      <td>{fmtDate(h.from)}</td>
                      <td>{fmtDate(h.to)}</td>
                      <td className="is-right is-num">{h.weeks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        ) : null}
      </div>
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
