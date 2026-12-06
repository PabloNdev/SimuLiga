"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";

import { ApiError, getProjectionHistory } from "@/lib/api";
import {
  formatProbability,
  formatSignedProbability,
  formatUpdatedAt,
} from "@/lib/format";
import type {
  ForecastMetric,
  ProjectionHistoryPayload,
  ProjectionHistorySeries,
  Team,
} from "@/lib/types";
import { ErrorState, LoadingState } from "@/components/States";
import { SortableTh } from "@/components/SortableTh";
import { TeamBadge } from "@/components/TeamBadge";
import { TeamCrest } from "@/components/TeamCrest";
import { ChartTooltip, tooltipTop } from "@/components/ChartTooltip";
import { useChartHover } from "@/lib/use-chart-hover";
import { sortRowsBy, useTableSort } from "@/lib/use-table-sort";

const WIDTH = 960;
const HEIGHT = 420;
const MARGIN = { top: 24, right: 24, bottom: 40, left: 58 };
const METRIC_ORDER: ForecastMetric[] = ["champion", "europe", "relegation"];
const METRIC_HREFS: Record<ForecastMetric, string> = {
  champion: "/evolucion",
  europe: "/evolucion/europa",
  relegation: "/evolucion/descenso",
};

const METRICS: Record<
  ForecastMetric,
  {
    label: string;
    title: string;
    description: string;
    defaultCount: number;
  }
> = {
  champion: {
    label: "Campeón",
    title: "Carrera por el título",
    description:
      "Probabilidad de terminar primero. El punto de la J1 es la previsión de pretemporada; el último, la de la jornada actual.",
    defaultCount: 6,
  },
  europe: {
    label: "Europa",
    title: "Clasificación europea",
    description:
      "Probabilidad de acabar entre los seis primeros, la zona que reparte plazas europeas en LaLiga.",
    defaultCount: 8,
  },
  relegation: {
    label: "Descenso",
    title: "Lucha por la permanencia",
    description:
      "Probabilidad de terminar en los tres últimos puestos. Cuanto más alta, más cerca del descenso.",
    defaultCount: 6,
  },
};

type DeltaTone = "up" | "down" | "flat";

interface TeamRow {
  team: Team;
  series: ProjectionHistorySeries | null;
  first: number;
  current: number;
  delta: number;
}

function valueAt(
  series: ProjectionHistorySeries | null,
  metric: ForecastMetric,
  index: number,
): number {
  return series ? (series[metric][index] ?? 0) : 0;
}

function buildRows(
  data: ProjectionHistoryPayload,
  metric: ForecastMetric,
): TeamRow[] {
  const last = Math.max(0, data.labels.length - 1);
  const seriesById = new Map(
    data.series.map((series) => [series.team_id, series]),
  );
  return data.teams
    .map((team) => {
      const series = seriesById.get(team.id) ?? null;
      const first = valueAt(series, metric, 0);
      const current = valueAt(series, metric, last);
      return { team, series, first, current, delta: current - first };
    })
    .sort(
      (a, b) =>
        b.current - a.current || a.team.name.localeCompare(b.team.name, "es"),
    );
}

function toneForDelta(delta: number, metric: ForecastMetric): DeltaTone {
  if (Math.abs(delta) < 0.005) return "flat";
  const improves =
    metric === "relegation" ? delta < 0 : delta > 0;
  return improves ? "up" : "down";
}

