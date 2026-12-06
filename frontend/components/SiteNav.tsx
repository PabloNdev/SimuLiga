"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "@/lib/i18n";

export function SiteNav() {
  const pathname = usePathname();
  const { tr } = useLocale();
  const laligaLinks = [
    { href: "/", label: tr("Panel", "Dashboard") },
    { href: "/evolucion", label: tr("Evolución", "Trends") },
    { href: "/historico", label: tr("Histórico", "History") },
    { href: "/escenario", label: tr("Escenarios", "Scenarios") },
    { href: "/metodologia", label: tr("Método", "Method") },
    { href: "/elo", label: "ELO" },
  ];

  const championsLinks = [
    { href: "/champions", label: tr("Panel", "Dashboard") },
    { href: "/champions/playoff", label: tr("Playoff", "Knockout") },
    { href: "/champions/elo", label: "ELO" },
    { href: "/champions/metodologia", label: tr("Método", "Method") },
  ];

  const links = pathname.startsWith("/champions") ? championsLinks : laligaLinks;
  return (
    <nav
      className="site-nav"
      aria-label={tr("Navegación principal", "Main navigation")}
    >
      {links.map((link) => {
        const active =
          pathname === link.href ||
          (link.href === "/evolucion" && pathname.startsWith("/evolucion/"));
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
