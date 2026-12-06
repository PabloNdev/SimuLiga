"use client";

import { useLocale } from "@/lib/i18n";

export function LanguageToggle() {
  const { locale, toggleLocale } = useLocale();
  const nextLabel = locale === "es" ? "EN" : "ES";
  const aria =
    locale === "es" ? "Switch language to English" : "Cambiar idioma a español";

  return (
    <button
      type="button"
      className="lang-toggle"
      onClick={toggleLocale}
      aria-label={aria}
      title={aria}
    >
      {nextLabel}
    </button>
  );
}
