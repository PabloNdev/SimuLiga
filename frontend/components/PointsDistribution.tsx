"use client";

import type { CSSProperties } from "react";
import type { TeamProjection } from "@/lib/types";
import { formatProbability } from "@/lib/format";
import { useLocale } from "@/lib/i18n";
import { ChartTooltip, tooltipTop } from "@/components/ChartTooltip";
import { TeamCrest } from "@/components/TeamCrest";
import { useChartHover } from "@/lib/use-chart-hover";

const WIDTH = 760;
const HEIGHT = 230;
const MARGIN = { top: 12, right: 12, bottom: 26, left: 30 };

export function PointsDistribution({
  teams,
  selectedTeam,
  onSelect,
}: {
  teams: TeamProjection[];
  selectedTeam: string;
  onSelect: (teamId: string) => void;
}) {
  const { tr } = useLocale();
  const selected =
    teams.find((team) => team.team.id === selectedTeam) ?? teams[0];
  const histogram = selected.points_histogram;
  const maxPoints = Math.min(
    histogram.length - 1,
    Math.max(selected.p90_points + 6, 60),
  );
  const visible = histogram.slice(0, maxPoints + 1);
  const peak = Math.max(...visible, 0.0001);
  const plotWidth = WIDTH - MARGIN.left - MARGIN.right;
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const barWidth = plotWidth / visible.length;
  const x = (points: number) =>
    MARGIN.left + (points / Math.max(1, maxPoints)) * plotWidth;
  const bandStart = x(selected.p10_points);
  const bandEnd = x(selected.p90_points);
  const medianX = x(selected.median_points);
  const ticks = [];
  for (let point = 0; point <= maxPoints; point += 10) ticks.push(point);

  const { containerRef, hover, onPointerMove, onPointerLeave, onPointerCancel } =
    useChartHover(WIDTH, (viewX) => {
      if (visible.length === 0) return null;
      if (viewX < MARGIN.left || viewX > WIDTH - MARGIN.right) return null;
      const ratio = (viewX - MARGIN.left) / plotWidth;
      return Math.max(
        0,
        Math.min(visible.length - 1, Math.floor(ratio * visible.length)),
      );
    });
  const hoverX =
    hover == null ? null : MARGIN.left + (hover.index + 0.5) * barWidth;
  const hoverEntries =
    hover == null
      ? []
      : [
          {
            key: selected.team.id,
            label: selected.team.name,
            color: selected.team.color,
            value: formatProbability(visible[hover.index] ?? 0),
          },
        ];

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">
            {tr("Distribución de puntos", "Points distribution")}
          </h2>
          <span className="panel-note">
            {tr(
              "Elige un equipo para ver dónde suele terminar. La banda clara concentra el 80% central de las simulaciones. Pasa el cursor por una barra para ver su probabilidad.",
              "Pick a team to see where it usually finishes. The shaded band covers the middle 80% of simulations. Hover over a bar to see its probability."
            )}
          </span>
        </div>
        <span className="chip">
          {selected.team.name} <strong>{formatProbability(selected.champion_probability)}</strong>
        </span>
      </div>
      <div className="panel-body">
        <div
          className="team-picker"
          role="group"
          aria-label={tr("Elegir equipo", "Select team")}
        >
          {teams.map((team) => (
            <button
              key={team.team.id}
              type="button"
              className="team-chip"
              aria-pressed={team.team.id === selected.team.id}
              onClick={() => onSelect(team.team.id)}
            >
              <TeamCrest team={team.team} size={14} />
              {team.team.short_name}
            </button>
          ))}
        </div>

        <div className="distribution-grid">
          <div
            className="chart-hover-surface"
            ref={containerRef}
            onPointerMove={onPointerMove}
            onPointerLeave={onPointerLeave}
            onPointerCancel={onPointerCancel}
          >
            <svg
              className="distribution-chart"
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              role="img"
              aria-label={tr(
                `Distribución de puntos de ${selected.team.name}: mediana ${selected.median_points}, rango ${selected.p10_points} a ${selected.p90_points}`,
                `Points distribution for ${selected.team.name}: median ${selected.median_points}, range ${selected.p10_points} to ${selected.p90_points}`
              )}
            >
            <rect
              x={bandStart}
              y={MARGIN.top}
              width={Math.max(1, bandEnd - bandStart)}
              height={plotHeight}
              className="range-band"
              rx={4}
            />
            {ticks.map((point) => (
              <g key={point}>
                <line
                  x1={x(point)}
                  x2={x(point)}
                  y1={MARGIN.top}
                  y2={MARGIN.top + plotHeight}
                  className="grid-line"
                />
                <text x={x(point)} y={HEIGHT - 8} textAnchor="middle">
                  {point}
                </text>
              </g>
            ))}
            {visible.map((probability, points) => {
              const height = (probability / peak) * (plotHeight - 8);
              return (
                <rect
                  key={points}
                  x={MARGIN.left + points * barWidth + 0.5}
                  y={MARGIN.top + plotHeight - height}
                  width={Math.max(1, barWidth - 1)}
                  height={Math.max(0, height)}
                  rx={1.5}
                  className="bar-shape"
                  style={{ fill: selected.team.color, opacity: 0.62 } as CSSProperties}
                />
              );
            })}
            <line
              x1={medianX}
              x2={medianX}
              y1={MARGIN.top - 3}
              y2={MARGIN.top + plotHeight}
              className="median-line"
            />
            <text x={medianX + 4} y={MARGIN.top + 9}>
              {tr("mediana", "median")} {selected.median_points}
            </text>
            <line
              x1={MARGIN.left}
              x2={WIDTH - MARGIN.right}
              y1={MARGIN.top + plotHeight}
              y2={MARGIN.top + plotHeight}
              className="axis"
            />
            {hover && hoverX != null ? (
              <g className="chart-hover-layer" aria-hidden="true">
                <line
                  className="chart-hover-line"
                  x1={hoverX}
                  x2={hoverX}
                  y1={MARGIN.top}
                  y2={MARGIN.top + plotHeight}
                />
              </g>
            ) : null}
          </svg>
            {hover ? (
              <ChartTooltip
                title={tr(`${hover.index} puntos`, `${hover.index} points`)}
                entries={hoverEntries}
                left={hover.left}
                top={tooltipTop(hover.top, hover.height, hoverEntries.length)}
                flip={hover.flip}
              />
            ) : null}
          </div>

          <div className="team-summary">
            <div className="summary-line">
              <span>{tr("Puntos esperados", "Expected points")}</span>
              <strong>{selected.expected_points.toFixed(1)}</strong>
            </div>
            <div className="summary-line">
              <span>{tr("Rango probable", "Likely range")}</span>
              <strong>
                {selected.p10_points}–{selected.p90_points}
              </strong>
            </div>
            <div className="summary-line">
              <span>{tr("Posición esperada", "Expected position")}</span>
              <strong>{selected.expected_position.toFixed(1)}</strong>
            </div>
            <div className="summary-line">
              <span>{tr("Posición más probable", "Most likely position")}</span>
              <strong>
                {tr(
                  `${selected.most_likely_position}.º`,
                  `#${selected.most_likely_position}`
                )}
              </strong>
            </div>
            <div className="summary-line">
              <span>{tr("Campeón", "Champion")}</span>
              <strong>{formatProbability(selected.champion_probability)}</strong>
            </div>
            <div className="summary-line">
              <span>Top 4</span>
              <strong>{formatProbability(selected.top4_probability)}</strong>
            </div>
            <div className="summary-line">
              <span>{tr("Descenso", "Relegation")}</span>
              <strong>{formatProbability(selected.relegation_probability)}</strong>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
