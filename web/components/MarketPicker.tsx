"use client";

import { usePathname, useRouter } from "next/navigation";
import { fmtDate, type MarketInfo } from "@/lib/data";

/** Market dropdown; the choice goes in the URL as ?m=<id> (left out for US stocks). */
export default function MarketPicker({ markets, value }: { markets: MarketInfo[]; value: string }) {
  const router = useRouter();
  const path = usePathname();
  const groups: [string, MarketInfo[]][] = [];
  for (const m of markets) {
    const g = groups.find(([name]) => name === m.group);
    if (g) g[1].push(m);
    else groups.push([m.group, [m]]);
  }
  const current = markets.find((m) => m.id === value);

  return (
    <div className="market-bar">
      <label>
        <span className="sr-only">ตลาด</span>
        <select
          className="ss-select"
          aria-label="ตลาด"
          value={value}
          onChange={(e) => router.push(e.target.value === "us" ? path : `${path}?m=${e.target.value}`)}
        >
          {groups.map(([name, list]) => (
            <optgroup key={name} label={name}>
              {list.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                  {m.count ? ` · ${m.count.toLocaleString()} ตัว` : ""}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      {current ? (
        <span className="note">
          RS เทียบ {current.benchmark_name}
          {current.as_of ? ` · ปิดตลาด ${fmtDate(current.as_of)}` : ""}
        </span>
      ) : null}
    </div>
  );
}
