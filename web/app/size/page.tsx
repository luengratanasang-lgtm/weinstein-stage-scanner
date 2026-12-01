"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMarkets, useScan } from "@/components/useScan";
import { Icon, PageHead, Panel, StatTile } from "@/components/ui";
import { fmtNum, fmtPrice, loadSeries, type Series } from "@/lib/data";

// Fixed-fractional sizing, same formula as the position-sizer skill:
//   shares = floor(account x risk% / (entry - stop)), then capped by max position %.
const STORE = "size-calc";

function num(s: string): number | null {
  const x = parseFloat(s.replace(/,/g, ""));
  return Number.isFinite(x) ? x : null;
}

function loadSaved(): { account: string; risk: string; cap: string } {
  try {
    const raw = window.localStorage.getItem(STORE);
    if (raw) return JSON.parse(raw);
  } catch {
    // storage blocked: fall back to defaults
  }
  return { account: "", risk: "1", cap: "" };
}

interface Result {
  shares: number;
  cost: number;
  pctAccount: number;
  loss: number;
  perShare: number;
  stopPct: number;
  capped: boolean;
}

function Calculator() {
  const params = useSearchParams();
  const symbol = (params.get("t") ?? "").toUpperCase();
  const market = params.get("m") || "us";
  const { scan } = useScan(market);
  const cur = useMarkets(market).info?.cur ?? "$";
  const [series, setSeries] = useState<Series | null>(null);

  const [loaded, setLoaded] = useState(false);
  const [account, setAccount] = useState("");
  const [risk, setRisk] = useState("1");
  const [cap, setCap] = useState("");
  const [entry, setEntry] = useState("");
  const [stop, setStop] = useState("");

  useEffect(() => {
    const s = loadSaved();
    setAccount(s.account ?? "");
    setRisk(s.risk ?? "1");
    setCap(s.cap ?? "");
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORE, JSON.stringify({ account, risk, cap }));
    } catch {
      // ignore
    }
  }, [loaded, account, risk, cap]);

  const row = useMemo(() => scan?.rows.find((r) => r.t === symbol), [scan, symbol]);
  const baseWeeks = scan?.params.base_weeks ?? 26;

  useEffect(() => {
    if (!symbol) return;
    loadSeries(symbol, market)
      .then(setSeries)
      .catch(() => setSeries(null));
  }, [symbol, market]);

  useEffect(() => {
    if (row?.c) setEntry(String(row.c));
  }, [row]);

  const ma = series ? series.ma[series.ma.length - 1] : null;
  const baseLow = useMemo(() => {
    if (!series) return null;
    const lows = series.l.slice(-baseWeeks).filter((x): x is number => x !== null);
    return lows.length ? Math.min(...lows) : null;
  }, [series, baseWeeks]);

  const a = num(account);
  const r = num(risk);
  const e = num(entry);
  const s = num(stop);
  const c = num(cap);

  let result: Result | null = null;
  let problem = "";
  if (a !== null && r !== null && e !== null && s !== null) {
    if (a <= 0 || r <= 0 || e <= 0) problem = "เงินทุน, % ความเสี่ยง และราคาซื้อต้องมากกว่า 0";
    else if (s >= e) problem = "จุดตัดขาดทุนต้องต่ำกว่าราคาซื้อ";
    else {
      const perShare = e - s;
      let shares = Math.floor((a * (r / 100)) / perShare);
      let capped = false;
      if (c !== null && c > 0) {
        const maxShares = Math.floor((a * (c / 100)) / e);
        if (maxShares < shares) {
          shares = maxShares;
          capped = true;
        }
      }
      result = {
        shares,
        cost: shares * e,
        pctAccount: ((shares * e) / a) * 100,
        loss: shares * perShare,
        perShare,
        stopPct: (perShare / e) * 100,
        capped,
      };
    }
  }

  const field = (label: string, value: string, set: (v: string) => void, suffix?: string, placeholder?: string) => (
    <label className="ss-field">
      <span className="ss-field__label">{label}</span>
      <span className="ss-field__control">
        <input
          className="ss-field__input"
          inputMode="decimal"
          value={value}
          onChange={(ev) => set(ev.target.value)}
          placeholder={placeholder}
        />
        {suffix ? <span className="ss-field__suffix">{suffix}</span> : null}
      </span>
    </label>
  );

  return (
    <>
      <PageHead
        eyebrow="Fixed-fractional position sizing"
        title="คำนวณขนาดไม้"
        meta={
          symbol ? (
            <Link
              href={`/stock/?t=${encodeURIComponent(symbol)}${market !== "us" ? `&m=${market}` : ""}`}
              className="ss-btn ss-btn--secondary ss-btn--sm"
            >
              {symbol}
              <Icon name="chevron-right" size={14} />
            </Link>
          ) : null
        }
        subtitle="บอกว่าควรซื้อกี่หุ้น ถ้าราคาลงไปถึงจุดตัดขาดทุนแล้วจะเสียเงินไม่เกินที่ตั้งไว้ · สูตร: จำนวนหุ้น = เงินทุน × % ความเสี่ยง ÷ (ราคาซื้อ − จุดตัดขาดทุน)"
      />

      <div className="ss-grid ss-grid--2 calc">
        <Panel title="ข้อมูลไม้นี้" subtitle="เงินทุน, % ความเสี่ยง และเพดานเงินต่อไม้ ถูกจำไว้ในเบราว์เซอร์นี้เท่านั้น">
          <form onSubmit={(ev) => ev.preventDefault()}>
            {field("เงินทุนทั้งพอร์ต", account, setAccount, cur, "เช่น 20000")}
            {field("ยอมเสียต่อไม้", risk, setRisk, "% ของพอร์ต")}
            {field("ราคาซื้อ", entry, setEntry, cur)}
            {field("จุดตัดขาดทุน", stop, setStop, cur)}
            {ma || baseLow ? (
              <div className="quick">
                <span className="note">ใช้ค่าจากกราฟ:</span>
                {ma ? (
                  <button type="button" className="ss-btn ss-btn--secondary ss-btn--sm" onClick={() => setStop(String(ma))}>
                    เส้น MA30 <span className="mono">{cur}{fmtPrice(ma)}</span>
                  </button>
                ) : null}
                {baseLow ? (
                  <button
                    type="button"
                    className="ss-btn ss-btn--secondary ss-btn--sm"
                    onClick={() => setStop(String(baseLow))}
                  >
                    จุดต่ำสุด {baseWeeks} สัปดาห์ <span className="mono">{cur}{fmtPrice(baseLow)}</span>
                  </button>
                ) : null}
              </div>
            ) : null}
            {field("ไม้เดียวใช้เงินไม่เกิน (เว้นว่างได้)", cap, setCap, "% ของพอร์ต", "ไม่จำกัด")}
          </form>
        </Panel>

        <Panel
          title="ผลลัพธ์"
          footer="Weinstein แนะนำให้วางจุดตัดขาดทุนไว้ใต้จุดต่ำสุดของฐาน หรือใต้เส้น MA30 ปุ่มด้านซ้ายใส่ค่าเหล่านี้ให้ แต่ควรเผื่อต่ำลงไปอีกเล็กน้อยเอง"
        >
          {problem ? (
            <p className="warn">{problem}</p>
          ) : result ? (
            <>
              <div className="note">ซื้อได้</div>
              <div className="big">
                {result.shares.toLocaleString()}
                <small>หุ้น</small>
              </div>
              <div className="facts">
                <StatTile label="ใช้เงิน" value={`${cur}${fmtNum(result.cost, 0)}`} />
                <StatTile label="คิดเป็น" value={`${fmtNum(result.pctAccount, 1)}%`} sub="ของพอร์ต" />
                <StatTile label="ถ้าโดนตัดขาดทุน เสีย" value={`${cur}${fmtNum(result.loss, 0)}`} />
                <StatTile
                  label="ระยะถึงจุดตัดขาดทุน"
                  value={`${cur}${fmtPrice(result.perShare)}`}
                  sub={`${fmtNum(result.stopPct, 1)}% ต่อหุ้น`}
                />
              </div>
              <div className="ss-stack">
                {result.capped ? <p className="warn">จำนวนหุ้นถูกลดลงตามเพดานเงินต่อไม้</p> : null}
                {result.shares === 0 ? <p className="warn">เงินที่ยอมเสียได้ น้อยกว่าระยะตัดขาดทุนของ 1 หุ้น</p> : null}
              </div>
            </>
          ) : (
            <p className="note">ใส่เงินทุน ราคาซื้อ และจุดตัดขาดทุน แล้วผลจะขึ้นตรงนี้</p>
          )}
        </Panel>
      </div>
    </>
  );
}

export default function SizePage() {
  return (
    <Suspense fallback={<div className="empty">กำลังโหลด…</div>}>
      <Calculator />
    </Suspense>
  );
}
