"use client";

import { useMemo, useState } from "react";
import StockTable from "@/components/StockTable";
import { useScan } from "@/components/useScan";
import { STAGE, type Stage } from "@/lib/data";

type SigFilter = "all" | "breakout" | "breakdown" | "changed";

export default function ScanPage() {
  const { scan, error } = useScan();
  const [stage, setStage] = useState<Stage | 0>(2);
  const [sig, setSig] = useState<SigFilter>("all");
  const [minPrice, setMinPrice] = useState(5);
  const [minDollar, setMinDollar] = useState(1);
  const [rsPositive, setRsPositive] = useState(false);
  const [query, setQuery] = useState("");

  const liquid = useMemo(() => {
    if (!scan) return [];
    return scan.rows.filter(
      (r) => (r.c ?? 0) >= minPrice && (r.dv ?? 0) >= minDollar * 1e6,
    );
  }, [scan, minPrice, minDollar]);

  const counts = useMemo(() => {
    const c = [0, 0, 0, 0];
    for (const r of liquid) if (r.st) c[r.st - 1] += 1;
    return c;
  }, [liquid]);

  const rows = useMemo(() => {
    const q = query.trim().toUpperCase();
    return liquid.filter((r) => {
      if (q) return r.t.includes(q) || r.n.toUpperCase().includes(q);
      if (stage && r.st !== stage) return false;
      if (sig === "breakout" && r.sig !== "breakout") return false;
      if (sig === "breakdown" && r.sig !== "breakdown") return false;
      if (sig === "changed" && !r.chg) return false;
      if (rsPositive && !(r.rs !== null && r.rs > 0)) return false;
      return true;
    });
  }, [liquid, stage, sig, rsPositive, query]);

  if (error) return <div className="empty">{error}. รันงานสแกนก่อน (ดู README)</div>;
  if (!scan) return <div className="empty">กำลังโหลด…</div>;

  return (
    <>
      <h1>สแกนหุ้น NYSE + Nasdaq</h1>
      <p className="sub">
        แท่งรายสัปดาห์ · MA 30 สัปดาห์ · Mansfield RS เทียบ S&amp;P 500 · คลิกหัวคอลัมน์เพื่อเรียง
      </p>

      <div className="tiles">
        <button className={`tile ${stage === 0 ? "on" : ""}`} onClick={() => setStage(0)}>
          <div className="num">{liquid.length.toLocaleString()}</div>
          <div className="lbl">ทุก Stage (ผ่านตัวกรอง)</div>
        </button>
        {([1, 2, 3, 4] as Stage[]).map((s) => (
          <button
            key={s}
            className={`tile ${stage === s ? "on" : ""}`}
            onClick={() => setStage(s)}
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
          ค้นหา
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="รหัสหรือชื่อ" />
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
          ราคาขั้นต่ำ ($)
          <input type="number" min={0} value={minPrice} onChange={(e) => setMinPrice(Number(e.target.value))} />
        </label>
        <label>
          มูลค่าซื้อขาย/วัน ขั้นต่ำ ($M)
          <input type="number" min={0} step={0.5} value={minDollar} onChange={(e) => setMinDollar(Number(e.target.value))} />
        </label>
        <label className="check">
          <input type="checkbox" checked={rsPositive} onChange={(e) => setRsPositive(e.target.checked)} />
          RS มากกว่า 0 เท่านั้น
        </label>
      </div>

      <StockTable rows={rows} />
      <p className="sub" style={{ marginTop: 12 }}>
        สแกน {scan.rows.length.toLocaleString()} ตัว · ดึงข้อมูลไม่ได้ {scan.missing.toLocaleString()} ตัว · อัปเดต{" "}
        {scan.generated}
      </p>
    </>
  );
}
