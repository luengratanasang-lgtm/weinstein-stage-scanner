"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";
import MarketPicker from "@/components/MarketPicker";
import StockTable from "@/components/StockTable";
import { useMarkets, useScan } from "@/components/useScan";
import { PageHead, Panel, StatTile } from "@/components/ui";
import { fmtDate } from "@/lib/data";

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
  const head = (
    <PageHead
      eyebrow={`${info?.label ?? "หุ้น"} · กราฟรายสัปดาห์`}
      title="สัญญาณสัปดาห์นี้"
      subtitle={
        <>
          {scan ? `ปิดตลาด ${fmtDate(scan.as_of)} · ` : ""}
          {minPrice || minValue
            ? `เฉพาะราคา ≥ ${cur}${minPrice} และมูลค่าซื้อขาย ≥ ${cur}${minValue / 1e6}M ต่อวัน · `
            : ""}
          Breakout = ปิดเหนือจุดสูงสุด 26 สัปดาห์ก่อน เหนือ MA30 วอลุ่ม ≥ 2 เท่า และ RS เป็นบวกหรือกำลังเพิ่ม
        </>
      }
      actions={picker}
    />
  );
  if (error)
    return (
      <>
        {head}
        <div className="ss-panel empty">{error}</div>
      </>
    );
  if (!scan || !groups)
    return (
      <>
        {head}
        <div className="ss-panel empty">กำลังโหลด…</div>
      </>
    );
  const t = { market, cur };
  const sections: { key: keyof typeof groups; title: string; stage?: 1 | 2 | 3 | 4; sub: string; empty?: string }[] = [
    { key: "breakout", title: "Breakout เข้า S2", stage: 2, sub: "ทะลุฐานพร้อมวอลุ่ม", empty: "สัปดาห์นี้ไม่มี breakout" },
    { key: "breakdown", title: "Breakdown เข้า S4", stage: 4, sub: "หลุดฐานลงใต้ MA30", empty: "สัปดาห์นี้ไม่มี breakdown" },
    { key: "to2", title: "เปลี่ยนเป็น S2 แบบไม่มี breakout", stage: 2, sub: "ผ่านเงื่อนไข MA และความชันครบ 2 สัปดาห์" },
    { key: "to4", title: "เปลี่ยนเป็น S4 แบบไม่มี breakdown", stage: 4, sub: "ผ่านเงื่อนไข MA และความชันครบ 2 สัปดาห์" },
    { key: "other", title: "เปลี่ยนเป็น S1 หรือ S3", sub: "MA30 เริ่มแบนหลังขาลงหรือขาขึ้น" },
  ];

  return (
    <>
      {head}
      <div className="ss-page__body">
        <div className="ss-grid ss-grid--5">
          {sections.map((x) => (
            <StatTile key={x.key} stage={x.stage} label={x.title} value={groups[x.key].length.toLocaleString()} />
          ))}
        </div>
        {sections.map((x) => (
          <Panel
            key={x.key}
            flush
            title={`${x.title} (${groups[x.key].length.toLocaleString()})`}
            subtitle={x.sub}
          >
            <StockTable
              {...t}
              rows={groups[x.key]}
              pageSize={50}
              emptyText={x.empty ?? "ไม่มีหุ้นตามเงื่อนไขนี้"}
            />
          </Panel>
        ))}
      </div>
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
