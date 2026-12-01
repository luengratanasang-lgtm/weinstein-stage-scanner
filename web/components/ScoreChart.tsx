"use client";

import { useEffect, useRef } from "react";
import { ColorType, createChart, LineSeries, LineStyle, type Time } from "lightweight-charts";
import { cssVar, useTheme } from "@/lib/theme";
import type { Health, HistoryWeek } from "@/lib/data";

/** Weekly market health score and % of stocks above MA30. */
export default function ScoreChart({ history, health }: { history: HistoryWeek[]; health: Health }) {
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
    const fmt = { type: "custom" as const, formatter: (v: number) => v.toFixed(0) };

    const above = chart.addSeries(LineSeries, {
      color: css("--ink-muted"),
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

    const score = chart.addSeries(LineSeries, { color: css("--brand"), lineWidth: 2, title: "คะแนน", priceFormat: fmt });
    score.setData(
      history.filter((h) => h.sc !== null && h.sc !== undefined).map((h) => ({ time: h.w as Time, value: h.sc as number })),
    );
    score.createPriceLine({ price: health.healthy, color: css("--stage-2"), lineStyle: LineStyle.Dotted, lineWidth: 1, axisLabelVisible: false, title: "" });
    score.createPriceLine({ price: health.weak, color: css("--stage-4"), lineStyle: LineStyle.Dotted, lineWidth: 1, axisLabelVisible: false, title: "" });

    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [history, health, theme]);

  return <div ref={ref} style={{ width: "100%", height: 260 }} />;
}
