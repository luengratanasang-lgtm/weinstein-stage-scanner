"use client";

import type { Stage } from "@/lib/data";
import { useWatchlist } from "@/lib/watchlist";

/** ☆ / ★ button; the caller owns the watchlist state (one hook for a whole table). */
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
      {on ? "★" : "☆"}
    </button>
  );
}

/** Stand-alone star for one stock. */
export default function WatchStar({ t, m = "us", st = null }: { t: string; m?: string; st?: Stage | null }) {
  const { has, toggle } = useWatchlist();
  return <StarButton t={t} on={has(t, m)} onToggle={() => toggle(t, m, st)} />;
}
