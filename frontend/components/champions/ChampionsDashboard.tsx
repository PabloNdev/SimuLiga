"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { STATIC_DATA } from "@/lib/api";
import {
  getChampionsMatches,
  getChampionsProjection,
  getChampionsSeason,
} from "@/lib/champions-api";
import {
  CHAMPIONS_MAX_SIMS_API,
  CHAMPIONS_MAX_SIMS_BROWSER,
  CHAMPIONS_SIM_PRESETS,
  DEFAULT_SIMS,
  type SimulationProgress,
} from "@/lib/sim-config";
import type {
  ChampionsMatchesPayload,
  ChampionsProjectionPayload,
  ChampionsSeasonPayload,
} from "@/lib/champions-types";
import type { Mode } from "@/lib/types";
import { formatProbability, formatUpdatedAt } from "@/lib/format";
import { useLocale } from "@/lib/i18n";
import { ErrorState, SkeletonPanel } from "@/components/States";
import {
  SimSizeControl,
  SimulationProgressNotice,
} from "@/components/SimSizeControl";
import { ChampionsMatches } from "@/components/champions/ChampionsMatches";
import { LeaguePhaseTable } from "@/components/champions/LeaguePhaseTable";
import { PositionHeatmap } from "@/components/champions/PositionHeatmap";
import { ProjectionTable } from "@/components/champions/ProjectionTable";

const SIMULATION_MODE: Mode = "1x2";

