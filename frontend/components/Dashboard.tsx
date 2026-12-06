"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ApiError,
  getJob,
  getProjection,
  getSeason,
  postFullProjection,
  STATIC_DATA,
} from "@/lib/api";
import {
  DEFAULT_SIMS,
  LALIGA_MAX_SIMS,
  LALIGA_SIM_PRESETS,
  LALIGA_SYNC_API_LIMIT,
  type SimulationProgress,
} from "@/lib/sim-config";
import type {
  EloSource,
  Mode,
  ProjectionPayload,
  SeasonPayload,
} from "@/lib/types";
import { formatProbability, formatUpdatedAt } from "@/lib/format";
import { useLocale } from "@/lib/i18n";
import { FavoriteCard } from "@/components/FavoriteCard";
import { Fixtures } from "@/components/Fixtures";
import { Heatmap } from "@/components/Heatmap";
import { LeagueTable, type Metric } from "@/components/LeagueTable";
import { PointsDistribution } from "@/components/PointsDistribution";
import {
  SimSizeControl,
  SimulationProgressNotice,
} from "@/components/SimSizeControl";
import { TitleRace } from "@/components/TitleRace";
import { ErrorState, SkeletonPanel } from "@/components/States";

const SIMULATION_MODE: Mode = "1x2";

