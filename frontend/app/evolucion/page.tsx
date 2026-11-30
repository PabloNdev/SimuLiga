import evolutionHistory from "@/public/data/projection-history.json";
import { ForecastEvolution } from "@/components/ForecastEvolution";
import type { ProjectionHistoryPayload } from "@/lib/types";

export const metadata = {
  title: "Evolución · SimuLiga",
  description:
    "Evolución de las probabilidades de campeón, clasificación europea y descenso en LaLiga desde la jornada 1 hasta hoy.",
};

const STATIC_DATA = process.env.NEXT_PUBLIC_STATIC_DATA === "1";

export default function EvolutionPage() {
  return (
    <ForecastEvolution
      initialData={
        STATIC_DATA
          ? (evolutionHistory as unknown as ProjectionHistoryPayload)
          : undefined
      }
    />
  );
}
