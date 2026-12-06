"use client";

import { Fragment, useMemo, useState } from "react";

import type {
  ChampionsMatchItem,
  ChampionsProjectionTeam,
} from "@/lib/champions-types";
import { formatProbability } from "@/lib/format";
import { useLocale } from "@/lib/i18n";
import { sortRowsBy, useTableSort } from "@/lib/use-table-sort";
import { InfoTip } from "@/components/InfoTip";
import { ProbabilityBar } from "@/components/ProbabilityBar";
import { RangeBar } from "@/components/RangeBar";
import { SortableTh } from "@/components/SortableTh";
import { TeamBadge } from "@/components/TeamBadge";
import { TeamCrest } from "@/components/TeamCrest";

type MatchResult = "win" | "draw" | "loss" | null;

function resultForTeam(
  match: ChampionsMatchItem,
  teamId: string,
): MatchResult {
  if (match.status !== "played" || !match.outcome) return null;
  const isHome = match.home.id === teamId;
  if (match.outcome === "D") return "draw";
  if (
    (isHome && match.outcome === "H") ||
    (!isHome && match.outcome === "A")
  ) {
    return "win";
  }
  return "loss";
}

function resultClass(result: MatchResult): string {
  if (result === "win") return "is-win";
  if (result === "draw") return "is-draw";
  if (result === "loss") return "is-loss";
  return "is-pending";
}

function resultLabel(
  result: MatchResult,
  tr: (es: string, en: string) => string,
): string {
  if (result === "win") return tr("Victoria", "Win");
  if (result === "draw") return tr("Empate", "Draw");
  if (result === "loss") return tr("Derrota", "Loss");
  return tr("Pendiente", "Pending");
}

function expectedSign(
  match: ChampionsMatchItem,
  tr: (es: string, en: string) => string,
): string | null {
  const home = match.home_probability;
  const draw = match.draw_probability;
  const away = match.away_probability;
  if (home == null || draw == null || away == null) return null;
  if (home >= draw && home >= away) return match.home.short_name;
  if (draw >= away) return tr("Empate", "Draw");
  return match.away.short_name;
}

