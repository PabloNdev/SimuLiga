import { HistoricalEloSheet } from "@/components/HistoricalEloSheet";

export const metadata = {
  title: "ELO histórico · SimuLiga",
  description:
    "Reconstrucción del ELO de todos los clubes de Primera División desde 1950/51, con ranking, récords y temporada a temporada.",
};

export default function HistoricalEloPage() {
  return <HistoricalEloSheet />;
}
