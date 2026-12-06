"use client";

import Link from "next/link";
import { ValidationPanel } from "@/components/ValidationPanel";
import { useLocale } from "@/lib/i18n";

export function MethodologyContent() {
  const { tr } = useLocale();

  return (
    <div className="container">
      <div className="page-head">
        <div>
          <span className="kicker">{tr("Metodología", "Methodology")}</span>
          <h1 className="page-title">
            {tr("Cómo se calcula ", "How ")}
            <em>{tr("todo", "everything")}</em>
            {tr(".", " is calculated.")}
          </h1>
          <p className="page-sub">
            {tr(
              "Sin cajas negras: qué datos entran, qué modelo transforma fuerzas en probabilidades y cómo se resuelve una temporada simulada.",
              "No black boxes: what data goes in, what model turns team strengths into probabilities, and how a simulated season is resolved."
            )}
          </p>
        </div>
        <div className="page-actions">
          <Link href="/" className="btn">
            {tr("Volver al panel", "Back to dashboard")}
          </Link>
          <Link href="/escenario" className="btn btn-primary">
            {tr("Probar escenario", "Try scenario")}
          </Link>
        </div>
      </div>

      <div className="method">
        <ValidationPanel />

        <div className="method-grid">
          <section className="panel method-card">
            <h2>{tr("1 · Datos y fuerza", "1 · Data and strength")}</h2>
            <p>
              {tr(
                "Cada temporada cargada tiene 20 equipos y 380 partidos. Los resultados ya jugados se conservan; los pendientes se simulan. Cada equipo arranca con un Elo de referencia y lo actualiza tras cada partido con la fórmula clásica de Elo, ajustada por margen de goles.",
                "Each loaded season has 20 teams and 380 matches. Played results are kept; remaining matches are simulated. Each team starts with a baseline Elo rating and updates it after every match using the classic Elo formula, adjusted for goal margin."
              )}
            </p>
            <h3>{tr("Expectativa de victoria", "Win expectation")}</h3>
            <pre className="formula">
              {tr(
                "E_local = 1 / (1 + 10^(-(Elo_local + ventaja - Elo_visitante)/400))",
                "E_home = 1 / (1 + 10^(-(Elo_home + home_adv - Elo_away)/400))"
              )}
            </pre>
            <h3>{tr("Actualización", "Update")}</h3>
            <pre className="formula">
              {tr(
                "Elo_nuevo = Elo + K · multiplicador_margen · (resultado − E)",
                "Elo_new = Elo + K · margin_multiplier · (result − E)"
              )}
            </pre>
            <p>
              {tr(
                "El resultado vale 1 (victoria), 0,5 (empate) o 0 (derrota). El margen de goles amplifica el cambio en victorias amplias. Los ratings se reconstruyen con los resultados reales de 2020–2024 y se actualizan con las jornadas ya disputadas de la temporada cargada. La temporada 2025/26 se reaplica completa: 380 partidos, incluidos los de los equipos que ya no están en LaLiga. Los equipos que no jugaron la temporada anterior entran con la media de los tres descendidos, no con 1500.",
                "The result is 1 (win), 0.5 (draw), or 0 (loss). Goal margin amplifies the rating change in wide victories. Ratings are rebuilt from real 2020–2024 results and updated with the matchdays already played in the loaded season. The 2025/26 season is replayed in full: 380 matches, including teams no longer in LaLiga. Promoted teams that did not play the previous season enter with the average rating of the three relegated sides, not 1500."
              )}
            </p>
            <div className="page-actions">
              <Link href="/elo" className="link-arrow">
                {tr(
                  "Ver el ELO de cada equipo y su evolución",
                  "View each team's Elo and its evolution"
                )}
              </Link>
            </div>
          </section>

          <section className="panel method-card">
            <h2>{tr("2 · Probabilidad 1X2", "2 · 1X2 probability")}</h2>
            <p>
              {tr(
                "El modelo Davidson convierte la diferencia de Elo en tres probabilidades. El parámetro ",
                "The Davidson model converts the Elo difference into three probabilities. The parameter "
              )}
              <code>H</code>
              {tr(" recoge la ventaja de jugar en casa; ", " captures home advantage; ")}
              <code>ν</code>
              {tr(" regula la frecuencia de empates.", " controls draw frequency.")}
            </p>
            <pre className="formula">
              {tr(
                `r = 10^((ΔElo + H) / 400)\n\nP(local) = r / (r + 1 + ν√r)\nP(empate) = ν√r / (r + 1 + ν√r)\nP(visitante) = 1 / (r + 1 + ν√r)`,
                `r = 10^((ΔElo + H) / 400)\n\nP(home) = r / (r + 1 + ν√r)\nP(draw) = ν√r / (r + 1 + ν√r)\nP(away) = 1 / (r + 1 + ν√r)`
              )}
            </pre>
            <p>
              {tr(
                "Las tres probabilidades suman 1. SimuLiga simula cada partido pendiente muestreando uno de estos tres resultados 1X2 (victoria local, empate o victoria visitante).",
                "The three probabilities sum to 1. SimuLiga simulates each remaining match by sampling one of these three 1X2 outcomes (home win, draw, or away win)."
              )}
            </p>
          </section>

          <section className="panel method-card">
            <h2>{tr("3 · Simulación de Montecarlo", "3 · Monte Carlo simulation")}</h2>
            <p>
              {tr(
                "Cada temporada simulada juega los 380 partidos: conserva los resultados reales y resuelve los pendientes. Se asignan 3 puntos por victoria y 1 por empate, se ordena la tabla con las reglas de LaLiga y se guarda la posición final de cada equipo.",
                "Each simulated season plays all 380 matches: it keeps real results and resolves remaining fixtures. Three points are awarded for a win and 1 for a draw, the table is sorted using LaLiga tie-breakers, and each team's final position is recorded."
              )}
            </p>
            <p>
              {tr(
                "Repitiendo el proceso miles de veces se estima la probabilidad de cada evento:",
                "Repeating the process thousands of times estimates the probability of each outcome:"
              )}
            </p>
            <pre className="formula">
              {tr(
                `P(campeón) = temporadas con posición 1 / total de simulaciones\n\nP(Top 4) = temporadas entre los 4 primeros / total\nP(descenso) = temporadas en los 3 últimos / total`,
                `P(champion) = seasons finishing 1st / total simulations\n\nP(Top 4) = seasons in the top 4 / total\nP(relegation) = seasons in the bottom 3 / total`
              )}
            </pre>
            <p>
              {tr(
                "El panel usa 10.000 simulaciones para responder rápido y permite lanzar 1.000.000 para una estimación final. Las simulaciones rápidas pueden variar unas décimas; la estructura de la tabla no debería cambiar.",
                "The dashboard uses 10,000 simulations for fast response and allows running 1,000,000 for a final estimate. Fast simulations may vary by a few tenths of a point; the overall table structure should remain stable."
              )}
            </p>
          </section>
        </div>

        <section className="panel method-card">
          <h2>{tr("4 · Desempates de LaLiga", "4 · LaLiga tie-breakers")}</h2>
          <p>
            {tr(
              "Cuando dos o más equipos terminan con los mismos puntos, el orden no es la diferencia de goles global: primero manda el duelo directo. SimuLiga aplica esta secuencia.",
              "When two or more teams finish level on points, overall goal difference does not come first: head-to-head results take priority. SimuLiga applies this sequence."
            )}
          </p>
          <ol className="rules-list">
            <li>
              {tr(
                "Mayor número de puntos en los partidos entre los equipos empatados.",
                "Higher number of points in matches between the tied teams."
              )}
            </li>
            <li>
              {tr(
                "Mayor diferencia de goles en esos partidos entre sí.",
                "Better goal difference in those head-to-head matches."
              )}
            </li>
            <li>
              {tr(
                "Mayor número de goles marcados en esos partidos entre sí.",
                "More goals scored in those head-to-head matches."
              )}
            </li>
            <li>
              {tr(
                "Mayor diferencia de goles en la clasificación general.",
                "Better overall goal difference in the league table."
              )}
            </li>
            <li>
              {tr(
                "Mayor número de goles marcados en la clasificación general.",
                "More overall goals scored in the league table."
              )}
            </li>
            <li>
              {tr("Menor puntuación de fair play.", "Lower fair play disciplinary score.")}
            </li>
            <li>
              {tr("Sorteo si persiste el empate.", "Drawing of lots if still tied.")}
            </li>
          </ol>
          <p style={{ marginTop: 14 }}>
            {tr(
              "Los criterios de duelo directo solo se aplican cuando todos los partidos entre los equipos implicados se han disputado. Como los partidos simulados solo producen resultados 1X2 (sin goles simulados), los desempates usan los puntos del duelo directo (conservando los goles reales ya jugados) y un sorteo neutral si persiste el empate.",
              "Head-to-head criteria only apply once all matches between the tied teams have been played. Since simulated matches only produce 1X2 outcomes (without simulated goals), tie-breakers use head-to-head points (preserving real goals already scored) and a neutral draw if still tied."
            )}
          </p>
          <div className="method-note">
            {tr(
              "El sorteo final se implementa con una clave aleatoria por simulación. Es una aproximación neutral: reparte los empates imposibles de resolver con los criterios anteriores sin favorecer a ningún equipo.",
              "The final draw is implemented with a random key per simulation. It is a neutral approximation: it splits ties that cannot be resolved by prior criteria without favoring any team."
            )}
          </div>
        </section>

        <div className="method-grid">
          <section className="panel method-card">
            <h2>{tr("5 · Datos y actualización", "5 · Data and updates")}</h2>
            <p>
              {tr(
                "La app lee calendario y resultados reales de OpenFootball y football-data.co.uk. La clave de API-Football solo es necesaria para el modo alternativo. El histórico cubre 2020–2024 y ahora mismo el panel carga 2026/27 con las jornadas ya disputadas. Sin fuente real se usa un snapshot de demostración.",
                "The app reads real schedules and results from OpenFootball and football-data.co.uk. An API-Football key is only needed for the alternative mode. Historical data covers 2020–2024 and the dashboard currently loads 2026/27 with completed matchdays. Without a live source, a demo snapshot is used."
              )}
            </p>
            <p>
              {tr(
                "Los ratings se reconstruyen con el histórico 2020–2024 (cinco temporadas), se reaplican con 2025/26 y se actualizan con las jornadas disputadas de 2026/27. Cada proyección guarda la versión de datos, el modo y la semilla, de modo que el mismo escenario se puede reproducir.",
                "Ratings are rebuilt from the 2020–2024 history (five seasons), replayed through 2025/26, and updated with completed 2026/27 matchdays. Each projection stores the data version, mode, and seed so the exact same scenario can be reproduced."
              )}
            </p>
            <div className="method-note">
              {tr(
                "El histórico se usa para calibrar ",
                "Historical data is used to calibrate "
              )}
              <code>H</code>
              {tr(" y ", " and ")}
              <code>ν</code>
              {tr(
                " por máxima verosimilitud, con validación temporal sobre 2024/25. El panel superior muestra accuracy, log-loss y Brier. El análisis de calibración de los ratings de inicio está documentado en ",
                " by maximum likelihood, with out-of-sample validation on 2024/25. The panel above shows accuracy, log-loss, and Brier score. The starting-rating calibration analysis is documented in "
              )}
              <code>docs/elo-calibration-2026.md</code>.
            </div>
          </section>

          <section className="panel method-card">
            <h2>{tr("6 · Qué no es", "6 · What this is not")}</h2>
            <p>
              {tr(
                "No es una promesa ni una recomendación de apuestas. Es un modelo condicionado a los datos y supuestos actuales. Cambiar un rating, una lesión o un resultado mueve las probabilidades; eso es precisamente lo que hace útil el laboratorio.",
                "This is neither a guarantee nor betting advice. It is a model conditioned on current data and assumptions. Changing a rating, an injury, or a result shifts the probabilities; that is precisely what makes the scenario lab useful."
              )}
            </p>
            <ul>
              <li>
                {tr(
                  "Las probabilidades no incorporan lesiones, sanciones ni mercado.",
                  "Probabilities do not factor in injuries, suspensions, or betting markets."
                )}
              </li>
              <li>
                {tr(
                  "Si no hay clave, la demo usa datos generados; no son resultados reales.",
                  "Without an API key, the demo uses generated data; they are not real results."
                )}
              </li>
              <li>
                {tr(
                  "El sorteo final solo actúa cuando todos los criterios empatan.",
                  "The final draw only applies when all prior tie-breakers are level."
                )}
              </li>
            </ul>
            <p>
              {tr(
                "Para leer bien el panel: empieza por la probabilidad de campeón, después mira el rango de puntos y, si te interesa un equipo, abre su distribución. La incertidumbre también es información.",
                "How to read the dashboard: start with title probability, then check the points range, and if you care about a specific team, open its distribution. Uncertainty is information too."
              )}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
