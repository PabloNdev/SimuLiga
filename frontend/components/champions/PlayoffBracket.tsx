"use client";

import type {
  ChampionsProjectionPayload,
  ChampionsProjectionTeam,
  ChampionsTeam,
} from "@/lib/champions-types";
import { formatProbability } from "@/lib/format";
import { useLocale } from "@/lib/i18n";
import { TeamCrest } from "@/components/TeamCrest";

const TOP_SEED_TIES: Record<number, [number, number]> = {
  1: [15, 18],
  2: [16, 17],
  3: [13, 20],
  4: [14, 19],
  5: [11, 22],
  6: [12, 21],
  7: [9, 24],
  8: [10, 23],
};

type SlotTeam = {
  projection: ChampionsProjectionTeam;
  probability: number;
};

type Favorite = {
  team: ChampionsTeam;
  probability: number;
};

type BracketRow = {
  seed: number;
  seedTeam: ChampionsProjectionTeam;
  seedProbability: number;
  betterSlot: number;
  worseSlot: number;
  better: SlotTeam | null;
  worse: SlotTeam | null;
  favorite: Favorite | null;
  opponent: Favorite | null;
};

function projectPlayoff(
  projection: ChampionsProjectionPayload,
  excludedIds: Set<string>,
): Map<number, SlotTeam> {
  const candidates: {
    position: number;
    projection: ChampionsProjectionTeam;
    probability: number;
  }[] = [];

  for (const team of projection.teams) {
    if (excludedIds.has(team.team.id)) continue;
    for (let position = 9; position <= 24; position += 1) {
      const probability = team.position_probabilities[position - 1] ?? 0;
      if (probability > 0) {
        candidates.push({ position, projection: team, probability });
      }
    }
  }

  candidates.sort((a, b) => b.probability - a.probability);

  const usedPositions = new Set<number>();
  const usedTeams = new Set<string>();
  const table = new Map<number, SlotTeam>();

  for (const candidate of candidates) {
    if (
      usedPositions.has(candidate.position) ||
      usedTeams.has(candidate.projection.team.id)
    ) {
      continue;
    }
    usedPositions.add(candidate.position);
    usedTeams.add(candidate.projection.team.id);
    table.set(candidate.position, {
      projection: candidate.projection,
      probability: candidate.probability,
    });
    if (table.size === 16) break;
  }

  return table;
}

function favoriteOf(
  better: SlotTeam | null,
  worse: SlotTeam | null,
  advance: Record<string, number>,
): Favorite | null {
  if (!better) {
    return worse
      ? {
          team: worse.projection.team,
          probability: advance[worse.projection.team.id] ?? 0,
        }
      : null;
  }
  if (!worse) {
    return {
      team: better.projection.team,
      probability: advance[better.projection.team.id] ?? 0,
    };
  }

  const betterProbability = advance[better.projection.team.id] ?? 0;
  const worseProbability = advance[worse.projection.team.id] ?? 0;
  return betterProbability >= worseProbability
    ? { team: better.projection.team, probability: betterProbability }
    : { team: worse.projection.team, probability: worseProbability };
}

function buildRows(projection: ChampionsProjectionPayload): BracketRow[] {
  const advance = projection.playoff.advance_probabilities;
  const topSeeds = [...projection.teams]
    .sort(
      (a, b) =>
        a.expected_position - b.expected_position ||
        a.team.name.localeCompare(b.team.name),
    )
    .slice(0, 8);
  const topSeedIds = new Set(topSeeds.map((item) => item.team.id));
  const playoff = projectPlayoff(projection, topSeedIds);

  return topSeeds.map((seedTeam, index) => {
    const seed = index + 1;
    const [betterSlot, worseSlot] = TOP_SEED_TIES[seed];
    const better = playoff.get(betterSlot) ?? null;
    const worse = playoff.get(worseSlot) ?? null;
    const favorite = favoriteOf(better, worse, advance);
    let opponent = favorite;
    if (opponent && opponent.team.id === seedTeam.team.id) {
      const alternative =
        better?.projection.team.id === seedTeam.team.id ? worse : better;
      opponent = alternative
        ? {
            team: alternative.projection.team,
            probability: advance[alternative.projection.team.id] ?? 0,
          }
        : null;
    }

    return {
      seed,
      seedTeam,
      seedProbability: seedTeam.position_probabilities[seed - 1] ?? 0,
      betterSlot,
      worseSlot,
      better,
      worse,
      favorite,
      opponent,
    };
  });
}

