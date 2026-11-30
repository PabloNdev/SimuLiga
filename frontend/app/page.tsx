import projectionSnapshot from "@/public/data/projection-1x2.json";
import seasonSnapshot from "@/public/data/season.json";
import { Dashboard } from "@/components/Dashboard";
import type { ProjectionPayload, SeasonPayload } from "@/lib/types";

const STATIC_DATA = process.env.NEXT_PUBLIC_STATIC_DATA === "1";

export default function Page() {
  return (
    <Dashboard
      initialSeason={
        STATIC_DATA ? (seasonSnapshot as unknown as SeasonPayload) : undefined
      }
      initialProjection={
        STATIC_DATA
          ? (projectionSnapshot as unknown as ProjectionPayload)
          : undefined
      }
    />
  );
}