function percentTick(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function Sparkline({
  values,
  color,
}: {
  values: number[];
  color: string;
}) {
  if (values.length < 2) {
    return <span className="forecast-spark-empty">—</span>;
  }
  const width = 124;
  const height = 30;
  const pad = 3;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (index: number) =>
    pad + (index * (width - pad * 2)) / (values.length - 1);
  const y = (value: number) =>
    height - pad - ((value - min) / span) * (height - pad * 2);
  const path = values
    .map(
      (value, index) =>
        `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(value).toFixed(1)}`,
    )
    .join(" ");
  const last = values.length - 1;

  return (
    <svg
      className="forecast-spark"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Tendencia desde la primera jornada"
    >
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <title>
          {`J1 ${formatProbability(values[0])} → J${values.length} ${formatProbability(values[last])}`}
        </title>
      </path>
      <circle cx={x(0)} cy={y(values[0])} r={1.8} fill={color} opacity={0.5} />
      <circle cx={x(last)} cy={y(values[last])} r={2.4} fill={color} />
    </svg>
  );
}

export function ForecastEvolution({
  initialData,
  initialMetric = "champion",
}: {
  initialData?: ProjectionHistoryPayload;
  initialMetric?: ForecastMetric;
}) {
  const [data, setData] = useState<ProjectionHistoryPayload | null>(
    initialData ?? null,
  );
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (initialData) return;
    const controller = new AbortController();
    getProjectionHistory(controller.signal)
      .then((payload) => {
        if (controller.signal.aborted) return;
        setData(payload);
        setLoading(false);
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }
        const message =
          caught instanceof ApiError || caught instanceof Error
            ? caught.message
            : "Error inesperado";
        setError(message);
        setLoading(false);
      });
    return () => controller.abort();
  }, [reloadKey, initialData]);

  if (loading) {
    return (
      <div className="container">
        <PageIntro />
        <LoadingState
          title="Reconstruyendo la temporada"
          note="Simulando cada jornada desde la J1 hasta hoy."
        />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="container">
        <PageIntro />
        <ErrorState
          message={error ?? "No se pudo cargar el histórico de previsiones."}
          onRetry={() => {
            setLoading(true);
            setError(null);
            setReloadKey((value) => value + 1);
          }}
        />
      </div>
    );
  }

  return (
    <ForecastEvolutionView
      key={`${data.data_version}-${initialMetric}`}
      data={data}
      metric={initialMetric}
    />
  );
}

function PageIntro() {
  return (
    <div className="page-head">
      <div>
        <span className="kicker">Evolución de previsiones · LaLiga 2026/27</span>
        <h1 className="page-title">
          De la J1 a <em>hoy</em>.
        </h1>
        <p className="page-sub">
          La misma temporada, simulada al inicio de cada jornada con los
          resultados reales ya jugados. Así se ve qué cambió en la pelea por el
          título, las plazas europeas y el descenso.
        </p>
      </div>
    </div>
  );
}

