"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMarkets, useScan } from "@/components/useScan";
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

  return (
    <>
      <h1>
        คำนวณขนาดไม้{" "}
        {symbol ? (
          <Link href={`/stock/?t=${encodeURIComponent(symbol)}${market !== "us" ? `&m=${market}` : ""}`}>{symbol}</Link>
        ) : null}
      </h1>
      <p className="sub">
        บอกว่าควรซื้อกี่หุ้น ถ้าราคาลงไปถึงจุดตัดขาดทุนแล้วจะเสียเงินไม่เกินที่ตั้งไว้ สูตร: จำนวนหุ้น = เงินทุน × %
        ความเสี่ยง ÷ (ราคาซื้อ − จุดตัดขาดทุน)
      </p>

      <div className="calc">
        <form className="panel" onSubmit={(ev) => ev.preventDefault()}>
          <label>
            เงินทุนทั้งพอร์ต ({cur})
            <input
              inputMode="decimal"
              value={account}
              onChange={(ev) => setAccount(ev.target.value)}
              placeholder="เช่น 20000"
            />
          </label>
          <label>
            ยอมเสียต่อไม้ (% ของพอร์ต)
            <input inputMode="decimal" value={risk} onChange={(ev) => setRisk(ev.target.value)} />
          </label>
          <label>
            ราคาซื้อ ({cur})
            <input inputMode="decimal" value={entry} onChange={(ev) => setEntry(ev.target.value)} />
          </label>
          <label>
            จุดตัดขาดทุน ({cur})
            <input inputMode="decimal" value={stop} onChange={(ev) => setStop(ev.target.value)} />
          </label>
          {ma || baseLow ? (
            <div className="row">
              <span className="note">ใช้ค่าจากกราฟ:</span>
              {ma ? (
                <button type="button" onClick={() => setStop(String(ma))}>
                  เส้น MA30 {cur}
                  {fmtPrice(ma)}
                </button>
              ) : null}
              {baseLow ? (
                <button type="button" onClick={() => setStop(String(baseLow))}>
                  จุดต่ำสุด {baseWeeks} สัปดาห์ {cur}
                  {fmtPrice(baseLow)}
                </button>
              ) : null}
            </div>
          ) : null}
          <label>
            ไม้เดียวใช้เงินไม่เกิน (% ของพอร์ต, เว้นว่างได้)
            <input
              inputMode="decimal"
              value={cap}
              onChange={(ev) => setCap(ev.target.value)}
              placeholder="ไม่จำกัด"
            />
          </label>
          <p className="note">เงินทุน, % ความเสี่ยง และเพดานเงินต่อไม้ จะถูกจำไว้ในเบราว์เซอร์นี้เท่านั้น</p>
        </form>

        <div className="panel out">
          {problem ? (
            <p className="warn">{problem}</p>
          ) : result ? (
            <>
              <div className="note">ซื้อได้</div>
              <div className="big">{result.shares.toLocaleString()} หุ้น</div>
              <div className="facts">
                {[
                  ["ใช้เงิน", `${cur}${fmtNum(result.cost, 0)}`],
                  ["คิดเป็น", `${fmtNum(result.pctAccount, 1)}% ของพอร์ต`],
                  ["ถ้าโดนตัดขาดทุน เสีย", `${cur}${fmtNum(result.loss, 0)}`],
                  ["ระยะถึงจุดตัดขาดทุน", `${cur}${fmtPrice(result.perShare)} (${fmtNum(result.stopPct, 1)}%)`],
                ].map(([k, v]) => (
                  <div key={k} className="panel fact">
                    <div className="k">{k}</div>
                    <div className="v">{v}</div>
                  </div>
                ))}
              </div>
              {result.capped ? <p className="warn">จำนวนหุ้นถูกลดลงตามเพดานเงินต่อไม้</p> : null}
              {result.shares === 0 ? <p className="warn">เงินที่ยอมเสียได้ น้อยกว่าระยะตัดขาดทุนของ 1 หุ้น</p> : null}
            </>
          ) : (
            <p className="note">ใส่เงินทุน ราคาซื้อ และจุดตัดขาดทุน แล้วผลจะขึ้นตรงนี้</p>
          )}
          <p className="note">
            Weinstein แนะนำให้วางจุดตัดขาดทุนไว้ใต้จุดต่ำสุดของฐาน หรือใต้เส้น MA30 ปุ่มด้านซ้ายใส่ค่าเหล่านี้ให้
            แต่ควรเผื่อต่ำลงไปอีกเล็กน้อยเอง
          </p>
        </div>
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
