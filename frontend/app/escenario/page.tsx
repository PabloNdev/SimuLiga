"use client";

import { Suspense } from "react";
import { ScenarioLab } from "@/components/ScenarioLab";
import { LoadingState } from "@/components/States";
import { useLocale } from "@/lib/i18n";

export default function ScenarioPage() {
  const { tr } = useLocale();
  return (
    <Suspense
      fallback={
        <div className="container">
          <LoadingState
            title={tr("Preparando el laboratorio", "Preparing the lab")}
            note={tr(
              "Leyendo el escenario y cargando la temporada.",
              "Reading the scenario and loading the season."
            )}
          />
        </div>
      }
    >
      <ScenarioLab />
    </Suspense>
  );
}
