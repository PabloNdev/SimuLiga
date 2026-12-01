"use client";

import { useState } from "react";
import type { CSSProperties } from "react";
import type { HistoricalSeries, HistoricalTeam } from "@/lib/types";
import { formatElo } from "@/lib/format";
import { ChartTooltip, tooltipTop } from "@/components/ChartTooltip";
import { TeamCrest } from "@/components/TeamCrest";
import { useChartHover } from "@/lib/use-chart-hover";

const WIDTH = 960;
const HEIGHT = 410;
const MARGIN = { top: 18, right: 22, bottom: 38, left: 58 };
const DEFAULT_SELECTED = 8;
const PICKER_VISIBLE = 18;

type Point = { x: number; y: number };

export function HistoricalEloChart({
  teams,
  labels,
  series,
}: {
  teams: HistoricalTeam[];
  labels: string[];
  series: HistoricalSeries[];
}) {
  const lastIndex = Math.max(0, labels.length - 1);
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(teams.slice(0, DEFAULT_SELECTED).map((team) => team.id)),
  );
  const [rangeStart, setRangeStart] = useState(0);
  const [rangeEnd, setRangeEnd] = useState(lastIndex);
  const [showAll, setShowAll] = useState(false);

  const start = Math.min(rangeStart, rangeEnd);
  const end = Math.max(rangeStart, rangeEnd);
  const visibleLabels = labels.slice(start, end + 1);
  const seriesById = new Map(series.map((entry) => [entry.team_id, entry.values]));
  const lineSeries = teams
    .filter((team) => selected.has(team.id))
    .map((team) => ({
      team,
      values: (seriesById.get(team.id) ?? []).slice(start, end + 1),
    }))
    .filter((entry) => entry.values.some((value) => value != null));

  const values = lineSeries
    .flatMap((entry) => entry.values)
    .filter((value): value is number => value != null);
  const rawMin = Math.min(...values, 1500);
  const rawMax = Math.max(...values, 1500);
  const padding = Math.max(16, (rawMax - rawMin) * 0.07);
  const min = rawMin - padding;
  const max = rawMax + padding;
  const chartWidth = WIDTH - MARGIN.left - MARGIN.right;
  const chartHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const x = (index: number) =>
    MARGIN.left + (index * chartWidth) / Math.max(1, visibleLabels.length - 1);
  const y = (value: number) =>
    MARGIN.top + (1 - (value - min) / (max - min)) * chartHeight;

  const yTicks = Array.from({ length: 5 }, (_, index) => {
    const value = max - (index * (max - min)) / 4;
    return { value, y: y(value) };
  });
  const tickCount = Math.min(9, visibleLabels.length);
  const xTickIndices = Array.from(
    new Set(
      Array.from({ length: tickCount }, (_, index) =>
        Math.round((index * (visibleLabels.length - 1)) / Math.max(1, tickCount - 1)),
      ),
    ),
  );

  const { containerRef, hover, onPointerMove, onPointerLeave, onPointerCancel } =
    useChartHover(WIDTH, (viewX) => {
      if (visibleLabels.length === 0) return null;
      if (viewX < MARGIN.left || viewX > WIDTH - MARGIN.right) return null;
      const ratio = (viewX - MARGIN.left) / chartWidth;
      return Math.max(
        0,
        Math.min(
          visibleLabels.length - 1,
          Math.round(ratio * (visibleLabels.length - 1)),
        ),
      );
    });

  const hoverEntries =
    hover == null
      ? []
      : lineSeries
          .map(({ team, values: entryValues }) => ({
            team,
            value: entryValues[hover.index],
          }))
          .sort((a, b) => {
            if (a.value == null) return 1;
            if (b.value == null) return -1;
            return b.value - a.value;
          })
          .map(({ team, value }) => ({
            key: team.id,
            label: team.name,
            color: team.color,
            value: value == null ? "—" : formatElo(value),
            muted: value == null,
          }));

  if (labels.length === 0 || series.length === 0) return null;

  function toggle(teamId: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(teamId)) next.delete(teamId);
      else next.add(teamId);
      return next;
    });
  }

  function pathFor(entryValues: (number | null)[]): string {
    let path = "";
    let open = false;
    entryValues.forEach((value, index) => {
      if (value == null) {
        open = false;
        return;
      }
      const point = `${x(index).toFixed(1)},${y(value).toFixed(1)}`;
      path += `${open ? "L" : "M"}${point} `;
      open = true;
    });
    return path.trim();
  }

  function lastPoint(entryValues: (number | null)[]): Point | null {
    for (let index = entryValues.length - 1; index >= 0; index -= 1) {
      const value = entryValues[index];
      if (value != null) return { x: x(index), y: y(value) };
    }
    return null;
  }

  const pickerTeams = showAll ? teams : teams.slice(0, PICKER_VISIBLE);

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Evolución histórica</h2>
          <span className="panel-note">
            Un punto por temporada, al terminar la liga. La temporada en curso
            muestra el rating actual. Los huecos significan que el club no jugó
            en Primera esa temporada.
          </span>
        </div>
        <span className="chip">
          {visibleLabels[0]} → {visibleLabels[visibleLabels.length - 1]}
        </span>
      </div>
      <div className="panel-body">
        <div className="elo-team-picker historical-team-picker">
          <button
            type="button"
            className="chip elo-team-toggle"
            onClick={() => setSelected(new Set(teams.map((team) => team.id)))}
          >
            Todos
          </button>
          <button
            type="button"
            className="chip elo-team-toggle"
            onClick={() => setSelected(new Set())}
          >
            Ninguno
          </button>
          {pickerTeams.map((team) => {
            const isSelected = selected.has(team.id);
            return (
              <button
                key={team.id}
                type="button"
                className={`chip elo-team-toggle ${isSelected ? "is-on" : ""}`}
                style={{ "--team-color": team.color } as CSSProperties}
                aria-pressed={isSelected}
                title={team.name}
                onClick={() => toggle(team.id)}
              >
                <TeamCrest team={team} size={14} />
                {team.short_name}
              </button>
            );
          })}
          {teams.length > PICKER_VISIBLE ? (
            <button
              type="button"
              className="chip elo-team-toggle historical-picker-more"
              onClick={() => setShowAll((value) => !value)}
            >
              {showAll ? "Ver menos" : `Ver los ${teams.length}`}
            </button>
          ) : null}
        </div>

        <div className="elo-range">
          <label className="elo-range-row">
            <span>Desde</span>
            <input
              type="range"
              min={0}
              max={lastIndex}
              value={rangeStart}
              disabled={lastIndex === 0}
              aria-label="Temporada inicial del rango"
              onChange={(event) => {
                const value = Number(event.target.value);
                setRangeStart(Math.min(value, rangeEnd));
              }}
            />
            <span className="elo-range-value">{labels[start]}</span>
          </label>
          <label className="elo-range-row">
            <span>Hasta</span>
            <input
              type="range"
              min={0}
              max={lastIndex}
              value={rangeEnd}
              disabled={lastIndex === 0}
              aria-label="Temporada final del rango"
              onChange={(event) => {
                const value = Number(event.target.value);
                setRangeEnd(Math.max(value, rangeStart));
              }}
            />
            <span className="elo-range-value">{labels[end]}</span>
          </label>
        </div>

        {lineSeries.length === 0 ? (
          <p className="elo-chart-empty">
            Selecciona al menos un equipo con datos en el rango.
          </p>
        ) : (
          <div
            className="chart-hover-surface"
            ref={containerRef}
            onPointerMove={onPointerMove}
            onPointerLeave={onPointerLeave}
            onPointerCancel={onPointerCancel}
          >
            <svg
              className="elo-combined-chart historical-chart"
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              role="img"
              aria-label="Evolución del ELO histórico de los equipos seleccionados"
            >
            <g className="elo-chart-grid">
              {yTicks.map((tick) => (
                <line
                  key={`y-${tick.value}`}
                  x1={MARGIN.left}
                  x2={WIDTH - MARGIN.right}
                  y1={tick.y}
                  y2={tick.y}
                />
              ))}
              {xTickIndices.map((index) => (
                <line
                  key={`x-${index}`}
                  x1={x(index)}
                  x2={x(index)}
                  y1={MARGIN.top}
                  y2={HEIGHT - MARGIN.bottom}
                />
              ))}
            </g>
            <g className="elo-chart-axis">
              {yTicks.map((tick) => (
                <text
                  key={`y-label-${tick.value}`}
                  x={MARGIN.left - 8}
                  y={tick.y}
                  textAnchor="end"
                  dominantBaseline="middle"
                >
                  {formatElo(tick.value)}
                </text>
              ))}
              {xTickIndices.map((index) => (
                <text
                  key={`x-label-${index}`}
                  x={x(index)}
                  y={HEIGHT - MARGIN.bottom + 17}
                  textAnchor="middle"
                >
                  {visibleLabels[index]}
                </text>
              ))}
            </g>
            <line
              className="elo-chart-origin"
              x1={MARGIN.left}
              x2={WIDTH - MARGIN.right}
              y1={y(1500)}
              y2={y(1500)}
            />
            <text
              className="elo-chart-origin-label"
              x={WIDTH - MARGIN.right}
              y={y(1500) - 5}
              textAnchor="end"
            >
              1500
            </text>
            {lineSeries.map(({ team, values: entryValues }, index) => {
              const last = lastPoint(entryValues);
              return (
                <g key={team.id}>
                  <path
                    d={pathFor(entryValues)}
                    fill="none"
                    stroke={team.color}
                    strokeWidth={index < 3 ? 2.5 : 1.8}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    opacity={index < 3 ? 0.95 : 0.72}
                  />
                  {last ? (
                    <circle
                      cx={last.x}
                      cy={last.y}
                      r={index < 3 ? 3.2 : 2.2}
                      fill={team.color}
                    />
                  ) : null}
                </g>
              );
            })}
            {hover ? (
              <g className="chart-hover-layer" aria-hidden="true">
                <line
                  className="chart-hover-line"
                  x1={x(hover.index)}
                  x2={x(hover.index)}
                  y1={MARGIN.top}
                  y2={HEIGHT - MARGIN.bottom}
                />
                {lineSeries.map(({ team, values: entryValues }) => {
                  const value = entryValues[hover.index];
                  return value == null ? null : (
                    <circle
                      key={`hover-${team.id}`}
                      className="chart-hover-dot"
                      cx={x(hover.index)}
                      cy={y(value)}
                      r={3.2}
                      fill={team.color}
                    />
                  );
                })}
              </g>
            ) : null}
          </svg>
            {hover ? (
              <ChartTooltip
                title={visibleLabels[hover.index]}
                entries={hoverEntries}
                left={hover.left}
                top={tooltipTop(hover.top, hover.height, hoverEntries.length)}
                flip={hover.flip}
              />
            ) : null}
          </div>
        )}

        <p className="panel-note" style={{ marginTop: 8 }}>
          El ELO de cada punto es el rating al cierre de esa temporada; en la
          actual, el del último partido jugado. La línea discontinua marca el
          origen de 1500. Pasa el cursor por una temporada para ver todos los
          ratings seleccionados.
        </p>
      </div>
    </section>
  );
}
