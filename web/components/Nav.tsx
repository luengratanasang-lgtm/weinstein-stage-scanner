"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { fmtDate, loadScan } from "@/lib/data";
import { setTheme, useTheme } from "@/lib/theme";
import { useWatchlist } from "@/lib/watchlist";
import { Icon } from "./ui";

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

function ThemeToggle() {
  const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className="ss-btn ss-btn--ghost ss-btn--sm ss-btn--icon"
      onClick={() => setTheme(next)}
      title={next === "light" ? "เปลี่ยนเป็นธีมสว่าง" : "เปลี่ยนเป็นธีมมืด"}
      aria-label={next === "light" ? "เปลี่ยนเป็นธีมสว่าง" : "เปลี่ยนเป็นธีมมืด"}
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} size={16} />
    </button>
  );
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
      <header className="ss-header">
        <Link href="/" className="ss-header__brand">
          Stage Scanner
        </Link>
        <nav className="ss-header__nav" aria-label="เมนูหลัก">
          {LINKS.map((l) => {
            const active = l.href === "/" ? path === "/" : path.startsWith(l.href.replace(/\/$/, ""));
            return (
              <Link
                key={l.href}
                href={l.href}
                className="ss-header__link"
                aria-current={active ? "page" : undefined}
              >
                {l.label}
                {l.href === "/watch/" && watch.items.length ? (
                  <span className="ss-header__count">{watch.items.length}</span>
                ) : null}
              </Link>
            );
          })}
        </nav>
        <div className="ss-header__right">
          {asOf ? <span className="ss-header__asof">ปิดตลาด {fmtDate(asOf)}</span> : null}
          <ThemeToggle />
        </div>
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
