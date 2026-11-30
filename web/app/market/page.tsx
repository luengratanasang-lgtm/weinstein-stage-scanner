"use client";

import Link from "next/link";
import BreadthChart from "@/components/BreadthChart";
import ScoreChart from "@/components/ScoreChart";
import StageBadge from "@/components/StageBadge";
import { useScan } from "@/components/useScan";
import { fmtNum, fmtPrice, STAGE, type Health, type Rotation, type Stage } from "@/lib/data";

const ZONE: Record<Health["zone"], { th: string; color: string; tint: string; hint: string }> = {
  healthy: {
    th: "แข็งแรง",
    color: "var(--s2)",
    tint: "var(--s2-tint)",
    hint: "หุ้นส่วนใหญ่อยู่ในขาขึ้น เหมาะกับการหาหุ้น Stage 2 ที่เพิ่ง breakout",
  },
  neutral: {
    th: "กลาง ๆ",
    color: "var(--s3)",
    tint: "var(--s3-tint)",
    hint: "ตลาดผสม เลือกเฉพาะหุ้นที่ RS แข็งจริง และคุมขนาดไม้ให้เล็กลง",
  },
  weak: {
    th: "อ่อนแอ",
    color: "var(--s4)",
    tint: "var(--s4-tint)",
    hint: "หุ้นส่วนใหญ่อยู่ต่ำกว่า MA30 Weinstein แนะนำให้ระวังการซื้อใหม่",
  },
};

const PARTS: { key: keyof Health["parts"]; th: string; help: string }[] = [
  { key: "above", th: "หุ้นเหนือ MA30", help: "% ของหุ้นที่ราคาปิดอยู่เหนือเส้น 30 สัปดาห์" },
  { key: "net", th: "Stage 2 สุทธิ", help: "(Stage 2 − Stage 4) เทียบจำนวนหุ้น แปลงเป็น 0–100" },
  { key: "rs", th: "RS เป็นบวก", help: "% ของหุ้นที่ Mansfield RS มากกว่า 0" },
  { key: "momentum", th: "แรงส่ง 4 สัปดาห์", help: "50 + 2.5 × (หุ้นเหนือ MA30 วันนี้ − 4 สัปดาห์ก่อน)" },
];

function HealthPanel({ health }: { health: Health }) {
  const z = ZONE[health.zone];
  return (
    <div className="panel health">
      <div className="score" style={{ background: z.tint, color: z.color }}>
        <div className="num">{health.score}</div>
        <div className="lbl">{z.th}</div>
      </div>
      <div className="body">
        <div>
          คะแนนสุขภาพตลาด (0–100)
          {health.change !== null ? (
            <span className={health.change >= 0 ? "pos" : "neg"}>
              {" "}
              {fmtNum(health.change, 0, true)} จาก 4 สัปดาห์ก่อน
            </span>
          ) : null}
        </div>
        <p className="note">{z.hint}</p>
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
        <p className="note">
          คะแนน = ค่าเฉลี่ยของ 4 ส่วนนี้ (ชี้ที่แต่ละส่วนเพื่อดูสูตร) · ตั้งแต่ {health.healthy} ขึ้นไป = แข็งแรง · ต่ำกว่า{" "}
          {health.weak} = อ่อนแอ
        </p>
      </div>
    </div>
  );
}

function RotationPanel({ rotation }: { rotation: Rotation }) {
  const riskOn = rotation.lead === "cyclical";
  return (
    <div className="panel" style={{ padding: "10px 12px", marginTop: 8 }}>
      <strong className={riskOn ? "pos" : "neg"}>
        {riskOn ? "กลุ่มวัฏจักรนำ (risk-on)" : "กลุ่มตั้งรับนำ (risk-off)"}
      </strong>{" "}
      <span className="note">
        RS เฉลี่ยกลุ่มวัฏจักร ({rotation.groups.cyclical.join(", ")}) {fmtNum(rotation.cyclical, 1, true)} เทียบกลุ่มตั้งรับ (
        {rotation.groups.defensive.join(", ")}) {fmtNum(rotation.defensive, 1, true)}
      </span>
    </div>
  );
}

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

      {scan.market.health ? (
        <>
          <h2>สุขภาพตลาด</h2>
          <HealthPanel health={scan.market.health} />
          <div className="panel" style={{ padding: 8, marginTop: 8 }}>
            <ScoreChart history={scan.market.history} health={scan.market.health} />
          </div>
        </>
      ) : null}

      <h2>สัดส่วนหุ้นในแต่ละ Stage ย้อนหลัง 52 สัปดาห์</h2>
      <div className="panel" style={{ padding: 8 }}>
        <BreadthChart history={scan.market.history} />
      </div>

      <h2>กลุ่มอุตสาหกรรม (SPDR sector ETF) เรียงตาม RS</h2>
      {scan.market.rotation ? <RotationPanel rotation={scan.market.rotation} /> : null}
      <div className="panel table-wrap" style={{ marginTop: 8 }}>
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
