"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";

import { ApiError, getProjectionHistory } from "@/lib/api";
import {
  formatPoints,
  formatProbability,
  formatSignedPoints,
  formatSignedProbability,
  formatUpdatedAt,
} from "@/lib/format";
import { useLocale } from "@/lib/i18n";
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
const METRIC_ORDER: ForecastMetric[] = [
  "champion",
  "europe",
  "relegation",
  "points",
  "position",
];
const METRIC_HREFS: Record<ForecastMetric, string> = {
  champion: "/evolucion",
  europe: "/evolucion/europa",
  relegation: "/evolucion/descenso",
  points: "/evolucion/puntos",
  position: "/evolucion/posicion",
};

const METRIC_DEFAULTS: Record<ForecastMetric, number> = {
  champion: 6,
  europe: 8,
  relegation: 6,
  points: 8,
  position: 8,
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
        (metric === "position"
          ? a.current - b.current
          : b.current - a.current) ||
        a.team.name.localeCompare(b.team.name, "es"),
    );
}

function toneForDelta(delta: number, metric: ForecastMetric): DeltaTone {
  if (Math.abs(delta) < 0.005) return "flat";
  const improves =
    metric === "relegation" || metric === "position" ? delta < 0 : delta > 0;
  return improves ? "up" : "down";
}

function isRatioMetric(metric: ForecastMetric): boolean {
  return (
    metric === "champion" || metric === "europe" || metric === "relegation"
  );
}

function fmtValue(metric: ForecastMetric, value: number): string {
  if (isRatioMetric(metric)) return formatProbability(value);
  if (metric === "points") return formatPoints(value);
  return value.toFixed(1);
}

function fmtDelta(metric: ForecastMetric, delta: number): string {
  if (isRatioMetric(metric)) return formatSignedProbability(delta);
  if (metric === "points") return formatSignedPoints(delta);
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "";
  return `${sign}${Math.abs(delta).toFixed(1)}`;
}

function axisTick(metric: ForecastMetric, value: number): string {
  return isRatioMetric(metric)
    ? percentTick(value)
    : String(Math.round(value));
}