export function Dashboard({
  initialSeason,
  initialProjection,
}: {
  initialSeason?: SeasonPayload;
  initialProjection?: ProjectionPayload;
} = {}) {
  const { locale, tr } = useLocale();
  const numLocale = locale === "en" ? "en-US" : "es-ES";
  const [season, setSeason] = useState<SeasonPayload | null>(
    initialSeason ?? null,
  );
  const [projection, setProjection] = useState<ProjectionPayload | null>(
    initialProjection ?? null,
  );
  const [sims, setSims] = useState<number>(
    initialProjection?.n_sims ?? DEFAULT_SIMS,
  );
  const [metric, setMetric] = useState<Metric>("champion");
  const [startMatchday, setStartMatchday] = useState<number | null>(null);
  const [eloSource, setEloSource] = useState<EloSource>("2020");
  const [selectedTeam, setSelectedTeam] = useState<string | null>(
    initialProjection?.teams[0]?.team.id ?? null,
  );
  const [loading, setLoading] = useState(
    !initialSeason || !initialProjection,
  );
  const [simulating, setSimulating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [jobMessage, setJobMessage] = useState<string | null>(null);
  const [jobProgress, setJobProgress] = useState<SimulationProgress | null>(null);

  const pollRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const previousSimsRef = useRef<number>(
    initialProjection?.n_sims ?? DEFAULT_SIMS,
  );

  function clearActiveRun() {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }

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
              `Simulando ${nextSims.toLocaleString("es-ES")} temporadas en tu navegador…`,
              `Simulating ${nextSims.toLocaleString("en-US")} seasons in your browser…`
            )
          : tr(
              `Simulando ${nextSims.toLocaleString("es-ES")} temporadas en el servidor…`,
              `Simulating ${nextSims.toLocaleString("en-US")} seasons on the server…`
            ),
      );
    } else {
      setJobProgress(null);
      setJobMessage(null);
    }
  }

  useEffect(() => {
    clearActiveRun();
    const controller = new AbortController();
    abortRef.current = controller;

    const showProgress = sims >= 20_000;
    const isAsyncBackendJob = !STATIC_DATA && sims > LALIGA_SYNC_API_LIMIT;

    const run = async () => {
      try {
        const seasonPayload = await getSeason(controller.signal);
        if (controller.signal.aborted) return;
        setSeason(seasonPayload);
        const effectiveStart =
          startMatchday !== null && startMatchday !== seasonPayload.current_matchday
            ? startMatchday
            : null;

        if (isAsyncBackendJob) {
          const created = await postFullProjection(
            {
              mode: SIMULATION_MODE,
              sims,
              seed: 42,
              start_matchday: effectiveStart,
              elo_source: eloSource,
            },
            controller.signal,
          );
          if (controller.signal.aborted) return;

          await new Promise<void>((resolve, reject) => {
            const onAbort = () => {
              if (pollRef.current !== null) {
                window.clearInterval(pollRef.current);
                pollRef.current = null;
              }
              reject(new DOMException("Cancelado", "AbortError"));
            };
            controller.signal.addEventListener("abort", onAbort, { once: true });

            pollRef.current = window.setInterval(async () => {
              try {
                const job = await getJob(created.job_id, controller.signal);
                setJobProgress({
                  completed: job.completed_sims,
                  total: sims,
                  progress: job.progress,
                  elapsedSeconds: job.elapsed_seconds,
                });
                if (job.status === "done" && job.result) {
                  if (pollRef.current !== null) {
                    window.clearInterval(pollRef.current);
                    pollRef.current = null;
                  }
                  controller.signal.removeEventListener("abort", onAbort);
                  setProjection(job.result);
                  previousSimsRef.current = job.result.n_sims;
                  setSelectedTeam(
                    (current) =>
                      current ?? job.result?.teams[0]?.team.id ?? null,
                  );
                  setJobProgress(null);
                  setJobMessage(
                    tr(
                      `Listo: ${job.result.n_sims.toLocaleString("es-ES")} temporadas en ${job.result.elapsed_seconds.toFixed(1)} s.`,
                      `Done: ${job.result.n_sims.toLocaleString("en-US")} seasons in ${job.result.elapsed_seconds.toFixed(1)} s.`
                    ),
                  );
                  resolve();
                } else if (job.status === "error") {
                  if (pollRef.current !== null) {
                    window.clearInterval(pollRef.current);
                    pollRef.current = null;
                  }
                  controller.signal.removeEventListener("abort", onAbort);
                  reject(
                    new Error(
                      job.error ??
                        tr(
                          "La simulación completa falló.",
                          "The full simulation failed."
                        ),
                    ),
                  );
                }
              } catch (caught) {
                if (pollRef.current !== null) {
                  window.clearInterval(pollRef.current);
                  pollRef.current = null;
                }
                controller.signal.removeEventListener("abort", onAbort);
                reject(caught);
              }
            }, 1500);
          });
        } else {
          const projectionPayload = await getProjection(
            SIMULATION_MODE,
            sims,
            effectiveStart,
            controller.signal,
            showProgress
              ? (progress) => {
                  if (!controller.signal.aborted) {
                    setJobProgress(progress);
                  }
                }
              : undefined,
            42,
            eloSource,
          );
          if (controller.signal.aborted) return;
          setProjection(projectionPayload);
          previousSimsRef.current = projectionPayload.n_sims;
          setSelectedTeam(
            (current) =>
              current ?? projectionPayload.teams[0]?.team.id ?? null,
          );
          setJobProgress(null);
          if (showProgress) {
            setJobMessage(
              tr(
                `Listo: ${projectionPayload.n_sims.toLocaleString("es-ES")} temporadas en ${projectionPayload.elapsed_seconds.toFixed(2)} s.`,
                `Done: ${projectionPayload.n_sims.toLocaleString("en-US")} seasons in ${projectionPayload.elapsed_seconds.toFixed(2)} s.`
              ),
            );
          }
        }
        setLoading(false);
        setSimulating(false);
      } catch (caught: unknown) {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }
        setJobProgress(null);
        setSimulating(false);
        const message =
          caught instanceof ApiError || caught instanceof Error
            ? caught.message
            : tr("Error inesperado", "Unexpected error");
        if (projection) {
          setJobMessage(message);
        } else {
          setError(message);
          setLoading(false);
        }
      }
    };

    run();

    return () => {
      clearActiveRun();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sims, startMatchday, eloSource, reloadKey]);

  function changeStart(nextStart: number | null) {
    if (nextStart === startMatchday) return;
    beginRunState(sims);
    setStartMatchday(nextStart);
  }

  function changeEloSource(nextSource: EloSource) {
    if (nextSource === eloSource) return;
    beginRunState(sims);
    setEloSource(nextSource);
  }

  function changeSims(nextSims: number) {
    if (nextSims === sims) return;
    beginRunState(nextSims);
    setSims(nextSims);
  }

  function cancelRun() {
    clearActiveRun();
    setSimulating(false);
    setJobProgress(null);
    setJobMessage(tr("Simulación cancelada.", "Simulation canceled."));
    if (sims !== previousSimsRef.current) {
      setSims(previousSimsRef.current);
    }
  }

  if (loading && !season) {
    return (
      <div className="container">
        <div className="page-head">
          <div>
            <span className="kicker">
              {tr("Panel de proyecciones", "Projection dashboard")}
            </span>
            <h1 className="page-title">
              {tr("LaLiga, jugada ", "LaLiga, played ")}
              <em>{DEFAULT_SIMS.toLocaleString(numLocale)}</em>
              {tr(" veces.", " times.")}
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

  if (error || !season || !projection) {
    return (
      <div className="container">
        <div className="page-head">
          <div>
            <span className="kicker">
              {tr("Panel de proyecciones", "Projection dashboard")}
            </span>
            <h1 className="page-title">
              {tr("LaLiga, jugada ", "LaLiga, played ")}
              {sims.toLocaleString(numLocale)}
              {tr(" veces.", " times.")}
            </h1>
          </div>
        </div>
        <ErrorState
          message={
            error ??
            tr("No se pudo cargar la temporada.", "Could not load the season.")
          }
          onRetry={() => {
            setLoading(true);
            setError(null);
            setReloadKey((value) => value + 1);
          }}
        />
      </div>
    );
  }

  const favorite = [...projection.teams].sort(
    (a, b) => b.champion_probability - a.champion_probability,
  )[0];
  const selected = selectedTeam ?? projection.teams[0]?.team.id ?? "";
  const simulations = projection.n_sims.toLocaleString(numLocale);

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <span className="kicker">
            {tr("Panel de proyecciones", "Projection dashboard")} · LaLiga 2026/27
          </span>
          <h1 className="page-title">
            {tr("LaLiga, jugada ", "LaLiga, played ")}
            <em>{simulations}</em>
            {tr(" veces.", " times.")}
          </h1>
          <p className="page-sub">
            {tr(
              "Cada porcentaje nace de repetir la temporada entera. Mira quién manda hoy, qué rango de puntos le espera y qué puede cambiar si ajustas una fuerza o fuerzas un resultado.",
              "Every percentage comes from replaying the full season. See who leads today, what points range awaits each club, and what changes when you adjust a rating or force a result."
            )}
          </p>
        </div>
        <div className="status-row">
          <span className="chip">
            {tr("Jornada actual", "Current matchday")}{" "}
            <strong>{season.current_matchday}</strong>
          </span>
          <span className="chip chip-accent">
            {tr("Simulando desde", "Simulating from")}{" "}
            <strong>
              {tr(
                `J${startMatchday ?? season.current_matchday}`,
                `MD${startMatchday ?? season.current_matchday}`
              )}
            </strong>
          </span>
          <span className="chip">
            {tr("Jugados", "Played")} <strong>{season.played_matches}</strong> /{" "}
            {season.played_matches + season.pending_matches}
          </span>
          <span className="chip chip-accent">
            <strong>{simulations}</strong> {tr("temporadas", "seasons")}
          </span>
          {eloSource === "1950" ? (
            <span className="chip chip-accent">
              ELO <strong>{tr("histórico (1950)", "historical (1950)")}</strong>
            </span>
          ) : null}
        </div>
      </div>

      <div className="hero-grid">
        <section className="hero-copy rise">
          <span className="kicker">{tr("Lectura rápida", "Quick take")}</span>
          <h2 className="hero-headline">
            {tr("El favorito es ", "The favorite is ")}
            <span>{favorite.team.name}</span>.
          </h2>
          <p className="hero-text">
            {tr(
              "No es una promesa: es la proporción de veces que el modelo lo deja primero. La tabla de abajo combina los puntos reales con lo que aún puede pasar.",
              "Not a promise: it is the share of times the model finishes them first. The table below blends real points earned with what can still happen."
            )}
          </p>
          <div className="hero-stats">
            <div className="hero-stat">
              <strong>{formatProbability(favorite.champion_probability)}</strong>
              <span>{tr("campeón", "champion")}</span>
            </div>
            <div className="hero-stat">
              <strong>{favorite.expected_points.toFixed(0)}</strong>
              <span>{tr("puntos esperados", "expected points")}</span>
            </div>
            <div className="hero-stat">
              <strong>
                {favorite.p10_points}–{favorite.p90_points}
              </strong>
              <span>{tr("rango probable", "likely range")}</span>
            </div>
            <div className="hero-stat">
              <strong>{formatUpdatedAt(season.updated_at, locale)}</strong>
              <span>{tr("última actualización", "last updated")}</span>
            </div>
          </div>
        </section>
        <FavoriteCard season={season} projection={projection} />
      </div>

      <div
        className="controls"
        role="toolbar"
        aria-label={tr("Controles de proyección", "Projection controls")}
      >
        <span className="controls-label">{tr("Desde J", "From MD")}</span>
        <select
          className="matchday-select"
          value={startMatchday ?? season.current_matchday}
          onChange={(event) => {
            const selected = Number(event.target.value);
            changeStart(selected === season.current_matchday ? null : selected);
          }}
          aria-label={tr(
            "Jornada de inicio de la simulación",
            "Simulation start matchday"
          )}
          title={tr(
            "Se conservan los resultados reales anteriores y se simula desde esta jornada.",
            "Prior real results are kept and simulation starts from this matchday."
          )}
        >
          {Array.from(
            { length: season.total_matchdays },
            (_, index) => index + 1,
          ).map((matchday) => (
            <option key={matchday} value={matchday}>
              {matchday}
              {matchday === season.current_matchday
                ? tr(" · actual", " · current")
                : matchday === 1
                  ? tr(" · pretemporada", " · preseason")
                  : ""}
            </option>
          ))}
        </select>

        <span className="controls-label">
          {tr("Simulaciones", "Simulations")}
        </span>
        <SimSizeControl
          id="laliga-sim-size"
          value={sims}
          presets={LALIGA_SIM_PRESETS}
          maxSims={LALIGA_MAX_SIMS}
          onChange={changeSims}
        />

        <span className="controls-label">{tr("Base ELO", "Elo base")}</span>
        <div
          className="segmented"
          role="group"
          aria-label={tr("Base del cálculo ELO", "Elo calculation base")}
        >
          <button
            type="button"
            aria-pressed={eloSource === "2020"}
            onClick={() => changeEloSource("2020")}
            title={tr(
              "ELO calculado desde la temporada 2020/21",
              "Elo calculated from the 2020/21 season"
            )}
          >
            {tr("Desde 2020", "Since 2020")}
          </button>
          <button
            type="button"
            aria-pressed={eloSource === "1950"}
            onClick={() => changeEloSource("1950")}
            title={tr(
              "ELO actual del cálculo histórico acumulado desde 1950/51",
              "Current Elo from the cumulative historical series since 1950/51"
            )}
          >
            {tr("Histórico 1950", "Historical 1950")}
          </button>
        </div>

        <span className="controls-label">{tr("Métrica", "Metric")}</span>
        <div
          className="segmented"
          role="group"
          aria-label={tr("Métrica de la tabla", "Table metric")}
        >
          <button
            type="button"
            aria-pressed={metric === "champion"}
            onClick={() => setMetric("champion")}
          >
            {tr("Campeón", "Champion")}
          </button>
          <button
            type="button"
            aria-pressed={metric === "top4"}
            onClick={() => setMetric("top4")}
          >
            Top 4
          </button>
          <button
            type="button"
            aria-pressed={metric === "relegation"}
            onClick={() => setMetric("relegation")}
          >
            {tr("Descenso", "Relegation")}
          </button>
        </div>

        <span className="controls-spacer" />
        <Link
          href={eloSource === "1950" ? "/escenario?elo_source=1950" : "/escenario"}
          className="btn btn-primary"
        >
          {tr("Abrir laboratorio", "Open lab")}
        </Link>
      </div>

      <p className="controls-hint">
        {startMatchday === null
          ? tr(
              `Se conservan todos los resultados reales jugados hasta hoy (${season.played_matches} partidos); el resto se simula con el Elo actual${eloSource === "1950" ? " del cálculo histórico (desde 1950/51)" : " (desde 2020/21)"}.`,
              `All real results played so far (${season.played_matches} matches) are kept; the rest are simulated with current Elo${eloSource === "1950" ? " from the historical series (since 1950/51)" : " (since 2020/21)"}.`
            )
          : startMatchday === 1
            ? tr(
                `Proyección desde cero: no se usa ningún resultado real; todos los partidos se simulan con el Elo inicial${eloSource === "1950" ? " del histórico (desde 1950/51)" : " (desde 2020/21)"}.`,
                `Projection from scratch: no real results are used; all matches are simulated from starting Elo${eloSource === "1950" ? " from the historical series (since 1950/51)" : " (since 2020/21)"}.`
              )
            : tr(
                `Se conservan los resultados reales anteriores a la jornada ${startMatchday}; desde ahí se simula con el Elo de ese momento${eloSource === "1950" ? " (histórico desde 1950/51)" : " (desde 2020/21)"}.`,
                `Real results before matchday ${startMatchday} are kept; from there, matches are simulated using the Elo at that point${eloSource === "1950" ? " (historical since 1950/51)" : " (since 2020/21)"}.`
              )}
        {" "}
        {tr(
          `Puedes cambiar el tamaño de la simulación o introducir uno propio; ${DEFAULT_SIMS.toLocaleString("es-ES")} temporadas es el valor recomendado para móviles.`,
          `You can change the simulation size or enter a custom value; ${DEFAULT_SIMS.toLocaleString("en-US")} seasons is recommended on mobile.`
        )}
      </p>

      {STATIC_DATA ? (
        <div className="notice" style={{ marginBottom: 18 }}>
          <strong>{tr("Simulación en tu navegador.", "Running in your browser.")}</strong>
          <span>
            {tr(
              `Resultados reales actualizados el ${formatUpdatedAt(season.updated_at, "es")}. El cálculo Monte Carlo corre en tu dispositivo (${projection.elapsed_seconds.toFixed(2)} s).`,
              `Real results updated on ${formatUpdatedAt(season.updated_at, "en")}. The Monte Carlo simulation runs on your device (${projection.elapsed_seconds.toFixed(2)} s).`
            )}
          </span>
        </div>
      ) : null}

      {season.demo ? (
        <div className="notice" style={{ marginBottom: 18 }}>
          <strong>{tr("Datos de demostración.", "Demo data.")}</strong>
          <span>
            {tr(
              "Las 8 jornadas jugadas se generaron con el propio modelo para que el panel sea explorable. Al configurar ",
              "The 8 played matchdays were generated by the model so the dashboard is explorable. Once you configure "
            )}
            <code>API_FOOTBALL_KEY</code>
            {tr(
              ", el backend sustituye esta base por calendario y resultados reales.",
              ", the backend replaces this dataset with real schedules and results."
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

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">
                {tr("Tabla aumentada", "Projected table")}
              </h2>
              <span className="panel-note">
                {tr(
                  "Posición actual, proyección media y ",
                  "Current position, average projection, and "
                )}
                {metric === "champion"
                  ? tr("probabilidad de título", "title probability")
                  : metric === "top4"
                    ? tr("probabilidad de Top 4", "Top 4 probability")
                    : tr("riesgo de descenso", "relegation risk")}
                .
              </span>
            </div>
            <span className="chip">
              {tr("Ordenada por posición esperada", "Sorted by expected position")}
            </span>
          </div>
          <div className="panel-body" style={{ paddingTop: 0 }}>
            <LeagueTable
              season={season}
              projection={projection.teams}
              metric={metric}
              selectedTeam={selected}
              onSelect={setSelectedTeam}
              baseStandings={projection.base_standings}
              baseLabel={
                startMatchday == null || startMatchday >= season.current_matchday
                  ? tr("Hoy", "Now")
                  : startMatchday === 1
                    ? tr("Pretemporada", "Preseason")
                    : tr(`Hasta J${startMatchday - 1}`, `Through MD${startMatchday - 1}`)
              }
            />
          </div>
        </section>

        <div className="side-stack">
          <TitleRace teams={projection.teams} />
          <Fixtures season={season} predictions={projection.match_predictions} />
        </div>
      </div>

      <Heatmap teams={projection.teams} />

      <div className="section-gap">
        <PointsDistribution
          teams={projection.teams}
          selectedTeam={selected}
          onSelect={setSelectedTeam}
        />
      </div>

      <div className="section-gap">
        <section className="panel">
          <div className="panel-body" style={{ display: "grid", gap: 10 }}>
            <span className="kicker">{tr("Cómo leerlo", "How to read it")}</span>
            <p className="lead">
              {tr(
                "Una probabilidad del 30% no significa que ocurrirá tres de cada diez veces en la realidad: significa que ocurrió en el 30% de las temporadas simuladas con los datos y el modelo actuales. Si dos equipos terminan con los mismos puntos, el desempate aplica los puntos de los duelos directos y, si persiste la igualdad, un sorteo neutral.",
                "A 30% probability does not mean it will happen three out of ten times in reality: it means it happened in 30% of simulated seasons under the current data and model. If two teams finish level on points, head-to-head points break the tie, followed by a neutral draw if still level."
              )}
            </p>
            <div className="page-actions">
              <Link href="/evolucion" className="link-arrow">
                {tr(
                  "Ver la evolución jornada a jornada",
                  "View matchday-by-matchday evolution"
                )}
              </Link>
              <Link href="/metodologia" className="link-arrow">
                {tr("Ver el método completo", "Read the full methodology")}
              </Link>
              <Link href="/escenario" className="link-arrow">
                {tr("Probar un escenario", "Try a scenario")}
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