function ForecastEvolutionView({
  data,
  metric,
}: {
  data: ProjectionHistoryPayload;
  metric: ForecastMetric;
}) {
  const [selections, setSelections] = useState<
    Record<ForecastMetric, Set<string>>
  >(() => {
    const initial = METRIC_ORDER.reduce(
      (accumulator, key) => {
        accumulator[key] = new Set(
          buildRows(data, key)
            .slice(0, METRICS[key].defaultCount)
            .map((row) => row.team.id),
        );
        return accumulator;
      },
      {} as Record<ForecastMetric, Set<string>>,
    );
    return initial;
  });

  const rowsByMetric = useMemo(() => {
    return METRIC_ORDER.reduce(
      (accumulator, key) => {
        accumulator[key] = buildRows(data, key);
        return accumulator;
      },
      {} as Record<ForecastMetric, TeamRow[]>,
    );
  }, [data]);

  const rows = rowsByMetric[metric];
  const config = METRICS[metric];
  const selected = selections[metric];

  const selectedRows = rows.filter((row) => selected.has(row.team.id));
  const indexLast = Math.max(0, data.labels.length - 1);
  const chartValues = selectedRows.flatMap(
    (row) => row.series?.[metric] ?? [],
  );
  const rawMax = Math.max(0.1, ...chartValues);
  const yMax =
    [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].find(
      (candidate) => candidate >= rawMax * 1.08,
    ) ?? 1;
  const chartWidth = WIDTH - MARGIN.left - MARGIN.right;
  const chartHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const x = (index: number) => {
    if (data.labels.length <= 1) return MARGIN.left + chartWidth / 2;
    return MARGIN.left + (index / (data.labels.length - 1)) * chartWidth;
  };
  const y = (value: number) =>
    MARGIN.top + (1 - value / yMax) * chartHeight;
  const yTicks = Array.from({ length: 5 }, (_, index) => (yMax * index) / 4);

  const xTickIndexes = useMemo(() => {
    const count = data.labels.length;
    if (count <= 10) {
      return Array.from({ length: count }, (_, index) => index);
    }
    const step = Math.ceil((count - 1) / 8);
    const indexes = new Set<number>();
    for (let index = 0; index < count; index += step) indexes.add(index);
    indexes.add(count - 1);
    return [...indexes].sort((a, b) => a - b);
  }, [data.labels.length]);

  const { containerRef, hover, onPointerMove, onPointerLeave, onPointerCancel } =
    useChartHover(WIDTH, (viewX) => {
      if (data.labels.length === 0) return null;
      if (viewX < MARGIN.left || viewX > WIDTH - MARGIN.right) return null;
      if (data.labels.length === 1) return 0;
      const ratio = (viewX - MARGIN.left) / chartWidth;
      return Math.max(
        0,
        Math.min(
          data.labels.length - 1,
          Math.round(ratio * (data.labels.length - 1)),
        ),
      );
    });

  const hoverEntries =
    hover == null
      ? []
      : selectedRows
          .map((row) => ({
            team: row.team,
            value: row.series?.[metric][hover.index] ?? 0,
          }))
          .sort((a, b) => b.value - a.value)
          .map(({ team, value }) => ({
            key: team.id,
            label: team.name,
            color: team.color,
            value: formatProbability(value),
          }));

  const riser = [...rows].sort((a, b) => b.delta - a.delta)[0];
  const faller = [...rows].sort((a, b) => a.delta - b.delta)[0];
  const showMovement = Math.max(
    Math.abs(riser?.delta ?? 0),
    Math.abs(faller?.delta ?? 0),
  );

  function toggleTeam(teamId: string) {
    setSelections((current) => {
      const next = new Set(current[metric]);
      if (next.has(teamId)) {
        next.delete(teamId);
      } else {
        next.add(teamId);
      }
      return { ...current, [metric]: next };
    });
  }

  function selectAll() {
    setSelections((current) => ({
      ...current,
      [metric]: new Set(rows.map((row) => row.team.id)),
    }));
  }

  function clearSelection() {
    setSelections((current) => ({
      ...current,
      [metric]: new Set(),
    }));
  }

  function resetSelection() {
    setSelections((current) => ({
      ...current,
      [metric]: new Set(
        rows.slice(0, config.defaultCount).map((row) => row.team.id),
      ),
    }));
  }

  const { sort: tableSort, toggleSort: toggleTableSort } = useTableSort<
    "team" | "first" | "current" | "delta" | "trend"
  >(null, "desc");
  const sortedRows = useMemo(
    () =>
      sortRowsBy(rows, tableSort, (row, key) => {
        switch (key) {
          case "team":
            return row.team.name;
          case "first":
            return row.first;
          case "current":
            return row.current;
          case "delta":
          case "trend":
            return row.delta;
        }
      }),
    [rows, tableSort],
  );

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <span className="kicker">
            Evolución de previsiones · LaLiga 2026/27
          </span>
          <h1 className="page-title">
            De la J1 a <em>hoy</em>.
          </h1>
          <p className="page-sub">
            La misma temporada, simulada al inicio de cada jornada con los
            resultados reales ya jugados. Así se ve qué cambió en la pelea por
            el título, las plazas europeas y el descenso.
          </p>
        </div>
        <div className="status-row">
          <span className="chip">
            J1 → <strong>J{data.current_matchday}</strong>
          </span>
          <span className="chip">
            <strong>{data.n_sims.toLocaleString("es-ES")}</strong> simulaciones
            por jornada
          </span>
          <span className="chip">
            Actualizado <strong>{formatUpdatedAt(data.updated_at)}</strong>
          </span>
        </div>
      </div>

      <nav className="forecast-menu" aria-label="Previsión">
        {METRIC_ORDER.map((key) => {
          const leader = rowsByMetric[key][0];
          const isActive = key === metric;
          return (
            <a
              key={key}
              href={METRIC_HREFS[key]}
              className={`forecast-menu-card ${isActive ? "is-on" : ""}`}
              aria-current={isActive ? "page" : undefined}
            >
              <span className="forecast-menu-label">
                {METRICS[key].label}
              </span>
              <span className="forecast-menu-team">
                {leader ? <TeamCrest team={leader.team} size={20} /> : null}
                <strong>{leader?.team.name ?? "—"}</strong>
              </span>
              <span className="forecast-menu-value">
                {leader ? formatProbability(leader.current) : "—"}
                {leader ? (
                  <span
                    className={`delta ${toneForDelta(leader.delta, key)}`}
                  >
                    {formatSignedProbability(leader.delta)}
                  </span>
                ) : null}
              </span>
              <span className="forecast-menu-note">
                {key === "relegation"
                  ? "riesgo actual · cambio desde J1"
                  : "favorito actual · cambio desde J1"}
              </span>
            </a>
          );
        })}
      </nav>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">{config.title}</h2>
            <span className="panel-note">{config.description}</span>
          </div>
          <span className="chip">
            {data.labels[0]} → {data.labels[indexLast]}
          </span>
        </div>
        <div className="panel-body">
          <div className="elo-team-picker" aria-label="Equipos del gráfico">
            <button
              type="button"
              className="chip elo-team-toggle"
              onClick={selectAll}
            >
              Todos
            </button>
            <button
              type="button"
              className="chip elo-team-toggle"
              onClick={clearSelection}
            >
              Ninguno
            </button>
            <button
              type="button"
              className="chip elo-team-toggle"
              onClick={resetSelection}
            >
              Vista inicial
            </button>
            {rows.map((row) => {
              const isOn = selected.has(row.team.id);
              return (
                <button
                  key={row.team.id}
                  type="button"
                  className={`chip elo-team-toggle ${isOn ? "is-on" : ""}`}
                  style={{ "--team-color": row.team.color } as CSSProperties}
                  aria-pressed={isOn}
                  title={row.team.name}
                  onClick={() => toggleTeam(row.team.id)}
                >
                  <TeamCrest team={row.team} size={14} />
                  {row.team.short_name}
                </button>
              );
            })}
          </div>

          {showMovement >= 0.005 && riser && faller ? (
            <p className="forecast-readout">
              <strong>{riser.team.name}</strong> es quien más ha subido desde
              la J1 ({formatSignedProbability(riser.delta)});{" "}
              <strong>{faller.team.name}</strong>, quien más ha caído (
              {formatSignedProbability(faller.delta)}).
            </p>
          ) : (
            <p className="forecast-readout">
              Las probabilidades apenas se han movido desde la J1.
            </p>
          )}

          <div className="forecast-legend">
            {selectedRows.map((row) => (
              <span
                key={row.team.id}
                className="forecast-legend-item"
                style={{ "--team-color": row.team.color } as CSSProperties}
              >
                <span className="forecast-swatch" aria-hidden="true" />
                {row.team.short_name}
                <strong>{formatProbability(row.current)}</strong>
              </span>
            ))}
          </div>

          {selectedRows.length === 0 ? (
            <p className="elo-chart-empty">
              Selecciona al menos un equipo para dibujar su evolución.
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
                className="forecast-chart"
                viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                role="img"
                aria-label={`Evolución de ${config.label.toLowerCase()} jornada a jornada`}
              >
              <g className="forecast-grid">
                {yTicks.map((tick) => (
                  <line
                    key={`y-${tick}`}
                    x1={MARGIN.left}
                    x2={WIDTH - MARGIN.right}
                    y1={y(tick)}
                    y2={y(tick)}
                  />
                ))}
                {xTickIndexes.map((index) => (
                  <line
                    key={`x-${index}`}
                    x1={x(index)}
                    x2={x(index)}
                    y1={MARGIN.top}
                    y2={HEIGHT - MARGIN.bottom}
                  />
                ))}
              </g>
              <g className="forecast-axis">
                {yTicks.map((tick) => (
                  <text
                    key={`y-label-${tick}`}
                    x={MARGIN.left - 10}
                    y={y(tick)}
                    textAnchor="end"
                    dominantBaseline="middle"
                  >
                    {percentTick(tick)}
                  </text>
                ))}
                {xTickIndexes.map((index) => (
                  <text
                    key={`x-label-${index}`}
                    x={x(index)}
                    y={HEIGHT - MARGIN.bottom + 18}
                    textAnchor="middle"
                  >
                    {data.labels[index]}
                  </text>
                ))}
              </g>
              <line
                className="forecast-now-line"
                x1={x(indexLast)}
                x2={x(indexLast)}
                y1={MARGIN.top}
                y2={HEIGHT - MARGIN.bottom}
              />
              <text
                className="forecast-now-label"
                x={x(indexLast) - 6}
                y={MARGIN.top - 7}
                textAnchor="end"
              >
                HOY · {data.labels[indexLast]}
              </text>
              {selectedRows.map((row) => {
                const values = row.series?.[metric] ?? [];
                if (values.length === 0) return null;
                const path = values
                  .map(
                    (value, index) =>
                      `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(value).toFixed(1)}`,
                  )
                  .join(" ");
                return (
                  <g key={row.team.id}>
                    <path
                      d={path}
                      fill="none"
                      stroke={row.team.color}
                      strokeWidth={2.4}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      opacity={0.9}
                    />
                    <circle
                      cx={x(indexLast)}
                      cy={y(values[values.length - 1])}
                      r={3.4}
                      fill={row.team.color}
                    />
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
                  {selectedRows.map((row) => {
                    const value = row.series?.[metric][hover.index];
                    if (value == null) return null;
                    return (
                      <circle
                        key={`hover-${row.team.id}`}
                        className="chart-hover-dot"
                        cx={x(hover.index)}
                        cy={y(value)}
                        r={3.2}
                        fill={row.team.color}
                      />
                    );
                  })}
                </g>
              ) : null}
            </svg>
              {hover ? (
                <ChartTooltip
                  title={`${data.labels[hover.index]} · ${config.label}`}
                  entries={hoverEntries}
                  left={hover.left}
                  top={tooltipTop(hover.top, hover.height, hoverEntries.length)}
                  flip={hover.flip}
                />
              ) : null}
            </div>
          )}

          <p className="panel-note" style={{ marginTop: 8 }}>
            Cada punto es la previsión al empezar esa jornada: la J1 no usa
            resultados y la última coincide con la proyección actual. Pasa el
            cursor por una jornada para ver todos los equipos seleccionados.
          </p>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Cambios desde la J1</h2>
            <span className="panel-note">
              Probabilidad de {config.label.toLowerCase()} al inicio de la
              temporada y hoy. Haz clic en una fila para añadir o quitar el
              equipo del gráfico.
            </span>
          </div>
          <span className="chip">{rows.length} equipos</span>
        </div>
        <div className="panel-body" style={{ paddingTop: 0 }}>
          <div className="table-wrap">
            <table className="league-table forecast-table">
              <thead>
                <tr>
                  <SortableTh column="team" sort={tableSort} onSort={toggleTableSort} initialDirection="asc">
                    Equipo
                  </SortableTh>
                  <SortableTh column="first" sort={tableSort} onSort={toggleTableSort}>
                    J1
                  </SortableTh>
                  <SortableTh column="current" sort={tableSort} onSort={toggleTableSort}>
                    Hoy
                  </SortableTh>
                  <SortableTh column="delta" sort={tableSort} onSort={toggleTableSort}>
                    Δ
                  </SortableTh>
                  <SortableTh
                    column="trend"
                    sort={tableSort}
                    onSort={toggleTableSort}
                    className="forecast-spark-cell"
                  >
                    Tendencia
                  </SortableTh>
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((row) => {
                  const isOn = selected.has(row.team.id);
                  return (
                    <tr
                      key={row.team.id}
                      className={isOn ? "is-selected" : ""}
                      tabIndex={0}
                      aria-label={`${row.team.name}: ${formatProbability(row.current)} hoy, ${formatSignedProbability(row.delta)} desde la J1`}
                      onClick={() => toggleTeam(row.team.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          toggleTeam(row.team.id);
                        }
                      }}
                    >
                      <td className="team-cell">
                        <TeamBadge team={row.team} />
                      </td>
                      <td className="num">{formatProbability(row.first)}</td>
                      <td className="num">
                        <strong>{formatProbability(row.current)}</strong>
                      </td>
                      <td className="num">
                        <span
                          className={`delta ${toneForDelta(row.delta, metric)}`}
                        >
                          {formatSignedProbability(row.delta)}
                        </span>
                      </td>
                      <td className="forecast-spark-cell">
                        <Sparkline
                          values={row.series?.[metric] ?? []}
                          color={row.team.color}
                        />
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
  );
}
