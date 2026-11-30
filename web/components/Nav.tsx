"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { fmtDate, loadScan } from "@/lib/data";
import { useWatchlist } from "@/lib/watchlist";

const LINKS = [
  { href: "/", label: "สแกนหุ้น" },
  { href: "/signals/", label: "สัญญาณสัปดาห์นี้" },
  { href: "/watch/", label: "Watchlist" },
  { href: "/market/", label: "ภาพรวมตลาด" },
  { href: "/size/", label: "คำนวณขนาดไม้" },
];

/** The weekly scan runs every Saturday; older than this means it stopped. */
const STALE_DAYS = 8;
const REPO = process.env.NEXT_PUBLIC_REPO ?? "";

/** Whole days since the scan ran, from its "YYYY-MM-DDTHH:MMZ" time. */
export function daysSince(generated: string, now = Date.now()): number | null {
  const t = Date.parse(generated);
  if (Number.isNaN(t)) return null;
  return Math.floor((now - t) / 86_400_000);
}

export default function Nav() {
  const path = usePathname();
  const [asOf, setAsOf] = useState<string | null>(null);
  const [age, setAge] = useState<number | null>(null);
  const watch = useWatchlist();
  useEffect(() => {
    loadScan()
      .then((s) => {
        setAsOf(s.as_of);
        setAge(daysSince(s.generated));
      })
      .catch(() => setAsOf(null));
  }, []);
  return (
    <>
      <header className="top">
        <Link href="/" className="brand">
          Stage Scanner
        </Link>
        <nav className="nav">
          {LINKS.map((l) => {
            const active = l.href === "/" ? path === "/" : path.startsWith(l.href.replace(/\/$/, ""));
            return (
              <Link key={l.href} href={l.href} className={active ? "active" : ""}>
                {l.label}
                {l.href === "/watch/" && watch.items.length ? ` (${watch.items.length})` : ""}
              </Link>
            );
          })}
        </nav>
        <span className="asof">{asOf ? `ข้อมูลสัปดาห์ที่ปิด ${fmtDate(asOf)}` : ""}</span>
      </header>
      {age !== null && age > STALE_DAYS ? (
        <div className="stale" role="alert">
          ข้อมูลไม่ได้อัปเดตมา {age} วันแล้ว (ปกติอัปเดตทุกเช้าวันเสาร์) การสแกนรายสัปดาห์อาจหยุดทำงาน
          {REPO ? (
            <>
              {" "}
              · <a href={`https://github.com/${REPO}/actions/workflows/weekly.yml`}>ตรวจที่ GitHub Actions</a>
            </>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
