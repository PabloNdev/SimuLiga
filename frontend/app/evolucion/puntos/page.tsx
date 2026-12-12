import { EvolutionContent } from "../EvolutionContent";

export const metadata = {
  title: "Puntos esperados · SimuLiga",
  description:
    "Evolución de los puntos esperados a final de liga en LaLiga desde la jornada 1 hasta hoy.",
};

export default function EvolutionPointsPage() {
  return <EvolutionContent metric="points" />;
}
