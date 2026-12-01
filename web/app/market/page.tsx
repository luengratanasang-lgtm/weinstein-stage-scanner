"use client";

import Link from "next/link";
import BreadthChart from "@/components/BreadthChart";
import ScoreChart from "@/components/ScoreChart";
import StageBadge from "@/components/StageBadge";
import { useScan } from "@/components/useScan";
import { Change, PageHead, Panel, StatTile } from "@/components/ui";
import type { ReactNode } from "react";
import { fmtDate, fmtNum, fmtPrice, STAGE, type Health, type Rotation, type Stage } from "@/lib/data";

const ZONE: Record<Health["zone"], { th: string; hint: string }> = {
  healthy: { th: "แข็งแรง", hint: "หุ้นส่วนใหญ่อยู่ในขาขึ้น เหมาะกับการหาหุ้น S2 ที่เพิ่ง breakout" },
  neutral: { th: "กลาง ๆ", hint: "ตลาดผสม เลือกเฉพาะหุ้นที่ RS แข็งจริง และคุมขนาดไม้ให้เล็กลง" },
  weak: { th: "อ่อนแอ", hint: "หุ้นส่วนใหญ่อยู่ต่ำกว่า MA30 Weinstein แนะนำให้ระวังการซื้อใหม่" },
};

const PARTS: { key: keyof Health["parts"]; th: string; help: string }[] = [
  { key: "above", th: "หุ้นเหนือ MA30", help: "% ของหุ้นที่ราคาปิดอยู่เหนือเส้น 30 สัปดาห์" },
  { key: "net", th: "S2 สุทธิ", help: "(S2 − S4) เทียบจำนวนหุ้น แปลงเป็น 0–100" },
  { key: "rs", th: "RS เป็นบวก", help: "% ของหุ้นที่ Mansfield RS มากกว่า 0" },
  { key: "momentum", th: "แรงส่ง 4 สัปดาห์", help: "50 + 2.5 × (หุ้นเหนือ MA30 วันนี้ − 4 สัปดาห์ก่อน)" },
];