function TeamRow({
  slot,
  slotLabel,
  team,
  probability,
  probabilityLabel,
  tbdLabel,
  highlight = false,
}: {
  slot: string;
  slotLabel?: string;
  team: ChampionsTeam | null;
  probability: number | null;
  probabilityLabel?: string;
  tbdLabel: string;
  highlight?: boolean;
}) {
  const probabilityText =
    team && probability != null
      ? `${probabilityLabel ?? ""}: ${formatProbability(probability)}`
      : undefined;

  return (
    <div
      className={`champions-bracket-team${highlight ? " is-highlight" : ""}`}
    >
      <span className="champions-bracket-slot" aria-label={slotLabel}>
        {slot}
      </span>
      {team ? (
        <TeamCrest team={team} size={18} />
      ) : (
        <span className="champions-bracket-crest" aria-hidden="true" />
      )}
      <span className="champions-bracket-name">
        {team?.name ?? tbdLabel}
      </span>
      <span
        className="champions-bracket-prob"
        title={probabilityText}
        aria-label={probabilityText}
      >
        {team && probability != null ? formatProbability(probability) : "—"}
      </span>
    </div>
  );
}

export function PlayoffBracket({
  projection,
}: {
  projection: ChampionsProjectionPayload;
}) {
  const { tr } = useLocale();
  const rows = buildRows(projection);
  const tbdLabel = tr("Por confirmar", "TBD");
  const slotPos = (n: number) => tr(`${n}.º`, `#${n}`);

  return (
    <div className="champions-bracket-board">
      <div className="champions-bracket-axis" aria-hidden="true">
        <span>{tr("Playoff 9-24", "Play-offs 9-24")}</span>
        <span>{tr("Octavos", "Round of 16")}</span>
      </div>

      {rows.map((row) => (
        <div className="champions-bracket-row" key={row.seed}>
          <article
            className="champions-tie-card"
            aria-label={tr(
              `Llave ${row.betterSlot} contra ${row.worseSlot}`,
              `Tie ${row.betterSlot} vs ${row.worseSlot}`,
            )}
          >
            <header className="champions-bracket-head">
              <span className="champions-bracket-kicker">
                {tr("Playoff", "Play-offs")}
              </span>
              <span className="champions-bracket-meta">
                {slotPos(row.betterSlot)} vs {slotPos(row.worseSlot)}
              </span>
            </header>

            <TeamRow
              slot={slotPos(row.betterSlot)}
              team={row.better?.projection.team ?? null}
              probability={row.better?.probability ?? null}
              probabilityLabel={tr(
                "Probabilidad de ocupar el puesto",
                "Probability of taking this spot",
              )}
              tbdLabel={tbdLabel}
              highlight={row.favorite?.team.id === row.better?.projection.team.id}
            />
            <div className="champions-bracket-vs" aria-hidden="true">
              vs
            </div>
            <TeamRow
              slot={slotPos(row.worseSlot)}
              team={row.worse?.projection.team ?? null}
              probability={row.worse?.probability ?? null}
              probabilityLabel={tr(
                "Probabilidad de ocupar el puesto",
                "Probability of taking this spot",
              )}
              tbdLabel={tbdLabel}
              highlight={row.favorite?.team.id === row.worse?.projection.team.id}
            />

            <footer className="champions-bracket-foot">
              {row.favorite ? (
                <>
                  <span className="champions-bracket-foot-label">
                    {tr("Favorito", "Favourite")}
                  </span>
                  <span className="champions-bracket-foot-name">
                    {row.favorite.team.short_name}
                  </span>
                  <span className="champions-bracket-foot-prob">
                    {formatProbability(row.favorite.probability)}{" "}
                    {tr("a octavos", "to R16")}
                  </span>
                </>
              ) : (
                <span className="champions-bracket-foot-label">
                  {tbdLabel}
                </span>
              )}
            </footer>
          </article>

          <div className="champions-bracket-link" aria-hidden="true">
            <span className="champions-bracket-node" />
          </div>

          <article
            className="champions-r16-card"
            aria-label={tr(
              `Octavos: ${row.seedTeam.team.name} contra ${
                row.opponent?.team.name ?? "por confirmar"
              }`,
              `Round of 16: ${row.seedTeam.team.name} vs ${
                row.opponent?.team.name ?? "TBD"
              }`,
            )}
          >
            <header className="champions-bracket-head">
              <span className="champions-bracket-kicker">
                {tr("Octavos", "Round of 16")}
              </span>
              <span className="champions-bracket-meta">
                {tr(`Cabeza de serie ${row.seed}.º`, `Seed #${row.seed}`)}
              </span>
            </header>

            <TeamRow
              slot={slotPos(row.seed)}
              team={row.seedTeam.team}
              probability={row.seedProbability}
              probabilityLabel={tr(
                "Probabilidad de acabar en este puesto",
                "Probability of finishing in this spot",
              )}
              tbdLabel={tbdLabel}
            />
            <div className="champions-bracket-vs" aria-hidden="true">
              vs
            </div>
            <TeamRow
              slot={tr("G", "W")}
              slotLabel={tr("Ganador de la eliminatoria", "Winner of the tie")}
              team={row.opponent?.team ?? null}
              probability={row.opponent?.probability ?? null}
              probabilityLabel={tr(
                "Probabilidad de superar la eliminatoria",
                "Probability of winning the tie",
              )}
              tbdLabel={tbdLabel}
              highlight={row.opponent != null}
            />

            <footer className="champions-bracket-foot">
              <span className="champions-bracket-foot-label">
                {tr(
                  `Ganador de ${row.betterSlot}.º-${row.worseSlot}.º`,
                  `Winner of #${row.betterSlot}–#${row.worseSlot}`,
                )}
              </span>
            </footer>
          </article>
        </div>
      ))}

      <p className="champions-bracket-footnote">
        <strong>{tr("Cómo se lee.", "How to read this.")}</strong>{" "}
        {tr(
          "Los cabezas de serie son los ocho primeros por posición esperada. Los puestos 9-24 se asignan al equipo con mayor probabilidad disponible, sin repetir equipos. Cada llave avanza hacia el cabeza de serie de su bloque oficial: 1/2 con 15-18 y 16-17, 3/4 con 13-20 y 14-19, 5/6 con 11-22 y 12-21, 7/8 con 9-24 y 10-23. Como el sorteo real es aleatorio, aquí asignamos el mejor clasificado de cada bloque al mejor cabeza de serie. Los porcentajes de la llave indican la probabilidad de ocupar ese puesto; en octavos, el del cabeza de serie es la de acabar en ese puesto y el del ganador, la de superar la eliminatoria.",
          "The seeded teams are the top eight by expected position. Spots 9–24 are assigned to the available team with the highest probability, without repeating teams. Each tie feeds into the seed of its official bracket pair: 1/2 with 15–18 and 16–17, 3/4 with 13–20 and 14–19, 5/6 with 11–22 and 12–21, 7/8 with 9–24 and 10–23. Since the real draw is random, we pair the highest-ranked team in each bracket pair with the higher seed. Percentages in the play-off card show the probability of finishing in that spot; in the Round of 16 card, the seed's percentage is its probability of finishing in that spot, and the winner's is its probability of winning the play-off tie.",
        )}
      </p>
    </div>
  );
}
