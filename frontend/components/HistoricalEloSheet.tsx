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

const SORTS: { key: SortKey; label: string }[] = [
  { key: "elo", label: "ELO" },
  { key: "peak", label: "Pico" },
  { key: "titles", label: "Títulos" },
  { key: "seasons", label: "Temporadas" },
];

function formatNumber(value: number): string {
  return new Intl.NumberFormat("es-ES").format(value);
}

function formatDate(value: string): string {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("es-ES", {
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
              Equipo
            </SortableTh>
            <SortableTh
              column="points"
              sort={sort}
              onSort={toggleSort}
              suffix={<InfoTip text="Puntos con el baremo de la época: dos por victoria hasta 1994/95 y tres desde 1995/96." />}
            >
              Pts
            </SortableTh>
            <SortableTh column="played" sort={sort} onSort={toggleSort} className="optional">
              PJ
            </SortableTh>
            <SortableTh
              column="start_elo"
              sort={sort}
              onSort={toggleSort}
              suffix={<InfoTip text="Rating antes del primer partido de la temporada." />}
            >
              ELO inicio
            </SortableTh>
            <SortableTh
              column="end_elo"
              sort={sort}
              onSort={toggleSort}
              suffix={<InfoTip text="Rating al terminar la temporada. Es el valor que arrastra el club a la siguiente." />}
            >
              ELO fin
            </SortableTh>
            <SortableTh
              column="delta"
              sort={sort}
              onSort={toggleSort}
              suffix={<InfoTip text="Diferencia entre el ELO final y el inicial de la temporada." />}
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
        setError(caught instanceof Error ? caught.message : "Error inesperado");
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
            <span className="kicker">ELO histórico</span>
            <h1 className="page-title">
              Toda la historia, <em>en un rating</em>.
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
            <span className="kicker">ELO histórico</span>
            <h1 className="page-title">Toda la historia, en un rating.</h1>
          </div>
        </div>
        <ErrorState
          message={error ?? "No se pudo cargar el ELO histórico."}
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
            ELO histórico · Primera División {data.coverage.from_label}–
            {data.coverage.to_label}
          </span>
          <h1 className="page-title">
            Toda la historia, <em>en un rating</em>.
          </h1>
          <p className="page-sub">
            Reconstruimos todos los partidos de liga desde {data.coverage.from_label}{" "}
            y aplicamos la misma fórmula ELO a cada resultado. El resultado es una
            clasificación de fuerza que atraviesa {data.coverage.seasons}{" "}
            temporadas, {data.coverage.teams} clubes y{" "}
            {formatNumber(data.coverage.matches)} partidos.
          </p>
        </div>
        <div className="status-row">
          <span className="chip">
            Temporadas <strong>{data.coverage.seasons}</strong>
          </span>
          <span className="chip">
            Partidos <strong>{formatNumber(data.coverage.matches)}</strong>
          </span>
          <span className="chip">
            Equipos <strong>{data.coverage.teams}</strong>
          </span>
          <span className="chip">
            Goles <strong>{formatNumber(data.coverage.goals)}</strong>
          </span>
          {data.coverage.current_season ? (
            <span className="chip chip-accent">
              {data.coverage.current_label} en curso
            </span>
          ) : (
            <span className="chip chip-accent">Histórico completo</span>
          )}
        </div>
      </div>

      {data.coverage.current_season ? (
        <div className="notice" style={{ marginBottom: 18 }}>
          <strong>{data.coverage.current_label} está en curso.</strong>
          <span>
            El ranking incluye los partidos ya disputados de la temporada actual.
            Las temporadas cerradas suman {data.coverage.completed_seasons}; la
            actual no reparte títulos en esta tabla.
          </span>
        </div>
      ) : null}

      <div className="historical-records">
        <RecordCard
          label="ELO más alto"
          value={highestTeam ? formatElo(data.records.highest_elo.value) : "—"}
          detail={`${data.records.highest_elo.label} · pico histórico`}
          team={highestTeam}
        />
        <RecordCard
          label="Más títulos"
          value={String(data.records.most_titles.value)}
          detail="ligas desde 1950/51"
          team={titlesTeam}
        />
        <RecordCard
          label="Más temporadas"
          value={String(data.records.most_seasons.value)}
          detail={`${formatNumber(data.records.most_seasons.matches)} partidos`}
          team={seasonsTeam}
        />
        <RecordCard
          label="Mayor subida"
          value={
            data.records.biggest_rise
              ? formatSignedPoints(data.records.biggest_rise.delta)
              : "—"
          }
          detail={data.records.biggest_rise?.label ?? "sin datos"}
          team={riseTeam}
        />
        <RecordCard
          label="Mayor caída"
          value={
            data.records.biggest_fall
              ? formatSignedPoints(data.records.biggest_fall.delta)
              : "—"
          }
          detail={data.records.biggest_fall?.label ?? "sin datos"}
          team={fallTeam}
        />
      </div>

      <section className="panel section-gap">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Ranking histórico</h2>
            <span className="panel-note">
              {activeTeams} clubes siguen en activo. El ELO es el último rating
              calculado; el pico es el máximo que alcanzó el club en una temporada.
            </span>
          </div>
          <div className="segmented" role="group" aria-label="Ordenar el ranking">
            {SORTS.map((option) => (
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
                    Equipo
                  </SortableTh>
                  <SortableTh
                    column="elo"
                    sort={rankingSort}
                    onSort={toggleRankingSort}
                    suffix={<InfoTip text="Rating al último partido disputado por el club en Primera División." />}
                  >
                    ELO
                  </SortableTh>
                  <SortableTh
                    column="peak"
                    sort={rankingSort}
                    onSort={toggleRankingSort}
                    suffix={<InfoTip text="Mejor rating alcanzado y temporada en la que ocurrió." />}
                  >
                    Pico
                  </SortableTh>
                  <SortableTh column="titles" sort={rankingSort} onSort={toggleRankingSort}>
                    Títulos
                  </SortableTh>
                  <SortableTh column="seasons" sort={rankingSort} onSort={toggleRankingSort}>
                    Temporadas
                  </SortableTh>
                  <SortableTh column="last_season" sort={rankingSort} onSort={toggleRankingSort} className="optional">
                    Última
                  </SortableTh>
                  <SortableTh
                    column="delta"
                    sort={rankingSort}
                    onSort={toggleRankingSort}
                    suffix={<InfoTip text="Diferencia entre el ELO final y el rating con el que entró el club en 1950/51 o en su primera temporada." />}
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
                      {team.active ? `${team.last_label} · en curso` : team.last_label}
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
              Ordenado por{" "}
              {{
                position: "posición",
                team: "equipo",
                elo: "ELO",
                peak: "pico",
                titles: "títulos",
                seasons: "temporadas",
                last_season: "última temporada",
                delta: "Δ",
              }[rankingSort.key ?? "elo"]}
              . Los equipos desaparecidos conservan su último rating.
            </span>
            <button
              type="button"
              className="chip"
              onClick={() => setShowAll((value) => !value)}
            >
              {showAll ? "Ver solo el top 15" : `Ver los ${data.teams.length} equipos`}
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
            <h2 className="panel-title">Temporada a temporada</h2>
            <span className="panel-note">
              Campeón, líder ELO y recorrido de cada club en la temporada
              seleccionada.
            </span>
          </div>
          <label className="historical-season-select">
            <span>Temporada</span>
            <select
              className="matchday-select"
              value={season.season}
              onChange={(event) => setSelectedSeason(Number(event.target.value))}
            >
              {[...data.seasons].reverse().map((entry) => (
                <option key={entry.season} value={entry.season}>
                  {entry.label}
                  {entry.complete ? "" : " · en curso"}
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
                {season.complete ? "Campeón" : "Temporada en curso"}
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
                  ? `${season.champion_points} puntos · ELO final ${formatElo(
                      season.champion_elo ?? 0,
                    )}`
                  : `${season.teams.length} equipos · ${formatNumber(
                      season.matches,
                    )} partidos disputados`}
              </span>
            </div>
            <div className="historical-season-side">
              <span>
                Líder ELO:{" "}
                <strong>{eloLeader ? eloLeader.name : "—"}</strong> ·{" "}
                {formatElo(season.elo_leader_elo)}
              </span>
              <span>
                {season.complete
                  ? season.elo_leader_is_champion
                    ? "El campeón también lidera el ELO."
                    : "El campeón no fue el mejor ELO de la temporada."
                  : "La temporada no reparte título hasta que termina."}
              </span>
            </div>
          </div>
          <SeasonTable season={season} teamsById={teamsById} />
          <p className="panel-note" style={{ marginTop: 10 }}>
            Puntos con el baremo de cada época. Desempates: puntos particulares,
            diferencia particular, diferencia general y goles a favor.
          </p>
        </div>
      </section>

      <div className="method section-gap">
        <div className="method-grid">
          <section className="panel method-card">
            <h2>1 · De dónde salen los resultados</h2>
            <p>
              Los {formatNumber(data.coverage.matches)} partidos de Primera
              División se leen de{" "}
              <a
                href={data.source_url}
                target="_blank"
                rel="noreferrer"
                className="link-arrow"
              >
                engsoccerdata
              </a>{" "}
              para {data.coverage.from_label}–2024/25, y de football-data.co.uk
              para 2025/26. El histórico se regenera con{" "}
              <code>scripts/import_historical_elo.py</code>.
            </p>
            <p>
              La temporada actual se añade desde el snapshot real de SimuLiga, así
              que el ranking avanza con las jornadas ya jugadas. En modo demo no se
              mezclan resultados simulados.
            </p>
            <div className="historical-source-facts">
              <span>
                <strong>{data.coverage.completed_seasons}</strong>
                temporadas completas
              </span>
              <span>
                <strong>{formatNumber(data.coverage.matches)}</strong>
                partidos
              </span>
              <span>
                <strong>{data.coverage.teams}</strong>
                clubes
              </span>
              <span>
                <strong>{formatDate(data.coverage.last_date)}</strong>
                último resultado
              </span>
            </div>
            <div className="method-note">
              Cobertura: {data.coverage.from_label}–{data.coverage.to_label} ·{" "}
              {formatNumber(data.coverage.matches)} partidos ·{" "}
              {data.coverage.teams} clubes.
            </div>
          </section>

          <section className="panel method-card">
            <h2>2 · Cómo se calcula</h2>
            <h3>Expectativa de victoria</h3>
            <pre className="formula">{`E_local = 1 / (1 + 10^(-((Elo_local + ${data.params.home_advantage}) - Elo_visitante)/${data.params.elo_scale}))`}</pre>
            <h3>Cambio tras el partido</h3>
            <pre className="formula">{`ΔElo = ${data.params.k} · multiplicador_margen · (resultado − E_local)

resultado: 1 victoria · 0,5 empate · 0 derrota`}</pre>
            <p>
              Todos los clubes parten de {formatElo(data.params.start_rating)} en
              1950/51. El orden de los partidos es cronológico y los puntos que
              gana un equipo los pierde el rival.
            </p>
            <p>
              Los ascendidos entran con 1500 porque el histórico solo contiene
              Primera División. Un club que pasa años fuera conserva su rating y
              vuelve con él.
            </p>
          </section>
        </div>

        <section className="panel method-card">
          <h2>3 · Cómo leer la tabla</h2>
          <ul>
            <li>
              <strong>ELO</strong>: último rating calculado. Para un club que ya no
              está en Primera, es el que tenía en su última temporada.
            </li>
            <li>
              <strong>Pico</strong>: mejor rating alcanzado y temporada. Mide el
              techo histórico, no la fuerza actual.
            </li>
            <li>
              <strong>Títulos</strong>: primeras posiciones con el baremo de puntos
              de cada época y los desempates de LaLiga.
            </li>
            <li>
              <strong>Temporadas</strong>: cursos en Primera desde 1950/51. El club
              con más campañas es también una medida de longevidad.
            </li>
            <li>
              <strong>Δ</strong>: diferencia entre el último ELO y el rating de
              entrada del club. No es la variación de una sola temporada.
            </li>
          </ul>
          <p style={{ marginTop: 14 }}>
            El ELO es una escala relativa de fuerza, no una probabilidad. La
            diferencia entre dos ratings es lo que alimenta al modelo; el número
            absoluto depende del origen y de la historia de cada club.
          </p>
          <div className="page-actions">
            <Link href="/elo" className="link-arrow">
              Ver el ELO de la temporada actual
            </Link>
            <Link href="/metodologia" className="link-arrow">
              Ver el método del modelo
            </Link>
            <Link href="/" className="link-arrow">
              Volver al panel
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
