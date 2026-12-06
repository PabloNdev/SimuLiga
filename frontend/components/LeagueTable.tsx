"use client";

import { useMemo } from "react";
import type { Standing, TeamProjection } from "@/lib/types";
import type { SeasonPayload } from "@/lib/types";
import { formatProbability } from "@/lib/format";
import { useLocale } from "@/lib/i18n";
import { sortRowsBy, useTableSort } from "@/lib/use-table-sort";
import { InfoTip } from "@/components/InfoTip";
import { ProbabilityBar } from "@/components/ProbabilityBar";
import { RangeBar } from "@/components/RangeBar";
import { SortableTh } from "@/components/SortableTh";
import { TeamBadge } from "@/components/TeamBadge";

export type Metric = "champion" | "top4" | "relegation";

function metricValue(projection: TeamProjection, metric: Metric): number {
  if (metric === "champion") return projection.champion_probability;
  if (metric === "top4") return projection.top4_probability;
  return projection.relegation_probability;
}

export function LeagueTable({
  season,
  projection,
  metric,
  selectedTeam,
  onSelect,
  baseStandings,
  baseLabel,
}: {
  season: SeasonPayload;
  projection: TeamProjection[];
  metric: Metric;
  selectedTeam: string | null;
  onSelect: (teamId: string) => void;
  baseStandings?: Standing[];
  baseLabel?: string;
}) {
  const { tr } = useLocale();
  const resolvedBaseLabel = baseLabel ?? tr("Hoy", "Now");
  const metricsMap: Record<
    Metric,
    { label: string; tone: "good" | "europe" | "danger"; help: string }
  > = {
    champion: {
      label: tr("Campeón", "Champion"),
      tone: "good",
      help: tr(
        "Porcentaje de temporadas simuladas en las que el equipo termina 1.º.",
        "Percentage of simulated seasons in which the team finishes 1st."
      ),
    },
    top4: {
      label: "Top 4",
      tone: "europe",
      help: tr(
        "Porcentaje de temporadas simuladas en las que el equipo termina entre los cuatro primeros.",
        "Percentage of simulated seasons in which the team finishes in the top four."
      ),
    },
    relegation: {
      label: tr("Descenso", "Relegation"),
      tone: "danger",
      help: tr(
        "Porcentaje de temporadas simuladas en las que el equipo termina en los tres últimos puestos.",
        "Percentage of simulated seasons in which the team finishes in the bottom three."
      ),
    },
  };
  const standings = useMemo(
    () =>
      new Map(
        (baseStandings ?? season.standings).map((row) => [row.team.id, row]),
      ),
    [baseStandings, season.standings],
  );
  const config = metricsMap[metric];
  type LeagueSortKey =
    | "position"
    | "expected_position"
    | "team"
    | "points"
    | "played"
    | "gd"
    | "metric"
    | "expected_points"
    | "range";
  const { sort, toggleSort } = useTableSort<LeagueSortKey>(null, "asc");

  const sortedProjection = useMemo(
    () =>
      sortRowsBy(projection, sort, (row, key) => {
        const standing = standings.get(row.team.id);
        switch (key) {
          case "position":
            return standing?.position ?? null;
          case "expected_position":
            return row.expected_position;
          case "team":
            return row.team.name;
          case "points":
            return standing?.points ?? null;
          case "played":
            return standing?.played ?? null;
          case "gd":
            return standing?.goal_difference ?? null;
          case "metric":
            return metricValue(row, metric);
          case "expected_points":
            return row.expected_points;
          case "range":
            return row.p90_points - row.p10_points;
        }
      }),
    [projection, sort, standings, metric],
  );

  return (
    <div className="table-wrap">
      <table className="league-table">
        <thead>
          <tr>
            <SortableTh column="position" sort={sort} onSort={toggleSort} initialDirection="asc">
              {resolvedBaseLabel}
            </SortableTh>
            <SortableTh
              column="expected_position"
              sort={sort}
              onSort={toggleSort}
              initialDirection="asc"
              suffix={
                <InfoTip
                  text={tr(
                    "Posición media esperada al final de la temporada.",
                    "Average expected finishing position at the end of the season."
                  )}
                />
              }
            >
              {tr("Proy.", "Proj.")}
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
                    "Puntos reales ya conseguidos en los partidos jugados.",
                    "Actual points already earned from played matches."
                  )}
                />
              }
            >
              Pts
            </SortableTh>
            <SortableTh column="played" sort={sort} onSort={toggleSort} className="optional">
              {tr("PJ", "MP")}
            </SortableTh>
            <SortableTh column="gd" sort={sort} onSort={toggleSort} className="optional">
              {tr("DG", "GD")}
            </SortableTh>
            <SortableTh
              column="metric"
              sort={sort}
              onSort={toggleSort}
              className="prob-cell"
              suffix={<InfoTip text={config.help} />}
            >
              {config.label}
            </SortableTh>
            <SortableTh
              column="expected_points"
              sort={sort}
              onSort={toggleSort}
              suffix={
                <InfoTip
                  text={tr(
                    "Media de puntos al final de la temporada en todas las simulaciones.",
                    "Average end-of-season points across all simulations."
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
              className="range-cell"
              suffix={
                <InfoTip
                  text={tr(
                    "P10–P90: el 80% central de las temporadas simuladas cae dentro de este rango de puntos.",
                    "P10–P90: the middle 80% of simulated seasons fall within this points range."
                  )}
                />
              }
            >
              {tr("Rango", "Range")}
            </SortableTh>
          </tr>
        </thead>
        <tbody>
          {sortedProjection.map((row) => {
            const standing = standings.get(row.team.id);
            const value = metricValue(row, metric);
            const projectedEurope = row.expected_position <= 4;
            const projectedRelegation = row.expected_position >= 18;
            return (
              <tr
                key={row.team.id}
                className={[
                  selectedTeam === row.team.id ? "is-selected" : "",
                  projectedRelegation ? "is-relegation" : projectedEurope ? "is-europe" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => onSelect(row.team.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(row.team.id);
                  }
                }}
                tabIndex={0}
                aria-label={tr(
                  `${row.team.name}, probabilidad de ${config.label.toLowerCase()} ${formatProbability(value)}`,
                  `${row.team.name}, ${config.label.toLowerCase()} probability ${formatProbability(value)}`
                )}
              >
                <td className="pos-cell">{standing?.position ?? "—"}</td>
                <td className="pos-cell">{row.expected_position.toFixed(1)}</td>
                <td className="team-cell">
                  <TeamBadge team={row.team} />
                </td>
                <td className="num">{standing?.points ?? "—"}</td>
                <td className="num optional">{standing?.played ?? "—"}</td>
                <td className="num optional">
                  {standing ? (standing.goal_difference > 0 ? "+" : "") + standing.goal_difference : "—"}
                </td>
                <td className="prob-cell">
                  <span className="prob-inline">
                    <ProbabilityBar
                      value={value}
                      tone={config.tone}
                      label={`${row.team.name} ${config.label}`}
                    />
                    <span className="prob-value">{formatProbability(value)}</span>
                  </span>
                </td>
                <td className="num">{row.expected_points.toFixed(1)}</td>
                <td className="range-cell">
                  <RangeBar
                    p10={row.p10_points}
                    median={row.median_points}
                    p90={row.p90_points}
                    max={Math.max(100, row.p90_points + 4)}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
