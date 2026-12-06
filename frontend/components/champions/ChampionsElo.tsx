"use client";

import { useEffect, useMemo, useState } from "react";

import { getChampionsElo } from "@/lib/champions-api";
import type { ChampionsEloPayload } from "@/lib/champions-types";
import { deltaTone, formatElo, formatSignedPoints } from "@/lib/format";
import { useLocale } from "@/lib/i18n";
import { sortRowsBy, useTableSort } from "@/lib/use-table-sort";
import { ErrorState, LoadingState } from "@/components/States";
import { EloTimelineChart } from "@/components/EloTimelineChart";
import { SortableTh } from "@/components/SortableTh";
import { TeamBadge } from "@/components/TeamBadge";

export function ChampionsElo() {
  const { tr } = useLocale();
  const [elo, setElo] = useState<ChampionsEloPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  type ChampionsEloSortKey =
    | "position"
    | "team"
    | "elo"
    | "start_elo"
    | "delta"
    | "played";
  const { sort, toggleSort } = useTableSort<ChampionsEloSortKey>(null, "asc");

  const sortedTeams = useMemo(
    () =>
      sortRowsBy(elo?.teams ?? [], sort, (team, key) => {
        switch (key) {
          case "position":
            return team.position;
          case "team":
            return team.name;
          case "elo":
            return team.elo;
          case "start_elo":
            return team.start_elo;
          case "delta":
            return team.delta;
          case "played":
            return team.played;
        }
      }),
    [elo?.teams, sort],
  );

  useEffect(() => {
    const controller = new AbortController();
    getChampionsElo(controller.signal)
      .then(setElo)
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return;
        setError(
          caught instanceof Error
            ? caught.message
            : tr("Error inesperado", "Unexpected error"),
        );
      });
    return () => controller.abort();
  }, []);

  if (error) {
    return (
      <div className="container">
        <ErrorState message={error} />
      </div>
    );
  }

  if (!elo) {
    return (
      <div className="container">
        <LoadingState
          title={tr("Cargando ELO", "Loading ELO")}
          note={tr(
            "Recalculando ratings, replay de 5 temporadas y prior ClubElo.",
            "Recalculating ratings, 5-season replay, and ClubElo prior.",
          )}
        />
      </div>
    );
  }

  const verification = elo.verification;
  const validation = verification.params?.validation;
  const historySeasons =
    verification.history_seasons_loaded?.length ??
    verification.history_seasons ??
    0;
  const regression = Math.round(
    (verification.season_regression ?? 0.2) * 100,
  );
  const clubeloWeight = Math.round(
    (verification.clubelo_prior_weight ?? 0.75) * 100,
  );
  const clubeloText = verification.clubelo_prior
    ? tr(
        ` y prior ClubElo del ${clubeloWeight} %`,
        ` and a ${clubeloWeight}% ClubElo prior`,
      )
    : "";
  const historyChip =
    verification.history_complete === true
      ? {
          label: tr("histórico completo", "full history"),
          className: "chip chip-good",
        }
      : verification.history_complete === false
        ? {
            label: tr("histórico parcial", "partial history"),
            className: "chip chip-danger",
          }
        : {
            label: tr("histórico sin verificar", "unverified history"),
            className: "chip",
          };

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <span className="kicker">ELO · Champions League</span>
          <h1 className="page-title">
            {tr("La fuerza de los", "The strength of the")} <em>36</em>.
          </h1>
          <p className="page-sub">
            {tr(
              `Rating reconstruido con el replay de las últimas 5 temporadas (2021/22–2025/26), regresión del ${regression} %${clubeloText} al inicio de cada temporada. Los partidos de 2026/27 ya jugados se aplican después.`,
              `Rating rebuilt by replaying the last 5 seasons (2021/22–2025/26), with ${regression}% regression${clubeloText} at the start of each season. Matches already played in 2026/27 are applied afterwards.`,
            )}
          </p>
        </div>
        <div className="status-row">
          <span className="chip">
            {tr("Fuente", "Source")} <strong>{elo.source}</strong>
          </span>
          <span className="chip">
            Replay{" "}
            <strong>
              {verification.history_matches_applied ??
                verification.matches_applied ??
                0}
            </strong>
            /
            {verification.history_matches_total ??
              verification.matches_total ??
              0}
          </span>
          <span className="chip">
            {tr("Temporadas", "Seasons")} <strong>{historySeasons}</strong>
          </span>
          <span className="chip">
            {tr("Semilla", "Seed")}{" "}
            <strong>{verification.seed_source ?? "—"}</strong>
          </span>
          {verification.clubelo_prior ? (
            <span className="chip">
              {tr("Prior ClubElo", "ClubElo prior")}{" "}
              <strong>{clubeloWeight}%</strong>
            </span>
          ) : null}
          <span className="chip">
            {tr("Regresión", "Regression")} <strong>{regression}%</strong>
          </span>
        </div>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">
              {tr("Verificación del replay", "Replay verification")}
            </h2>
            {verification.history_start ? (
              <span className="panel-note">
                {tr("Histórico:", "History:")} {verification.history_start}–
                {verification.history_end ?? "—"} ·{" "}
                {tr("equipos históricos", "historical teams")}{" "}
                {verification.teams_resolved ?? 0}/
                {verification.teams_total ?? 0}
              </span>
            ) : null}
          </div>
          <span className={historyChip.className}>
            {historyChip.label}
          </span>
        </div>
        <div className="panel-body">
          <div className="elo-verification-summary">
            <span className="chip">
              {tr("Jugados", "Played")}{" "}
              <strong>{verification.current_matches_played ?? 0}</strong>/
              {verification.current_matches_total ?? 0}
            </span>
            <span className="chip">
              {tr("Sin marcador", "No score")}{" "}
              <strong>{verification.matches_without_score ?? 0}</strong>
            </span>
            {verification.clubelo_prior ? (
              <span className="chip">
                ClubElo{" "}
                <strong>{verification.clubelo_teams_matched ?? 0}</strong>{" "}
                {tr("equipos históricos", "historical teams")}
              </span>
            ) : null}
            <span className="chip">
              H <strong>{elo.params.home_advantage.toFixed(1)}</strong>
            </span>
            <span className="chip">
              K <strong>{elo.params.k}</strong>
            </span>
            <span className="chip">
              {tr("Escala", "Scale")} <strong>{elo.params.elo_scale}</strong>
            </span>
          </div>
          {validation ? (
            <div className="elo-verification-summary" style={{ marginTop: 10 }}>
              <span className="chip">
                {tr("Validación", "Validation")}{" "}
                <strong>{validation.matches}</strong>{" "}
                {tr("partidos", "matches")}
              </span>
              <span className="chip">
                Accuracy <strong>{(validation.accuracy * 100).toFixed(1)}%</strong>
              </span>
              <span className="chip">
                Log-loss <strong>{validation.log_loss.toFixed(3)}</strong>
              </span>
              <span className="chip">
                Brier <strong>{validation.brier.toFixed(3)}</strong>
              </span>
            </div>
          ) : null}
        </div>
      </section>

      {elo.timeline.dates.length ? (
        <div className="section-gap">
          <EloTimelineChart teams={elo.teams} timeline={elo.timeline} />
        </div>
      ) : null}

      <div className="section-gap">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">
                {tr("Rating actual", "Current rating")}
              </h2>
              <span className="panel-note">
                {tr(
                  "Ordenado por ELO. El delta compara con el inicio de la temporada mostrada.",
                  "Sorted by ELO. Delta compares against the start of the displayed season.",
                )}
              </span>
            </div>
            <span className="chip">
              {elo.played_matches} {tr("partidos jugados", "matches played")}
            </span>
          </div>
          <div className="panel-body" style={{ paddingTop: 0 }}>
            <div className="table-wrap">
              <table className="league-table champions-table">
                <thead>
                  <tr>
                    <SortableTh column="position" sort={sort} onSort={toggleSort} initialDirection="asc">
                      #
                    </SortableTh>
                    <SortableTh column="team" sort={sort} onSort={toggleSort} initialDirection="asc">
                      {tr("Equipo", "Team")}
                    </SortableTh>
                    <SortableTh column="elo" sort={sort} onSort={toggleSort}>
                      ELO
                    </SortableTh>
                    <SortableTh column="start_elo" sort={sort} onSort={toggleSort}>
                      {tr("Inicio", "Start")}
                    </SortableTh>
                    <SortableTh column="delta" sort={sort} onSort={toggleSort}>
                      Δ
                    </SortableTh>
                    <SortableTh column="played" sort={sort} onSort={toggleSort}>
                      {tr("PJ", "MP")}
                    </SortableTh>
                  </tr>
                </thead>
                <tbody>
                  {sortedTeams.map((team) => (
                    <tr key={team.id}>
                      <td className="pos-cell">{team.position}</td>
                      <td className="team-cell">
                        <TeamBadge team={team} />
                      </td>
                      <td className="num">
                        <strong>{formatElo(team.elo)}</strong>
                      </td>
                      <td className="num">{formatElo(team.start_elo)}</td>
                      <td className="num">
                        <span className={`delta ${deltaTone(team.delta)}`}>
                          {formatSignedPoints(team.delta)}
                        </span>
                      </td>
                      <td className="num">{team.played}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      <div className="section-gap">
        <section className="panel method-card">
          <h2>{tr("Modelo", "Model")}</h2>
          <p>
            {tr("El ELO se actualiza con", "ELO is updated with")}{" "}
            <code>K = {elo.params.k}</code>,{" "}
            {tr("ventaja de casa", "home advantage")}{" "}
            <code>H = {elo.params.home_advantage.toFixed(2)}</code>{" "}
            {tr(
              "y multiplicador por margen de goles. La final se trata como sede neutral. Davidson usa",
              "and a goal-margin multiplier. The final is treated as a neutral venue. Davidson uses",
            )}{" "}
            <code>nu = {verification.params?.nu?.toFixed(4) ?? "—"}</code>{" "}
            {tr(
              "para convertir la diferencia de ELO en probabilidades 1X2.",
              "to convert the ELO difference into 1X2 probabilities.",
            )}
          </p>
          <p className="muted">
            {elo.data_note}
          </p>
        </section>
      </div>
    </div>
  );
}
