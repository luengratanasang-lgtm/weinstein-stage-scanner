import { STAGE, type Stage } from "@/lib/data";

/** Stage code and Thai name (never colour alone), e.g. "S2 ขาขึ้น". */
export default function StageBadge({
  stage,
  strong,
  from,
  size = "md",
}: {
  stage: Stage | null;
  /** false marks a Stage 2 stock whose RS is below 0. */
  strong?: boolean;
  /** The stage it just came from, shown as S1→S2. */
  from?: Stage | null;
  size?: "sm" | "md" | "lg";
}) {
  if (!stage) return <span className="note">ข้อมูลไม่พอ</span>;
  const s = STAGE[stage];
  const prev = from && from !== stage ? STAGE[from] : null;
  const weak = stage === 2 && strong === false;
  return (
    <span
      className={`ss-stage ss-stage--${stage}${size !== "md" ? ` ss-stage--${size}` : ""}`}
      title={`${prev ? `เปลี่ยนจาก ${prev.code} เป็น ` : ""}Stage ${stage} · ${s.th} (${s.en})${weak ? " · RS ต่ำกว่า 0" : ""}`}
    >
      <span className="ss-stage__code">{prev ? `${prev.code}→${s.code}` : s.code}</span>
      <span>{s.th}</span>
      {weak ? <span className="ss-stage__weak">· RS อ่อน</span> : null}
    </span>
  );
}
