"use client";

import { useEffect, useRef } from "react";
import { ColorType, createChart, LineSeries, type Time } from "lightweight-charts";
import type { Scan } from "@/lib/data";

/** Share of stocks in each stage, week by week (percent of stocks with a stage). */
export default function BreadthChart({ history }: { history: Scan["market"]["history"] }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    const chart = createChart(el, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: css("--muted") },
      grid: { vertLines: { visible: false }, horzLines: { color: css("--border") } },
      rightPriceScale: { borderColor: css("--border") },
      timeScale: { borderColor: css("--border") },
    });
    [1, 2, 3, 4].forEach((s) => {
      const line = chart.addSeries(LineSeries, {
        color: css(`--s${s}`),
        lineWidth: 2,
        title: `Stage ${s}`,
        priceFormat: { type: "custom", formatter: (v: number) => `${v.toFixed(0)}%` },
      });
      line.setData(
        history.map((h) => {
          const total = h.s.reduce((a, b) => a + b, 0) || 1;
          return { time: h.w as Time, value: (h.s[s - 1] / total) * 100 };
        }),
      );
    });
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [history]);

  return <div ref={ref} style={{ width: "100%", height: 300 }} />;
}
