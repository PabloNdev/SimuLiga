"use client";

import { useMemo } from "react";
import type {
  ChampionsMatchItem,
  ChampionsStanding,
} from "@/lib/champions-types";
import { sortRowsBy, useTableSort } from "@/lib/use-table-sort";
import { SortableTh } from "@/components/SortableTh";
import { TeamBadge } from "@/components/TeamBadge";

type PotResult = "win" | "draw" | "loss" | null;

interface PotOpponent {
  name: string;
  matchday: number;
  home: boolean;
  result: PotResult;
  score: [number | null, number | null] | null;
}

function zoneClass(position: number): string {
  if (position <= 8) return "is-direct";
  if (position <= 24) return "is-playoff";
  return "is-out";
}

function resultClass(result: PotResult): string {
  if (result === "win") return "is-win";
  if (result === "draw") return "is-draw";
  if (result === "loss") return "is-loss";
  return "is-pending";
}

function resultLabel(result: PotResult): string {
  if (result === "win") return "Victoria";
  if (result === "draw") return "Empate";
  if (result === "loss") return "Derrota";
  return "Pendiente";
}

function opponentGroups(
  teamId: string,
  matchesByTeam: Map<string, ChampionsMatchItem[]>,
): Record<number, PotOpponent[]> {
  const groups: Record<number, PotOpponent[]> = { 1: [], 2: [], 3: [], 4: [] };
  for (const match of matchesByTeam.get(teamId) ?? []) {
    const isHome = match.home.id === teamId;
    const opponent = isHome ? match.away : match.home;
    const pot = opponent.pot;
    if (pot == null || pot < 1 || pot > 4) continue;
    let result: PotResult = null;
    if (match.status === "played" && match.outcome) {
      if (match.outcome === "D") result = "draw";
      else if (
        (isHome && match.outcome === "H") ||
        (!isHome && match.outcome === "A")
      ) {
        result = "win";
      } else {
        result = "loss";
      }
    }
    groups[pot].push({
      name: opponent.name,
      matchday: match.matchday,
      home: isHome,
      result,
      score: match.score,
    });
  }
  for (const pot of [1, 2, 3, 4]) {
    groups[pot].sort((a, b) => a.matchday - b.matchday);
  }
  return groups;
}

export function LeaguePhaseTable({
  standings,
  matches,
}: {
  standings: ChampionsStanding[];
  matches: ChampionsMatchItem[];
}) {
  const matchesByTeam = useMemo(() => {
    const map = new Map<string, ChampionsMatchItem[]>();
    for (const match of matches) {
      for (const teamId of [match.home.id, match.away.id]) {
        const list = map.get(teamId);
        if (list) list.push(match);
        else map.set(teamId, [match]);
      }
    }
    return map;
  }, [matches]);

  type LeaguePhaseSortKey =
    | "position"
    | "team"
    | "pot"
    | "played"
    | "won"
    | "drawn"
    | "lost"
    | "gf"
    | "ga"
    | "gd"
    | "points";
  const { sort, toggleSort } = useTableSort<LeaguePhaseSortKey>(null, "asc");

  const sortedStandings = useMemo(
    () =>
      sortRowsBy(standings, sort, (row, key) => {
        switch (key) {
          case "position":
            return row.position;
          case "team":
            return row.team.name;
          case "pot":
            return row.team.pot ?? null;
          case "played":
            return row.played;
          case "won":
            return row.won;
          case "drawn":
            return row.drawn;
          case "lost":
            return row.lost;
          case "gf":
            return row.goals_for;
          case "ga":
            return row.goals_against;
          case "gd":
            return row.goal_difference;
          case "points":
            return row.points;
        }
      }),
    [standings, sort],
  );

  return (
    <div className="table-wrap">
      <table className="league-table champions-table">
        <thead>
          <tr>
            <SortableTh column="position" sort={sort} onSort={toggleSort} initialDirection="asc">
              #
            </SortableTh>
            <SortableTh column="team" sort={sort} onSort={toggleSort} initialDirection="asc">
              Equipo
            </SortableTh>
            <SortableTh
              column="pot"
              sort={sort}
              onSort={toggleSort}
              initialDirection="asc"
              title="Resultados contra los bombos 1 a 4"
            >
              Bombos
            </SortableTh>
            <SortableTh column="played" sort={sort} onSort={toggleSort}>
              PJ
            </SortableTh>
            <SortableTh column="won" sort={sort} onSort={toggleSort}>
              G
            </SortableTh>
            <SortableTh column="drawn" sort={sort} onSort={toggleSort}>
              E
            </SortableTh>
            <SortableTh column="lost" sort={sort} onSort={toggleSort}>
              P
            </SortableTh>
            <SortableTh column="gf" sort={sort} onSort={toggleSort}>
              GF
            </SortableTh>
            <SortableTh column="ga" sort={sort} onSort={toggleSort}>
              GC
            </SortableTh>
            <SortableTh column="gd" sort={sort} onSort={toggleSort}>
              DG
            </SortableTh>
            <SortableTh column="points" sort={sort} onSort={toggleSort}>
              Pts
            </SortableTh>
          </tr>
        </thead>
        <tbody>
          {sortedStandings.map((row) => {
            const groups = opponentGroups(row.team.id, matchesByTeam);
            return (
              <tr key={row.team.id} className={zoneClass(row.position)}>
                <td className="pos-cell">{row.position}</td>
                <td className="team-cell">
                  <TeamBadge team={row.team} />
                </td>
                <td className="pot-cell">
                  <div className="pot-grid">
                    {[1, 2, 3, 4].map((pot) => (
                      <div className="pot-group" key={pot}>
                        <span className="pot-label">B{pot}</span>
                        <span className="pot-squares">
                          {[0, 1].map((index) => {
                            const opponent = groups[pot][index];
                            const label = opponent
                              ? `B${pot} · ${opponent.name} · ${
                                  opponent.home ? "Local" : "Visitante"
                                } · ${resultLabel(opponent.result)}${
                                  opponent.result && opponent.score
                                    ? ` (${opponent.score[0]}–${opponent.score[1]})`
                                    : ""
                                }`
                              : `B${pot} · Sin rival asignado`;
                            return (
                              <span
                                key={`${pot}-${index}`}
                                className={`pot-square ${
                                  opponent
                                    ? resultClass(opponent.result)
                                    : "is-pending"
                                }`}
                                title={label}
                                aria-label={label}
                                role="img"
                              />
                            );
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                </td>
                <td className="num">{row.played}</td>
                <td className="num">{row.won}</td>
                <td className="num">{row.drawn}</td>
                <td className="num">{row.lost}</td>
                <td className="num">{row.goals_for}</td>
                <td className="num">{row.goals_against}</td>
                <td className="num">{row.goal_difference}</td>
                <td className="num">
                  <strong>{row.points}</strong>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="champions-legend">
        <span>
          <i className="zone-dot zone-dot-direct" /> 1-8 · octavos
        </span>
        <span>
          <i className="zone-dot zone-dot-playoff" /> 9-24 · playoff
        </span>
        <span>
          <i className="zone-dot zone-dot-out" /> 25-36 · eliminado
        </span>
        <span>
          <i className="pot-dot pot-dot-win" /> victoria
        </span>
        <span>
          <i className="pot-dot pot-dot-draw" /> empate
        </span>
        <span>
          <i className="pot-dot pot-dot-loss" /> derrota
        </span>
        <span>
          <i className="pot-dot pot-dot-pending" /> pendiente
        </span>
      </div>
    </div>
  );
}
