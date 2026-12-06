"use client";

import { useState, type CSSProperties } from "react";

import type { ChampionsMatchItem } from "@/lib/champions-types";
import { formatProbability } from "@/lib/format";
import { useLocale } from "@/lib/i18n";
import { TeamBadge } from "@/components/TeamBadge";

function expectedSign(
  match: ChampionsMatchItem,
  tr: (es: string, en: string) => string,
): string | null {
  const home = match.home_probability;
  const draw = match.draw_probability;
  const away = match.away_probability;
  if (home == null || draw == null || away == null) return null;
  if (home >= draw && home >= away) return tr("Casa", "Home");
  if (draw >= away) return tr("Empate", "Draw");
  return tr("Visitante", "Away");
}

export function ChampionsMatches({
  matches,
  currentMatchday,
}: {
  matches: ChampionsMatchItem[];
  currentMatchday: number;
}) {
  const { tr } = useLocale();
  const matchdays = Array.from(
    new Set(matches.map((match) => match.matchday)),
  ).sort((a, b) => a - b);
  const initial =
    matchdays.find((matchday) => matchday >= currentMatchday) ??
    matchdays[0] ??
    1;
  const [matchday, setMatchday] = useState(initial);
  const visible = matches.filter((match) => match.matchday === matchday);
  const played = visible.filter((match) => match.status === "played");
  const pending = visible.filter((match) => match.status === "pending");

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">{tr("Partidos", "Matches")}</h2>
          <span className="panel-note">
            {tr(
              `Fase de liga · jornada ${matchday} · C casa · E empate · V visitante`,
              `League phase · matchday ${matchday} · H home · D draw · A away`,
            )}
            <br />
            {tr(
              "Jugado: resultado real · Pendiente: probabilidades 1X2 y signo esperado",
              "Played: real result · Pending: 1X2 probabilities and expected outcome",
            )}
          </span>
        </div>
        <select
          className="matchday-select"
          value={matchday}
          onChange={(event) => setMatchday(Number(event.target.value))}
          aria-label={tr("Jornada de Champions", "Champions League matchday")}
        >
          {matchdays.map((value) => (
            <option key={value} value={value}>
              {tr(`J${value}`, `MD${value}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="panel-body">
        {played.length > 0 ? (
          <div className="champions-matches">
            {played.map((match) => (
              <div className="champions-match" key={match.id}>
                <div className="champions-match-team">
                  <TeamBadge team={match.home} short />
                </div>
                <div className="champions-match-center">
                  <strong title={tr("Resultado real", "Real result")}>
                    {match.score?.[0]}–{match.score?.[1]}
                  </strong>
                  <span className="champions-match-probs">
                    {tr("Final", "FT")}
                  </span>
                </div>
                <div className="champions-match-team champions-match-team-away">
                  <TeamBadge team={match.away} short />
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {pending.length > 0 ? (
          <div
            className="fixture-list"
            style={played.length > 0 ? { marginTop: 18 } : undefined}
          >
            {pending.map((match) => {
              const sign = expectedSign(match, tr);
              const homeProbability = match.home_probability ?? 0;
              const drawProbability = match.draw_probability ?? 0;
              const awayProbability = match.away_probability ?? 0;
              const hasProbabilities =
                match.home_probability != null &&
                match.draw_probability != null &&
                match.away_probability != null;
              return (
                <article className="fixture" key={match.id}>
                  <div className="fixture-meta">
                    <span>
                      {match.home.short_name} vs {match.away.short_name}
                    </span>
                    <span>{tr("Previsión 1X2", "1X2 forecast")}</span>
                  </div>
                  <div className="fixture-teams">
                    <span>{match.home.name}</span>
                    <span className="fixture-score">vs</span>
                    <span className="away">{match.away.name}</span>
                  </div>
                  <div
                    className="tri-bar"
                    style={
                      {
                        "--team-home": match.home.color,
                        "--team-away": match.away.color,
                      } as CSSProperties
                    }
                    aria-label={
                      hasProbabilities
                        ? tr(
                            `Casa ${formatProbability(
                              homeProbability,
                            )}, empate ${formatProbability(
                              drawProbability,
                            )}, visitante ${formatProbability(awayProbability)}`,
                            `Home ${formatProbability(
                              homeProbability,
                            )}, draw ${formatProbability(
                              drawProbability,
                            )}, away ${formatProbability(awayProbability)}`,
                          )
                        : tr("Probabilidades pendientes", "Probabilities pending")
                    }
                  >
                    <span
                      className="tri-home"
                      style={{ width: `${homeProbability * 100}%` }}
                    />
                    <span
                      className="tri-draw"
                      style={{ width: `${drawProbability * 100}%` }}
                    />
                    <span
                      className="tri-away"
                      style={{ width: `${awayProbability * 100}%` }}
                    />
                  </div>
                  <div className="fixture-probs">
                    <span>
                      {hasProbabilities
                        ? tr(
                            `C ${formatProbability(
                              homeProbability,
                            )} · E ${formatProbability(
                              drawProbability,
                            )} · V ${formatProbability(awayProbability)}`,
                            `H ${formatProbability(
                              homeProbability,
                            )} · D ${formatProbability(
                              drawProbability,
                            )} · A ${formatProbability(awayProbability)}`,
                          )
                        : tr("Pendiente", "Pending")}
                    </span>
                    {sign ? (
                      <span className="fixture-sign">
                        {tr("Signo esperado:", "Expected outcome:")} {sign}
                      </span>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        ) : null}

        {visible.length === 0 ? (
          <p className="muted">
            {tr("No hay partidos en esta jornada.", "No matches in this matchday.")}
          </p>
        ) : null}
      </div>
    </section>
  );
}
