"use client";

import { useEffect, useSyncExternalStore } from "react";
import { AppIcon } from "./app-icons";
import { readTheme, subscribeTheme, themeColor, toggleTheme, type Theme } from "@/lib/theme";

/** Switches between the dark and the light theme. The icon shows the theme you would get. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore<Theme>(subscribeTheme, readTheme, () => "dark");
  // The browser's own toolbar follows too, including after a light page first loads.
  useEffect(() => { document.querySelector('meta[name="theme-color"]')?.setAttribute("content", themeColor[theme]); }, [theme]);
  const label = theme === "light" ? "Use the dark theme" : "Use the light theme";
  return <button type="button" className={`theme-toggle ${className}`} aria-label={label} title={label} onClick={toggleTheme}>
    <AppIcon name={theme === "light" ? "moon" : "sun"} />
  </button>;
}
