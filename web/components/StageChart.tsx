"use client";

import { useEffect, useRef } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type SeriesMarker,
  type Time,
} from "lightweight-charts";
import type { Series } from "@/lib/data";

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export default function StageChart({ data }: { data: Series }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const text = cssVar("--muted");
    const border = cssVar("--border");
    const up = cssVar("--s2");
    const down = cssVar("--s4");
    const tints: Record<number, string> = {
      1: cssVar("--s1-tint"),
      2: cssVar("--s2-tint"),
      3: cssVar("--s3-tint"),
      4: cssVar("--s4-tint"),
    };

    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: text,
        fontFamily: "system-ui, sans-serif",
        panes: { separatorColor: border },
      },
      grid: { vertLines: { visible: false }, horzLines: { color: border } },
      rightPriceScale: { borderColor: border },
      timeScale: { borderColor: border },
    });

    const times = data.w as Time[];

    // Stage background: one full-height bar per week, tinted by stage.
    const band = chart.addSeries(HistogramSeries, {
      priceScaleId: "stage",
      priceLineVisible: false,
      lastValueVisible: false,
    });
    band.priceScale().applyOptions({ scaleMargins: { top: 0, bottom: 0 }, visible: false });
    band.setData(
      times.map((time, i) => {
        const st = data.st[i];
        return st ? { time, value: 1, color: tints[st] } : { time };
      }),
    );

    const candles = chart.addSeries(CandlestickSeries, {
      upColor: up,
      downColor: down,
      borderUpColor: up,
      borderDownColor: down,
      wickUpColor: up,
      wickDownColor: down,
    });
    candles.setData(
      times.flatMap((time, i) => {
        const [o, h, l, c] = [data.o[i], data.h[i], data.l[i], data.c[i]];
        return o === null || h === null || l === null || c === null ? [] : [{ time, open: o, high: h, low: l, close: c }];
      }),
    );

    const ma = chart.addSeries(LineSeries, {
      color: cssVar("--accent"),
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      title: "MA30",
    });
    ma.setData(times.flatMap((time, i) => (data.ma[i] === null ? [] : [{ time, value: data.ma[i] as number }])));

    const markers: SeriesMarker<Time>[] = [];
    times.forEach((time, i) => {
      if (data.sig[i] === "breakout")
        markers.push({ time, position: "belowBar", color: up, shape: "arrowUp", text: "BO" });
      if (data.sig[i] === "breakdown")
        markers.push({ time, position: "aboveBar", color: down, shape: "arrowDown", text: "BD" });
    });
    createSeriesMarkers(candles, markers);

    const vol = chart.addSeries(
      HistogramSeries,
      { priceFormat: { type: "volume" }, priceLineVisible: false, lastValueVisible: false, title: "Volume" },
      1,
    );
    vol.setData(
      times.flatMap((time, i) => {
        const v = data.v[i];
        if (v === null) return [];
        const rising = (data.c[i] ?? 0) >= (data.o[i] ?? 0);
        return [{ time, value: v, color: rising ? up : down }];
      }),
    );

    const rs = chart.addSeries(
      LineSeries,
      { color: cssVar("--text"), lineWidth: 1, priceLineVisible: false, title: "RS" },
      2,
    );
    rs.setData(times.flatMap((time, i) => (data.rs[i] === null ? [] : [{ time, value: data.rs[i] as number }])));
    rs.createPriceLine({ price: 0, color: text, lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: "" });

    const panes = chart.panes();
    const h = el.clientHeight || 560;
    panes[0]?.setHeight(Math.round(h * 0.6));
    panes[1]?.setHeight(Math.round(h * 0.18));
    panes[2]?.setHeight(Math.round(h * 0.22));
    chart.timeScale().fitContent();

    return () => chart.remove();
  }, [data]);

  return <div ref={ref} className="chart" />;
}
