"use client";

import { useEffect, useState } from "react";
import { getValidation } from "@/lib/api";
import type { ValidationPayload } from "@/lib/types";
import { formatProbability } from "@/lib/format";
import { useLocale } from "@/lib/i18n";
import { InfoTip } from "@/components/InfoTip";

export function ValidationPanel() {
  const { tr } = useLocale();
  const [data, setData] = useState<ValidationPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getValidation(controller.signal)
      .then((payload) => {
        setData(payload);
        setLoading(false);
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return;
        setError(
          caught instanceof Error
            ? caught.message
            : tr("Error inesperado", "Unexpected error")
        );
        setLoading(false);
      });
    return () => controller.abort();
  }, []);

  if (loading) {
    return (
      <section className="panel">
        <div className="panel-body">
          <div className="skeleton skeleton-line short" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
        </div>
      </section>
    );
  }

  const metrics = data?.metrics;
  if (error || !metrics) {
    return (
      <section className="panel">
        <div className="panel-body">
          <span className="kicker">{tr("Validación", "Validation")}</span>
          <p className="lead">
            {error ??
              data?.message ??
              tr(
                "Todavía no hay métricas de validación.",
                "No validation metrics available yet."
              )}
          </p>
        </div>
      </section>
    );
  }

  const trainedOn = data?.calibration?.trained_on?.join(", ") ?? "2022–2023";
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">
            {tr("Validación del modelo", "Model validation")}
          </h2>
          <span className="panel-note">
            {tr("Entrenado con", "Trained on")} {trainedOn}{" "}
            {tr("y probado en", "and tested on")} {metrics.season} ·{" "}
            {metrics.matches} {tr("partidos.", "matches.")}
          </span>
        </div>
        <span className="chip chip-accent">
          {tr("Datos reales", "Real data")}
        </span>
      </div>
      <div className="panel-body">
        <div className="summary-grid">
          <div className="summary-card">
            <span>
              Accuracy{" "}
              <InfoTip
                text={tr(
                  "Porcentaje de partidos en los que el resultado más probable coincide con el real.",
                  "Share of matches where the most likely outcome matches the actual result."
                )}
              />
            </span>
            <strong>{formatProbability(metrics.accuracy)}</strong>
            <small>{tr("aciertos del favorito", "favorite hit rate")}</small>
          </div>
          <div className="summary-card">
            <span>
              Log-loss{" "}
              <InfoTip
                text={tr(
                  "Penaliza las probabilidades mal calibradas. Más bajo es mejor; la referencia aleatoria ronda 1,10.",
                  "Penalizes poorly calibrated probabilities. Lower is better; random baseline is around 1.10."
                )}
              />
            </span>
            <strong>{metrics.log_loss.toFixed(3)}</strong>
            <small>{tr("más bajo, mejor", "lower is better")}</small>
          </div>
          <div className="summary-card">
            <span>
              Brier{" "}
              <InfoTip
                text={tr(
                  "Error cuadrático medio de las tres probabilidades. Más bajo es mejor.",
                  "Mean squared error across the three outcome probabilities. Lower is better."
                )}
              />
            </span>
            <strong>{metrics.brier.toFixed(3)}</strong>
            <small>{tr("error probabilístico", "probabilistic error")}</small>
          </div>
        </div>
        <p className="control-hint" style={{ marginTop: 14, marginBottom: 0 }}>
          {tr("El modelo estima ", "The model estimates ")}
          <code>H = {metrics.home_advantage.toFixed(1)}</code>
          {tr(" y ", " and ")}
          <code>ν = {metrics.nu.toFixed(2)}</code>
          {tr(
            " con máxima verosimilitud. La accuracy premia acertar el signo; log-loss y Brier premian además que las probabilidades sean honestas.",
            " via maximum likelihood. Accuracy rewards picking the right outcome; log-loss and Brier also reward well-calibrated probabilities."
          )}
        </p>
      </div>
    </section>
  );
}
