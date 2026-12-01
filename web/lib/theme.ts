"use client";

import { useSyncExternalStore } from "react";

// Dark is the design system's main theme; light is the other. The choice is
// kept in this browser only. layout.tsx sets <html data-theme> before paint.
export type Theme = "dark" | "light";
export const THEME_KEY = "theme-v1";

/** Runs in <head> before the page paints, so there is no flash of the wrong theme. */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");document.documentElement.dataset.theme=t==="light"?"light":"dark"}catch(e){document.documentElement.dataset.theme="dark"}})()`;

function read(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function subscribe(cb: () => void): () => void {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => obs.disconnect();
}

/** Current theme; charts list it as an effect dependency to redraw in the new colours. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, read, () => "dark");
}

export function setTheme(t: Theme) {
  document.documentElement.dataset.theme = t;
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch {
    // storage unavailable: the choice lasts until the page reloads
  }
}

/** A token's current value, for canvas charts that cannot read var(). */
export function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
