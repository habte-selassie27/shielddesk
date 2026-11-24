// components/ThemeProvider.tsx
"use client";
import * as React from "react";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme] = React.useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "light";
    const stored = localStorage.getItem("shielddesk-theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    return stored === "dark" || (!stored && prefersDark) ? "dark" : "light";
  });
  React.useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem("shielddesk-theme", theme);
  }, [theme]);
  return <div data-theme={theme}>{children}</div>;
}
