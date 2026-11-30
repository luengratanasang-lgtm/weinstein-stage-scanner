"use client";

import { useEffect, useRef } from "react";
import { ColorType, createChart, LineSeries, LineStyle, type Time } from "lightweight-charts";
import type { Health, HistoryWeek } from "@/lib/data";

/** Weekly market health score and % of stocks above MA30. */
export default function ScoreChart({ history, health }: { history: HistoryWeek[]; health: Health }) {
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
    const fmt = { type: "custom" as const, formatter: (v: number) => v.toFixed(0) };

    const above = chart.addSeries(LineSeries, {
      color: css("--muted"),
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      title: "% เหนือ MA30",
      priceFormat: fmt,
    });
    above.setData(
      history
        .filter((h) => h.n)
        .map((h) => ({ time: h.w as Time, value: ((h.a ?? 0) / (h.n ?? 1)) * 100 })),
    );

    const score = chart.addSeries(LineSeries, { color: css("--accent"), lineWidth: 2, title: "คะแนน", priceFormat: fmt });
    score.setData(
      history.filter((h) => h.sc !== null && h.sc !== undefined).map((h) => ({ time: h.w as Time, value: h.sc as number })),
    );
    score.createPriceLine({ price: health.healthy, color: css("--s2"), lineStyle: LineStyle.Dotted, lineWidth: 1, axisLabelVisible: false, title: "" });
    score.createPriceLine({ price: health.weak, color: css("--s4"), lineStyle: LineStyle.Dotted, lineWidth: 1, axisLabelVisible: false, title: "" });

    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [history, health]);

  return <div ref={ref} style={{ width: "100%", height: 260 }} />;
}
