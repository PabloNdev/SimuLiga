"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getHistoricalElo } from "@/lib/api";
import type {
  HistoricalEloPayload,
  HistoricalSeason,
  HistoricalSeasonTeam,
  HistoricalTeam,
} from "@/lib/types";
import {
  deltaTone,
  formatElo,
  formatSignedPoints,
} from "@/lib/format";
import { useLocale } from "@/lib/i18n";
import { sortRowsBy, useTableSort } from "@/lib/use-table-sort";
import { HistoricalEloChart } from "@/components/HistoricalEloChart";
import { ErrorState, SkeletonPanel } from "@/components/States";
import { InfoTip } from "@/components/InfoTip";
import { SortableTh } from "@/components/SortableTh";
import { TeamBadge } from "@/components/TeamBadge";

type SortKey = "elo" | "peak" | "titles" | "seasons";
type RankingSortKey =
  | "position"
  | "team"
  | "elo"
  | "peak"
  | "titles"
  | "seasons"
  | "last_season"
  | "delta";

function formatNumber(value: number, locale: "es" | "en"): string {
  return new Intl.NumberFormat(locale === "en" ? "en-US" : "es-ES").format(value);
}

function formatDate(value: string, locale: "es" | "en"): string {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "es-ES", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(date);
}

function sortTeams(teams: HistoricalTeam[], key: SortKey): HistoricalTeam[] {
  return [...teams].sort((a, b) => {
    if (key === "elo") return b.elo - a.elo || a.name.localeCompare(b.name);
    if (key === "peak") return b.peak - a.peak || b.elo - a.elo;
    if (key === "titles") {
      return b.titles - a.titles || b.elo - a.elo || a.name.localeCompare(b.name);
    }
    return b.seasons - a.seasons || b.matches - a.matches || b.elo - a.elo;
  });
}

function teamFromMap(
  teamsById: Map<string, HistoricalTeam>,
  teamId: string | null,
): HistoricalTeam | null {
  if (!teamId) return null;
  return teamsById.get(teamId) ?? null;
}

function RecordCard({
  label,
  value,
  detail,
  team,
}: {
  label: string;
  value: string;
  detail: string;
  team: HistoricalTeam | null;
}) {
  return (
    <article className="historical-record">
      <span className="historical-record-label">{label}</span>
      <strong className="historical-record-value">{value}</strong>
      <span className="historical-record-detail">
        {team ? <TeamBadge team={team} short /> : null}
        {team ? " · " : null}
        {detail}
      </span>
    </article>
  );
}

