"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { STATIC_DATA } from "@/lib/api";
import { getChampionsProjection } from "@/lib/champions-api";
import {
  CHAMPIONS_MAX_SIMS_API,
  CHAMPIONS_MAX_SIMS_BROWSER,
  CHAMPIONS_SIM_PRESETS,
  DEFAULT_SIMS,
  type SimulationProgress,
} from "@/lib/sim-config";
import type { ChampionsProjectionPayload } from "@/lib/champions-types";
import type { Mode } from "@/lib/types";
import { formatProbability } from "@/lib/format";
import { useLocale } from "@/lib/i18n";
import { sortRowsBy, useTableSort } from "@/lib/use-table-sort";
import { ErrorState, LoadingState } from "@/components/States";
import { ProbabilityBar } from "@/components/ProbabilityBar";
import {
  SimSizeControl,
  SimulationProgressNotice,
} from "@/components/SimSizeControl";
import { SortableTh } from "@/components/SortableTh";
import { TeamBadge } from "@/components/TeamBadge";
import { TeamCrest } from "@/components/TeamCrest";
import { PlayoffBracket } from "@/components/champions/PlayoffBracket";

const SIMULATION_MODE: Mode = "1x2";

export function PlayoffForecast() {
  const { locale, tr } = useLocale();
  const numberLocale = locale === "en" ? "en-US" : "es-ES";
  const [projection, setProjection] =
    useState<ChampionsProjectionPayload | null>(null);
  const [sims, setSims] = useState<number>(DEFAULT_SIMS);
  const [simulating, setSimulating] = useState(false);
  const [jobMessage, setJobMessage] = useState<string | null>(null);
  const [jobProgress, setJobProgress] = useState<SimulationProgress | null>(
    null,
  );
  type PlayoffSortKey =
    | "team"
    | "playoff"
    | "playoff_win"
    | "round_of_16"
    | "opponent";
  const { sort, toggleSort } = useTableSort<PlayoffSortKey>(null, "desc");
  const [error, setError] = useState<string | null>(null);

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
              `Simulando ${nextSims.toLocaleString("es-ES")} eliminatorias en tu navegador…`,
              `Simulating ${nextSims.toLocaleString("en-US")} play-off ties in your browser…`,
            )
          : tr(
              `Simulando ${nextSims.toLocaleString("es-ES")} eliminatorias en el servidor…`,
              `Simulating ${nextSims.toLocaleString("en-US")} play-off ties on the server…`,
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

    getChampionsProjection(
      sims,
      SIMULATION_MODE,
      controller.signal,
      showProgress
        ? (progress) => {
            if (!controller.signal.aborted) setJobProgress(progress);
          }
        : undefined,
    )
      .then((payload) => {
        if (controller.signal.aborted) return;
        setProjection(payload);
        previousSimsRef.current = payload.n_sims;
        setSimulating(false);
        setJobProgress(null);
        if (showProgress) {
          setJobMessage(
            tr(
              `Listo: ${payload.n_sims.toLocaleString("es-ES")} simulaciones en ${payload.elapsed_seconds.toFixed(2)} s.`,
              `Done: ${payload.n_sims.toLocaleString("en-US")} simulations in ${payload.elapsed_seconds.toFixed(2)} s.`,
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
        }
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sims]);

  if (error) {
    return (
      <div className="container">
        <ErrorState message={error} />
      </div>
    );
  }

  if (!projection) {
    return (
      <div className="container">
        <LoadingState
          title={tr("Simulando el playoff", "Simulating play-offs")}
          note={tr(
            "Cruzando posiciones 9-24 y resolviendo las eliminatorias.",
            "Pairing positions 9–24 and resolving two-legged ties.",
          )}
        />
      </div>
    );
  }

  const byId = new Map(projection.teams.map((item) => [item.team.id, item]));
  const playoffTeams = [...projection.teams]
    .sort((a, b) => b.playoff_win_probability - a.playoff_win_probability)
    .filter((item) => item.playoff_probability > 0);

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <span className="kicker">
            {tr("Previsión · playoff 9-24", "Forecast · play-offs 9–24")}
          </span>
          <h1 className="page-title">
            {tr("El camino a", "The road to the")}{" "}
            <em>{tr("octavos", "Round of 16")}</em>.
          </h1>
          <p className="page-sub">
            {tr(
              "Los puestos 9-24 juegan una eliminatoria a dos partidos. El mejor clasificado cierra en casa. Sin goles fuera: si persiste el empate, prórroga y penaltis.",
              "Positions 9–24 play a two-legged knockout tie. The higher-ranked team hosts the second leg. No away-goals rule: if still tied, extra time and penalties.",
            )}
          </p>
        </div>
        <span className="chip">
          {projection.n_sims.toLocaleString(numberLocale)}{" "}
          {tr("simulaciones", "simulations")}
        </span>
      </div>

      <div
        className="controls"
        role="toolbar"
        aria-label={tr("Controles de playoff", "Play-offs controls")}
      >
        <span className="controls-label">
          {tr("Simulaciones", "Simulations")}
        </span>
        <SimSizeControl
          id="playoff-sim-size"
          value={sims}
          presets={CHAMPIONS_SIM_PRESETS}
          maxSims={maxSims}
          onChange={changeSims}
        />
      </div>

      {jobMessage ? (
        <SimulationProgressNotice
          message={jobMessage}
          progress={jobProgress}
          running={simulating}
          onCancel={simulating ? cancelRun : undefined}
        />
      ) : null}

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">
              {tr("Llaves 9-24 y octavos", "9–24 bracket & Round of 16")}
            </h2>
            <span className="panel-note">
              {tr(
                "Cada eliminatoria y el cruce proyectado del cabeza de serie que le toca en octavos.",
                "Each play-off tie and the projected Round of 16 matchup against its paired seed.",
              )}
            </span>
          </div>
          <span className="chip">{tr("Ida y vuelta", "Two legs")}</span>
        </div>
        <div className="panel-body">
          <PlayoffBracket projection={projection} />
        </div>
      </section>

      <div className="section-gap">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">
                {tr("Probabilidad de avanzar", "Probability of advancing")}
              </h2>
              <span className="panel-note">
                {tr(
                  "Primero la probabilidad de jugar el playoff y después la de ganarlo.",
                  "First the probability of reaching the play-offs, then winning the tie.",
                )}
              </span>
            </div>
          </div>
          <div className="panel-body" style={{ paddingTop: 0 }}>
            <div className="table-wrap">
              <table className="league-table champions-table">
                <thead>
                  <tr>
                    <SortableTh column="team" sort={sort} onSort={toggleSort} initialDirection="asc">
                      {tr("Equipo", "Team")}
                    </SortableTh>
                    <SortableTh column="playoff" sort={sort} onSort={toggleSort}>
                      {tr("Jugar playoff", "Play-offs")}
                    </SortableTh>
                    <SortableTh column="playoff_win" sort={sort} onSort={toggleSort}>
                      {tr("Ganar playoff", "Win play-off")}
                    </SortableTh>
                    <SortableTh column="round_of_16" sort={sort} onSort={toggleSort}>
                      {tr("Octavos", "Round of 16")}
                    </SortableTh>
                    <SortableTh column="opponent" sort={sort} onSort={toggleSort}>
                      {tr("Rival más probable", "Most likely opponent")}
                    </SortableTh>
                  </tr>
                </thead>
                <tbody>
                  {sortRowsBy(playoffTeams, sort, (item, key) => {
                    switch (key) {
                      case "team":
                        return item.team.name;
                      case "playoff":
                        return item.playoff_probability;
                      case "playoff_win":
                        return item.playoff_win_probability;
                      case "round_of_16":
                        return item.round_of_16_probability;
                      case "opponent": {
                        const top = Object.entries(item.opponent_probabilities).sort(
                          (a, b) => b[1] - a[1],
                        )[0];
                        return top ? top[1] : null;
                      }
                    }
                  }).map((item) => {
                    const [opponentId, probability] =
                      Object.entries(item.opponent_probabilities)
                        .sort((a, b) => b[1] - a[1])
                        .slice(0, 1)[0] ?? [];
                    const opponent = opponentId
                      ? byId.get(opponentId)?.team
                      : null;
                    return (
                      <tr key={item.team.id}>
                        <td className="team-cell">
                          <TeamBadge team={item.team} />
                        </td>
                        <td className="num">
                          <ProbabilityBar
                            value={item.playoff_probability}
                            tone="accent"
                          />
                          <span className="prob-label">
                            {formatProbability(item.playoff_probability)}
                          </span>
                        </td>
                        <td className="num">
                          <ProbabilityBar
                            value={item.playoff_win_probability}
                            tone="good"
                          />
                          <span className="prob-label">
                            {formatProbability(item.playoff_win_probability)}
                          </span>
                        </td>
                        <td className="num">
                          <ProbabilityBar
                            value={item.round_of_16_probability}
                            tone="good"
                          />
                          <span className="prob-label">
                            {formatProbability(item.round_of_16_probability)}
                          </span>
                        </td>
                        <td className="num champions-opponent">
                          {opponent && probability ? (
                            <>
                              <TeamCrest team={opponent} size={14} />
                              {opponent.short_name}{" "}
                              <span className="muted">
                                {formatProbability(probability)}
                              </span>
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      <div className="section-gap">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">
                {tr("Emparejamientos más probables", "Most likely matchups")}
              </h2>
              <span className="panel-note">
                {tr(
                  "Combinaciones de mejor y peor clasificado que más veces aparecen en las simulaciones.",
                  "Higher- vs lower-ranked pairings that appear most frequently across simulations.",
                )}
              </span>
            </div>
          </div>
          <div className="panel-body champions-matchups">
            {projection.playoff.matchups.slice(0, 8).map((matchup) => (
              <div
                className="champions-matchup"
                key={`${matchup.better_id}-${matchup.worse_id}`}
              >
                <div className="champions-matchup-teams">
                  {matchup.better_team ? (
                    <TeamBadge team={matchup.better_team} short />
                  ) : null}
                  <span className="muted">vs</span>
                  {matchup.worse_team ? (
                    <TeamBadge team={matchup.worse_team} short />
                  ) : null}
                </div>
                <strong>{formatProbability(matchup.probability)}</strong>
              </div>
            ))}
            {projection.playoff.matchups.length === 0 ? (
              <p className="muted">
                {tr(
                  "No hay emparejamientos con probabilidad suficiente.",
                  "No matchups with sufficient probability.",
                )}
              </p>
            ) : null}
          </div>
        </section>
      </div>

      <div className="section-gap">
        <section className="panel method-card">
          <h2>{tr("Cómo se resuelve", "How ties are decided")}</h2>
          <p>
            {tr(
              "Cada eliminatoria se juega a dos partidos. El equipo mejor clasificado recibe en la vuelta. Si el agregado queda empatado, se simulan 30 minutos de prórroga con los goles esperados reducidos a un tercio; si sigue el empate, los penaltis se resuelven al 50%.",
              "Each tie is played over two legs, with the higher-ranked team hosting the second leg. If aggregate scores are level, 30 minutes of extra time are simulated with expected goals reduced to one third; if still tied, penalties are decided 50/50.",
            )}
          </p>
          <p>
            {tr(
              "La probabilidad de octavos de cada equipo es la de acabar entre los ocho primeros más la de jugar el playoff y ganarlo.",
              "Each team's Round of 16 probability is the probability of finishing in the top 8 plus the probability of playing and winning the knockout play-off.",
            )}
          </p>
        </section>
      </div>
    </div>
  );
}
