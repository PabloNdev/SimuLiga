"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "@/lib/i18n";

export function SiteFooter() {
  const pathname = usePathname();
  const { tr } = useLocale();
  const champions = pathname.startsWith("/champions");
  return (
    <footer className="site-footer">
      <div className="container">
        <span>
          <strong>{champions ? "SimuChampions" : "SimuLiga"}</strong> ·{" "}
          {champions ? "Champions League 2026/27" : "LaLiga 2026/27"} ·{" "}
          {tr("Estimaciones, no certezas.", "Estimates, not certainties.")}
        </span>
        <span className="footer-long">
          {champions
            ? "Elo + ClubElo + Davidson · API-Football + OpenFootball"
            : tr(
                "Elo propio + Davidson · OpenFootball + football-data.co.uk",
                "Custom Elo + Davidson · OpenFootball + football-data.co.uk"
              )}
        </span>
        <Link
          href={champions ? "/champions/metodologia" : "/metodologia"}
          className="link-arrow"
        >
          {tr("Cómo se calcula", "How it's calculated")}
        </Link>
      </div>
    </footer>
  );
}