function SeasonTable({
  season,
  teamsById,
}: {
  season: HistoricalSeason;
  teamsById: Map<string, HistoricalTeam>;
}) {
  const { tr } = useLocale();
  type SeasonSortKey =
    | "position"
    | "team"
    | "points"
    | "played"
    | "start_elo"
    | "end_elo"
    | "delta";
  const { sort, toggleSort } = useTableSort<SeasonSortKey>(null, "asc");

  const sortedTeams = useMemo(
    () =>
      sortRowsBy(season.teams, sort, (row, key) => {
        switch (key) {
          case "position":
            return row.position;
          case "team":
            return teamsById.get(row.team_id)?.name ?? row.team_id;
          case "points":
            return row.points;
          case "played":
            return row.played;
          case "start_elo":
            return row.start_elo;
          case "end_elo":
            return row.end_elo;
          case "delta":
            return row.delta;
        }
      }),
    [season.teams, sort, teamsById],
  );

  return (
    <div className="table-wrap">
      <table className="league-table historical-season-table">
        <thead>
          <tr>
            <SortableTh column="position" sort={sort} onSort={toggleSort} initialDirection="asc">
              #
            </SortableTh>
            <SortableTh column="team" sort={sort} onSort={toggleSort} initialDirection="asc">
              {tr("Equipo", "Team")}
            </SortableTh>
            <SortableTh
              column="points"
              sort={sort}
              onSort={toggleSort}
              suffix={
                <InfoTip
                  text={tr(
                    "Puntos con el baremo de la época: dos por victoria hasta 1994/95 y tres desde 1995/96.",
                    "Points using the scoring system of the era: two per win through 1994/95 and three from 1995/96."
                  )}
                />
              }
            >
              Pts
            </SortableTh>
            <SortableTh column="played" sort={sort} onSort={toggleSort} className="optional">
              {tr("PJ", "MP")}
            </SortableTh>
            <SortableTh
              column="start_elo"
              sort={sort}
              onSort={toggleSort}
              suffix={
                <InfoTip
                  text={tr(
                    "Rating antes del primer partido de la temporada.",
                    "Rating before the first match of the season."
                  )}
                />
              }
            >
              {tr("ELO inicio", "Start Elo")}
            </SortableTh>
            <SortableTh
              column="end_elo"
              sort={sort}
              onSort={toggleSort}
              suffix={
                <InfoTip
                  text={tr(
                    "Rating al terminar la temporada. Es el valor que arrastra el club a la siguiente.",
                    "Rating at season end. This value carries over into the next season."
                  )}
                />
              }
            >
              {tr("ELO fin", "End Elo")}
            </SortableTh>
            <SortableTh
              column="delta"
              sort={sort}
              onSort={toggleSort}
              suffix={
                <InfoTip
                  text={tr(
                    "Diferencia entre el ELO final y el inicial de la temporada.",
                    "Difference between end-of-season and start-of-season Elo."
                  )}
                />
              }
            >
              Δ
            </SortableTh>
          </tr>
        </thead>
        <tbody>
          {sortedTeams.map((row: HistoricalSeasonTeam) => {
            const team = teamsById.get(row.team_id);
            if (!team) return null;
            const isChampion = season.complete && row.position === 1;
            return (
              <tr key={row.team_id} className={isChampion ? "is-champion" : undefined}>
                <td className="pos-cell">{row.position}</td>
                <td className="team-cell">
                  <TeamBadge team={team} />
                </td>
                <td className="num">
                  <strong>{row.points}</strong>
                </td>
                <td className="num optional">{row.played}</td>
                <td className="num muted">{formatElo(row.start_elo)}</td>
                <td className="num">
                  <strong>{formatElo(row.end_elo)}</strong>
                </td>
                <td className="num">
                  <span className={`delta ${deltaTone(row.delta)}`}>
                    {row.delta === 0 ? "0.0" : formatSignedPoints(row.delta)}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function HistoricalEloSheet() {
  const { locale, tr } = useLocale();
  const sorts: { key: SortKey; label: string }[] = [
    { key: "elo", label: "ELO" },
    { key: "peak", label: tr("Pico", "Peak") },
    { key: "titles", label: tr("Títulos", "Titles") },
    { key: "seasons", label: tr("Temporadas", "Seasons") },
  ];
  const [data, setData] = useState<HistoricalEloPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const {
    sort: rankingSort,
    toggleSort: toggleRankingSort,
    setSort: setRankingSort,
  } = useTableSort<RankingSortKey>("elo", "desc");
  const [showAll, setShowAll] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getHistoricalElo(controller.signal)
      .then((payload) => {
        setData(payload);
        setSelectedSeason(
          payload.seasons.length
            ? payload.seasons[payload.seasons.length - 1].season
            : null,
        );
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
  }, [reloadKey]);

  function retry() {
    setLoading(true);
    setError(null);
    setData(null);
    setReloadKey((value) => value + 1);
  }

  if (loading && !data) {
    return (
      <div className="container">
        <div className="page-head">
          <div>
            <span className="kicker">
              {tr("ELO histórico", "Historical Elo")}
            </span>
            <h1 className="page-title">
              {tr("Toda la historia, ", "All of history, ")}
              <em>{tr("en un rating", "in one rating")}</em>.
            </h1>
          </div>
        </div>
        <SkeletonPanel height={560} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="container">
        <div className="page-head">
          <div>
            <span className="kicker">
              {tr("ELO histórico", "Historical Elo")}
            </span>
            <h1 className="page-title">
              {tr("Toda la historia, en un rating.", "All of history, in one rating.")}
            </h1>
          </div>
        </div>
        <ErrorState
          message={
            error ??
            tr(
              "No se pudo cargar el ELO histórico.",
              "Could not load historical Elo."
            )
          }
          onRetry={retry}
        />
      </div>
    );
  }

  const teamsById = new Map(data.teams.map((team) => [team.id, team]));
  const ranking = sortRowsBy(data.teams, rankingSort, (team, key) => {
    switch (key) {
      case "position":
        return team.position;
      case "team":
        return team.name;
      case "elo":
        return team.elo;
      case "peak":
        return team.peak;
      case "titles":
        return team.titles;
      case "seasons":
        return team.seasons;
      case "last_season":
        return team.last_season;
      case "delta":
        return team.delta;
    }
  });
  const visibleRanking = showAll ? ranking : ranking.slice(0, 15);
  const latestSeason = data.seasons[data.seasons.length - 1];
  const season =
    data.seasons.find((entry) => entry.season === selectedSeason) ?? latestSeason;
  const champion = teamFromMap(teamsById, season.champion);
  const eloLeader = teamFromMap(teamsById, season.elo_leader);
  const highestTeam = teamFromMap(teamsById, data.records.highest_elo.team_id);
  const titlesTeam = teamFromMap(teamsById, data.records.most_titles.team_id);
  const seasonsTeam = teamFromMap(teamsById, data.records.most_seasons.team_id);
  const riseTeam = teamFromMap(teamsById, data.records.biggest_rise?.team_id ?? null);
  const fallTeam = teamFromMap(teamsById, data.records.biggest_fall?.team_id ?? null);
  const activeTeams = data.teams.filter((team) => team.active).length;

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <span className="kicker">
            {tr("ELO histórico", "Historical Elo")} · Primera División{" "}
            {data.coverage.from_label}–{data.coverage.to_label}
          </span>
          <h1 className="page-title">
            {tr("Toda la historia, ", "All of history, ")}
            <em>{tr("en un rating", "in one rating")}</em>.
          </h1>
          <p className="page-sub">
            {tr(
              `Reconstruimos todos los partidos de liga desde ${data.coverage.from_label} y aplicamos la misma fórmula ELO a cada resultado. El resultado es una clasificación de fuerza que atraviesa ${data.coverage.seasons} temporadas, ${data.coverage.teams} clubes y ${formatNumber(data.coverage.matches, "es")} partidos.`,
              `We replay every league match since ${data.coverage.from_label} and apply the same Elo formula to each result. The outcome is a strength ranking spanning ${data.coverage.seasons} seasons, ${data.coverage.teams} clubs, and ${formatNumber(data.coverage.matches, "en")} matches.`
            )}
          </p>
        </div>
        <div className="status-row">
          <span className="chip">
            {tr("Temporadas", "Seasons")}{" "}
            <strong>{data.coverage.seasons}</strong>
          </span>
          <span className="chip">
            {tr("Partidos", "Matches")}{" "}
            <strong>{formatNumber(data.coverage.matches, locale)}</strong>
          </span>
          <span className="chip">
            {tr("Equipos", "Teams")} <strong>{data.coverage.teams}</strong>
          </span>
          <span className="chip">
            {tr("Goles", "Goals")}{" "}
            <strong>{formatNumber(data.coverage.goals, locale)}</strong>
          </span>
          {data.coverage.current_season ? (
            <span className="chip chip-accent">
              {data.coverage.current_label} {tr("en curso", "in progress")}
            </span>
          ) : (
            <span className="chip chip-accent">
              {tr("Histórico completo", "Full history")}
            </span>
          )}
        </div>
      </div>

      {data.coverage.current_season ? (
        <div className="notice" style={{ marginBottom: 18 }}>
          <strong>
            {data.coverage.current_label}{" "}
            {tr("está en curso.", "is in progress.")}
          </strong>
          <span>
            {tr(
              `El ranking incluye los partidos ya disputados de la temporada actual. Las temporadas cerradas suman ${data.coverage.completed_seasons}; la actual no reparte títulos en esta tabla.`,
              `The ranking includes matches already played in the current season. Completed seasons total ${data.coverage.completed_seasons}; the current season does not award a title in this table.`
            )}
          </span>
        </div>
      ) : null}

      <div className="historical-records">
        <RecordCard
          label={tr("ELO más alto", "Highest Elo")}
          value={highestTeam ? formatElo(data.records.highest_elo.value) : "—"}
          detail={tr(
            `${data.records.highest_elo.label} · pico histórico`,
            `${data.records.highest_elo.label} · all-time peak`
          )}
          team={highestTeam}
        />
        <RecordCard
          label={tr("Más títulos", "Most titles")}
          value={String(data.records.most_titles.value)}
          detail={tr("ligas desde 1950/51", "titles since 1950/51")}
          team={titlesTeam}
        />
        <RecordCard
          label={tr("Más temporadas", "Most seasons")}
          value={String(data.records.most_seasons.value)}
          detail={`${formatNumber(data.records.most_seasons.matches, locale)} ${tr("partidos", "matches")}`}
          team={seasonsTeam}
        />
        <RecordCard
          label={tr("Mayor subida", "Biggest rise")}
          value={
            data.records.biggest_rise
              ? formatSignedPoints(data.records.biggest_rise.delta)
              : "—"
          }
          detail={data.records.biggest_rise?.label ?? tr("sin datos", "no data")}
          team={riseTeam}
        />
        <RecordCard
          label={tr("Mayor caída", "Biggest drop")}
          value={
            data.records.biggest_fall
              ? formatSignedPoints(data.records.biggest_fall.delta)
              : "—"
          }
          detail={data.records.biggest_fall?.label ?? tr("sin datos", "no data")}
          team={fallTeam}
        />
      </div>

      <section className="panel section-gap">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">
              {tr("Ranking histórico", "All-time ranking")}
            </h2>
            <span className="panel-note">
              {tr(
                `${activeTeams} clubes siguen en activo. El ELO es el último rating calculado; el pico es el máximo que alcanzó el club en una temporada.`,
                `${activeTeams} clubs are currently active. Elo is the latest calculated rating; Peak is the highest rating the club ever reached in a season.`
              )}
            </span>
          </div>
          <div
            className="segmented"
            role="group"
            aria-label={tr("Ordenar el ranking", "Sort ranking")}
          >
            {sorts.map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={rankingSort.key === option.key}
                onClick={() =>
                  setRankingSort({ key: option.key, direction: "desc" })
                }
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="panel-body" style={{ paddingTop: 0 }}>
          <div className="table-wrap">
            <table className="league-table historical-ranking-table">
              <thead>
                <tr>
                  <SortableTh column="position" sort={rankingSort} onSort={toggleRankingSort} initialDirection="asc">
                    #
                  </SortableTh>
                  <SortableTh column="team" sort={rankingSort} onSort={toggleRankingSort} initialDirection="asc">
                    {tr("Equipo", "Team")}
                  </SortableTh>
                  <SortableTh
                    column="elo"
                    sort={rankingSort}
                    onSort={toggleRankingSort}
                    suffix={
                      <InfoTip
                        text={tr(
                          "Rating al último partido disputado por el club en Primera División.",
                          "Rating after the club's most recent top-flight match."
                        )}
                      />
                    }
                  >
                    ELO
                  </SortableTh>
                  <SortableTh
                    column="peak"
                    sort={rankingSort}
                    onSort={toggleRankingSort}
                    suffix={
                      <InfoTip
                        text={tr(
                          "Mejor rating alcanzado y temporada en la que ocurrió.",
                          "Highest rating achieved and the season it occurred."
                        )}
                      />
                    }
                  >
                    {tr("Pico", "Peak")}
                  </SortableTh>
                  <SortableTh column="titles" sort={rankingSort} onSort={toggleRankingSort}>
                    {tr("Títulos", "Titles")}
                  </SortableTh>
                  <SortableTh column="seasons" sort={rankingSort} onSort={toggleRankingSort}>
                    {tr("Temporadas", "Seasons")}
                  </SortableTh>
                  <SortableTh column="last_season" sort={rankingSort} onSort={toggleRankingSort} className="optional">
                    {tr("Última", "Last")}
                  </SortableTh>
                  <SortableTh
                    column="delta"
                    sort={rankingSort}
                    onSort={toggleRankingSort}
                    suffix={
                      <InfoTip
                        text={tr(
                          "Diferencia entre el ELO final y el rating con el que entró el club en 1950/51 o en su primera temporada.",
                          "Difference between latest Elo and the rating the club entered with in 1950/51 or its debut season."
                        )}
                      />
                    }
                  >
                    Δ
                  </SortableTh>
                </tr>
              </thead>
              <tbody>
                {visibleRanking.map((team, index) => (
                  <tr
                    key={team.id}
                    className={index < 3 ? "is-podium" : undefined}
                  >
                    <td className="pos-cell">{index + 1}</td>
                    <td className="team-cell">
                      <TeamBadge team={team} />
                    </td>
                    <td className="num">
                      <strong>{formatElo(team.elo)}</strong>
                    </td>
                    <td className="num">
                      {formatElo(team.peak)}{" "}
                      <span className="historical-peak-season">{team.peak_label}</span>
                    </td>
                    <td className="num">{team.titles}</td>
                    <td className="num">{team.seasons}</td>
                    <td className="num optional">
                      {team.active
                        ? `${team.last_label} · ${tr("en curso", "live")}`
                        : team.last_label}
                    </td>
                    <td className="num">
                      <span className={`delta ${deltaTone(team.delta)}`}>
                        {team.delta === 0 ? "0.0" : formatSignedPoints(team.delta)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="historical-table-foot">
            <span className="panel-note">
              {tr("Ordenado por ", "Sorted by ")}
              {{
                position: tr("posición", "position"),
                team: tr("equipo", "team"),
                elo: "ELO",
                peak: tr("pico", "peak"),
                titles: tr("títulos", "titles"),
                seasons: tr("temporadas", "seasons"),
                last_season: tr("última temporada", "last season"),
                delta: "Δ",
              }[rankingSort.key ?? "elo"]}
              .{" "}
              {tr(
                "Los equipos desaparecidos conservan su último rating.",
                "Defunct or relegated clubs keep their last rating."
              )}
            </span>
            <button
              type="button"
              className="chip"
              onClick={() => setShowAll((value) => !value)}
            >
              {showAll
                ? tr("Ver solo el top 15", "Show top 15 only")
                : tr(
                    `Ver los ${data.teams.length} equipos`,
                    `Show all ${data.teams.length} teams`
                  )}
            </button>
          </div>
        </div>
      </section>

      <div className="section-gap">
        <HistoricalEloChart
          teams={data.teams}
          labels={data.season_labels}
          series={data.series}
        />
      </div>

      <section className="panel section-gap">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">
              {tr("Temporada a temporada", "Season by season")}
            </h2>
            <span className="panel-note">
              {tr(
                "Campeón, líder ELO y recorrido de cada club en la temporada seleccionada.",
                "Champion, Elo leader, and each club's path in the selected season."
              )}
            </span>
          </div>
          <label className="historical-season-select">
            <span>{tr("Temporada", "Season")}</span>
            <select
              className="matchday-select"
              value={season.season}
              onChange={(event) => setSelectedSeason(Number(event.target.value))}
            >
              {[...data.seasons].reverse().map((entry) => (
                <option key={entry.season} value={entry.season}>
                  {entry.label}
                  {entry.complete ? "" : tr(" · en curso", " · live")}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="panel-body">
          <div
            className={`historical-season-banner ${
              season.complete ? "" : "is-live"
            }`}
          >
            <div className="historical-season-main">
              <span className="historical-season-kicker">
                {season.complete
                  ? tr("Campeón", "Champion")
                  : tr("Temporada en curso", "Season in progress")}
              </span>
              {season.complete && champion ? (
                <strong className="historical-season-team">
                  <TeamBadge team={champion} />
                </strong>
              ) : (
                <strong className="historical-season-team">
                  {eloLeader ? eloLeader.name : "—"}
                </strong>
              )}
              <span className="historical-season-sub">
                {season.complete && champion
                  ? tr(
                      `${season.champion_points} puntos · ELO final ${formatElo(season.champion_elo ?? 0)}`,
                      `${season.champion_points} points · Final Elo ${formatElo(season.champion_elo ?? 0)}`
                    )
                  : tr(
                      `${season.teams.length} equipos · ${formatNumber(season.matches, "es")} partidos disputados`,
                      `${season.teams.length} teams · ${formatNumber(season.matches, "en")} matches played`
                    )}
              </span>
            </div>
            <div className="historical-season-side">
              <span>
                {tr("Líder ELO:", "Elo leader:")}{" "}
                <strong>{eloLeader ? eloLeader.name : "—"}</strong> ·{" "}
                {formatElo(season.elo_leader_elo)}
              </span>
              <span>
                {season.complete
                  ? season.elo_leader_is_champion
                    ? tr(
                        "El campeón también lidera el ELO.",
                        "The champion also finished #1 in Elo."
                      )
                    : tr(
                        "El campeón no fue el mejor ELO de la temporada.",
                        "The champion did not finish #1 in Elo that season."
                      )
                  : tr(
                      "La temporada no reparte título hasta que termina.",
                      "No title is awarded until the season finishes."
                    )}
              </span>
            </div>
          </div>
          <SeasonTable season={season} teamsById={teamsById} />
          <p className="panel-note" style={{ marginTop: 10 }}>
            {tr(
              "Puntos con el baremo de cada época. Desempates: puntos particulares, diferencia particular, diferencia general y goles a favor.",
              "Points follow each era's scoring rules. Tie-breakers: head-to-head points, head-to-head goal difference, overall goal difference, and goals scored."
            )}
          </p>
        </div>
      </section>

      <div className="method section-gap">
        <div className="method-grid">
          <section className="panel method-card">
            <h2>
              {tr(
                "1 · De dónde salen los resultados",
                "1 · Where the results come from"
              )}
            </h2>
            <p>
              {tr(
                `Los ${formatNumber(data.coverage.matches, "es")} partidos de Primera División se leen de `,
                `All ${formatNumber(data.coverage.matches, "en")} Primera División matches are read from `
              )}
              <a
                href={data.source_url}
                target="_blank"
                rel="noreferrer"
                className="link-arrow"
              >
                engsoccerdata
              </a>{" "}
              {tr(
                `para ${data.coverage.from_label}–2024/25, y de football-data.co.uk para 2025/26. El histórico se regenera con `,
                `for ${data.coverage.from_label}–2024/25, and from football-data.co.uk for 2025/26. The historical dataset is rebuilt with `
              )}
              <code>scripts/import_historical_elo.py</code>.
            </p>
            <p>
              {tr(
                "La temporada actual se añade desde el snapshot real de SimuLiga, así que el ranking avanza con las jornadas ya jugadas. En modo demo no se mezclan resultados simulados.",
                "The current season is appended from SimuLiga's real snapshot, so the ranking advances with completed matchdays. Demo mode never mixes simulated results."
              )}
            </p>
            <div className="historical-source-facts">
              <span>
                <strong>{data.coverage.completed_seasons}</strong>
                {tr("temporadas completas", "completed seasons")}
              </span>
              <span>
                <strong>{formatNumber(data.coverage.matches, locale)}</strong>
                {tr("partidos", "matches")}
              </span>
              <span>
                <strong>{data.coverage.teams}</strong>
                {tr("clubes", "clubs")}
              </span>
              <span>
                <strong>{formatDate(data.coverage.last_date, locale)}</strong>
                {tr("último resultado", "latest result")}
              </span>
            </div>
            <div className="method-note">
              {tr("Cobertura:", "Coverage:")} {data.coverage.from_label}–
              {data.coverage.to_label} ·{" "}
              {formatNumber(data.coverage.matches, locale)}{" "}
              {tr("partidos", "matches")} · {data.coverage.teams}{" "}
              {tr("clubes", "clubs")}.
            </div>
          </section>

          <section className="panel method-card">
            <h2>{tr("2 · Cómo se calcula", "2 · How it is calculated")}</h2>
            <h3>{tr("Expectativa de victoria", "Win expectation")}</h3>
            <pre className="formula">
              {tr(
                `E_local = 1 / (1 + 10^(-((Elo_local + ${data.params.home_advantage}) - Elo_visitante)/${data.params.elo_scale}))`,
                `E_home = 1 / (1 + 10^(-((Elo_home + ${data.params.home_advantage}) - Elo_away)/${data.params.elo_scale}))`
              )}
            </pre>
            <h3>{tr("Cambio tras el partido", "Post-match change")}</h3>
            <pre className="formula">
              {tr(
                `ΔElo = ${data.params.k} · multiplicador_margen · (resultado − E_local)\n\nresultado: 1 victoria · 0,5 empate · 0 derrota`,
                `ΔElo = ${data.params.k} · margin_multiplier · (result − E_home)\n\nresult: 1 win · 0.5 draw · 0 loss`
              )}
            </pre>
            <p>
              {tr(
                `Todos los clubes parten de ${formatElo(data.params.start_rating)} en 1950/51. El orden de los partidos es cronológico y los puntos que gana un equipo los pierde el rival.`,
                `All clubs start at ${formatElo(data.params.start_rating)} in 1950/51. Matches are processed chronologically and points gained by one team are lost by the opponent.`
              )}
            </p>
            <p>
              {tr(
                "Los ascendidos entran con 1500 porque el histórico solo contiene Primera División. Un club que pasa años fuera conserva su rating y vuelve con él.",
                "Newly promoted clubs enter at 1500 because the historical dataset only covers Primera División. A club that spends years away keeps its rating and returns with it."
              )}
            </p>
          </section>
        </div>

        <section className="panel method-card">
          <h2>{tr("3 · Cómo leer la tabla", "3 · How to read the table")}</h2>
          <ul>
            <li>
              <strong>ELO</strong>:{" "}
              {tr(
                "último rating calculado. Para un club que ya no está en Primera, es el que tenía en su última temporada.",
                "latest calculated rating. For a club no longer in the top flight, it is the rating from its last season."
              )}
            </li>
            <li>
              <strong>{tr("Pico", "Peak")}</strong>:{" "}
              {tr(
                "mejor rating alcanzado y temporada. Mide el techo histórico, no la fuerza actual.",
                "highest rating reached and the season. Measures all-time ceiling, not current strength."
              )}
            </li>
            <li>
              <strong>{tr("Títulos", "Titles")}</strong>:{" "}
              {tr(
                "primeras posiciones con el baremo de puntos de cada época y los desempates de LaLiga.",
                "first-place finishes using each era's points system and LaLiga tie-breakers."
              )}
            </li>
            <li>
              <strong>{tr("Temporadas", "Seasons")}</strong>:{" "}
              {tr(
                "cursos en Primera desde 1950/51. El club con más campañas es también una medida de longevidad.",
                "campaigns in the top flight since 1950/51. Also a measure of club longevity."
              )}
            </li>
            <li>
              <strong>Δ</strong>:{" "}
              {tr(
                "diferencia entre el último ELO y el rating de entrada del club. No es la variación de una sola temporada.",
                "difference between latest Elo and the club's entry rating. Not a single-season change."
              )}
            </li>
          </ul>
          <p style={{ marginTop: 14 }}>
            {tr(
              "El ELO es una escala relativa de fuerza, no una probabilidad. La diferencia entre dos ratings es lo que alimenta al modelo; el número absoluto depende del origen y de la historia de cada club.",
              "Elo is a relative strength scale, not a probability. The gap between two ratings is what feeds the model; the absolute number depends on the origin and each club's history."
            )}
          </p>
          <div className="page-actions">
            <Link href="/elo" className="link-arrow">
              {tr(
                "Ver el ELO de la temporada actual",
                "View current season Elo"
              )}
            </Link>
            <Link href="/metodologia" className="link-arrow">
              {tr("Ver el método del modelo", "Read the model methodology")}
            </Link>
            <Link href="/" className="link-arrow">
              {tr("Volver al panel", "Back to dashboard")}
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
