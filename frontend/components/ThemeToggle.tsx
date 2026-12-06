"use client";

import { useLocale } from "@/lib/i18n";

export function ThemeToggle() {
  const { tr } = useLocale();

  function toggle() {
    const root = document.documentElement;
    const current = root.dataset.theme;
    const next = current === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try {
      window.localStorage.setItem("simuliga-theme", next);
    } catch {
      // Storage can be unavailable in private mode; the theme still applies.
    }
  }

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggle}
      aria-label={tr(
        "Cambiar entre tema claro y oscuro",
        "Toggle light and dark theme"
      )}
      title={tr("Cambiar tema", "Toggle theme")}
    >
      <span aria-hidden="true">◐</span>
    </button>
  );
}
