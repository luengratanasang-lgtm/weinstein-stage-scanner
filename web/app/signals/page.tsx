"use client";

import { useMemo } from "react";
import StockTable from "@/components/StockTable";
import { useScan } from "@/components/useScan";

const MIN_PRICE = 5;
const MIN_DOLLAR = 1e6;

export default function SignalsPage() {
  const { scan, error } = useScan();

  const groups = useMemo(() => {
    if (!scan) return null;
    const liquid = scan.rows.filter((r) => (r.c ?? 0) >= MIN_PRICE && (r.dv ?? 0) >= MIN_DOLLAR);
    return {
      breakout: liquid.filter((r) => r.sig === "breakout"),
      breakdown: liquid.filter((r) => r.sig === "breakdown"),
      to2: liquid.filter((r) => r.chg && r.st === 2 && r.sig !== "breakout"),
      to4: liquid.filter((r) => r.chg && r.st === 4 && r.sig !== "breakdown"),
      other: liquid.filter((r) => r.chg && (r.st === 1 || r.st === 3)),
    };
  }, [scan]);

  if (error) return <div className="empty">{error}</div>;
  if (!scan || !groups) return <div className="empty">กำลังโหลด…</div>;

  return (
    <>
      <h1>สัญญาณสัปดาห์นี้</h1>
      <p className="sub">
        เฉพาะหุ้นราคา ≥ ${MIN_PRICE} และมูลค่าซื้อขาย ≥ $1M ต่อวัน · Breakout = ปิดเหนือจุดสูงสุด 26 สัปดาห์ก่อน
        เหนือ MA30 วอลุ่ม ≥ 2 เท่า และ RS เป็นบวกหรือกำลังเพิ่ม
      </p>

      <h2>Breakout เข้า Stage 2 ({groups.breakout.length})</h2>
      <StockTable rows={groups.breakout} pageSize={50} emptyText="สัปดาห์นี้ไม่มี breakout" />

      <h2>Breakdown เข้า Stage 4 ({groups.breakdown.length})</h2>
      <StockTable rows={groups.breakdown} pageSize={50} initialSort="rs" emptyText="สัปดาห์นี้ไม่มี breakdown" />

      <h2>เปลี่ยนเป็น Stage 2 แบบไม่มี breakout ({groups.to2.length})</h2>
      <StockTable rows={groups.to2} pageSize={50} />

      <h2>เปลี่ยนเป็น Stage 4 แบบไม่มี breakdown ({groups.to4.length})</h2>
      <StockTable rows={groups.to4} pageSize={50} />

      <h2>เปลี่ยนเป็น Stage 1 หรือ 3 ({groups.other.length})</h2>
      <StockTable rows={groups.other} pageSize={50} />
    </>
  );
}
