"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "@/lib/i18n";

export function CompetitionSwitch() {
  const pathname = usePathname();
  const { tr } = useLocale();
  const champions = pathname.startsWith("/champions");
  return (
    <div
      className="competition-switch"
      role="group"
      aria-label={tr("Competición", "Competition")}
    >
      <Link
        href="/"
        className={champions ? "" : "is-on"}
        aria-current={champions ? undefined : "page"}
      >
        LaLiga
      </Link>
      <Link
        href="/champions"
        className={champions ? "is-on" : ""}
        aria-current={champions ? "page" : undefined}
      >
        Champions
      </Link>
    </div>
  );
}
