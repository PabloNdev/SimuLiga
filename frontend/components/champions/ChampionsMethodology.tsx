"use client";

import Link from "next/link";

import { useLocale } from "@/lib/i18n";

export function ChampionsMethodology() {
  const { tr } = useLocale();
  return (
    <div className="container">
      <div className="page-head">
        <div>
          <span className="kicker">
            {tr("Metodología · SimuChampions", "Methodology · SimuChampions")}
          </span>
          <h1 className="page-title">
            {tr("Cómo se calcula", "How it's all")} <em>{tr("todo", "calculated")}</em>.
          </h1>
          <p className="page-sub">
            {tr(
              "Sin cajas negras: qué datos entran, cómo se reconstruye el ELO, cómo se convierte en probabilidades y cómo se resuelve una Champions simulada.",
              "No black boxes: what data goes in, how ELO is rebuilt, how it turns into probabilities, and how a simulated Champions League is resolved.",
            )}
          </p>
        </div>
        <div className="page-actions">
          <Link href="/champions" className="btn">
            {tr("Volver al panel", "Back to dashboard")}
          </Link>
          <Link href="/champions/playoff" className="btn btn-primary">
            {tr("Ver playoff", "View play-offs")}
          </Link>
        </div>
      </div>

      <div className="method">
        <div className="method-grid">
          <section className="panel method-card">
            <h2>{tr("1 · Formato", "1 · Format")}</h2>
            <p>
              {tr(
                "La Champions 2024/25 estrenó una fase de liga única de 36 equipos. Cada equipo juega 8 partidos, 4 en casa y 4 fuera, contra 8 rivales distintos. No hay ida y vuelta en la fase de liga.",
                "The 2024/25 Champions League introduced a single 36-team league phase. Each team plays 8 matches — 4 at home and 4 away — against 8 different opponents. There are no home-and-away return fixtures in the league phase.",
              )}
            </p>
            <p>
              {tr(
                "Los puestos 1-8 pasan directamente a octavos. Los puestos 9-24 juegan un playoff a dos partidos. Los puestos 25-36 quedan eliminados.",
                "Positions 1–8 advance directly to the Round of 16. Positions 9–24 enter a two-legged knockout play-off. Positions 25–36 are eliminated.",
              )}
            </p>
            <pre className="formula">
              {tr(
                `1-8   → octavos\n9-24  → playoff (ida y vuelta)\n25-36 → eliminado`,
                `1-8   → Round of 16\n9-24  → Knockout play-offs (two legs)\n25-36 → Eliminated`,
              )}
            </pre>
          </section>

          <section className="panel method-card">
            <h2>{tr("2 · Datos", "2 · Data")}</h2>
            <p>
              {tr(
                "La fuente principal es API-Football. Si no está disponible, se usa OpenFootball",
                "The primary source is API-Football. If unavailable, OpenFootball",
              )}{" "}
              <code>cl.txt</code>
              {tr(
                ". Después se recurre a la caché y, por último, a un modo demo etiquetado.",
                " is used. Next comes the local cache and, finally, a clearly labelled demo mode.",
              )}
            </p>
            <p>
              {tr(
                "La temporada 2025/26 se usa para reconstruir el ELO y calibrar el modelo. La 2026/27 es la vista activa. Si aún no está publicada, la app muestra 2025/26 con las primeras jornadas reales y el resto simulado, y lo indica en la cabecera.",
                "The 2025/26 season is used to rebuild ELO and calibrate the model. 2026/27 is the active view. If it is not yet published, the app shows 2025/26 with real early matchdays and the rest simulated, and flags this in the header.",
              )}
            </p>
            <div className="method-note">
              {tr(
                "La app nunca presenta datos simulados como reales: el campo",
                "The app never presents simulated data as real: the",
              )}{" "}
              <code>data_note</code>{" "}
              {tr(
                "y el aviso de la cabecera lo indican.",
                "field and the header notice always indicate it.",
              )}
            </div>
          </section>
        </div>

        <div className="method-grid">
          <section className="panel method-card">
            <h2>3 · ELO</h2>
            <p>
              {tr(
                "Cada equipo arranca con su ELO de ClubElo al inicio de 2025/26. Si ClubElo no está disponible, todos parten de 1500 y la verificación lo indica con",
                "Each team starts from its ClubElo rating at the beginning of 2025/26. If ClubElo is unavailable, all teams start at 1500 and verification reports",
              )}{" "}
              <code>seed_source = &quot;fallback_1500&quot;</code>.
            </p>
            <pre className="formula">
              {tr(
                `E_local = 1 / (1 + 10^(-((Elo_local + H) - Elo_visitante)/400))\n\nΔElo = K × multiplicador_margen × (resultado − E_local)`,
                `E_home = 1 / (1 + 10^(-((Elo_home + H) - Elo_away)/400))\n\nΔElo = K × margin_multiplier × (result − E_home)`,
              )}
            </pre>
            <p>
              {tr(
                "Se reaplican los 189 partidos de 2025/26 en orden cronológico: fase de liga, playoff, octavos, cuartos, semifinales y final. El resultado usado es el de 90 minutos. La final se trata como sede neutral.",
                "All 189 matches from 2025/26 are replayed in chronological order: league phase, knockout play-offs, Round of 16, Quarter-finals, Semi-finals, and Final. The 90-minute result is used. The final is treated as a neutral venue.",
              )}
            </p>
            <p>
              {tr(
                "Los equipos nuevos de 2026/27 parten del ClubElo de 2026 o de la media de los nuevos. Después se aplican los partidos ya jugados.",
                "New 2026/27 teams start from their 2026 ClubElo rating or the average of newcomers. Matches already played are applied afterwards.",
              )}
            </p>
          </section>

          <section className="panel method-card">
            <h2>{tr("4 · Probabilidad 1X2", "4 · 1X2 Probabilities")}</h2>
            <p>
              {tr(
                "El modelo Davidson convierte la diferencia de ELO en tres probabilidades.",
                "The Davidson model converts the ELO difference into three probabilities.",
              )}{" "}
              <code>H</code>{" "}
              {tr("recoge la ventaja de casa y", "captures home advantage and")}{" "}
              <code>nu</code>{" "}
              {tr("la frecuencia de empates.", "draw frequency.")}
            </p>
            <pre className="formula">
              {tr(
                `r = 10^((ΔElo + H) / 400)\n\nP(local)     = r / (r + 1 + nu·√r)\nP(empate)    = nu·√r / (r + 1 + nu·√r)\nP(visitante) = 1 / (r + 1 + nu·√r)`,
                `r = 10^((ΔElo + H) / 400)\n\nP(home) = r / (r + 1 + nu·√r)\nP(draw) = nu·√r / (r + 1 + nu·√r)\nP(away) = 1 / (r + 1 + nu·√r)`,
              )}
            </pre>
            <p>
              {tr(
                "Los parámetros se ajustan con la Champions 2025/26: jornadas 1-6 para entrenar, 7-8 y eliminatorias para validar, y toda la temporada para el ajuste final. Si falla, se usan los de LaLiga como respaldo.",
                "Parameters are fitted on the 2025/26 Champions League: matchdays 1–6 for training, 7–8 and knockouts for validation, and the full season for the final fit. If fitting fails, LaLiga parameters are used as a fallback.",
              )}
            </p>
          </section>
        </div>

        <div className="method-grid">
          <section className="panel method-card">
            <h2>{tr("5 · Simulación", "5 · Simulation")}</h2>
            <p>
              {tr(
                "Cada simulación conserva los partidos reales y juega los pendientes en formato 1X2 (sin goles simulados). Se construye la tabla de 36 conservando los goles reales ya disputados y resolviendo los desempates por puntos, victorias y sorteo determinista.",
                "Each simulation keeps real match results and plays remaining fixtures in 1X2 format (without simulated goals). The 36-team table is built preserving real goals already scored and breaking ties by points, wins, and a deterministic draw.",
              )}
            </p>
            <ol className="rules-list">
              <li>{tr("Puntos.", "Points.")}</li>
              <li>{tr("Diferencia de goles.", "Goal difference.")}</li>
              <li>{tr("Goles a favor.", "Goals scored.")}</li>
              <li>{tr("Goles como visitante.", "Away goals scored.")}</li>
              <li>{tr("Victorias.", "Wins.")}</li>
              <li>{tr("Victorias como visitante.", "Away wins.")}</li>
              <li>
                {tr(
                  "Sorteo determinista si persiste el empate.",
                  "Deterministic draw if still tied.",
                )}
              </li>
            </ol>
            <p>
              {tr(
                "No se modelan puntos de disciplina ni coeficiente UEFA: el sorteo cubre el último criterio.",
                "Disciplinary points and UEFA coefficients are not modelled: the draw covers the final tiebreaker.",
              )}
            </p>
          </section>

          <section className="panel method-card">
            <h2>
              {tr("6 · Playoff y octavos", "6 · Play-offs and Round of 16")}
            </h2>
            <p>
              {tr(
                "Los emparejamientos son deterministas: 9 vs 24, 10 vs 23, …, 16 vs 17. El mejor clasificado juega la vuelta en casa. Cada eliminatoria se resuelve simulando internamente la eliminatoria a doble partido.",
                "Matchups are deterministic: 9 vs 24, 10 vs 23, …, 16 vs 17. The higher-ranked team plays the second leg at home. Each tie is resolved by internally simulating the two-legged knockout.",
              )}
            </p>
            <p>
              {tr(
                "Si el agregado queda empatado, se juegan 30 minutos de prórroga con la ventaja reducida a un tercio. Si sigue el empate, los penaltis se resuelven al 50%. No hay regla del gol fuera de casa.",
                "If aggregate scores are level, 30 minutes of extra time are played with home advantage reduced to one third. If still tied, penalties are decided 50/50. There is no away-goals rule.",
              )}
            </p>
            <p>
              {tr(
                "La probabilidad de octavos de cada equipo combina acabar entre los ocho primeros y ganar el playoff. No se simulan octavos, cuartos, semifinales ni final en esta versión.",
                "Each team's Round of 16 probability combines finishing in the top 8 and winning the knockout play-off. Round of 16, Quarter-finals, Semi-finals, and Final are not simulated in this version.",
              )}
            </p>
          </section>
        </div>

        <div className="method-grid">
          <section className="panel method-card">
            <h2>{tr("7 · Qué no es", "7 · What it is not")}</h2>
            <ul>
              <li>
                {tr(
                  "No incorpora lesiones, sanciones, alineaciones ni mercado.",
                  "Does not factor in injuries, suspensions, lineups, or transfers.",
                )}
              </li>
              <li>
                {tr(
                  "El ELO no se actualiza dentro de la simulación.",
                  "ELO is not updated during the simulation.",
                )}
              </li>
              <li>
                {tr(
                  "La final se trata como neutral.",
                  "The final is treated as a neutral venue.",
                )}
              </li>
              <li>
                {tr(
                  "La muestra de calibración es corta y las eliminatorias cambian el contexto.",
                  "The calibration sample is short and knockout ties change the context.",
                )}
              </li>
              <li>
                {tr(
                  "Una probabilidad alta no es una garantía.",
                  "A high probability is not a guarantee.",
                )}
              </li>
            </ul>
          </section>

          <section className="panel method-card">
            <h2>{tr("8 · Reproducibilidad", "8 · Reproducibility")}</h2>
            <p>
              {tr(
                "El panel usa 10.000 simulaciones con semilla 42. La misma semilla produce el mismo resultado. Los scripts permiten regenerar el histórico y comprobar el replay.",
                "The dashboard uses 10,000 simulations with seed 42. The same seed produces the same result. The scripts let you regenerate history and verify the replay.",
              )}
            </p>
            <pre className="formula">{`cd backend
python scripts/calibrate_champions.py
python scripts/verify_champions.py`}</pre>
            <p>
              {tr("El informe de calibración está en", "The calibration report is at")}{" "}
              <code>docs/champions-calibration.md</code>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
