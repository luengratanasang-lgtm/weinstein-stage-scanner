"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { fmtDate, loadScan } from "@/lib/data";

const LINKS = [
  { href: "/", label: "สแกนหุ้น" },
  { href: "/signals/", label: "สัญญาณสัปดาห์นี้" },
  { href: "/market/", label: "ภาพรวมตลาด" },
  { href: "/size/", label: "คำนวณขนาดไม้" },
];

export default function Nav() {
  const path = usePathname();
  const [asOf, setAsOf] = useState<string | null>(null);
  useEffect(() => {
    loadScan()
      .then((s) => setAsOf(s.as_of))
      .catch(() => setAsOf(null));
  }, []);
  return (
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
            </Link>
          );
        })}
      </nav>
      <span className="asof">{asOf ? `ข้อมูลสัปดาห์ที่ปิด ${fmtDate(asOf)}` : ""}</span>
    </header>
  );
}
