// components/ui/ThemeToggle.tsx
import * as React from "react";

export function ThemeToggle() {
  const [t, setT] = React.useState<"light" | "dark">("light");
  React.useEffect(() => {
    const stored = localStorage.getItem("shielddesk-theme") ||
      (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    setT(stored as "light" | "dark");
  }, []);
  const toggle = () => {
    const next = t === "light" ? "dark" : "light";
    setT(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    localStorage.setItem("shielddesk-theme", next);
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={t === "light" ? "Switch to dark mode" : "Switch to light mode"}
      className="rounded-md border border-slate-300 bg-white p-2 text-xs text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
    >
      {t === "light" ? "☾" : "☀"}
    </button>
  );
}
