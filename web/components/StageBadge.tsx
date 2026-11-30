import { STAGE, type Stage } from "@/lib/data";

export default function StageBadge({ stage, strong }: { stage: Stage | null; strong?: boolean }) {
  if (!stage) return <span className="note">ข้อมูลไม่พอ</span>;
  const s = STAGE[stage];
  return (
    <span className="badge" style={{ background: s.tint, color: s.color }} title={s.en}>
      {stage} {s.th}
      {stage === 2 && strong === false ? " (RS อ่อน)" : ""}
    </span>
  );
}
