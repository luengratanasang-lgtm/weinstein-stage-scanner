"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";
import MarketPicker from "@/components/MarketPicker";
import StockTable from "@/components/StockTable";
import { useMarkets, useScan } from "@/components/useScan";

function SignalsView() {
  const market = useSearchParams().get("m") || "us";
  const { scan, error } = useScan(market);
  const { markets, info } = useMarkets(market);
  const cur = info?.cur ?? "$";
  const minPrice = info?.min_price ?? 0;
  const minValue = (info?.min_value_m ?? 0) * 1e6;

  const groups = useMemo(() => {
    if (!scan) return null;
    const liquid = scan.rows.filter((r) => (r.c ?? 0) >= minPrice && (r.dv ?? 0) >= minValue);
    return {
      breakout: liquid.filter((r) => r.sig === "breakout"),
      breakdown: liquid.filter((r) => r.sig === "breakdown"),
      to2: liquid.filter((r) => r.chg && r.st === 2 && r.sig !== "breakout"),
      to4: liquid.filter((r) => r.chg && r.st === 4 && r.sig !== "breakdown"),
      other: liquid.filter((r) => r.chg && (r.st === 1 || r.st === 3)),
    };
  }, [scan, minPrice, minValue]);

  const picker = <MarketPicker markets={markets} value={market} />;
  if (error)
    return (
      <>
        {picker}
        <div className="empty">{error}</div>
      </>
    );
  if (!scan || !groups)
    return (
      <>
        {picker}
        <div className="empty">กำลังโหลด…</div>
      </>
    );
  const t = { market, cur };

  return (
    <>
      <h1>สัญญาณสัปดาห์นี้</h1>
      {picker}
      <p className="sub">
        {minPrice || minValue
          ? `เฉพาะราคา ≥ ${cur}${minPrice} และมูลค่าซื้อขาย ≥ ${cur}${minValue / 1e6}M ต่อวัน · `
          : ""}
        Breakout = ปิดเหนือจุดสูงสุด 26 สัปดาห์ก่อน
        เหนือ MA30 วอลุ่ม ≥ 2 เท่า และ RS เป็นบวกหรือกำลังเพิ่ม
      </p>

      <h2>Breakout เข้า Stage 2 ({groups.breakout.length})</h2>
      <StockTable {...t} rows={groups.breakout} pageSize={50} emptyText="สัปดาห์นี้ไม่มี breakout" />

      <h2>Breakdown เข้า Stage 4 ({groups.breakdown.length})</h2>
      <StockTable {...t} rows={groups.breakdown} pageSize={50} initialSort="rs" emptyText="สัปดาห์นี้ไม่มี breakdown" />

      <h2>เปลี่ยนเป็น Stage 2 แบบไม่มี breakout ({groups.to2.length})</h2>
      <StockTable {...t} rows={groups.to2} pageSize={50} />

      <h2>เปลี่ยนเป็น Stage 4 แบบไม่มี breakdown ({groups.to4.length})</h2>
      <StockTable {...t} rows={groups.to4} pageSize={50} />

      <h2>เปลี่ยนเป็น Stage 1 หรือ 3 ({groups.other.length})</h2>
      <StockTable {...t} rows={groups.other} pageSize={50} />
    </>
  );
}

export default function SignalsPage() {
  return (
    <Suspense fallback={<div className="empty">กำลังโหลด…</div>}>
      <SignalsView />
    </Suspense>
  );
}
