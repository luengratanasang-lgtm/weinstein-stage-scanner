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
import { bollinger, ema, macd, rsi, sma, type IndicatorSettings, type Num } from "@/lib/indicators";
import { cssVar, useTheme } from "@/lib/theme";

/** Extra chart height for each oscillator pane (RSI, MACD). */
export const OSC_PANE_PX = 130;

export function oscillatorCount(ind?: IndicatorSettings): number {
  return ind ? Number(ind.rsi.on) + Number(ind.macd.on) : 0;
}

/** "#rrggbb" (or "#rgb") as rgba() with the given opacity. */
export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n) || full.length !== 6) return hex;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export default function StageChart({ data, ind }: { data: Series; ind?: IndicatorSettings }) {
  const ref = useRef<HTMLDivElement>(null);
  const theme = useTheme();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const text = cssVar("--ink-muted");
    const border = cssVar("--line");
    const up = cssVar("--up");
    const down = cssVar("--down");
    // See-through stage colours for the background bands: the chart can draw
    // the band series above the candles after a drag, and an opaque band would
    // then hide them.
    const tints: Record<number, string> = {
      1: withAlpha(cssVar("--stage-1"), 0.14),
      2: withAlpha(cssVar("--stage-2"), 0.14),
      3: withAlpha(cssVar("--stage-3"), 0.16),
      4: withAlpha(cssVar("--stage-4"), 0.14),
    };

    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: text,
        fontFamily: cssVar("--font-mono") || "monospace",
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
      color: cssVar("--chart-ma30"),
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

    // RS line takes the colour of the week's stage.
    const stageColors: Record<number, string> = {
      1: cssVar("--stage-1"),
      2: cssVar("--stage-2"),
      3: cssVar("--stage-3"),
      4: cssVar("--stage-4"),
    };
    const rs = chart.addSeries(
      LineSeries,
      { color: cssVar("--ink"), lineWidth: 2, priceLineVisible: false, title: "RS" },
      2,
    );
    rs.setData(
      times.flatMap((time, i) => {
        const v = data.rs[i];
        if (v === null) return [];
        const st = data.st[i];
        return [st ? { time, value: v, color: stageColors[st] } : { time, value: v }];
      }),
    );
    rs.createPriceLine({ price: 0, color: text, lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: "" });

    // Optional indicators chosen by the viewer.
    const line = (values: Num[], color: string, title: string, pane = 0, width: 1 | 2 = 1, style = LineStyle.Solid) => {
      const s = chart.addSeries(
        LineSeries,
        { color, lineWidth: width, lineStyle: style, priceLineVisible: false, lastValueVisible: false, title },
        pane,
      );
      s.setData(times.flatMap((time, i) => (values[i] === null ? [] : [{ time, value: values[i] as number }])));
      return s;
    };
    if (ind?.sma.on) line(sma(data.c, ind.sma.n), cssVar("--ind-sma"), `SMA${ind.sma.n}`, 0, 2);
    if (ind?.ema.on) line(ema(data.c, ind.ema.n), cssVar("--ind-ema"), `EMA${ind.ema.n}`, 0, 2);
    if (ind?.bb.on) {
      const bb = bollinger(data.c, ind.bb.n, ind.bb.k);
      const c = cssVar("--ind-bb");
      line(bb.up, c, `BB${ind.bb.n}`);
      line(bb.mid, c, "", 0, 1, LineStyle.Dotted);
      line(bb.lo, c, "");
    }
    let nextPane = 3;
    if (ind?.rsi.on) {
      const s = line(rsi(data.c, ind.rsi.n), cssVar("--ind-sma"), `RSI${ind.rsi.n}`, nextPane);
      for (const price of [70, 30])
        s.createPriceLine({ price, color: text, lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: "" });
      nextPane += 1;
    }
    if (ind?.macd.on) {
      const m = macd(data.c, ind.macd.fast, ind.macd.slow, ind.macd.signal);
      const hist = chart.addSeries(
        HistogramSeries,
        { priceLineVisible: false, lastValueVisible: false, title: "" },
        nextPane,
      );
      hist.setData(
        times.flatMap((time, i) => {
          const v = m.hist[i];
          return v === null ? [] : [{ time, value: v, color: v >= 0 ? tints[2] : tints[4] }];
        }),
      );
      line(m.line, cssVar("--brand"), `MACD ${ind.macd.fast},${ind.macd.slow},${ind.macd.signal}`, nextPane);
      line(m.signal, cssVar("--ind-ema"), "Signal", nextPane);
      nextPane += 1;
    }

    // Stretch factors (not pixel heights) so the split survives the auto-resize
    // that follows when oscillator panes make the chart taller.
    const panes = chart.panes();
    const extra = (nextPane - 3) * OSC_PANE_PX;
    const base = Math.max((el.clientHeight || 560 + extra) - extra, 300);
    panes[0]?.setStretchFactor(base * 0.6);
    panes[1]?.setStretchFactor(base * 0.18);
    panes[2]?.setStretchFactor(base * 0.22);
    for (let p = 3; p < nextPane; p++) panes[p]?.setStretchFactor(OSC_PANE_PX);
    chart.timeScale().fitContent();
    // Keep the bands at the back once every other series has been added.
    band.setSeriesOrder(0);

    return () => chart.remove();
  }, [data, ind, theme]);

  const extra = oscillatorCount(ind) * OSC_PANE_PX;
  return (
    <div
      ref={ref}
      className="chart"
      style={extra ? { height: `calc(var(--chart-base) + ${extra}px)` } : undefined}
    />
  );
}
