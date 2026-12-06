"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { getProjection, getSeason, postScenario, STATIC_DATA } from "@/lib/api";
import {
  DEFAULT_SIMS,
  LALIGA_MAX_SIMS,
  LALIGA_SIM_PRESETS,
  LALIGA_SYNC_API_LIMIT,
  type SimulationProgress,
} from "@/lib/sim-config";
import type {
  Outcome,
  ProjectionPayload,
  SeasonPayload,
} from "@/lib/types";
import {
  DEFAULT_SCENARIO,
  buildScenarioParams,
  modelParamDefaults,
  parseScenario,
  type ScenarioState,
} from "@/lib/scenario";
import {
  deltaTone,
  formatProbability,
  formatSignedPoints,
  formatSignedProbability,
} from "@/lib/format";
import { useLocale } from "@/lib/i18n";
import { ErrorState, LoadingState } from "@/components/States";
import { PointsDistribution } from "@/components/PointsDistribution";
import {
  SimSizeControl,
  SimulationProgressNotice,
} from "@/components/SimSizeControl";
import { TeamBadge } from "@/components/TeamBadge";
import { SortableTh } from "@/components/SortableTh";
import { sortRowsBy, useTableSort } from "@/lib/use-table-sort";

export function ScenarioLab() {
  const { locale, tr } = useLocale();
  const numLocale = locale === "en" ? "en-US" : "es-ES";
  const router = useRouter();
  const searchParams = useSearchParams();
  const hasExplicitStartRef = useRef(searchParams.has("start"));
  const [state, setState] = useState<ScenarioState>(() =>
    parseScenario(new URLSearchParams(searchParams.toString())),
  );
  const [season, setSeason] = useState<SeasonPayload | null>(null);
  const [baseline, setBaseline] = useState<ProjectionPayload | null>(null);
  const [result, setResult] = useState<ProjectionPayload | null>(null);
  const [selectedTeam, setSelectedTeam] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [runProgress, setRunProgress] = useState<SimulationProgress | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  type ScenarioSortKey =
    | "team"
    | "base_champion"
    | "champion"
    | "delta_champion"
    | "base_top4"
    | "top4"
    | "delta_top4"
    | "relegation"
    | "expected_points"
    | "delta_points";
  const { sort: tableSort, toggleSort: toggleTableSort } =
    useTableSort<ScenarioSortKey>(null, "desc");

  const maxSims = STATIC_DATA ? LALIGA_MAX_SIMS : LALIGA_SYNC_API_LIMIT;
  const baselineSims = Math.min(state.sims, 25_000);

  useEffect(() => {
    const controller = new AbortController();
    getSeason(controller.signal)
      .then(async (seasonPayload) => {
        if (controller.signal.aborted) return;
        setSeason(seasonPayload);
        if (!hasExplicitStartRef.current) {
          hasExplicitStartRef.current = true;
          if (state.startMatchday !== seasonPayload.current_matchday) {
            setState((current) => ({
              ...current,
              startMatchday: seasonPayload.current_matchday,
            }));
            return;
          }
        }
        const effectiveStart =
          state.startMatchday === seasonPayload.current_matchday
            ? null
            : state.startMatchday;
        const baselinePayload = await getProjection(
          state.mode,
          baselineSims,
          effectiveStart,
          controller.signal,
          undefined,
          42,
          state.eloSource,
        );
        if (controller.signal.aborted) return;
        setBaseline(baselinePayload);
        setSelectedTeam(
          (current) => current ?? baselinePayload.teams[0]?.team.id ?? null,
        );
        setLoading(false);
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return;
        setLoadError(
          caught instanceof Error
            ? caught.message
            : tr("Error inesperado", "Unexpected error")
        );
        setLoading(false);
      });
    return () => controller.abort();
  }, [state.mode, state.startMatchday, state.eloSource, baselineSims, reloadKey]);

  const hasChanges = useMemo(() => {
    return (
      Object.keys(state.elo).length > 0 ||
      Object.keys(state.forced).length > 0 ||
      state.homeAdvantage !== null ||
      state.nu !== null ||
      state.sims !== baselineSims
    );
  }, [state, baselineSims]);

  const effectiveStart =
    season && state.startMatchday === season.current_matchday
      ? null
      : state.startMatchday;

  useEffect(() => {
    if (
      !season ||
      !baseline ||
      baseline.mode !== state.mode ||
      baseline.start_matchday !== effectiveStart
    ) {
      return;
    }

    const params = buildScenarioParams(state);
    const url = `/escenario?${params.toString()}`;
    if (!hasChanges) {
      router.replace(url, { scroll: false });
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setRunning(true);
      setRunError(null);
      setRunProgress(
        state.sims >= 20_000
          ? {
              completed: 0,
              total: state.sims,
              progress: 0,
              elapsedSeconds: 0,
            }
          : null,
      );
      try {
        const payload = await postScenario(
          {
            mode: state.mode,
            sims: state.sims,
            seed: 42,
            start_matchday: effectiveStart,
            elo_source: state.eloSource,
            elo_delta: state.elo,
            forced_results: state.forced,
            ...(state.homeAdvantage !== null
              ? { home_advantage: state.homeAdvantage }
              : {}),
            ...(state.nu !== null ? { nu: state.nu } : {}),
          },
          controller.signal,
          state.sims >= 20_000
            ? (progress) => {
                if (!controller.signal.aborted) setRunProgress(progress);
              }
            : undefined,
        );
        setResult(payload);
        router.replace(url, { scroll: false });
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") return;
        setRunError(
          caught instanceof Error
            ? caught.message
            : tr("Error inesperado", "Unexpected error")
        );
      } finally {
        setRunning(false);
        setRunProgress(null);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [state, hasChanges, season, baseline, router]);

  const activeResult =
    result?.mode === state.mode &&
    result?.start_matchday === effectiveStart &&
    result?.n_sims === state.sims
      ? result
      : null;
  const activeBaseline =
    baseline?.mode === state.mode &&
    baseline?.start_matchday === effectiveStart
      ? baseline
      : null;
  const displayResult = hasChanges ? activeResult : activeBaseline;
  const isRunning = running && hasChanges;

  const teamMap = useMemo(
    () => new Map((season?.teams ?? []).map((team) => [team.id, team])),
    [season],
  );

  const modelDefaults = useMemo(
    () => (season ? modelParamDefaults(season.model) : null),
    [season],
  );

  const baselineMap = useMemo(
    () =>
      new Map(
        (activeBaseline?.teams ?? []).map((team) => [team.team.id, team]),
      ),
    [activeBaseline],
  );

  const projectionTeams = useMemo(
    () => displayResult?.teams ?? activeBaseline?.teams ?? [],
    [displayResult, activeBaseline],
  );
  const sortedProjectionTeams = useMemo(
    () =>
      sortRowsBy(projectionTeams, tableSort, (team, key) => {
        const base = baselineMap.get(team.team.id);
        switch (key) {
          case "team":
            return team.team.name;
          case "base_champion":
            return base?.champion_probability ?? null;
          case "champion":
            return team.champion_probability;
          case "delta_champion":
            return team.champion_probability - (base?.champion_probability ?? 0);
          case "base_top4":
            return base?.top4_probability ?? null;
          case "top4":
            return team.top4_probability;
          case "delta_top4":
            return team.top4_probability - (base?.top4_probability ?? 0);
          case "relegation":
            return team.relegation_probability;
          case "expected_points":
            return team.expected_points;
          case "delta_points":
            return team.expected_points - (base?.expected_points ?? 0);
        }
      }),
    [projectionTeams, tableSort, baselineMap],
  );
  const currentFavorite = [...projectionTeams].sort(
    (a, b) => b.champion_probability - a.champion_probability,
  )[0];

  const movers = useMemo(() => {
    return projectionTeams
      .map((team) => {
        const base = baselineMap.get(team.team.id);
        return {
          team,
          delta: team.champion_probability - (base?.champion_probability ?? 0),
        };
      })
      .sort((a, b) => b.delta - a.delta);
  }, [projectionTeams, baselineMap]);

  const riser = movers[0];
  const faller = movers[movers.length - 1];
  const selected = selectedTeam ?? projectionTeams[0]?.team.id ?? "";
  const selectedProjection = projectionTeams.find(
    (team) => team.team.id === selected,
  );

  function updateElo(teamId: string, value: number) {
    setState((current) => ({
      ...current,
      elo: { ...current.elo, [teamId]: value },
    }));
  }

  function toggleForced(matchId: string, outcome: Outcome) {
    setState((current) => {
      const forced = { ...current.forced };
      if (forced[matchId] === outcome) {
        delete forced[matchId];
      } else {
        forced[matchId] = outcome;
      }
      return { ...current, forced };
    });
  }

  function resetScenario() {
    setState((current) => ({
      ...DEFAULT_SCENARIO,
      startMatchday: current.startMatchday,
    }));
    setResult(baseline);
    setShareMessage(null);
    router.replace(`/escenario?start=${state.startMatchday}`, { scroll: false });
  }

  async function copyShareLink() {
    const params = buildScenarioParams(state);
    const url = `${window.location.origin}/escenario?${params.toString()}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareMessage(
        tr(
          "Enlace copiado. Al abrirlo se reconstruye este escenario.",
          "Link copied. Opening it rebuilds this scenario."
        ),
      );
    } catch {
      setShareMessage(
        tr(
          "No se pudo copiar automáticamente. Copia la barra de direcciones.",
          "Could not copy automatically. Copy the address bar URL."
        ),
      );
    }
  }

  if (loading && !season) {
    return (
      <div className="container">
        <div className="page-head">
          <div>
            <span className="kicker">{tr("Laboratorio", "Lab")}</span>
            <h1 className="page-title">{tr("Escenarios.", "Scenarios.")}</h1>
          </div>
        </div>
        <LoadingState
          title={tr("Cargando el laboratorio", "Loading the lab")}
          note={tr(
            "Preparando la temporada y la proyección base.",
            "Preparing the season and baseline projection."
          )}
        />
      </div>
    );
  }

  if (loadError || !season || !baseline) {
    return (
      <div className="container">
        <div className="page-head">
          <div>
            <span className="kicker">{tr("Laboratorio", "Lab")}</span>
            <h1 className="page-title">{tr("Escenarios.", "Scenarios.")}</h1>
          </div>
        </div>
        <ErrorState
          message={
            loadError ??
            tr("No se pudo cargar el laboratorio.", "Could not load the lab.")
          }
          onRetry={() => {
            setLoading(true);
            setLoadError(null);
            setReloadKey((value) => value + 1);
          }}
        />
      </div>
    );
  }

  const currentMatches =
    baseline.match_predictions
      .filter((prediction) => prediction.matchday === season.current_matchday)
      .slice(0, 10) ?? [];

  const effectiveModel = modelDefaults ?? {
    homeAdvantage: 60,
    nu: 0.9,
  };
  const homeAdvantage = state.homeAdvantage ?? effectiveModel.homeAdvantage;
  const nu = state.nu ?? effectiveModel.nu;

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <span className="kicker">
            {tr("Laboratorio de escenarios", "Scenario lab")}
          </span>
          <h1 className="page-title">
            {tr("¿Y si cambia ", "What if ")}
            <em>{tr("algo", "something")}</em>
            {tr("?", " changes?")}
          </h1>
          <p className="page-sub">
            {tr(
              "Ajusta la fuerza de un equipo o fuerza un resultado de la próxima jornada. La tabla se recalcula en tu navegador y compara cada cambio contra la proyección base.",
              "Adjust a team's strength or force a result in the next matchday. The table recalculates in your browser and compares every change against the baseline projection."
            )}
          </p>
        </div>
        <div className="status-row">
          <span className="chip">
            {tr("Base J", "Base MD")}
            <strong>{state.startMatchday}</strong> ·{" "}
            {baselineSims.toLocaleString(numLocale)} sims
            {state.eloSource === "1950" ? " · ELO 1950" : ""}
          </span>
          <span className={`chip ${running ? "chip-accent" : ""}`}>
            {running
              ? tr("Recalculando…", "Recalculating…")
              : hasChanges
                ? tr("Escenario activo", "Active scenario")
                : tr("Sin cambios", "No changes")}
          </span>
          <Link href="/" className="btn">
            {tr("Volver al panel", "Back to dashboard")}
          </Link>
        </div>
      </div>

      <div className="scenario-layout">
        <aside className="panel scenario-controls">
          <div className="control-block">
            <h3>{tr("Simulaciones", "Simulations")}</h3>
            <p className="control-hint">
              {tr(
                `Por defecto ${DEFAULT_SIMS.toLocaleString("es-ES")} para responder rápido en móviles. Sube el tamaño o escribe uno propio para mayor precisión.`,
                `Defaults to ${DEFAULT_SIMS.toLocaleString("en-US")} for fast response on mobile. Increase the size or enter a custom value for higher precision.`
              )}
            </p>
            <SimSizeControl
              id="scenario-sim-size"
              variant="panel"
              value={state.sims}
              presets={LALIGA_SIM_PRESETS}
              maxSims={maxSims}
              onChange={(nextSims) =>
                setState((current) => ({ ...current, sims: nextSims }))
              }
            />
          </div>

          <div className="control-block">
            <h3>{tr("Base del ELO", "Elo base")}</h3>
            <p className="control-hint">
              {tr(
                "Elige si la simulación parte del ELO calculado desde 2020/21 o del ELO actual acumulado desde 1950/51.",
                "Choose whether the simulation starts from Elo calculated since 2020/21 or cumulative historical Elo since 1950/51."
              )}
            </p>
            <div
              className="segmented"
              role="group"
              aria-label={tr("Base del cálculo ELO", "Elo calculation base")}
            >
              <button
                type="button"
                aria-pressed={state.eloSource === "2020"}
                onClick={() =>
                  setState((current) => ({ ...current, eloSource: "2020" }))
                }
              >
                {tr("Desde 2020", "Since 2020")}
              </button>
              <button
                type="button"
                aria-pressed={state.eloSource === "1950"}
                onClick={() =>
                  setState((current) => ({ ...current, eloSource: "1950" }))
                }
              >
                {tr("Histórico 1950", "Historical 1950")}
              </button>
            </div>
          </div>

          <div className="control-block">
            <h3>{tr("Jornada de inicio", "Start matchday")}</h3>
            <p className="control-hint">
              {tr(
                "Conserva los resultados reales anteriores a esta jornada y simula desde aquí. La jornada 1 equivale a una proyección de pretemporada.",
                "Keeps real results before this matchday and simulates from here. Matchday 1 is equivalent to a preseason projection."
              )}
            </p>
            <select
              className="control-select"
              value={state.startMatchday}
              onChange={(event) =>
                setState((current) => ({
                  ...current,
                  startMatchday: Number(event.target.value),
                }))
              }
              aria-label={tr(
                "Jornada de inicio del escenario",
                "Scenario start matchday"
              )}
            >
              {Array.from(
                { length: season.total_matchdays },
                (_, index) => index + 1,
              ).map((matchday) => (
                <option key={matchday} value={matchday}>
                  {tr("Jornada", "Matchday")} {matchday}
                  {matchday === season.current_matchday
                    ? tr(" · actual", " · current")
                    : matchday === 1
                      ? tr(" · pretemporada", " · preseason")
                      : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="control-block">
            <h3>{tr("Fuerza por equipo", "Team strength")}</h3>
            <p className="control-hint">
              {tr(
                "Mueve el Elo de cada equipo. +100 lo hace claramente más fuerte; −100, más débil. Los cambios se aplican al instante tras una pausa breve.",
                "Adjust each team's Elo. +100 makes them clearly stronger; −100 weaker. Changes apply automatically after a short pause."
              )}
            </p>
            <div className="slider-list">
              {season.teams.map((team) => {
                const value = state.elo[team.id] ?? 0;
                return (
                  <div className="slider-row" key={team.id}>
                    <label htmlFor={`elo-${team.id}`} title={team.name}>
                      {team.short_name}
                    </label>
                    <input
                      id={`elo-${team.id}`}
                      type="range"
                      min={-200}
                      max={200}
                      step={5}
                      value={value}
                      onChange={(event) =>
                        updateElo(team.id, Number(event.target.value))
                      }
                      aria-valuetext={`${value > 0 ? "+" : ""}${value} Elo`}
                    />
                    <output htmlFor={`elo-${team.id}`}>
                      {value > 0 ? "+" : ""}
                      {value}
                    </output>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="control-block">
            <h3>
              {tr(
                `Forzar jornada ${season.current_matchday}`,
                `Force matchday ${season.current_matchday}`
              )}
            </h3>
            <p className="control-hint">
              {tr(
                "Elige un resultado y el modelo simulará el resto de la temporada desde ahí. Vuelve a pulsar para quitarlo.",
                "Pick a result and the model will simulate the rest of the season from there. Click again to clear."
              )}
            </p>
            <div className="force-list">
              {currentMatches.map((prediction) => {
                const home = teamMap.get(prediction.home_id);
                const away = teamMap.get(prediction.away_id);
                if (!home || !away) return null;
                const forced = state.forced[prediction.match_id];
                return (
                  <div className="force-match" key={prediction.match_id}>
                    <div className="force-teams">
                      <span>{home.short_name}</span>
                      <span className="vs">vs</span>
                      <span>{away.short_name}</span>
                    </div>
                    <div
                      className="force-buttons"
                      role="group"
                      aria-label={tr(
                        `${home.name} contra ${away.name}`,
                        `${home.name} vs ${away.name}`
                      )}
                    >
                      <button
                        type="button"
                        aria-pressed={forced === "H"}
                        onClick={() => toggleForced(prediction.match_id, "H")}
                        title={tr(`Gana ${home.name}`, `${home.name} win`)}
                      >
                        1
                      </button>
                      <button
                        type="button"
                        aria-pressed={forced === "D"}
                        onClick={() => toggleForced(prediction.match_id, "D")}
                        title={tr("Empate", "Draw")}
                      >
                        X
                      </button>
                      <button
                        type="button"
                        aria-pressed={forced === "A"}
                        onClick={() => toggleForced(prediction.match_id, "A")}
                        title={tr(`Gana ${away.name}`, `${away.name} win`)}
                      >
                        2
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <details className="advanced">
            <summary>{tr("Ajustes avanzados", "Advanced settings")}</summary>
            <div className="advanced-body">
              <div className="slider-row">
                <label htmlFor="home-advantage">{tr("Local", "Home")}</label>
                <input
                  id="home-advantage"
                  type="range"
                  min={0}
                  max={120}
                  step={5}
                  value={homeAdvantage}
                  onChange={(event) =>
                    setState((current) => ({
                      ...current,
                      homeAdvantage: Number(event.target.value),
                    }))
                  }
                />
                <output htmlFor="home-advantage">
                  {homeAdvantage.toFixed(0)}
                </output>
              </div>
              <div className="slider-row">
                <label htmlFor="nu">{tr("Empate", "Draw")}</label>
                <input
                  id="nu"
                  type="range"
                  min={0.2}
                  max={2}
                  step={0.05}
                  value={nu}
                  onChange={(event) =>
                    setState((current) => ({
                      ...current,
                      nu: Number(event.target.value),
                    }))
                  }
                />
                <output htmlFor="nu">{nu.toFixed(2)}</output>
              </div>
            </div>
          </details>

          <div className="control-block">
            <div className="page-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={copyShareLink}
              >
                {tr("Compartir escenario", "Share scenario")}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={resetScenario}
              >
                {tr("Restablecer", "Reset")}
              </button>
            </div>
            {shareMessage ? (
              <p
                className="control-hint"
                style={{ marginTop: 10, marginBottom: 0 }}
                role="status"
              >
                {shareMessage}
              </p>
            ) : null}
          </div>
        </aside>

        <div className="scenario-main">
          {!activeBaseline ? (
            <div className="notice" role="status" aria-live="polite">
              <strong>{tr("Actualizando base.", "Updating baseline.")}</strong>
              <span>
                {tr(
                  `Calculando la proyección desde la jornada ${state.startMatchday}…`,
                  `Calculating projection from matchday ${state.startMatchday}…`
                )}
              </span>
            </div>
          ) : null}

          {isRunning && runProgress ? (
            <SimulationProgressNotice
              message={tr(
                `Recalculando ${state.sims.toLocaleString("es-ES")} temporadas…`,
                `Recalculating ${state.sims.toLocaleString("en-US")} seasons…`
              )}
              progress={runProgress}
              running
            />
          ) : null}

          {runError ? (
            <div className="notice" role="alert">
              <strong>
                {tr(
                  "El escenario no se pudo recalcular.",
                  "Could not recalculate scenario."
                )}
              </strong>
              <span>{runError}</span>
            </div>
          ) : null}

          <div className="summary-grid">
            <div className="summary-card">
              <span>{tr("Favorito del escenario", "Scenario favorite")}</span>
              <strong>
                {currentFavorite
                  ? formatProbability(currentFavorite.champion_probability)
                  : "—"}
              </strong>
              <small>{currentFavorite?.team.name ?? tr("Sin datos", "No data")}</small>
            </div>
            <div className="summary-card">
              <span>{tr("Mayor subida", "Biggest riser")}</span>
              <strong style={{ color: "var(--good)" }}>
                {riser ? formatSignedProbability(riser.delta) : "—"}
              </strong>
              <small>{riser?.team.team.name ?? tr("Sin cambios", "No changes")}</small>
            </div>
            <div className="summary-card">
              <span>{tr("Mayor caída", "Biggest faller")}</span>
              <strong style={{ color: "var(--danger)" }}>
                {faller ? formatSignedProbability(faller.delta) : "—"}
              </strong>
              <small>{faller?.team.team.name ?? tr("Sin cambios", "No changes")}</small>
            </div>
          </div>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2 className="panel-title">
                  {tr("Base vs escenario", "Baseline vs scenario")}
                </h2>
                <span className="panel-note">
                  {tr(
                    "Deltas en puntos porcentuales. Verde sube, rojo baja.",
                    "Deltas in percentage points. Green rises, red drops."
                  )}
                </span>
              </div>
              <span className={`chip ${running ? "chip-accent" : ""}`}>
                {isRunning
                  ? tr("Calculando", "Calculating")
                  : `${(displayResult?.n_sims ?? 0).toLocaleString(numLocale)} sims`}
              </span>
            </div>
            <div className="panel-body" style={{ paddingTop: 0 }}>
              <div className="table-wrap">
                <table className="league-table comparison-table">
                  <thead>
                    <tr>
                      <SortableTh column="team" sort={tableSort} onSort={toggleTableSort} initialDirection="asc">
                        {tr("Equipo", "Team")}
                      </SortableTh>
                      <SortableTh column="base_champion" sort={tableSort} onSort={toggleTableSort}>
                        {tr("Campeón base", "Base title")}
                      </SortableTh>
                      <SortableTh column="champion" sort={tableSort} onSort={toggleTableSort}>
                        {tr("Campeón esc.", "Scen. title")}
                      </SortableTh>
                      <SortableTh column="delta_champion" sort={tableSort} onSort={toggleTableSort}>
                        Δ
                      </SortableTh>
                      <SortableTh column="base_top4" sort={tableSort} onSort={toggleTableSort} className="optional">
                        {tr("Top 4 base", "Base Top 4")}
                      </SortableTh>
                      <SortableTh column="top4" sort={tableSort} onSort={toggleTableSort}>
                        {tr("Top 4 esc.", "Scen. Top 4")}
                      </SortableTh>
                      <SortableTh column="delta_top4" sort={tableSort} onSort={toggleTableSort}>
                        Δ
                      </SortableTh>
                      <SortableTh column="relegation" sort={tableSort} onSort={toggleTableSort}>
                        {tr("Descenso esc.", "Scen. rel.")}
                      </SortableTh>
                      <SortableTh column="expected_points" sort={tableSort} onSort={toggleTableSort}>
                        {tr("Pts esp.", "Exp. pts")}
                      </SortableTh>
                      <SortableTh column="delta_points" sort={tableSort} onSort={toggleTableSort}>
                        Δ pts
                      </SortableTh>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedProjectionTeams.map((team) => {
                      const base = baselineMap.get(team.team.id);
                      const deltaChampion =
                        team.champion_probability -
                        (base?.champion_probability ?? 0);
                      const deltaTop4 =
                        team.top4_probability - (base?.top4_probability ?? 0);
                      const deltaPoints =
                        team.expected_points - (base?.expected_points ?? 0);
                      return (
                        <tr key={team.team.id}>
                          <td className="team-cell">
                            <TeamBadge team={team.team} />
                          </td>
                          <td className="num">
                            {base
                              ? formatProbability(base.champion_probability)
                              : "—"}
                          </td>
                          <td className="num">
                            {formatProbability(team.champion_probability)}
                          </td>
                          <td>
                            <span
                              className={`delta ${deltaTone(deltaChampion)}`}
                            >
                              {formatSignedProbability(deltaChampion)}
                            </span>
                          </td>
                          <td className="num optional">
                            {base
                              ? formatProbability(base.top4_probability)
                              : "—"}
                          </td>
                          <td className="num">
                            {formatProbability(team.top4_probability)}
                          </td>
                          <td>
                            <span className={`delta ${deltaTone(deltaTop4)}`}>
                              {formatSignedProbability(deltaTop4)}
                            </span>
                          </td>
                          <td className="num">
                            {formatProbability(team.relegation_probability)}
                          </td>
                          <td className="num">
                            {team.expected_points.toFixed(1)}
                          </td>
                          <td>
                            <span
                              className={`delta ${
                                deltaPoints > 0.05
                                  ? "up"
                                  : deltaPoints < -0.05
                                    ? "down"
                                    : "flat"
                              }`}
                            >
                              {formatSignedPoints(deltaPoints)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {displayResult && displayResult.teams.length > 0 ? (
            <PointsDistribution
              teams={displayResult.teams}
              selectedTeam={selected}
              onSelect={setSelectedTeam}
            />
          ) : null}

          {selectedProjection ? (
            <section className="panel">
              <div className="panel-body" style={{ display: "grid", gap: 10 }}>
                <span className="kicker">
                  {tr("Detalle del escenario", "Scenario detail")}
                </span>
                <p className="lead">
                  {tr(
                    `${selectedProjection.team.name}: ${formatProbability(selectedProjection.champion_probability)} de título, ${formatProbability(selectedProjection.top4_probability)} de Top 4 y ${formatProbability(selectedProjection.relegation_probability)} de descenso. Rango de puntos ${selectedProjection.p10_points}–${selectedProjection.p90_points}.`,
                    `${selectedProjection.team.name}: ${formatProbability(selectedProjection.champion_probability)} title, ${formatProbability(selectedProjection.top4_probability)} Top 4, and ${formatProbability(selectedProjection.relegation_probability)} relegation. Points range ${selectedProjection.p10_points}–${selectedProjection.p90_points}.`
                  )}
                </p>
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
