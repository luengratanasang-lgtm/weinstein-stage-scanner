"use client";

import { useEffect, useState } from "react";
import { DEFAULT_INDICATORS, type IndicatorSettings } from "@/lib/indicators";

const KEY = "stage-indicators-v1";

/** Indicator choices, remembered in this browser only. */
export function useIndicators(): [IndicatorSettings, (s: IndicatorSettings) => void] {
  const [ind, setInd] = useState<IndicatorSettings>(DEFAULT_INDICATORS);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) setInd({ ...DEFAULT_INDICATORS, ...JSON.parse(saved) });
    } catch {
      // storage unavailable: keep defaults
    }
  }, []);
  const save = (s: IndicatorSettings) => {
    setInd(s);
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      // ignore
    }
  };
  return [ind, save];
}

function Period({
  value,
  onChange,
  label,
  min = 2,
  max = 200,
  step = 1,
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
  min?: number;
  max?: number;
  step?: number;
}) {
  // Keep the typed text separately so the box can be cleared while typing.
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <input
      type="number"
      aria-label={label}
      title={label}
      value={text}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value !== "" && Number.isFinite(n) && n >= min && n <= max && n !== value) onChange(n);
      }}
      onBlur={() => setText(String(value))}
    />
  );
}

export default function IndicatorPicker({
  ind,
  onChange,
}: {
  ind: IndicatorSettings;
  onChange: (s: IndicatorSettings) => void;
}) {
  const set = <K extends keyof IndicatorSettings>(k: K, patch: Partial<IndicatorSettings[K]>) =>
    onChange({ ...ind, [k]: { ...ind[k], ...patch } });

  return (
    <div className="indpick">
      <span className="lbl">Indicator (แท่งรายสัปดาห์):</span>
      <label>
        <input type="checkbox" checked={ind.sma.on} onChange={(e) => set("sma", { on: e.target.checked })} />
        <i style={{ background: "var(--ind-sma)" }} />
        SMA
        <Period label="จำนวนสัปดาห์" value={ind.sma.n} onChange={(n) => set("sma", { n, on: true })} />
      </label>
      <label>
        <input type="checkbox" checked={ind.ema.on} onChange={(e) => set("ema", { on: e.target.checked })} />
        <i style={{ background: "var(--ind-ema)" }} />
        EMA
        <Period label="จำนวนสัปดาห์" value={ind.ema.n} onChange={(n) => set("ema", { n, on: true })} />
      </label>
      <label>
        <input type="checkbox" checked={ind.bb.on} onChange={(e) => set("bb", { on: e.target.checked })} />
        <i style={{ background: "var(--ind-bb)" }} />
        Bollinger
        <Period label="จำนวนสัปดาห์" value={ind.bb.n} onChange={(n) => set("bb", { n, on: true })} />
        <Period label="จำนวน SD" value={ind.bb.k} min={0.5} max={5} step={0.5} onChange={(k) => set("bb", { k, on: true })} />
      </label>
      <label>
        <input type="checkbox" checked={ind.rsi.on} onChange={(e) => set("rsi", { on: e.target.checked })} />
        RSI
        <Period label="จำนวนสัปดาห์" value={ind.rsi.n} onChange={(n) => set("rsi", { n, on: true })} />
      </label>
      <label>
        <input type="checkbox" checked={ind.macd.on} onChange={(e) => set("macd", { on: e.target.checked })} />
        MACD
        <Period label="EMA เร็ว" value={ind.macd.fast} onChange={(fast) => set("macd", { fast, on: true })} />
        <Period label="EMA ช้า" value={ind.macd.slow} onChange={(slow) => set("macd", { slow, on: true })} />
        <Period label="Signal" value={ind.macd.signal} onChange={(signal) => set("macd", { signal, on: true })} />
      </label>
    </div>
  );
}
