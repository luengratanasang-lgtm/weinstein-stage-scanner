"use client";

import type { Stage } from "@/lib/data";
import { useWatchlist } from "@/lib/watchlist";
import { Icon } from "./ui";

/** Star toggle in a table row; the caller owns the watchlist state (one hook for a whole table). */
export function StarButton({ t, on, onToggle }: { t: string; on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={`star ${on ? "on" : ""}`}
      aria-pressed={on}
      title={on ? "เอาออกจาก watchlist" : "เพิ่มเข้า watchlist"}
      aria-label={on ? `เอา ${t} ออกจาก watchlist` : `เพิ่ม ${t} เข้า watchlist`}
      onClick={(e) => {
        e.preventDefault();
        onToggle();
      }}
    >
      <Icon name="star" size={16} />
    </button>
  );
}

/** Button for one stock's page: "เพิ่มใน Watchlist" / "อยู่ใน Watchlist". */
export default function WatchStar({ t, m = "us", st = null }: { t: string; m?: string; st?: Stage | null }) {
  const { has, toggle } = useWatchlist();
  const on = has(t, m);
  return (
    <button
      type="button"
      className={`ss-btn ss-btn--secondary${on ? " is-on" : ""}`}
      aria-pressed={on}
      title={on ? `เอา ${t} ออกจาก watchlist` : `เพิ่ม ${t} เข้า watchlist`}
      onClick={() => toggle(t, m, st)}
    >
      <span className="star-ico" aria-hidden>
        <Icon name="star" size={16} />
      </span>
      {on ? "อยู่ใน Watchlist" : "เพิ่มใน Watchlist"}
    </button>
  );
}
