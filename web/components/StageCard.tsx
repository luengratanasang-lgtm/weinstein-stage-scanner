// Big Stage box for the stock page: the current stage and, from the scanner's
// own rules (scanner/stages.py), why the stock is in it. Plain rules, no AI.

import { fmtDate, fmtNum, fmtPrice, STAGE, type Row, type Series, type Stage } from "@/lib/data";
import { Panel, RuleChecklist, type Rule } from "./ui";

type Tone = "good" | "warn" | "bad" | "info";

const ACTION: Record<Stage, string> = {
  1: "เฝ้าดู รอ breakout",
  2: "ซื้อ / ถือ",
  3: "ลดสถานะ ยก stop",
  4: "หลีกเลี่ยง",
};


/** Parameters written by the scanner into scan.json, with the scanner's defaults. */
export interface StageParams {
  ma_weeks: number;
  slope_weeks: number;
  flat_slope_pct: number;
  confirm_weeks: number;
  base_weeks: number;
  breakout_volume_mult: number;
  volume_avg_weeks: number;
}
const DEFAULTS: StageParams = {
  ma_weeks: 30,
  slope_weeks: 4,
  flat_slope_pct: 1,
  confirm_weeks: 2,
  base_weeks: 26,
  breakout_volume_mult: 2,
  volume_avg_weeks: 4,
};

function lastIndex(s: Series): number {
  for (let i = s.c.length - 1; i >= 0; i--) if (s.c[i] !== null) return i;
  return -1;
}

/** Highest high and lowest low of the base weeks before week i (the breakout/breakdown levels). */
function baseLevels(s: Series, i: number, weeks: number): { hi: number | null; lo: number | null } {
  if (i - weeks < 0) return { hi: null, lo: null };
  let hi = -Infinity;
  let lo = Infinity;
  for (let j = i - weeks; j < i; j++) {
    if (s.h[j] !== null) hi = Math.max(hi, s.h[j] as number);
    if (s.l[j] !== null) lo = Math.min(lo, s.l[j] as number);
  }
  return { hi: Number.isFinite(hi) ? hi : null, lo: Number.isFinite(lo) ? lo : null };
}

function volRatio(s: Series, i: number, weeks: number): number | null {
  if (i - weeks < 0 || s.v[i] === null) return null;
  let sum = 0;
  for (let j = i - weeks; j < i; j++) {
    if (s.v[j] === null) return null;
    sum += s.v[j] as number;
  }
  return sum > 0 ? (s.v[i] as number) / (sum / weeks) : null;
}

/** First week of the current stage run in the series. */
function stageStart(s: Series, i: number): number {
  const st = s.st[i];
  let j = i;
  while (j > 0 && s.st[j - 1] === st) j--;
  return j;
}

function CycleGlyph({ stage }: { stage: Stage }) {
  const seg: [Stage, string][] = [
    [1, "M4 46 C 18 46, 26 46, 36 46"],
    [2, "M36 46 C 52 46, 58 10, 76 10"],
    [3, "M76 10 C 86 10, 94 10, 104 10"],
    [4, "M104 10 C 122 10, 128 50, 146 50"],
  ];
  return (
    <svg width="150" height="58" viewBox="0 0 150 58" role="img" aria-label={`ตำแหน่งในวงจร: Stage ${stage}`}>
      {seg.map(([s, d]) => (
        <path
          key={s}
          d={d}
          fill="none"
          stroke={`var(--stage-${s})`}
          strokeWidth={s === stage ? 5 : 2}
          strokeLinecap="round"
          opacity={s === stage ? 1 : 0.35}
        />
      ))}
    </svg>
  );
}

