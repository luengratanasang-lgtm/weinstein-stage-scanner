"use client";

import Link from "next/link";
import BreadthChart from "@/components/BreadthChart";
import StageBadge from "@/components/StageBadge";
import { useScan } from "@/components/useScan";
import { fmtNum, fmtPrice, STAGE, type Stage } from "@/lib/data";

export default function MarketPage() {
  const { scan, error } = useScan();
  if (error) return <div className="empty">{error}</div>;
  if (!scan) return <div className="empty">กำลังโหลด…</div>;

  const { index, sectors, counts } = scan.market;
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  const sorted = [...sectors].sort((a, b) => (b.rs ?? -999) - (a.rs ?? -999));

  return (
    <>
      <h1>ภาพรวมตลาด</h1>
      <p className="sub">ดูป่าก่อนดูต้นไม้: Stage ของ S&amp;P 500, ของแต่ละกลุ่มอุตสาหกรรม และสัดส่วนหุ้นในแต่ละ Stage</p>

      <div className="tiles">
        <Link href={`/stock/?t=${encodeURIComponent(index.t)}`} className="tile">
          <div className="lbl">S&amp;P 500</div>
          <div className="num">
            <StageBadge stage={index.st} />
          </div>
          <div className="lbl">
            {fmtPrice(index.c)} · ห่าง MA30 {fmtNum(index.d, 1, true)}% · {index.wk ?? "–"} สัปดาห์
          </div>
        </Link>
        {([1, 2, 3, 4] as Stage[]).map((s) => (
          <div key={s} className="tile" style={{ borderLeft: `4px solid ${STAGE[s].color}` }}>
            <div className="num">{((counts[s - 1] / total) * 100).toFixed(0)}%</div>
            <div className="lbl">
              Stage {s} {STAGE[s].th} ({counts[s - 1].toLocaleString()} ตัว)
            </div>
          </div>
        ))}
      </div>

      <h2>สัดส่วนหุ้นในแต่ละ Stage ย้อนหลัง 52 สัปดาห์</h2>
      <div className="panel" style={{ padding: 8 }}>
        <BreadthChart history={scan.market.history} />
      </div>

      <h2>กลุ่มอุตสาหกรรม (SPDR sector ETF) เรียงตาม RS</h2>
      <div className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th className="l">กลุ่ม</th>
              <th className="l">Stage</th>
              <th>สัปดาห์</th>
              <th>ห่าง MA30 (%)</th>
              <th>ความชัน MA (%)</th>
              <th>RS</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.t}>
                <td className="l">
                  <Link href={`/stock/?t=${r.t}`}>
                    <strong>{r.t}</strong>
                  </Link>{" "}
                  <span className="note">{r.n}</span>
                </td>
                <td className="l">
                  <StageBadge stage={r.st} strong={r.rs === null ? undefined : r.rs > 0} />
                </td>
                <td>{r.wk ?? "–"}</td>
                <td>{fmtNum(r.d, 1, true)}</td>
                <td>{fmtNum(r.sl, 2, true)}</td>
                <td className={r.rs !== null && r.rs > 0 ? "pos" : "neg"}>{fmtNum(r.rs, 1, true)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
