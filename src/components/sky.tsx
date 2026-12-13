"use client";
import { useEffect, useState, type ReactNode } from "react";
import { skyTheme, skyThemeStyle, type SkyTheme } from "@/lib/world/sky-theme";

const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * Colours its children from the sky over the lake, and keeps them in step as
 * the day turns. `initial` comes from the server, so the first paint is right.
 * Without a garden time zone it uses the browser's, and remembers it in a
 * cookie so the server can paint the next visit right too.
 */
export function Sky({ initial, timeZone, className, children }: { initial: SkyTheme; timeZone?: string; className: string; children: ReactNode }) {
  const [theme, setTheme] = useState(initial);
  useEffect(() => {
    const zone = timeZone ?? browserZone();
    if (!timeZone) document.cookie = `tz=${encodeURIComponent(zone)}; path=/; max-age=31536000; samesite=lax`;
    const tick = () => setTheme(skyTheme(new Date(), zone));
    tick();
    const timer = setInterval(tick, 60_000);
    return () => clearInterval(timer);
  }, [timeZone]);
  useEffect(() => {
    // Dialogs render outside this wrapper, at the end of the page: they take the sky from the root.
    const root = document.documentElement;
    root.dataset.sky = theme.mode;
    for (const [name, value] of Object.entries(skyThemeStyle(theme))) root.style.setProperty(name, value);
  }, [theme]);
  useEffect(() => {
    // The browser's own bars take the top of the sky.
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) { meta = document.createElement("meta"); meta.name = "theme-color"; document.head.append(meta); }
    meta.content = theme.zenith;
  }, [theme.zenith]);
  return <div className={`sky-themed ${className}`} data-sky={theme.mode} style={skyThemeStyle(theme)}>{children}</div>;
}