function percentTick(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function Sparkline({
  values,
  color,
  metric,
}: {
  values: number[];
  color: string;
  metric: ForecastMetric;
}) {
  const { tr } = useLocale();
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
    metric === "position"
      ? pad + ((value - min) / span) * (height - pad * 2)
      : height - pad - ((value - min) / span) * (height - pad * 2);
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
      aria-label={tr(
        "Tendencia desde la primera jornada",
        "Trend since matchday 1"
      )}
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
          {tr(
            `J1 ${fmtValue(metric, values[0])} → J${values.length} ${fmtValue(metric, values[last])}`,
            `MD1 ${fmtValue(metric, values[0])} → MD${values.length} ${fmtValue(metric, values[last])}`
          )}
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
  const { tr } = useLocale();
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
            : tr("Error inesperado", "Unexpected error");
        setError(message);
        setLoading(false);
      });
    return () => controller.abort();
  }, [reloadKey, initialData, tr]);

  if (loading) {
    return (
      <div className="container">
        <PageIntro />
        <LoadingState
          title={tr("Reconstruyendo la temporada", "Rebuilding the season")}
          note={tr(
            "Simulando cada jornada desde la J1 hasta hoy.",
            "Simulating each matchday from MD1 to today."
          )}
        />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="container">
        <PageIntro />
        <ErrorState
          message={
            error ??
            tr(
              "No se pudo cargar el histórico de previsiones.",
              "Could not load forecast history."
            )
          }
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
  const { tr } = useLocale();
  return (
    <div className="page-head">
      <div>
        <span className="kicker">
          {tr("Evolución de previsiones", "Forecast evolution")} · LaLiga 2026/27
        </span>
        <h1 className="page-title">
          {tr("De la J1 a ", "From MD1 to ")}
          <em>{tr("hoy", "today")}</em>.
        </h1>
        <p className="page-sub">
          {tr(
            "La misma temporada, simulada al inicio de cada jornada con los resultados reales ya jugados. Así se ve qué cambió en la pelea por el título, las plazas europeas y el descenso.",
            "The same season, simulated at the start of each matchday with real results played up to that point. Track how the title race, European spots, and relegation battle shifted."
          )}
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
  const { locale, tr } = useLocale();
  const numLocale = locale === "en" ? "en-US" : "es-ES";
  const metricsMap: Record<
    ForecastMetric,
    { label: string; title: string; description: string; defaultCount: number }
  > = {
    champion: {
      label: tr("Campeón", "Champion"),
      title: tr("Carrera por el título", "Title race"),
      description: tr(
        "Probabilidad de terminar primero. El punto de la J1 es la previsión de pretemporada; el último, la de la jornada actual.",
        "Probability of finishing first. MD1 is the preseason forecast; the latest point is the current matchday."
      ),
      defaultCount: METRIC_DEFAULTS.champion,
    },
    europe: {
      label: tr("Europa", "Europe"),
      title: tr("Clasificación europea", "European qualification"),
      description: tr(
        "Probabilidad de acabar entre los seis primeros, la zona que reparte plazas europeas en LaLiga.",
        "Probability of finishing in the top six, the European qualification zone in LaLiga."
      ),
      defaultCount: METRIC_DEFAULTS.europe,
    },
    relegation: {
      label: tr("Descenso", "Relegation"),
      title: tr("Lucha por la permanencia", "Relegation battle"),
      description: tr(
        "Probabilidad de terminar en los tres últimos puestos. Cuanto más alta, más cerca del descenso.",
        "Probability of finishing in the bottom three. The higher the line, the greater the relegation risk."
      ),
      defaultCount: METRIC_DEFAULTS.relegation,
    },
    points: {
      label: tr("Puntos esperados", "Expected points"),
      title: tr("Puntos esperados a final de liga", "Expected end-of-season points"),
      description: tr(
        "Media de puntos con los que cada equipo termina la liga en las simulaciones, calculada al inicio de cada jornada.",
        "Average points each team finishes the league with across simulations, computed at the start of each matchday."
      ),
      defaultCount: METRIC_DEFAULTS.points,
    },
    position: {
      label: tr("Posición esperada", "Expected position"),
      title: tr("Posición esperada en la tabla", "Expected league position"),
      description: tr(
        "Posición media final en la tabla en las simulaciones. El 1 arriba es el mejor puesto.",
        "Average final league position across simulations. 1 at the top is the best place."
      ),
      defaultCount: METRIC_DEFAULTS.position,
    },
  };

  const [selections, setSelections] = useState<
    Record<ForecastMetric, Set<string>>
  >(() => {
    const initial = METRIC_ORDER.reduce(
      (accumulator, key) => {
        accumulator[key] = new Set(
          buildRows(data, key)
            .slice(0, METRIC_DEFAULTS[key])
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
  const config = metricsMap[metric];
  const selected = selections[metric];

  const selectedRows = rows.filter((row) => selected.has(row.team.id));
  const indexLast = Math.max(0, data.labels.length - 1);
  const chartValues = selectedRows.flatMap(
    (row) => row.series?.[metric] ?? [],
  );
  const rawMax = Math.max(0.1, ...chartValues);
  let yMin = 0;
  let yMax =
    [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].find(
      (candidate) => candidate >= rawMax * 1.08,
    ) ?? 1;
  if (metric === "position") {
    yMin = 1;
    yMax = Math.max(2, data.teams.length);
  } else if (metric === "points") {
    const lo = chartValues.length ? Math.min(...chartValues) : 0;
    const hi = chartValues.length ? Math.max(...chartValues) : 10;
    yMin = Math.max(0, Math.floor((lo - 2) / 5) * 5);
    yMax = Math.max(yMin + 5, Math.ceil((hi + 2) / 5) * 5);
  }
  const ySpan = yMax - yMin;
  const chartWidth = WIDTH - MARGIN.left - MARGIN.right;
  const chartHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const x = (index: number) => {
    if (data.labels.length <= 1) return MARGIN.left + chartWidth / 2;
    return MARGIN.left + (index / (data.labels.length - 1)) * chartWidth;
  };
  const y = (value: number) =>
    MARGIN.top +
    (metric === "position"
      ? (value - yMin) / ySpan
      : 1 - (value - yMin) / ySpan) *
      chartHeight;
  const yTicks = Array.from({ length: 5 }, (_, index) => yMin + (ySpan * index) / 4);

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
          .sort((a, b) =>
            metric === "position" ? a.value - b.value : b.value - a.value,
          )
          .map(({ team, value }) => ({
            key: team.id,
            label: team.name,
            color: team.color,
            value: fmtValue(metric, value),
          }));

  const riser = [...rows].sort((a, b) =>
    metric === "position" ? a.delta - b.delta : b.delta - a.delta,
  )[0];
  const faller = [...rows].sort((a, b) =>
    metric === "position" ? b.delta - a.delta : a.delta - b.delta,
  )[0];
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
            {tr("Evolución de previsiones", "Forecast evolution")} · LaLiga 2026/27
          </span>
          <h1 className="page-title">
            {tr("De la J1 a ", "From MD1 to ")}
            <em>{tr("hoy", "today")}</em>.
          </h1>
          <p className="page-sub">
            {tr(
              "La misma temporada, simulada al inicio de cada jornada con los resultados reales ya jugados. Así se ve qué cambió en la pelea por el título, las plazas europeas y el descenso.",
              "The same season, simulated at the start of each matchday with real results played up to that point. Track how the title race, European spots, and relegation battle shifted."
            )}
          </p>
        </div>
        <div className="status-row">
          <span className="chip">
            {tr("J1", "MD1")} →{" "}
            <strong>{tr(`J${data.current_matchday}`, `MD${data.current_matchday}`)}</strong>
          </span>
          <span className="chip">
            <strong>{data.n_sims.toLocaleString(numLocale)}</strong>{" "}
            {tr("simulaciones por jornada", "simulations per matchday")}
          </span>
          <span className="chip">
            {tr("Actualizado", "Updated")}{" "}
            <strong>{formatUpdatedAt(data.updated_at, locale)}</strong>
          </span>
        </div>
      </div>

      <nav
        className="forecast-menu"
        aria-label={tr("Previsión", "Forecast")}
      >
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
                {metricsMap[key].label}
              </span>
              <span className="forecast-menu-team">
                {leader ? <TeamCrest team={leader.team} size={20} /> : null}
                <strong>{leader?.team.name ?? "—"}</strong>
              </span>
              <span className="forecast-menu-value">
                {leader ? fmtValue(key, leader.current) : "—"}
                {leader ? (
                  <span
                    className={`delta ${toneForDelta(leader.delta, key)}`}
                  >
                    {fmtDelta(key, leader.delta)}
                  </span>
                ) : null}
              </span>
              <span className="forecast-menu-note">
                {key === "points" || key === "position"
                  ? tr(
                      "líder actual · cambio desde J1",
                      "current leader · change since MD1"
                    )
                  : key === "relegation"
                  ? tr(
                      "riesgo actual · cambio desde J1",
                      "current risk · change since MD1"
                    )
                  : tr(
                      "favorito actual · cambio desde J1",
                      "current favorite · change since MD1"
                    )}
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
          <div
            className="elo-team-picker"
            aria-label={tr("Equipos del gráfico", "Chart teams")}
          >
            <button
              type="button"
              className="chip elo-team-toggle"
              onClick={selectAll}
            >
              {tr("Todos", "All")}
            </button>
            <button
              type="button"
              className="chip elo-team-toggle"
              onClick={clearSelection}
            >
              {tr("Ninguno", "None")}
            </button>
            <button
              type="button"
              className="chip elo-team-toggle"
              onClick={resetSelection}
            >
              {tr("Vista inicial", "Default view")}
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
              <strong>{riser.team.name}</strong>{" "}
              {tr("es quien más ha subido desde la J1", "is the biggest riser since MD1")}{" "}
              ({fmtDelta(metric, riser.delta)});{" "}
              <strong>{faller.team.name}</strong>
              {tr(", quien más ha caído", " is the biggest faller")} (
              {fmtDelta(metric, faller.delta)}).
            </p>
          ) : (
            <p className="forecast-readout">
              {tr(
                "Las probabilidades apenas se han movido desde la J1.",
                "Probabilities have barely moved since MD1."
              )}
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
                <strong>{fmtValue(metric, row.current)}</strong>
              </span>
            ))}
          </div>

          {selectedRows.length === 0 ? (
            <p className="elo-chart-empty">
              {tr(
                "Selecciona al menos un equipo para dibujar su evolución.",
                "Select at least one team to plot its evolution."
              )}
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
                aria-label={tr(
                  `Evolución de ${config.label.toLowerCase()} jornada a jornada`,
                  `Matchday-by-matchday ${config.label.toLowerCase()} evolution`
                )}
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
                    {axisTick(metric, tick)}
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
                {tr("HOY", "NOW")} · {data.labels[indexLast]}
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
            {tr(
              "Cada punto es la previsión al empezar esa jornada: la J1 no usa resultados y la última coincide con la proyección actual. Pasa el cursor por una jornada para ver todos los equipos seleccionados.",
              "Each point is the forecast at the start of that matchday: MD1 uses no results and the latest matches today's projection. Hover over any matchday to see all selected teams."
            )}
          </p>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">
              {tr("Cambios desde la J1", "Changes since MD1")}
            </h2>
            <span className="panel-note">
              {tr(
                `${isRatioMetric(metric) ? `Probabilidad de ${config.label.toLowerCase()}` : config.label} al inicio de la temporada y hoy. Haz clic en una fila para añadir o quitar el equipo del gráfico.`,
                `${isRatioMetric(metric) ? `${config.label} probability` : config.label} at the start of the season vs today. Click a row to add or remove the team from the chart.`
              )}
            </span>
          </div>
          <span className="chip">
            {rows.length} {tr("equipos", "teams")}
          </span>
        </div>
        <div className="panel-body" style={{ paddingTop: 0 }}>
          <div className="table-wrap">
            <table className="league-table forecast-table">
              <thead>
                <tr>
                  <SortableTh column="team" sort={tableSort} onSort={toggleTableSort} initialDirection="asc">
                    {tr("Equipo", "Team")}
                  </SortableTh>
                  <SortableTh column="first" sort={tableSort} onSort={toggleTableSort}>
                    {tr("J1", "MD1")}
                  </SortableTh>
                  <SortableTh column="current" sort={tableSort} onSort={toggleTableSort}>
                    {tr("Hoy", "Now")}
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
                    {tr("Tendencia", "Trend")}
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
                      aria-label={tr(
                        `${row.team.name}: ${fmtValue(metric, row.current)} hoy, ${fmtDelta(metric, row.delta)} desde la J1`,
                        `${row.team.name}: ${fmtValue(metric, row.current)} now, ${fmtDelta(metric, row.delta)} since MD1`
                      )}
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
                      <td className="num">{fmtValue(metric, row.first)}</td>
                      <td className="num">
                        <strong>{fmtValue(metric, row.current)}</strong>
                      </td>
                      <td className="num">
                        <span
                          className={`delta ${toneForDelta(row.delta, metric)}`}
                        >
                          {fmtDelta(metric, row.delta)}
                        </span>
                      </td>
                      <td className="forecast-spark-cell">
                        <Sparkline
                          values={row.series?.[metric] ?? []}
                          metric={metric}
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
