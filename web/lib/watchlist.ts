"use client";

// Watchlist kept in this browser only (localStorage). Each entry remembers the
// stage the stock was in when it was added, so the watchlist page can show
// what changed since then.

import { useCallback, useEffect, useState } from "react";
import type { Stage } from "./data";

export interface WatchItem {
  t: string; // ticker
  m: string; // market id
  st: Stage | null; // stage when added
  at: string; // date added, YYYY-MM-DD
}

const KEY = "watchlist-v1";
const EVENT = "watchlist-change";

export function watchKey(t: string, m = "us"): string {
  return `${m || "us"}:${t}`;
}

function read(): WatchItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as WatchItem[]) : [];
    return Array.isArray(list) ? list.filter((x) => x && typeof x.t === "string") : [];
  } catch {
    return [];
  }
}

function write(list: WatchItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // storage unavailable (private window); the change lasts until reload
  }
  window.dispatchEvent(new Event(EVENT));
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** "us:AAPL,th:PTT.BK" <-> watch items, for moving the list to another device. */
export function encodeList(items: WatchItem[]): string {
  return items.map((x) => watchKey(x.t, x.m)).join(",");
}

export function decodeList(text: string): { t: string; m: string }[] {
  const out: { t: string; m: string }[] = [];
  const seen = new Set<string>();
  for (const part of text.split(",")) {
    const s = part.trim();
    if (!s) continue;
    const i = s.indexOf(":");
    const m = i > 0 ? s.slice(0, i).toLowerCase() : "us";
    const t = (i > 0 ? s.slice(i + 1) : s).toUpperCase();
    if (!t || !/^[a-z0-9_-]+$/.test(m)) continue;
    const k = watchKey(t, m);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ t, m });
  }
  return out;
}

export function useWatchlist() {
  const [items, setItems] = useState<WatchItem[]>([]);
  useEffect(() => {
    const sync = () => setItems(read());
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync); // another tab changed it
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const has = useCallback(
    (t: string, m = "us") => items.some((x) => watchKey(x.t, x.m) === watchKey(t, m)),
    [items],
  );

  const toggle = useCallback((t: string, m = "us", st: Stage | null = null) => {
    const list = read();
    const k = watchKey(t, m);
    const next = list.some((x) => watchKey(x.t, x.m) === k)
      ? list.filter((x) => watchKey(x.t, x.m) !== k)
      : [...list, { t, m: m || "us", st, at: today() }];
    write(next);
  }, []);

  /** Add stocks that are not in the list yet; returns how many were added. */
  const addMany = useCallback((add: { t: string; m: string; st?: Stage | null }[]) => {
    const list = read();
    const have = new Set(list.map((x) => watchKey(x.t, x.m)));
    const fresh = add
      .filter((a) => !have.has(watchKey(a.t, a.m)))
      .map((a) => ({ t: a.t, m: a.m, st: a.st ?? null, at: today() }));
    if (fresh.length) write([...list, ...fresh]);
    return fresh.length;
  }, []);

  /** Fill in the stage of entries added without one (e.g. from a shared link). */
  const setStages = useCallback((stages: Record<string, Stage | null>) => {
    const list = read();
    let changed = false;
    const next = list.map((x) => {
      const k = watchKey(x.t, x.m);
      if (x.st === null && stages[k]) {
        changed = true;
        return { ...x, st: stages[k] };
      }
      return x;
    });
    if (changed) write(next);
  }, []);

  const clear = useCallback(() => write([]), []);

  return { items, has, toggle, addMany, setStages, clear };
}
