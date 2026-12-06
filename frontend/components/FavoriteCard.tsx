"use client";

import type { ProjectionPayload, SeasonPayload } from "@/lib/types";
import { formatProbability } from "@/lib/format";
import { useLocale } from "@/lib/i18n";
import { ProbabilityBar } from "@/components/ProbabilityBar";
import { TeamBadge } from "@/components/TeamBadge";
import { TeamCrest } from "@/components/TeamCrest";

export function FavoriteCard({
  season,
  projection,
}: {
  season: SeasonPayload;
  projection: ProjectionPayload;
}) {
  const { locale, tr } = useLocale();
  const numLocale = locale === "en" ? "en-US" : "es-ES";
  const ranked = [...projection.teams].sort(
    (a, b) => b.champion_probability - a.champion_probability,
  );
  const favorite = ranked[0];
  const contenders = ranked.slice(0, 4);

  return (
    <section
      className="favorite-card rise rise-2"
      aria-label={tr("Favorito del modelo", "Model favorite")}
    >
      <div className="favorite-top">
        <div>
          <span className="favorite-label">
            {tr("Favorito del modelo", "Model favorite")}
          </span>
          <div className="favorite-team" style={{ marginTop: 8 }}>
            <TeamBadge team={favorite.team} />
          </div>
        </div>
        <span className="chip chip-accent">
          {season.competition} {season.season}
        </span>
      </div>

      <div>
        <div className="favorite-number">
          {formatProbability(favorite.champion_probability).replace("%", "")}
          <small>%</small>
        </div>
        <span className="favorite-label">
          {tr("de salir campeón", "to win the title")} ·{" "}
          {projection.n_sims.toLocaleString(numLocale)}{" "}
          {tr("temporadas", "seasons")}
        </span>
      </div>

      <div className="favorite-race">
        {contenders.map((team) => (
          <div className="race-row" key={team.team.id}>
            <TeamCrest team={team.team} size={16} />
            <ProbabilityBar
              value={team.champion_probability}
              color={team.team.color}
              tone="team"
              label={tr(
                `${team.team.name} campeón`,
                `${team.team.name} champion`
              )}
            />
            <strong>{formatProbability(team.champion_probability)}</strong>
          </div>
        ))}
      </div>

      <div className="status-row">
        <span className="chip">
          {tr("Jornada", "Matchday")} <strong>{season.current_matchday}</strong>
        </span>
        <span className="chip">
          {tr("Rango favorito", "Favorite range")}{" "}
          <strong>
            {favorite.p10_points}–{favorite.p90_points} pts
          </strong>
        </span>
      </div>
    </section>
  );
}
