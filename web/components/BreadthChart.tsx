"use client";

import { useEffect, useRef } from "react";
import { ColorType, createChart, LineSeries, type Time } from "lightweight-charts";
import { cssVar, useTheme } from "@/lib/theme";
import type { Scan } from "@/lib/data";

/** Share of stocks in each stage, week by week (percent of stocks with a stage). */
export default function BreadthChart({ history }: { history: Scan["market"]["history"] }) {
  const ref = useRef<HTMLDivElement>(null);
  const theme = useTheme();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const css = cssVar;
    const chart = createChart(el, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: css("--ink-muted"), fontFamily: css("--font-mono") || "monospace" },
      grid: { vertLines: { visible: false }, horzLines: { color: css("--line") } },
      rightPriceScale: { borderColor: css("--line") },
      timeScale: { borderColor: css("--line") },
    });
    [1, 2, 3, 4].forEach((s) => {
      const line = chart.addSeries(LineSeries, {
        color: css(`--stage-${s}`),
        lineWidth: 2,
        title: `S${s}`,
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
  }, [history, theme]);

  return <div ref={ref} style={{ width: "100%", height: 300 }} />;
}
