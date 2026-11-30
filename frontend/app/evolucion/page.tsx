import { ForecastEvolution } from "@/components/ForecastEvolution";

export const metadata = {
  title: "Evolución · SimuLiga",
  description:
    "Evolución de las probabilidades de campeón, clasificación europea y descenso en LaLiga desde la jornada 1 hasta hoy.",
};

export default function EvolutionPage() {
  return <ForecastEvolution />;
}