export function ProjectionTable({
  teams,
  matches,
}: {
  teams: ChampionsProjectionTeam[];
  matches: ChampionsMatchItem[];
}) {
  const { tr } = useLocale();
  const [openTeamId, setOpenTeamId] = useState<string | null>(null);
  const byId = useMemo(
    () => new Map(teams.map((projection) => [projection.team.id, projection])),
    [teams],
  );
  type ChampionsProjSortKey =
    | "team"
    | "expected_points"
    | "range"
    | "top8"
    | "playoff"
    | "eliminated"
    | "round_of_16"
    | "opponent";
  const { sort, toggleSort } = useTableSort<ChampionsProjSortKey>(null, "desc");

  const sortedTeams = useMemo(
    () =>
      sortRowsBy(teams, sort, (projection, key) => {
        switch (key) {
          case "team":
            return projection.team.name;
          case "expected_points":
            return projection.expected_points;
          case "range":
            return projection.p90_points - projection.p10_points;
          case "top8":
            return projection.top8_probability;
          case "playoff":
            return projection.playoff_probability;
          case "eliminated":
            return projection.eliminated_probability;
          case "round_of_16":
            return projection.round_of_16_probability;
          case "opponent": {
            const top = Object.entries(projection.opponent_probabilities).sort(
              (a, b) => b[1] - a[1],
            )[0];
            return top ? top[1] : null;
          }
        }
      }),
    [teams, sort],
  );

  return (
    <div className="table-wrap">
      <table className="league-table champions-table champions-projection-table">
        <thead>
          <tr>
            <SortableTh column="team" sort={sort} onSort={toggleSort} initialDirection="asc">
              {tr("Equipo", "Team")}
            </SortableTh>
            <SortableTh
              column="expected_points"
              sort={sort}
              onSort={toggleSort}
              suffix={
                <InfoTip
                  text={tr(
                    "Puntos esperados en la fase de liga.",
                    "Expected points in the league phase.",
                  )}
                />
              }
            >
              {tr("Pts esp.", "Exp. pts")}
            </SortableTh>
            <SortableTh
              column="range"
              sort={sort}
              onSort={toggleSort}
              suffix={
                <InfoTip
                  text={tr(
                    "Percentiles 10-90 de puntos simulados.",
                    "10th–90th percentiles of simulated points.",
                  )}
                />
              }
            >
              {tr("Rango", "Range")}
            </SortableTh>
            <SortableTh
              column="top8"
              sort={sort}
              onSort={toggleSort}
              suffix={
                <InfoTip
                  text={tr(
                    "Probabilidad de acabar entre los 8 primeros y pasar directamente a octavos.",
                    "Probability of finishing in the top 8 and advancing directly to the Round of 16.",
                  )}
                />
              }
            >
              Top 8
            </SortableTh>
            <SortableTh
              column="playoff"
              sort={sort}
              onSort={toggleSort}
              suffix={
                <InfoTip
                  text={tr(
                    "Probabilidad de acabar entre los puestos 9 y 24.",
                    "Probability of finishing between positions 9 and 24.",
                  )}
                />
              }
            >
              {tr("Playoff", "Play-offs")}
            </SortableTh>
            <SortableTh
              column="eliminated"
              sort={sort}
              onSort={toggleSort}
              suffix={
                <InfoTip
                  text={tr(
                    "Probabilidad de acabar entre los puestos 25 y 36.",
                    "Probability of finishing between positions 25 and 36.",
                  )}
                />
              }
            >
              {tr("Eliminado", "Eliminated")}
            </SortableTh>
            <SortableTh
              column="round_of_16"
              sort={sort}
              onSort={toggleSort}
              suffix={
                <InfoTip
                  text={tr(
                    "Top 8 más probabilidad de ganar el playoff.",
                    "Top 8 plus probability of winning the play-off tie.",
                  )}
                />
              }
            >
              {tr("Octavos", "Round of 16")}
            </SortableTh>
            <SortableTh column="opponent" sort={sort} onSort={toggleSort}>
              {tr("Rival probable", "Likely opponent")}
            </SortableTh>
          </tr>
        </thead>
        <tbody>
          {sortedTeams.map((projection) => {
            const opponents = Object.entries(projection.opponent_probabilities)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 1);
            const [opponentId, opponentProbability] = opponents[0] ?? [];
            const opponent = opponentId ? byId.get(opponentId)?.team : null;
            const isOpen = openTeamId === projection.team.id;
            const detailId = `projection-detail-${projection.team.id}`;
            const teamMatches = isOpen
              ? matches
                  .filter(
                    (match) =>
                      match.home.id === projection.team.id ||
                      match.away.id === projection.team.id,
                  )
                  .sort((a, b) => a.matchday - b.matchday)
              : [];
            const playedCount = teamMatches.filter(
              (match) => match.status === "played",
            ).length;
            return (
              <Fragment key={projection.team.id}>
                <tr className={isOpen ? "is-expanded" : undefined}>
                  <td className="team-cell">
                    <button
                      type="button"
                      className="projection-team-toggle"
                      aria-expanded={isOpen}
                      aria-controls={isOpen ? detailId : undefined}
                      onClick={() =>
                        setOpenTeamId(isOpen ? null : projection.team.id)
                      }
                      title={
                        isOpen
                          ? tr(
                              "Ocultar partido a partido",
                              "Hide match-by-match",
                            )
                          : tr("Ver partido a partido", "View match-by-match")
                      }
                    >
                      <span
                        className={`projection-caret ${
                          isOpen ? "is-open" : ""
                        }`}
                        aria-hidden="true"
                      >
                        ›
                      </span>
                      <TeamBadge team={projection.team} />
                    </button>
                  </td>
                  <td className="num">
                    {projection.expected_points.toFixed(1)}
                  </td>
                  <td className="num champions-range-cell">
                    <RangeBar
                      p10={projection.p10_points}
                      median={projection.median_points}
                      p90={projection.p90_points}
                      max={24}
                    />
                  </td>
                  <td className="num">
                    <ProbabilityBar
                      value={projection.top8_probability}
                      tone="good"
                      label={`${projection.team.name} top 8`}
                    />
                    <span className="prob-label">
                      {formatProbability(projection.top8_probability)}
                    </span>
                  </td>
                  <td className="num">
                    <ProbabilityBar
                      value={projection.playoff_probability}
                      tone="accent"
                      label={tr(
                        `${projection.team.name} playoff`,
                        `${projection.team.name} play-offs`,
                      )}
                    />
                    <span className="prob-label">
                      {formatProbability(projection.playoff_probability)}
                    </span>
                  </td>
                  <td className="num">
                    <ProbabilityBar
                      value={projection.eliminated_probability}
                      tone="danger"
                      label={tr(
                        `${projection.team.name} eliminado`,
                        `${projection.team.name} eliminated`,
                      )}
                    />
                    <span className="prob-label">
                      {formatProbability(projection.eliminated_probability)}
                    </span>
                  </td>
                  <td className="num">
                    <ProbabilityBar
                      value={projection.round_of_16_probability}
                      tone="good"
                      label={tr(
                        `${projection.team.name} octavos`,
                        `${projection.team.name} Round of 16`,
                      )}
                    />
                    <span className="prob-label">
                      {formatProbability(projection.round_of_16_probability)}
                    </span>
                  </td>
                  <td className="num champions-opponent">
                    {opponent && opponentProbability ? (
                      <>
                        <TeamCrest team={opponent} size={14} />
                        {opponent.short_name}{" "}
                        <span className="muted">
                          {formatProbability(opponentProbability)}
                        </span>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
                {isOpen ? (
                  <tr className="projection-detail-row" id={detailId}>
                    <td colSpan={8}>
                      <div className="projection-detail">
                        <div className="projection-detail-head">
                          <span className="kicker">
                            {tr("Partido a partido", "Match-by-match")} ·{" "}
                            {projection.team.name}
                          </span>
                          <span className="projection-detail-count">
                            {playedCount} {tr("jugados", "played")} ·{" "}
                            {teamMatches.length - playedCount}{" "}
                            {tr("pendientes", "pending")}
                          </span>
                        </div>
                        <div className="projection-match-list">
                          {teamMatches.map((match) => {
                            const isHome =
                              match.home.id === projection.team.id;
                            const rival = isHome ? match.away : match.home;
                            const result = resultForTeam(
                              match,
                              projection.team.id,
                            );
                            const sign = expectedSign(match, tr);
                            const score = match.score;
                            const scoreLabel =
                              match.status === "played" &&
                              score &&
                              score[0] != null &&
                              score[1] != null
                                ? `${score[0]}–${score[1]}`
                                : "—";
                            const hasProbabilities =
                              match.home_probability != null &&
                              match.draw_probability != null &&
                              match.away_probability != null;
                            const homeProbability =
                              match.home_probability ?? 0;
                            const drawProbability =
                              match.draw_probability ?? 0;
                            const awayProbability =
                              match.away_probability ?? 0;
                            return (
                              <article
                                className="projection-match"
                                key={match.id}
                              >
                                <div className="projection-match-meta">
                                  <span>
                                    {tr(
                                      `J${match.matchday}`,
                                      `MD${match.matchday}`,
                                    )}
                                  </span>
                                  <span>
                                    {isHome
                                      ? tr("Local", "Home")
                                      : tr("Visitante", "Away")}
                                  </span>
                                </div>
                                <div className="projection-match-opponent">
                                  <TeamCrest team={rival} size={16} />
                                  <span className="projection-match-name">
                                    {rival.name}
                                  </span>
                                </div>
                                <div className="projection-match-result">
                                  <span className="projection-match-score">
                                    <strong>{scoreLabel}</strong>
                                    <span className="projection-match-score-teams">
                                      {match.home.short_name}–
                                      {match.away.short_name}
                                    </span>
                                  </span>
                                  <span
                                    className={`projection-result ${
                                      match.status === "played"
                                        ? resultClass(result)
                                        : "is-pending"
                                    }`}
                                  >
                                    {match.status === "played"
                                      ? resultLabel(result, tr)
                                      : tr("Pendiente", "Pending")}
                                  </span>
                                </div>
                                <div className="projection-match-forecast">
                                  {match.status === "played"
                                    ? tr("Resultado real", "Real result")
                                    : hasProbabilities
                                      ? tr(
                                          `C ${formatProbability(
                                            homeProbability,
                                          )} · E ${formatProbability(
                                            drawProbability,
                                          )} · V ${formatProbability(
                                            awayProbability,
                                          )}${
                                            sign ? ` · Signo: ${sign}` : ""
                                          }`,
                                          `H ${formatProbability(
                                            homeProbability,
                                          )} · D ${formatProbability(
                                            drawProbability,
                                          )} · A ${formatProbability(
                                            awayProbability,
                                          )}${
                                            sign ? ` · Pick: ${sign}` : ""
                                          }`,
                                        )
                                      : tr(
                                          "Previsión pendiente",
                                          "Forecast pending",
                                        )}
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
