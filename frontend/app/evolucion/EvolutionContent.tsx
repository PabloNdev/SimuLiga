import evolutionHistory from "@/public/data/projection-history.json";
import { ForecastEvolution } from "@/components/ForecastEvolution";
import type { ForecastMetric, ProjectionHistoryPayload } from "@/lib/types";

const STATIC_DATA = process.env.NEXT_PUBLIC_STATIC_DATA === "1";

export function EvolutionContent({ metric }: { metric: ForecastMetric }) {
  return (
    <ForecastEvolution
      key={metric}
      initialMetric={metric}
      initialData={
        STATIC_DATA
          ? (evolutionHistory as unknown as ProjectionHistoryPayload)
          : undefined
      }
    />
  );
}