export default function StageCard({
  row,
  series,
  params,
  indexName = "S&P 500",
}: {
  row: Row;
  series: Series | null | undefined;
  params?: Record<string, number>;
  indexName?: string;
}) {
  const P: StageParams = { ...DEFAULTS, ...(params as Partial<StageParams> | undefined) };
  const stage = row.st;
  if (!stage) {
    return (
      <Panel title="สเตจตอนนี้">
        <div className="stagebox__name">ยังไม่มีสเตจ</div>
        <p className="note">ข้อมูลราคายังไม่พอคำนวณ MA{P.ma_weeks} สัปดาห์และความชัน</p>
      </Panel>
    );
  }
  const info = STAGE[stage];
  const above = row.d !== null && row.d > 0;
  const slope = row.sl;
  const trend = slope === null ? null : slope > P.flat_slope_pct ? "up" : slope < -P.flat_slope_pct ? "down" : "flat";
  const trendTh = trend === "up" ? "ชี้ขึ้น" : trend === "down" ? "ชี้ลง" : "แบน";

  // Levels and the week the stage began, from the chart series.
  const i = series ? lastIndex(series) : -1;
  const levels = series && i >= 0 ? baseLevels(series, i, P.base_weeks) : { hi: null, lo: null };
  const start = series && i >= 0 ? stageStart(series, i) : -1;
  const startDate = series && start >= 0 ? series.w[start] : null;
  const startSig = series && start >= 0 ? series.sig[start] : null;
  const startVol = series && start > 0 ? volRatio(series, start, P.volume_avg_weeks) : null;
  // The series covers only the last few years, so a run that starts at its first week may be older.
  const startKnown = start > 0;

  // Why this stage: the decision table in scanner/stages.py.
  const why: { tone: Tone; text: string }[] = [];
  const priceTxt = `ราคาปิด ${fmtPrice(row.c)} ${above ? "อยู่เหนือ" : "อยู่ใต้"} MA${P.ma_weeks} (${fmtNum(row.d, 1, true)}%)`;
  const slopeTxt = `MA${P.ma_weeks} ${trendTh} (${fmtNum(slope, 2, true)}% ใน ${P.slope_weeks} สัปดาห์ เกณฑ์แบน ±${P.flat_slope_pct}%)`;
  if (startKnown && startSig === "breakout" && stage === 2) {
    why.push({
      tone: "good",
      text: `เข้า Stage 2 ด้วย breakout เมื่อ ${fmtDate(startDate as string)}: ปิดเหนือ high ${P.base_weeks} สัปดาห์และเหนือ MA วอลุ่ม ${fmtNum(startVol, 1)}× (เกณฑ์ ≥ ${P.breakout_volume_mult}×) และ RS ผ่านเกณฑ์`,
    });
  } else if (startKnown && startSig === "breakdown" && stage === 4) {
    why.push({
      tone: "bad",
      text: `เข้า Stage 4 ด้วย breakdown เมื่อ ${fmtDate(startDate as string)}: ปิดใต้ low ${P.base_weeks} สัปดาห์และใต้ MA`,
    });
  }
  if (stage === 2) {
    if (row.note === "below_ma")
      why.push({ tone: "warn", text: `${priceTxt} แต่ ${slopeTxt} จึงยังนับเป็นขาขึ้น ต้องเฝ้าระวัง` });
    else why.push({ tone: "good", text: `${priceTxt} และ ${slopeTxt} = ขาขึ้น` });
  } else if (stage === 4) {
    if (row.note === "above_ma")
      why.push({ tone: "info", text: `${priceTxt} แต่ ${slopeTxt} จึงยังนับเป็นขาลง อาจกำลังเปลี่ยนเป็น Stage 1` });
    else why.push({ tone: "bad", text: `${priceTxt} และ ${slopeTxt} = ขาลง` });
  } else if (stage === 3) {
    why.push({ tone: "warn", text: `${slopeTxt} หลังจากเป็นขาขึ้น = ช่วงทำยอด · ${priceTxt}` });
  } else {
    why.push({ tone: "info", text: `${slopeTxt} หลังจากเป็นขาลง = ช่วงสร้างฐาน · ${priceTxt}` });
  }
  if (row.note?.startsWith("pending_")) {
    const to = row.note.slice(-1);
    why.push({
      tone: "warn",
      text: `สัปดาห์นี้เข้าเงื่อนไข Stage ${to} แล้ว ต้องเป็นแบบนี้ติดกัน ${P.confirm_weeks} สัปดาห์จึงจะเปลี่ยน`,
    });
  }
  if (row.sig === "breakout") why.push({ tone: "good", text: "สัปดาห์นี้เกิด breakout จากฐาน" });
  if (row.sig === "breakdown") why.push({ tone: "bad", text: "สัปดาห์นี้เกิด breakdown หลุดฐาน" });

  // Weinstein's guidance for the stage, from fixed rules.
  if (stage === 2) {
    if (row.d !== null && row.d > 20)
      why.push({ tone: "warn", text: `ราคายืดห่าง MA ${fmtNum(row.d, 1, true)}% ไม่ควรไล่ราคา รอย่อใกล้ MA` });
    if (row.rs !== null && row.rs > 0) why.push({ tone: "good", text: `Mansfield RS เป็นบวก แข็งกว่า ${indexName}` });
    if (row.rs !== null && row.rs < 0) why.push({ tone: "warn", text: `Mansfield RS ติดลบ อ่อนกว่า ${indexName}` });
  } else if (stage === 1) {
    why.push({
      tone: "info",
      text: `สัญญาณเข้า Stage 2: ปิดเหนือแนวต้าน${levels.hi !== null ? ` ${fmtPrice(levels.hi)}` : ""} เหนือ MA ที่ไม่ชี้ลง วอลุ่ม ≥ ${P.breakout_volume_mult}× และ RS เป็นบวกหรือดีขึ้น`,
    });
  } else if (stage === 3) {
    if (levels.lo !== null)
      why.push({ tone: "info", text: `ถ้าปิดใต้แนวรับ ${fmtPrice(levels.lo)} และใต้ MA จะเข้า Stage 4 ทันที` });
  } else {
    why.push({ tone: "bad", text: "ตามหลัก Weinstein ไม่ควรซื้อหรือถือหุ้นใน Stage 4" });
  }

  const rules: Rule[] = [
    {
      id: "above",
      label: `ราคาปิดอยู่เหนือ MA ${P.ma_weeks} สัปดาห์`,
      detail: "ราคาปิดล่าสุดเทียบค่าเฉลี่ย",
      value: `${fmtNum(row.d, 1, true)}%`,
      pass: row.d === null ? null : above,
    },
    {
      id: "slope",
      label: `MA ${P.ma_weeks} สัปดาห์ชันขึ้น`,
      detail: `เปลี่ยนไป > +${P.flat_slope_pct}% ใน ${P.slope_weeks} สัปดาห์ (แบน = ±${P.flat_slope_pct}%)`,
      value: `${fmtNum(slope, 2, true)}% ${trendTh}`,
      pass: trend === null ? null : trend === "up" ? true : trend === "down" ? false : null,
      neutral: trend === "flat" ? "แบน" : undefined,
    },
    {
      id: "resist",
      label: "เหนือแนวต้าน",
      detail: `ราคาปิด > high ${P.base_weeks} สัปดาห์ก่อนหน้า`,
      value: levels.hi !== null ? `${fmtPrice(row.c)} vs ${fmtPrice(levels.hi)}` : "–",
      pass: levels.hi === null || row.c === null ? null : row.c > levels.hi,
    },
    {
      id: "support",
      label: "ยืนเหนือแนวรับ",
      detail: `ราคาปิด ≥ low ${P.base_weeks} สัปดาห์ก่อนหน้า`,
      value: levels.lo !== null ? `${fmtPrice(row.c)} vs ${fmtPrice(levels.lo)}` : "–",
      pass: levels.lo === null || row.c === null ? null : row.c >= levels.lo,
    },
    {
      id: "rs",
      label: "แข็งแกร่งกว่าตลาด",
      detail: `Mansfield RS เทียบ ${indexName} > 0`,
      value: fmtNum(row.rs, 1, true),
      pass: row.rs === null ? null : row.rs > 0,
    },
    {
      id: "volume",
      label: "วอลุ่มสูงกว่าเฉลี่ย",
      detail: `วอลุ่มสัปดาห์นี้ ≥ ค่าเฉลี่ย ${P.volume_avg_weeks} สัปดาห์ก่อน`,
      value: `${fmtNum(row.vr, 1)}×`,
      pass: row.vr === null ? null : row.vr >= 1,
    },
  ];

  return (
    <Panel title="สเตจตอนนี้" subtitle="ทุกข้อคำนวณจากราคาปิดรายสัปดาห์ด้วยกฎตายตัว">
      <div className="stagebox__head">
        <div className="stagebox__name" style={{ color: info.color }}>
          <span className="ss-stage__code">{info.code}</span>
          {info.th}
        </div>
        <CycleGlyph stage={stage} />
      </div>
      <p className="stagebox__meta">
        อยู่ในสเตจนี้ <b className="mono">{row.wk ?? "–"}</b> สัปดาห์
        {startKnown && startDate ? ` (ตั้งแต่ ${fmtDate(startDate)})` : ""} · แนวทางตาม Weinstein: <b>{ACTION[stage]}</b>
      </p>
      <ul className="whylist">
        {why.map((n) => (
          <li key={n.text}>
            <i className={`tone-${n.tone}`} aria-hidden />
            <span>{n.text}</span>
          </li>
        ))}
      </ul>
      <RuleChecklist rules={rules} caption="เงื่อนไขฝั่งขาขึ้นที่ผ่าน" />
    </Panel>
  );
}