function HealthPanel({ health, children }: { health: Health; children?: ReactNode }) {
  const z = ZONE[health.zone];
  return (
    <Panel
      title="สุขภาพตลาด"
      subtitle={`คะแนน 0–100 = ค่าเฉลี่ยของ 4 ส่วน (ชี้ที่แต่ละส่วนเพื่อดูสูตร) · ตั้งแต่ ${health.healthy} ขึ้นไป = แข็งแรง · ต่ำกว่า ${health.weak} = อ่อนแอ`}
    >
      <div className="health">
        <div className={`health__score zone-${health.zone}`}>
          <div className="num">{health.score}</div>
          <div className="lbl">{z.th}</div>
        </div>
        <div className="health__body">
          <div>
            {health.change !== null ? (
              <>
                <Change value={health.change} digits={0} percent={false} /> <span className="note">จาก 4 สัปดาห์ก่อน</span>
              </>
            ) : null}
          </div>
          <p>{z.hint}</p>
          <div className="parts">
            {PARTS.map((p) => (
              <div key={p.key} title={p.help}>
                <div className="k">{p.th}</div>
                <div className="v">{fmtNum(health.parts[p.key], 0)}</div>
                <div className="bar">
                  <i style={{ width: `${health.parts[p.key] ?? 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      {children}
    </Panel>
  );
}

function RotationNote({ rotation }: { rotation: Rotation }) {
  const riskOn = rotation.lead === "cyclical";
  return (
    <div className="ss-toolbar">
      <span className={`ss-sig ${riskOn ? "ss-sig--breakout" : "ss-sig--breakdown"}`}>
        {riskOn ? "กลุ่มวัฏจักรนำ (risk-on)" : "กลุ่มตั้งรับนำ (risk-off)"}
      </span>
      <span className="note">
        RS เฉลี่ยกลุ่มวัฏจักร ({rotation.groups.cyclical.join(", ")}) {fmtNum(rotation.cyclical, 1, true)} เทียบกลุ่มตั้งรับ (
        {rotation.groups.defensive.join(", ")}) {fmtNum(rotation.defensive, 1, true)}
      </span>
    </div>
  );
}

export default function MarketPage() {
  const { scan, error } = useScan();
  const head = (
    <PageHead
      eyebrow="หุ้นสหรัฐ · กราฟรายสัปดาห์"
      title="ภาพรวมตลาด"
      subtitle={`ดูป่าก่อนดูต้นไม้: สเตจของ S&P 500 ของแต่ละกลุ่มอุตสาหกรรม และสัดส่วนหุ้นในแต่ละสเตจ${
        scan ? ` · ปิดตลาด ${fmtDate(scan.as_of)}` : ""
      }`}
    />
  );
  if (error)
    return (
      <>
        {head}
        <div className="ss-panel empty">{error}</div>
      </>
    );
  if (!scan)
    return (
      <>
        {head}
        <div className="ss-panel empty">กำลังโหลด…</div>
      </>
    );

  const { index, sectors, counts } = scan.market;
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  const sorted = [...sectors].sort((a, b) => (b.rs ?? -999) - (a.rs ?? -999));

  return (
    <>
      {head}
      <div className="ss-page__body">
        <div className="ss-grid ss-grid--5">
          <Link href={`/stock/?t=${encodeURIComponent(index.t)}`} className="ss-stat ss-stat--button">
            <div className="ss-stat__label">S&amp;P 500</div>
            <div className="ss-stat__value ss-stat__value--text">
              <StageBadge stage={index.st} size="lg" />
            </div>
            <div className="ss-stat__sub">
              <span className="mono">{fmtPrice(index.c)}</span>
              <span>ห่าง MA30 {fmtNum(index.d, 1, true)}%</span>
              <span>{index.wk ?? "–"} สัปดาห์</span>
            </div>
          </Link>
          {([1, 2, 3, 4] as Stage[]).map((s) => (
            <StatTile
              key={s}
              stage={s}
              label={`${STAGE[s].code} · ${STAGE[s].th}`}
              value={`${((counts[s - 1] / total) * 100).toFixed(0)}%`}
              sub={`${counts[s - 1].toLocaleString()} ตัว`}
            />
          ))}
        </div>

        {scan.market.health ? (
          <HealthPanel health={scan.market.health}>
            <div style={{ marginTop: "var(--space-4)" }}>
              <ScoreChart history={scan.market.history} health={scan.market.health} />
            </div>
          </HealthPanel>
        ) : null}

        <Panel chart title="สัดส่วนหุ้นในแต่ละสเตจ" subtitle="ย้อนหลัง 52 สัปดาห์ · % ของหุ้นที่มีสเตจ">
          <BreadthChart history={scan.market.history} />
        </Panel>

        <Panel flush title="กลุ่มอุตสาหกรรม (SPDR sector ETF)" subtitle="เรียงตาม Mansfield RS เทียบ S&P 500">
          {scan.market.rotation ? (
            <div style={{ padding: "0 var(--space-4) var(--space-3)" }}>
              <RotationNote rotation={scan.market.rotation} />
            </div>
          ) : null}
          <div className="ss-table-wrap">
            <table className="ss-table">
              <thead>
                <tr>
                  <th>กลุ่ม</th>
                  <th>สเตจ</th>
                  <th className="is-right">สัปดาห์</th>
                  <th className="is-right">ห่าง MA30</th>
                  <th className="is-right">ความชัน MA</th>
                  <th className="is-right">RS</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((r) => (
                  <tr key={r.t}>
                    <td>
                      <span className="ss-sym__text">
                        <Link href={`/stock/?t=${r.t}`} className="ss-sym__code">
                          {r.t}
                        </Link>
                        <span className="ss-sym__name">{r.n}</span>
                      </span>
                    </td>
                    <td>
                      <StageBadge stage={r.st} strong={r.rs === null ? undefined : r.rs > 0} />
                    </td>
                    <td className="is-right is-num">{r.wk ?? "–"}</td>
                    <td className="is-right">
                      <Change value={r.d} digits={1} />
                    </td>
                    <td className="is-right">
                      <Change value={r.sl} digits={2} />
                    </td>
                    <td className="is-right">
                      <Change value={r.rs} digits={1} percent={false} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </>
  );
}
