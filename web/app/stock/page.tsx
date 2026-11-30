"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import StageBadge from "@/components/StageBadge";
import StageChart from "@/components/StageChart";
import { useMarkets, useScan } from "@/components/useScan";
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

function StockView() {
  const params = useSearchParams();
  const symbol = (params.get("t") ?? "").toUpperCase();
  const market = params.get("m") || "us";
  const { scan } = useScan(market);
  const cur = useMarkets(market).info?.cur ?? "$";
  const [series, setSeries] = useState<Series | null | undefined>(undefined);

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

  if (!symbol) return <div className="empty">ไม่ได้ระบุหุ้น</div>;
  if (series === null) return <div className="empty">ไม่พบข้อมูลของ {symbol}</div>;

  return (
    <>
      <h1>
        {symbol} {row ? <StageBadge stage={row.st} strong={row.rs === null ? undefined : row.rs > 0} /> : null}
      </h1>
      <p className="sub">
        {row?.n} {row?.x ? `· ${row.x}` : ""} {row ? `· สัปดาห์ที่ปิด ${fmtDate(row.date)}` : ""}
      </p>

      {row ? (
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
      ) : null}
      {row?.sig || row?.note ? (
        <p>
          {row.sig ? <span className={`sig ${row.sig}`}>{SIGNAL_TH[row.sig]} สัปดาห์นี้</span> : null}{" "}
          {row.note ? <span className="note">{NOTE_TH[row.note] ?? row.note}</span> : null}
        </p>
      ) : null}

      <div className="panel">
        {series ? <StageChart data={series} /> : <div className="chart empty">กำลังโหลดกราฟ…</div>}
        <div className="legend">
          {([1, 2, 3, 4] as Stage[]).map((s) => (
            <span key={s}>
              <i style={{ background: STAGE[s].tint, outline: `1px solid ${STAGE[s].color}` }} />
              Stage {s} {STAGE[s].th}
            </span>
          ))}
          <span>เส้นสีน้ำเงิน = MA30 · กราฟกลาง = วอลุ่ม · กราฟล่าง = Mansfield RS · BO/BD = breakout/breakdown</span>
        </div>
      </div>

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