export function ChampionsDashboard() {
  const { locale, tr } = useLocale();
  const numberLocale = locale === "en" ? "en-US" : "es-ES";
  const [season, setSeason] = useState<ChampionsSeasonPayload | null>(null);
  const [projection, setProjection] =
    useState<ChampionsProjectionPayload | null>(null);
  const [matches, setMatches] = useState<ChampionsMatchesPayload | null>(null);
  const [sims, setSims] = useState<number>(DEFAULT_SIMS);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [jobMessage, setJobMessage] = useState<string | null>(null);
  const [jobProgress, setJobProgress] = useState<SimulationProgress | null>(
    null,
  );

  const abortRef = useRef<AbortController | null>(null);
  const previousSimsRef = useRef<number>(DEFAULT_SIMS);
  const maxSims = STATIC_DATA
    ? CHAMPIONS_MAX_SIMS_BROWSER
    : CHAMPIONS_MAX_SIMS_API;

  function beginRunState(nextSims: number) {
    const showProgress = nextSims >= 20_000;
    setError(null);
    setSimulating(true);
    if (showProgress) {
      setJobProgress({
        completed: 0,
        total: nextSims,
        progress: 0,
        elapsedSeconds: 0,
      });
      setJobMessage(
        STATIC_DATA
          ? tr(
              `Simulando ${nextSims.toLocaleString("es-ES")} Champions en tu navegador…`,
              `Simulating ${nextSims.toLocaleString("en-US")} Champions League seasons in your browser…`,
            )
          : tr(
              `Simulando ${nextSims.toLocaleString("es-ES")} Champions en el servidor…`,
              `Simulating ${nextSims.toLocaleString("en-US")} Champions League seasons on the server…`,
            ),
      );
    } else {
      setJobProgress(null);
      setJobMessage(null);
    }
  }

  function changeSims(nextSims: number) {
    if (nextSims === sims) return;
    beginRunState(nextSims);
    setSims(nextSims);
  }

  function cancelRun() {
    abortRef.current?.abort();
    abortRef.current = null;
    setSimulating(false);
    setJobProgress(null);
    setJobMessage(tr("Simulación cancelada.", "Simulation cancelled."));
    if (sims !== previousSimsRef.current) {
      setSims(previousSimsRef.current);
    }
  }

  useEffect(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const showProgress = sims >= 20_000;

    Promise.all([
      getChampionsSeason(controller.signal),
      getChampionsProjection(
        sims,
        SIMULATION_MODE,
        controller.signal,
        showProgress
          ? (progress) => {
              if (!controller.signal.aborted) setJobProgress(progress);
            }
          : undefined,
      ),
      getChampionsMatches(SIMULATION_MODE, controller.signal),
    ])
      .then(([seasonPayload, projectionPayload, matchesPayload]) => {
        if (controller.signal.aborted) return;
        setSeason(seasonPayload);
        setProjection(projectionPayload);
        previousSimsRef.current = projectionPayload.n_sims;
        setMatches(matchesPayload);
        setLoading(false);
        setSimulating(false);
        setJobProgress(null);
        if (showProgress) {
          setJobMessage(
            tr(
              `Listo: ${projectionPayload.n_sims.toLocaleString("es-ES")} Champions en ${projectionPayload.elapsed_seconds.toFixed(2)} s.`,
              `Done: ${projectionPayload.n_sims.toLocaleString("en-US")} Champions League seasons in ${projectionPayload.elapsed_seconds.toFixed(2)} s.`,
            ),
          );
        }
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return;
        setSimulating(false);
        setJobProgress(null);
        const message =
          caught instanceof Error
            ? caught.message
            : tr("Error inesperado", "Unexpected error");
        if (projection) {
          setJobMessage(message);
        } else {
          setError(message);
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sims, reloadKey]);

  if (loading && !season) {
    return (
      <div className="container">
        <div className="page-head">
          <div>
            <span className="kicker">
              {tr(
                "Panel de proyecciones · Champions League",
                "Projections dashboard · Champions League",
              )}
            </span>
            <h1 className="page-title">
              {tr("La Champions, jugada", "The Champions League, played")}{" "}
              <em>{DEFAULT_SIMS.toLocaleString(numberLocale)}</em>{" "}
              {tr("veces.", "times.")}
            </h1>
          </div>
        </div>
        <div className="hero-grid">
          <SkeletonPanel height={260} />
          <SkeletonPanel height={260} />
        </div>
        <SkeletonPanel height={420} />
      </div>
    );
  }

  if (error || !season || !projection || !matches) {
    return (
      <div className="container">
        <div className="page-head">
          <div>
            <span className="kicker">
              {tr(
                "Panel de proyecciones · Champions League",
                "Projections dashboard · Champions League",
              )}
            </span>
            <h1 className="page-title">
              {tr("La Champions, jugada", "The Champions League, played")}{" "}
              {sims.toLocaleString(numberLocale)} {tr("veces.", "times.")}
            </h1>
          </div>
        </div>
        <ErrorState
          message={
            error ??
            tr(
              "No se pudo cargar la temporada de Champions.",
              "Could not load the Champions League season.",
            )
          }
          onRetry={() => {
            setError(null);
            setLoading(true);
            setReloadKey((value) => value + 1);
          }}
        />
      </div>
    );
  }

  const favorite = [...projection.teams].sort(
    (a, b) => b.round_of_16_probability - a.round_of_16_probability,
  )[0];
  const simulations = projection.n_sims.toLocaleString(numberLocale);
  const fallbackNotice = season.demo
    ? tr(
        "Datos de demostración: calendario generado y resultados simulados.",
        "Demo data: generated schedule and simulated results.",
      )
    : season.fallback
      ? tr(
          "La temporada 2026/27 todavía no está disponible en las fuentes. Se muestra 2025/26 con las primeras jornadas reales y el resto simulado.",
          "The 2026/27 season is not yet available from data sources. Showing 2025/26 with real early matchdays and the rest simulated.",
        )
      : null;

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <span className="kicker">
            {tr(
              "Panel de proyecciones · Champions League",
              "Projections dashboard · Champions League",
            )}{" "}
            {season.target_season ?? season.season}
          </span>
          <h1 className="page-title">
            {tr("La Champions, jugada", "The Champions League, played")}{" "}
            <em>{simulations}</em> {tr("veces.", "times.")}
          </h1>
          <p className="page-sub">
            {tr(
              "36 equipos, 8 jornadas y una única tabla. Mira quién entra directo a octavos, quién cae al playoff y qué rival le espera.",
              "36 teams, 8 matchdays, and a single table. See who qualifies directly for the Round of 16, who enters the knockout play-offs, and which opponent awaits.",
            )}
          </p>
        </div>
        <div className="status-row">
          <span className="chip">
            {tr("Jornada actual", "Current matchday")}{" "}
            <strong>{season.current_matchday}</strong>
          </span>
          <span className="chip chip-accent">
            {tr("Jugados", "Played")} <strong>{season.played_matches}</strong> /{" "}
            {season.played_matches + season.pending_matches}
          </span>
          <span className="chip">
            {tr("Fuente", "Source")} <strong>{season.source}</strong>
          </span>
          <span className="chip">
            <strong>{formatUpdatedAt(season.updated_at, locale)}</strong>
          </span>
        </div>
      </div>

      {fallbackNotice ? (
        <div className="notice" style={{ marginBottom: 18 }}>
          <strong>
            {season.demo
              ? tr("Demostración.", "Demo.")
              : tr("Temporada en espera.", "Season pending.")}
          </strong>
          <span>{fallbackNotice}</span>
        </div>
      ) : null}

      <div
        className="controls"
        role="toolbar"
        aria-label={tr("Controles de proyección", "Projection controls")}
      >
        <span className="controls-label">
          {tr("Simulaciones", "Simulations")}
        </span>
        <SimSizeControl
          id="champions-sim-size"
          value={sims}
          presets={CHAMPIONS_SIM_PRESETS}
          maxSims={maxSims}
          onChange={changeSims}
        />

        <span className="controls-spacer" />
        <Link href="/champions/playoff" className="btn">
          {tr("Ver playoff", "View play-offs")}
        </Link>
        <Link href="/champions/metodologia" className="btn btn-primary">
          {tr("Cómo se calcula", "How it's calculated")}
        </Link>
      </div>
      <p className="controls-hint">
        {tr(
          `Se simula el resultado 1X2 de cada partido pendiente: los desempates usan puntos, victorias y sorteo determinista. Por defecto ${DEFAULT_SIMS.toLocaleString("es-ES")} simulaciones pensando en móviles; ajusta el tamaño si quieres más precisión.`,
          `Each remaining match is simulated as a 1X2 result: tiebreakers use points, wins, and a deterministic draw. Defaults to ${DEFAULT_SIMS.toLocaleString("en-US")} simulations for mobile devices; adjust the size for higher precision.`,
        )}
      </p>

      {STATIC_DATA ? (
        <div className="notice" style={{ marginBottom: 18 }}>
          <strong>
            {tr("Simulación en tu navegador.", "Simulated in your browser.")}
          </strong>
          <span>
            {tr(
              `Resultados reales actualizados el ${formatUpdatedAt(season.updated_at, locale)}. Fase de liga y playoff calculados en tu dispositivo (${projection.elapsed_seconds.toFixed(2)} s).`,
              `Real results updated on ${formatUpdatedAt(season.updated_at, locale)}. League phase and play-offs computed on your device (${projection.elapsed_seconds.toFixed(2)} s).`,
            )}
          </span>
        </div>
      ) : null}

      {jobMessage ? (
        <SimulationProgressNotice
          message={jobMessage}
          progress={jobProgress}
          running={simulating}
          onCancel={simulating ? cancelRun : undefined}
        />
      ) : null}

      <div className="hero-grid">
        <section className="hero-copy rise">
          <span className="kicker">{tr("Lectura rápida", "Quick take")}</span>
          <h2 className="hero-headline">
            {tr("El favorito para octavos es", "The Round of 16 favourite is")}{" "}
            <span>{favorite.team.name}</span>.
          </h2>
          <p className="hero-text">
            {tr(
              "No es una promesa: es la proporción de simulaciones en las que termina entre los ocho primeros o gana su eliminatoria de playoff.",
              "Not a guarantee: it's the share of simulations in which they finish in the top 8 or win their knockout play-off tie.",
            )}
          </p>
          <div className="hero-stats">
            <div className="hero-stat">
              <strong>
                {formatProbability(favorite.round_of_16_probability)}
              </strong>
              <span>{tr("octavos", "round of 16")}</span>
            </div>
            <div className="hero-stat">
              <strong>{formatProbability(favorite.top8_probability)}</strong>
              <span>top 8</span>
            </div>
            <div className="hero-stat">
              <strong>{favorite.expected_points.toFixed(1)}</strong>
              <span>{tr("puntos esperados", "expected points")}</span>
            </div>
            <div className="hero-stat">
              <strong>
                {favorite.p10_points}–{favorite.p90_points}
              </strong>
              <span>{tr("rango probable", "likely range")}</span>
            </div>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">
                {tr("El favorito", "The favourite")}
              </h2>
              <span className="panel-note">{favorite.team.name}</span>
            </div>
            <span className="chip">
              {tr(`J${season.current_matchday}`, `MD${season.current_matchday}`)}
            </span>
          </div>
          <div className="panel-body champions-favorite">
            <div className="champions-favorite-row">
              <span>Top 8</span>
              <strong>{formatProbability(favorite.top8_probability)}</strong>
            </div>
            <div className="champions-favorite-row">
              <span>{tr("Playoff", "Play-offs")}</span>
              <strong>{formatProbability(favorite.playoff_probability)}</strong>
            </div>
            <div className="champions-favorite-row">
              <span>{tr("Eliminado", "Eliminated")}</span>
              <strong>
                {formatProbability(favorite.eliminated_probability)}
              </strong>
            </div>
            <div className="champions-favorite-row">
              <span>{tr("Ganar playoff", "Win play-off")}</span>
              <strong>
                {formatProbability(favorite.playoff_win_probability)}
              </strong>
            </div>
            <div className="champions-favorite-row">
              <span>{tr("Posición más probable", "Most likely finish")}</span>
              <strong>
                {tr(
                  `${favorite.most_likely_position}.º`,
                  `#${favorite.most_likely_position}`,
                )}
              </strong>
            </div>
          </div>
        </section>
      </div>

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">
                {tr("Fase de liga", "League phase")}
              </h2>
              <span className="panel-note">
                {tr(
                  "Tabla única de 36 equipos. Los resultados reales se conservan y los pendientes se simulan.",
                  "Single 36-team table. Real results are kept and remaining fixtures are simulated.",
                )}
              </span>
            </div>
            <span className="chip">
              {tr("Jornada", "Matchday")} {season.current_matchday}
            </span>
          </div>
          <div className="panel-body" style={{ paddingTop: 0 }}>
            <LeaguePhaseTable
              standings={season.standings}
              matches={matches.matches}
            />
          </div>
        </section>
        <div className="side-stack">
          <ChampionsMatches
            matches={matches.matches}
            currentMatchday={matches.current_matchday}
          />
        </div>
      </div>

      <div className="section-gap">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">
                {tr("Proyección por equipo", "Team projections")}
              </h2>
              <span className="panel-note">
                {tr(
                  "Puntos esperados, probabilidades de clasificación y rival más probable en el playoff.",
                  "Expected points, qualification probabilities, and most likely play-off opponent.",
                )}
              </span>
            </div>
            <span className="chip">
              {simulations} {tr("simulaciones", "simulations")}
            </span>
          </div>
          <div className="panel-body" style={{ paddingTop: 0 }}>
            <ProjectionTable
              teams={projection.teams}
              matches={matches.matches}
            />
          </div>
        </section>
      </div>

      <div className="section-gap">
        <PositionHeatmap teams={projection.teams} />
      </div>

      <div className="section-gap">
        <section className="panel">
          <div className="panel-body" style={{ display: "grid", gap: 10 }}>
            <span className="kicker">
              {tr("Cómo leerlo", "How to read this")}
            </span>
            <p className="lead">
              {tr(
                "Una probabilidad del 40% no significa que ocurrirá cuatro de cada diez veces en la realidad: significa que ocurrió en el 40% de las temporadas simuladas con los datos y el modelo actuales. Los partidos pendientes se simulan en formato 1X2 (sin goles simulados), manteniendo los goles reales ya disputados y resolviendo los empates por puntos, victorias y sorteo determinista.",
                "A 40% probability does not mean it will happen four out of ten times in reality: it means it happened in 40% of simulated seasons with the current data and model. Remaining matches are simulated in 1X2 format (without simulated goals), preserving real goals already scored and breaking ties by points, wins, and a deterministic draw.",
              )}
            </p>
            <div className="page-actions">
              <Link href="/champions/playoff" className="link-arrow">
                {tr(
                  "Ver la previsión del playoff",
                  "View play-offs forecast",
                )}
              </Link>
              <Link href="/champions/elo" className="link-arrow">
                {tr(
                  "Ver el ELO de los 36 equipos",
                  "View ELO ratings for all 36 teams",
                )}
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
