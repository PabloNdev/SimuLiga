"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { getElo } from "@/lib/api";
import type { EloPayload } from "@/lib/types";
import { deltaTone, formatElo, formatSignedPoints, formatUpdatedAt } from "@/lib/format";
import { useLocale } from "@/lib/i18n";
import { sortRowsBy, useTableSort } from "@/lib/use-table-sort";
import { EloHistoryPanel, EloVerificationPanel } from "@/components/EloHistory";
import { EloTimelineChart } from "@/components/EloTimelineChart";
import { ErrorState, SkeletonPanel } from "@/components/States";
import { InfoTip } from "@/components/InfoTip";
import { ProbabilityBar } from "@/components/ProbabilityBar";
import { SortableTh } from "@/components/SortableTh";
import { TeamBadge } from "@/components/TeamBadge";

export function EloSheet() {
  const { locale, tr } = useLocale();
  const [data, setData] = useState<EloPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  type EloSortKey = "position" | "team" | "scale" | "elo" | "start_elo" | "delta" | "played";
  const { sort, toggleSort } = useTableSort<EloSortKey>(null, "asc");

  const sortedTeams = useMemo(
    () =>
      sortRowsBy(data?.teams ?? [], sort, (team, key) => {
        switch (key) {
          case "position":
            return team.position;
          case "team":
            return team.name;
          case "scale":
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
    [data?.teams, sort],
  );

  useEffect(() => {
    const controller = new AbortController();
    getElo(controller.signal)
      .then((payload) => {
        setData(payload);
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
            <span className="kicker">{tr("Ratings Elo", "Elo ratings")}</span>
            <h1 className="page-title">
              {tr("La fuerza de cada equipo, ", "Each team's strength, ")}
              <em>{tr("en números", "in numbers")}</em>.
            </h1>
          </div>
        </div>
        <SkeletonPanel height={520} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="container">
        <div className="page-head">
          <div>
            <span className="kicker">{tr("Ratings Elo", "Elo ratings")}</span>
            <h1 className="page-title">
              {tr(
                "La fuerza de cada equipo, en números.",
                "Each team's strength, in numbers."
              )}
            </h1>
          </div>
        </div>
        <ErrorState
          message={
            error ??
            tr(
              "No se pudieron cargar los ratings Elo.",
              "Could not load Elo ratings."
            )
          }
          onRetry={retry}
        />
      </div>
    );
  }

  const ratings = data.teams.map((team) => team.elo);
  const lowest = Math.min(...ratings);
  const span = Math.max(...ratings) - lowest || 1;
  const params = data.params;

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <span className="kicker">
            {tr("Ratings Elo", "Elo ratings")} · LaLiga {data.season}
          </span>
          <h1 className="page-title">
            {tr("La fuerza de cada equipo, ", "Each team's strength, ")}
            <em>{tr("en números", "in numbers")}</em>.
          </h1>
          <p className="page-sub">
            {tr(
              `El Elo es una puntuación de fuerza que se actualiza partido a partido. Aquí tienes el rating vigente de los ${data.teams.length} equipos, el punto de partida de la temporada y cuánto se ha movido cada uno.`,
              `Elo is a strength rating updated after every match. Here you have the current rating for all ${data.teams.length} teams, their starting point for the season, and how much each has moved.`
            )}
          </p>
        </div>
        <div className="status-row">
          <span className="chip">
            {tr("Jornada actual", "Current matchday")}{" "}
            <strong>{data.current_matchday}</strong>
          </span>
          <span className="chip">
            {tr("Jugados", "Played")} <strong>{data.played_matches}</strong> /{" "}
            {data.total_matchdays * (data.teams.length / 2)}
          </span>
          <span className="chip chip-accent">
            {data.demo
              ? tr("Demostración", "Demo")
              : tr("Datos reales", "Real data")}
          </span>
          <span className="chip">
            {tr("Actualizado", "Updated")}{" "}
            <strong>{formatUpdatedAt(data.updated_at, locale)}</strong>
          </span>
        </div>
      </div>

      {data.demo ? (
        <div className="notice" style={{ marginBottom: 18 }}>
          <strong>{tr("Datos de demostración.", "Demo data.")}</strong>
          <span>
            {tr(
              "Los ratings parten de las semillas de los clubes y se actualizan con las jornadas simuladas de esta temporada. Al conectar una fuente real, la tabla se reconstruye con resultados auténticos.",
              "Ratings start from club seeds and update with this season's simulated matchdays. When a real data source is connected, the table is rebuilt from authentic results."
            )}
          </span>
        </div>
      ) : data.data_note ? (
        <div className="notice" style={{ marginBottom: 18 }}>
          <strong>{tr("Fuente.", "Source.")}</strong>
          <span>{data.data_note}</span>
        </div>
      ) : null}

      <div className="section-gap">
        <EloVerificationPanel
          teams={data.teams}
          verification={data.verification}
          season={data.season}
        />
      </div>

      {data.timeline.dates.length > 0 ? (
        <div className="section-gap">
          <EloTimelineChart teams={data.teams} timeline={data.timeline} />
        </div>
      ) : null}

      <div className="section-gap">
        <EloHistoryPanel teams={data.teams} history={data.history} />
      </div>

      <section className="panel section-gap">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">
              {tr("ELO por equipo", "Elo by team")}
            </h2>
            <span className="panel-note">
              {tr(
                "Ordenado de mayor a menor rating. El inicial es el valor antes de jugar la temporada cargada.",
                "Sorted from highest to lowest rating. Start is the value before the loaded season begins."
              )}
            </span>
          </div>
          <span className="chip">
            {tr("Escala Elo · 400 puntos = 10 a 1", "Elo scale · 400 points = 10 to 1")}
          </span>
        </div>
        <div className="panel-body" style={{ paddingTop: 0 }}>
          <div className="table-wrap">
            <table className="league-table">
              <thead>
                <tr>
                  <SortableTh column="position" sort={sort} onSort={toggleSort} initialDirection="asc">
                    #
                  </SortableTh>
                  <SortableTh column="team" sort={sort} onSort={toggleSort} initialDirection="asc">
                    {tr("Equipo", "Team")}
                  </SortableTh>
                  <SortableTh column="scale" sort={sort} onSort={toggleSort} className="optional">
                    {tr("Escala", "Scale")}
                  </SortableTh>
                  <SortableTh
                    column="elo"
                    sort={sort}
                    onSort={toggleSort}
                    suffix={
                      <InfoTip
                        text={tr(
                          "Rating vigente: el que usan los modelos para calcular probabilidades.",
                          "Current rating: used by the models to compute probabilities."
                        )}
                      />
                    }
                  >
                    ELO
                  </SortableTh>
                  <SortableTh
                    column="start_elo"
                    sort={sort}
                    onSort={toggleSort}
                    className="optional"
                    suffix={
                      <InfoTip
                        text={tr(
                          "Rating al empezar la temporada cargada, antes de sus partidos.",
                          "Rating at the start of the loaded season, before its matches."
                        )}
                      />
                    }
                  >
                    {tr("Inicial", "Start")}
                  </SortableTh>
                  <SortableTh
                    column="delta"
                    sort={sort}
                    onSort={toggleSort}
                    suffix={
                      <InfoTip
                        text={tr(
                          "Diferencia entre el ELO actual y el inicial de la temporada.",
                          "Difference between current Elo and season start."
                        )}
                      />
                    }
                  >
                    Δ
                  </SortableTh>
                  <SortableTh
                    column="played"
                    sort={sort}
                    onSort={toggleSort}
                    className="optional"
                    suffix={
                      <InfoTip
                        text={tr(
                          "Partidos de esta temporada ya contabilizados en el rating.",
                          "Matches this season already factored into the rating."
                        )}
                      />
                    }
                  >
                    {tr("PJ", "MP")}
                  </SortableTh>
                </tr>
              </thead>
              <tbody>
                {sortedTeams.map((team) => {
                  const relative = 0.12 + 0.88 * ((team.elo - lowest) / span);
                  return (
                    <tr
                      key={team.id}
                      className={
                        team.position <= 4
                          ? "is-europe"
                          : team.position >= data.teams.length - 2
                            ? "is-relegation"
                            : undefined
                      }
                    >
                      <td className="pos-cell">{team.position}</td>
                      <td className="team-cell">
                        <TeamBadge team={team} />
                      </td>
                      <td className="optional" style={{ width: 96 }}>
                        <span className="elo-scale">
                          <ProbabilityBar
                            value={relative}
                            tone="accent"
                            label={tr(
                              `${team.name} respecto al resto`,
                              `${team.name} relative to the league`
                            )}
                          />
                        </span>
                      </td>
                      <td className="num">
                        <strong>{formatElo(team.elo)}</strong>
                      </td>
                      <td className="num optional muted">
                        {formatElo(team.start_elo)}
                      </td>
                      <td className="num">
                        <span className={`delta ${deltaTone(team.delta)}`}>
                          {team.delta === 0 ? "0.0" : formatSignedPoints(team.delta)}
                        </span>
                      </td>
                      <td className="num optional">{team.played}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <div className="method section-gap">
        <div className="method-grid">
          <section className="panel method-card">
            <h2>{tr("1 · De dónde sale el rating", "1 · Where the rating comes from")}</h2>
            {data.demo ? (
              <>
                <p>
                  {tr(
                    "Cada club arranca con una semilla de fuerza propia. Después se aplican, jornada a jornada, los resultados ya disputados de la temporada cargada. El ELO inicial de la tabla es el valor antes de esa primera jornada; el actual incorpora los partidos jugados que aparecen en PJ.",
                    "Each club starts with its own strength seed. Then the completed matchdays of the loaded season are applied one by one. Start Elo is the value before matchday 1; current Elo includes the played matches shown under MP."
                  )}
                </p>
              </>
            ) : (
              <>
                <p>
                  {tr(
                    `Los ratings se reconstruyen desde cero: todos los equipos parten de ${formatElo(params.start_rating)} y se aplican los partidos del histórico 2020–2024 (cinco temporadas) con la misma fórmula de actualización.`,
                    `Ratings are rebuilt from scratch: all teams start at ${formatElo(params.start_rating)} and matches from the 2020–2024 history (five seasons) are applied with the same update formula.`
                  )}
                </p>
                <p>
                  {tr(
                    `Ese rating final es la semilla de la temporada anterior (2025/26), que se reaplica completa: ${data.verification.matches_applied}/${data.verification.matches_total} partidos, incluidos los de Girona, Mallorca y Oviedo. Los ${data.verification.matches_without_score} encuentros sin marcador en OpenFootball se rellenan con football-data.co.uk.`,
                    `That final rating seeds the previous season (2025/26), which is replayed in full: ${data.verification.matches_applied}/${data.verification.matches_total} matches, including Girona, Mallorca, and Oviedo. The ${data.verification.matches_without_score} fixtures missing scores in OpenFootball are backfilled from football-data.co.uk.`
                  )}
                </p>
                {data.verification.promoted_baseline_2025 != null &&
                data.verification.promoted_baseline_2026 != null ? (
                  <p>
                    {tr(
                      `Los equipos que no jugaron la temporada anterior entran con la media de los tres descendidos: ${data.verification.promoted_baseline_2025.toFixed(1)} en 2025/26 y ${data.verification.promoted_baseline_2026.toFixed(1)} en 2026/27.`,
                      `Teams that did not play the previous season enter with the average rating of the three relegated sides: ${data.verification.promoted_baseline_2025.toFixed(1)} in 2025/26 and ${data.verification.promoted_baseline_2026.toFixed(1)} in 2026/27.`
                    )}
                  </p>
                ) : null}
                <p>
                  {tr(
                    `El resultado es el ELO inicial de la temporada cargada. Por último se aplican las jornadas ya disputadas de ${data.season}.`,
                    `The result is the starting Elo for the loaded season. Finally, the completed matchdays of ${data.season} are applied.`
                  )}
                </p>
              </>
            )}
            <div className="method-note">
              {tr(
                "El ELO no es una probabilidad: es una escala relativa. La diferencia entre dos equipos es lo que alimenta el modelo, no el número absoluto.",
                "Elo is not a probability: it is a relative scale. The difference between two teams is what feeds the model, not the absolute number."
              )}
            </div>
          </section>

          <section className="panel method-card">
            <h2>{tr("2 · Cómo se actualiza", "2 · How it updates")}</h2>
            <h3>{tr("Expectativa de victoria", "Win expectation")}</h3>
            <pre className="formula">
              {tr(
                `E_local = 1 / (1 + 10^(-((Elo_local + ${params.home_advantage}) - Elo_visitante)/${params.elo_scale}))`,
                `E_home = 1 / (1 + 10^(-((Elo_home + ${params.home_advantage}) - Elo_away)/${params.elo_scale}))`
              )}
            </pre>
            <h3>{tr("Cambio tras el partido", "Post-match change")}</h3>
            <pre className="formula">
              {tr(
                `ΔElo = ${params.k} · multiplicador_margen · (resultado − E_local)\n\nresultado: 1 victoria · 0,5 empate · 0 derrota`,
                `ΔElo = ${params.k} · margin_multiplier · (result − E_home)\n\nresult: 1 win · 0.5 draw · 0 loss`
              )}
            </pre>
            <h3>{tr("Multiplicador por margen", "Margin multiplier")}</h3>
            <pre className="formula">
              {tr(
                `margen 0–1  → ×1,0\nmargen 2    → ×1,5\nmargen ≥3   → ×(11 + margen) / 8`,
                `margin 0–1  → ×1.0\nmargin 2    → ×1.5\nmargin ≥3   → ×(11 + margin) / 8`
              )}
            </pre>
            <p>
              {tr(
                "Un resultado inesperado mueve más el rating que uno previsto, y una goleada más que un triunfo ajustado. Los puntos que gana un equipo los pierde el rival: el total se conserva.",
                "An upset moves the rating more than an expected result, and a blowout more than a narrow win. Points gained by one team are lost by the opponent: the total is conserved."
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
                "rating vigente. Es el que se usa para estimar los partidos pendientes y proyectar la temporada.",
                "current rating. Used to estimate remaining matches and project the season."
              )}
            </li>
            <li>
              <strong>{tr("Inicial", "Start")}</strong>:{" "}
              {tr(
                `rating al comienzo de ${data.season}. Sirve para separar la fuerza heredada de lo conseguido este año.`,
                `rating at the start of ${data.season}. Separates inherited strength from this season's performance.`
              )}
            </li>
            <li>
              <strong>Δ</strong>:{" "}
              {tr(
                "variación acumulada. En verde si el equipo ha ganado fuerza; en rojo si la ha perdido.",
                "cumulative change. Green if the team has gained strength; red if it has lost strength."
              )}
            </li>
            <li>
              <strong>{tr("PJ", "MP")}</strong>:{" "}
              {tr(
                "partidos de la temporada que ya han movido el rating.",
                "season matches that have already updated the rating."
              )}
            </li>
          </ul>
          <p style={{ marginTop: 14 }}>
            {tr(
              "Para traducir el rating a probabilidades, SimuLiga combina la diferencia de ELO con la ventaja de casa y el modelo Davidson. Puedes ver el detalle en la página de método.",
              "To translate ratings into probabilities, SimuLiga combines the Elo difference with home advantage and the Davidson model. See full details on the methodology page."
            )}
          </p>
          <div className="page-actions">
            <Link href="/historico" className="link-arrow">
              {tr("Ver el ELO desde 1950", "View Elo since 1950")}
            </Link>
            <Link href="/metodologia" className="link-arrow">
              {tr("Ver el método completo", "Read the full methodology")}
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
