"""Elo reconstruction for the whole history of LaLiga (since 1950/51).

The bundled dataset contains every top-flight result from 1950/51 to 2025/26
with the club names already normalised to SimuLiga ids.  The current season is
appended from the live snapshot when the API is running with real data.

The model is deliberately the same one used by ``app.domain.elo``: every club
starts at 1500, matches are applied in chronological order with K=20 and a
60-point home advantage, and the goal margin multiplier rewards big wins.
"""

from __future__ import annotations

import csv
import gzip
from collections import defaultdict
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import TYPE_CHECKING

from app.data.names import normalize_name
from app.data.teams import TEAM_SEEDS
from app.domain.elo import DEFAULT_HOME_ADVANTAGE, DEFAULT_K, update_ratings

if TYPE_CHECKING:  # pragma: no cover - typing only
    from app.data.league import LeagueSnapshot

FIRST_SEASON = 1950
PROMOTED_OFFSET = 130.0
DATA_PATH = Path(__file__).with_name("historical_elo_matches.csv.gz")
SOURCE_URL = (
    "https://raw.githubusercontent.com/jalapic/engsoccerdata/master/"
    "data-raw/spain.csv"
)
SOURCE_LABEL = (
    "engsoccerdata (Primera División 1950/51–2024/25) + "
    "football-data.co.uk (2025/26)"
)

# Display metadata for every club that has played in the top flight since
# 1950/51.  Current clubs are overwritten from ``TEAM_SEEDS`` below so names,
# colours and crest ids stay identical to the rest of SimuLiga.
TEAM_META: dict[str, dict[str, str]] = {
    "ad-almeria": {"name": "AD Almería", "short_name": "ADAL", "color": "#B01E2E"},
    "albacete": {"name": "Albacete", "short_name": "ALB", "color": "#B01E2E"},
    "athletic": {"name": "Athletic Club", "short_name": "ATH", "color": "#EE2523"},
    "atletico": {"name": "Atlético de Madrid", "short_name": "ATM", "color": "#CB3524"},
    "atletico-tetuan": {
        "name": "Atlético Tetuán",
        "short_name": "TET",
        "color": "#C8102E",
    },
    "burgos-cf": {"name": "Burgos CF", "short_name": "BUR", "color": "#002F6C"},
    "osasuna": {"name": "Osasuna", "short_name": "OSA", "color": "#D91A21"},
    "alaves": {"name": "Alavés", "short_name": "ALA", "color": "#0761AF"},
    "alcoyano": {"name": "CD Alcoyano", "short_name": "ALC", "color": "#0055A5"},
    "castellon": {"name": "CD Castellón", "short_name": "CAS", "color": "#333333"},
    "condal": {"name": "CD Condal", "short_name": "CON", "color": "#004B9B"},
    "leganes": {"name": "CD Leganés", "short_name": "LEG", "color": "#005BAC"},
    "cultural-leonesa": {
        "name": "Cultural Leonesa",
        "short_name": "LEO",
        "color": "#E30613",
    },
    "logrones": {"name": "CD Logroñés", "short_name": "LOG", "color": "#E30613"},
    "cd-malaga": {"name": "CD Málaga", "short_name": "CDM", "color": "#0050A4"},
    "numancia": {"name": "CD Numancia", "short_name": "NUM", "color": "#E30613"},
    "tenerife": {"name": "CD Tenerife", "short_name": "TEN", "color": "#005CA9"},
    "sabadell": {"name": "CE Sabadell", "short_name": "SAB", "color": "#003DA5"},
    "extremadura": {
        "name": "CF Extremadura",
        "short_name": "EXT",
        "color": "#0055A5",
    },
    "merida": {"name": "CP Mérida", "short_name": "MER", "color": "#0055A5"},
    "cadiz": {"name": "Cádiz CF", "short_name": "CAD", "color": "#E7B93C"},
    "celta": {"name": "Celta de Vigo", "short_name": "CEL", "color": "#6DB7E8"},
    "cordoba": {"name": "Córdoba CF", "short_name": "COR", "color": "#006B3F"},
    "deportivo": {
        "name": "Deportivo de A Coruña",
        "short_name": "DEP",
        "color": "#1B4F9C",
    },
    "elche": {"name": "Elche", "short_name": "ELC", "color": "#0A6E3A"},
    "espanyol": {"name": "Espanyol", "short_name": "ESP", "color": "#007FC8"},
    "barcelona": {"name": "Barcelona", "short_name": "BAR", "color": "#A50044"},
    "getafe": {"name": "Getafe", "short_name": "GET", "color": "#005999"},
    "gimnastic": {
        "name": "Gimnàstic de Tarragona",
        "short_name": "GIM",
        "color": "#E30613",
    },
    "girona": {"name": "Girona FC", "short_name": "GIR", "color": "#CD2534"},
    "granada": {"name": "Granada CF", "short_name": "GRA", "color": "#C4122E"},
    "hercules": {"name": "Hércules CF", "short_name": "HER", "color": "#005CA9"},
    "levante": {"name": "Levante", "short_name": "LEV", "color": "#B4053F"},
    "malaga": {"name": "Málaga", "short_name": "MAL", "color": "#004B9B"},
    "pontevedra": {
        "name": "Pontevedra CF",
        "short_name": "PON",
        "color": "#8B0000",
    },
    "mallorca": {"name": "RCD Mallorca", "short_name": "MLL", "color": "#E30613"},
    "racing": {"name": "Racing de Santander", "short_name": "RAC", "color": "#00843D"},
    "rayo": {"name": "Rayo Vallecano", "short_name": "RAY", "color": "#E53027"},
    "betis": {"name": "Real Betis", "short_name": "BET", "color": "#0B8A4B"},
    "real-burgos": {"name": "Real Burgos", "short_name": "RBU", "color": "#7B1E3A"},
    "real-jaen": {"name": "Real Jaén", "short_name": "JAE", "color": "#5B2C6F"},
    "real-madrid": {"name": "Real Madrid", "short_name": "RMA", "color": "#E7B93C"},
    "murcia": {"name": "Real Murcia", "short_name": "MUR", "color": "#E30613"},
    "oviedo": {"name": "Real Oviedo", "short_name": "OVI", "color": "#0050A4"},
    "real-sociedad": {
        "name": "Real Sociedad",
        "short_name": "RSO",
        "color": "#0067B1",
    },
    "valladolid": {
        "name": "Real Valladolid",
        "short_name": "VLL",
        "color": "#6B2C91",
    },
    "zaragoza": {"name": "Real Zaragoza", "short_name": "ZAR", "color": "#0B4EA2"},
    "recreativo": {
        "name": "Recreativo de Huelva",
        "short_name": "REC",
        "color": "#0055A5",
    },
    "compostela": {"name": "SD Compostela", "short_name": "COM", "color": "#C8102E"},
    "eibar": {"name": "SD Eibar", "short_name": "EIB", "color": "#0067B1"},
    "huesca": {"name": "SD Huesca", "short_name": "HUE", "color": "#0C4DA2"},
    "sevilla": {"name": "Sevilla", "short_name": "SEV", "color": "#D40000"},
    "sporting-gijon": {
        "name": "Sporting de Gijón",
        "short_name": "SPG",
        "color": "#E30613",
    },
    "almeria": {"name": "UD Almería", "short_name": "ALM", "color": "#E30613"},
    "las-palmas": {"name": "UD Las Palmas", "short_name": "LPA", "color": "#E7B93C"},
    "salamanca": {"name": "UD Salamanca", "short_name": "SAL", "color": "#444444"},
    "lleida": {"name": "UE Lleida", "short_name": "LLE", "color": "#0055A5"},
    "valencia": {"name": "Valencia", "short_name": "VAL", "color": "#F58220"},
    "villarreal": {"name": "Villarreal", "short_name": "VIL", "color": "#D8B500"},
    "xerez": {"name": "Xerez CD", "short_name": "XER", "color": "#0055A5"},
}

for _seed in TEAM_SEEDS:
    TEAM_META[_seed["id"]] = {
        "name": _seed["name"],
        "short_name": _seed["short_name"],
        "color": _seed["color"],
    }

# Provider names used by the historical CSV and by football-data.co.uk.
_NAME_TO_ID: dict[str, str] = {
    "AD Almeria": "ad-almeria",
    "Albacete": "albacete",
    "Athletic Bilbao": "athletic",
    "Atletico Madrid": "atletico",
    "Atletico Tetuan": "atletico-tetuan",
    "Burgos CF": "burgos-cf",
    "CA Osasuna": "osasuna",
    "CD Alaves": "alaves",
    "CD Alcoyano": "alcoyano",
    "CD Castellon": "castellon",
    "CD Condal": "condal",
    "CD Leganes": "leganes",
    "CD Leonesa": "cultural-leonesa",
    "CD Logrones": "logrones",
    "CD Malaga": "cd-malaga",
    "CD Numancia": "numancia",
    "CD Tenerife": "tenerife",
    "CE Sabadell": "sabadell",
    "CF Extremadura": "extremadura",
    "CP Merida": "merida",
    "Cadiz CF": "cadiz",
    "Celta Vigo": "celta",
    "Cordoba CF": "cordoba",
    "Deportivo La Coruna": "deportivo",
    "Elche CF": "elche",
    "Espanyol Barcelona": "espanyol",
    "FC Barcelona": "barcelona",
    "Getafe CF": "getafe",
    "Gimnastic": "gimnastic",
    "Girona": "girona",
    "Granada CF": "granada",
    "Hercules CF": "hercules",
    "Levante UD": "levante",
    "Malaga CF": "malaga",
    "Pontevedra CF": "pontevedra",
    "RCD Mallorca": "mallorca",
    "Racing Santander": "racing",
    "Rayo Vallecano": "rayo",
    "Real Betis": "betis",
    "Real Burgos": "real-burgos",
    "Real Jaen": "real-jaen",
    "Real Madrid": "real-madrid",
    "Real Murcia": "murcia",
    "Real Oviedo": "oviedo",
    "Real Sociedad": "real-sociedad",
    "Real Valladolid": "valladolid",
    "Real Zaragoza": "zaragoza",
    "Recreativo Huelva": "recreativo",
    "SD Compostela": "compostela",
    "SD Eibar": "eibar",
    "SD Huesca": "huesca",
    "Sevilla FC": "sevilla",
    "Sporting Gijon": "sporting-gijon",
    "UD Almeria": "almeria",
    "UD Las Palmas": "las-palmas",
    "UD Salamanca": "salamanca",
    "UE Lleida": "lleida",
    "Valencia CF": "valencia",
    "Villarreal CF": "villarreal",
    "Xerez CD": "xerez",
    # football-data.co.uk abreviaturas de 2025/26
    "Alaves": "alaves",
    "Ath Bilbao": "athletic",
    "Ath Madrid": "atletico",
    "Barcelona": "barcelona",
    "Betis": "betis",
    "Celta": "celta",
    "Elche": "elche",
    "Espanol": "espanyol",
    "Getafe": "getafe",
    "Girona": "girona",
    "Levante": "levante",
    "Mallorca": "mallorca",
    "Osasuna": "osasuna",
    "Oviedo": "oviedo",
    "Real Madrid": "real-madrid",
    "Sevilla": "sevilla",
    "Sociedad": "real-sociedad",
    "Valencia": "valencia",
    "Vallecano": "rayo",
    "Villarreal": "villarreal",
}

_NAME_TO_ID.update(
    {
        normalize_name(seed["name"]): seed["id"]
        for seed in TEAM_SEEDS
    }
)
_NAME_TO_ID.update(
    {
        normalize_name(meta["name"]): team_id
        for team_id, meta in TEAM_META.items()
    }
)
_NAME_TO_ID_BY_NORMALIZED = {
    normalize_name(name): team_id for name, team_id in _NAME_TO_ID.items()
}


def canonical_team_id(name: str) -> str | None:
    """Return the SimuLiga id for a provider club name, if known."""
    return _NAME_TO_ID_BY_NORMALIZED.get(normalize_name(name))


def team_meta(team_id: str) -> dict[str, str]:
    meta = TEAM_META.get(team_id)
    if meta is not None:
        return meta
    fallback = team_id.replace("-", " ").title()
    return {
        "name": fallback,
        "short_name": fallback[:3].upper(),
        "color": "#8A8F98",
    }


@dataclass(frozen=True)
class HistoricalMatch:
    season: int
    date: str
    home: str
    away: str
    home_goals: int
    away_goals: int


def season_label(season: int) -> str:
    return f"{season}/{str(season + 1)[-2:]}"


@lru_cache(maxsize=1)
def load_bundled_matches() -> tuple[HistoricalMatch, ...]:
    """Read the bundled results, ordered by season and date."""
    if not DATA_PATH.exists():
        raise FileNotFoundError(f"Falta el histórico ELO: {DATA_PATH}")
    matches: list[HistoricalMatch] = []
    with gzip.open(DATA_PATH, "rt", encoding="utf-8", newline="") as handle:
        for row in csv.DictReader(handle):
            if not row.get("home") or not row.get("away"):
                continue
            matches.append(
                HistoricalMatch(
                    season=int(row["season"]),
                    date=(row.get("date") or "").strip(),
                    home=row["home"].strip(),
                    away=row["away"].strip(),
                    home_goals=int(row["home_goals"]),
                    away_goals=int(row["away_goals"]),
                )
            )
    return tuple(matches)


def _points_per_win(season: int) -> int:
    # LaLiga adopted three points for a win in 1995/96.
    return 3 if season >= 1995 else 2


def _head_to_head(games: list[HistoricalMatch], team: str, rivals: set[str]) -> tuple[int, int]:
    points = 0
    goal_difference = 0
    win_points = _points_per_win(games[0].season) if games else 2
    for match in games:
        if match.home == team and match.away in rivals:
            goal_difference += match.home_goals - match.away_goals
            if match.home_goals > match.away_goals:
                points += win_points
            elif match.home_goals == match.away_goals:
                points += 1
        elif match.away == team and match.home in rivals:
            goal_difference += match.away_goals - match.home_goals
            if match.away_goals > match.home_goals:
                points += win_points
            elif match.home_goals == match.away_goals:
                points += 1
    return points, goal_difference


def _standings(
    games: list[HistoricalMatch],
) -> list[dict[str, int | str]]:
    win_points = _points_per_win(games[0].season) if games else 2
    stats: dict[str, dict[str, int]] = defaultdict(
        lambda: {
            "points": 0,
            "played": 0,
            "won": 0,
            "drawn": 0,
            "lost": 0,
            "goals_for": 0,
            "goals_against": 0,
        }
    )
    for match in games:
        home = stats[match.home]
        away = stats[match.away]
        home["played"] += 1
        away["played"] += 1
        home["goals_for"] += match.home_goals
        home["goals_against"] += match.away_goals
        away["goals_for"] += match.away_goals
        away["goals_against"] += match.home_goals
        if match.home_goals > match.away_goals:
            home["points"] += win_points
            home["won"] += 1
            away["lost"] += 1
        elif match.home_goals < match.away_goals:
            away["points"] += win_points
            away["won"] += 1
            home["lost"] += 1
        else:
            home["points"] += 1
            away["points"] += 1
            home["drawn"] += 1
            away["drawn"] += 1

    point_totals = {team: values["points"] for team, values in stats.items()}

    def sort_key(team: str) -> tuple[int, int, int, int, int, str]:
        rivals = {
            other
            for other, points in point_totals.items()
            if points == point_totals[team] and other != team
        }
        head_points, head_difference = _head_to_head(games, team, rivals)
        values = stats[team]
        difference = values["goals_for"] - values["goals_against"]
        return (
            -values["points"],
            -head_points,
            -head_difference,
            -difference,
            -values["goals_for"],
            team,
        )

    ordered = sorted(stats, key=sort_key)
    table: list[dict[str, int | str]] = []
    for position, team in enumerate(ordered, start=1):
        values = stats[team]
        table.append(
            {
                "team_id": team,
                "position": position,
                **values,
                "goal_difference": values["goals_for"] - values["goals_against"],
            }
        )
    return table


def _extra_matches(snapshot: "LeagueSnapshot") -> tuple[list[HistoricalMatch], int | None]:
    if snapshot.demo:
        return [], None
    try:
        season = int(snapshot.season.split("/")[0])
    except (AttributeError, ValueError):
        return [], None
    bundled_last = max((match.season for match in load_bundled_matches()), default=FIRST_SEASON)
    if season <= bundled_last:
        return [], None
    extra: list[HistoricalMatch] = []
    for match in snapshot.matches:
        if not match.is_played or not match.has_score:
            continue
        extra.append(
            HistoricalMatch(
                season=season,
                date=(match.kickoff or "")[:10],
                home=match.home_id,
                away=match.away_id,
                home_goals=int(match.home_goals),
                away_goals=int(match.away_goals),
            )
        )
    return extra, (season if extra else None)


def build_historical_elo(
    matches: list[HistoricalMatch] | tuple[HistoricalMatch, ...],
    *,
    incomplete_seasons: set[int] | None = None,
    start_rating: float = 1500.0,
    k: float = DEFAULT_K,
    home_advantage: float = DEFAULT_HOME_ADVANTAGE,
    promoted_offset: float = PROMOTED_OFFSET,
) -> dict:
    """Apply every result in chronological order and return the public payload."""
    incomplete = set(incomplete_seasons or ())
    by_season: dict[int, list[HistoricalMatch]] = defaultdict(list)
    for match in matches:
        by_season[match.season].append(match)
    if not by_season:
        raise ValueError("no historical matches")

    seasons = sorted(by_season)
    ratings: dict[str, float] = {}
    peaks: dict[str, tuple[float, int]] = {}
    first_rating: dict[str, float] = {}
    totals: dict[str, dict[str, int]] = defaultdict(
        lambda: {
            "matches": 0,
            "won": 0,
            "drawn": 0,
            "lost": 0,
            "goals_for": 0,
            "goals_against": 0,
        }
    )
    titles: dict[str, int] = defaultdict(int)
    team_seasons: dict[str, list[int]] = defaultdict(list)
    season_ends: dict[int, dict[str, float]] = {}
    season_payloads: list[dict] = []
    all_dates: list[str] = []
    total_goals = 0
    biggest_rise: dict | None = None
    biggest_fall: dict | None = None
    prev_participants: set[str] = set()

    for season in seasons:
        games = sorted(
            by_season[season],
            key=lambda match: (match.date or "9999-12-31", match.home, match.away),
        )
        participants = {match.home for match in games} | {match.away for match in games}
        returning = [team for team in participants if team in prev_participants]
        if returning:
            promoted_baseline = (
                sum(ratings[team] for team in returning) / len(returning)
            ) - promoted_offset
        else:
            promoted_baseline = start_rating

        for team in participants:
            if prev_participants and team not in prev_participants:
                ratings[team] = promoted_baseline
            else:
                ratings.setdefault(team, start_rating)

        # Keep the league mean anchored to start_rating (1500) every season
        # so promoted/relegated turnover never causes ELO inflation or deflation.
        if participants:
            season_mean = sum(ratings[team] for team in participants) / len(participants)
            shift = start_rating - season_mean
            if abs(shift) > 1e-9:
                for team in participants:
                    ratings[team] += shift

        start_snapshot: dict[str, float] = {}
        for team in participants:
            first_rating.setdefault(team, ratings[team])
            start_snapshot[team] = ratings[team]
            peaks.setdefault(team, (ratings[team], season))
            team_seasons[team].append(season)

        for match in games:
            home_before = ratings[match.home]
            away_before = ratings[match.away]
            home_after, away_after = update_ratings(
                home_before,
                away_before,
                match.home_goals,
                match.away_goals,
                k=k,
                home_advantage=home_advantage,
            )
            ratings[match.home] = home_after
            ratings[match.away] = away_after
            for team, value in ((match.home, home_after), (match.away, away_after)):
                if value > peaks[team][0]:
                    peaks[team] = (value, season)
            for team, own, rival, goals_for, goals_against in (
                (
                    match.home,
                    match.home_goals,
                    match.away_goals,
                    match.home_goals,
                    match.away_goals,
                ),
                (
                    match.away,
                    match.away_goals,
                    match.home_goals,
                    match.away_goals,
                    match.home_goals,
                ),
            ):
                values = totals[team]
                values["matches"] += 1
                values["goals_for"] += goals_for
                values["goals_against"] += goals_against
                if own > rival:
                    values["won"] += 1
                elif own < rival:
                    values["lost"] += 1
                else:
                    values["drawn"] += 1
            total_goals += match.home_goals + match.away_goals
            if match.date:
                all_dates.append(match.date)

        end_snapshot = {team: ratings[team] for team in participants}
        season_ends[season] = end_snapshot
        complete = season not in incomplete
        table = _standings(games)
        for row in table:
            team_id = row["team_id"]
            start_elo = start_snapshot[team_id]
            end_elo = end_snapshot[team_id]
            row["start_elo"] = round(start_elo, 2)
            row["end_elo"] = round(end_elo, 2)
            row["delta"] = round(end_elo - start_elo, 2)
        champion = table[0] if complete and table else None
        if champion is not None:
            titles[champion["team_id"]] += 1
        elo_leader_id = max(participants, key=lambda team: end_snapshot[team])
        elo_leader_value = end_snapshot[elo_leader_id]
        mover = max(table, key=lambda row: row["delta"]) if table else None
        faller = min(table, key=lambda row: row["delta"]) if table else None
        if complete:
            if mover is not None and (
                biggest_rise is None or mover["delta"] > biggest_rise["delta"]
            ):
                biggest_rise = {
                    "team_id": mover["team_id"],
                    "season": season,
                    "label": season_label(season),
                    "delta": mover["delta"],
                    "elo_start": mover["start_elo"],
                    "elo_end": mover["end_elo"],
                }
            if faller is not None and (
                biggest_fall is None or faller["delta"] < biggest_fall["delta"]
            ):
                biggest_fall = {
                    "team_id": faller["team_id"],
                    "season": season,
                    "label": season_label(season),
                    "delta": faller["delta"],
                    "elo_start": faller["start_elo"],
                    "elo_end": faller["end_elo"],
                }
        season_payloads.append(
            {
                "season": season,
                "label": season_label(season),
                "complete": complete,
                "matches": len(games),
                "goals": sum(match.home_goals + match.away_goals for match in games),
                "champion": champion["team_id"] if champion else None,
                "champion_points": champion["points"] if champion else None,
                "champion_elo": champion["end_elo"] if champion else None,
                "elo_leader": elo_leader_id,
                "elo_leader_elo": round(elo_leader_value, 2),
                "elo_leader_is_champion": bool(
                    champion is not None and champion["team_id"] == elo_leader_id
                ),
                "teams": table,
            }
        )
        prev_participants = set(participants)

    team_ids = sorted(ratings)
    series = []
    for team_id in team_ids:
        values = [
            round(season_ends[season][team_id], 2)
            if team_id in season_ends[season]
            else None
            for season in seasons
        ]
        series.append({"team_id": team_id, "values": values})

    teams_payload: list[dict] = []
    for team_id in team_ids:
        meta = team_meta(team_id)
        peak_value, peak_season = peaks[team_id]
        seasons_played = team_seasons[team_id]
        first_season = seasons_played[0]
        last_season = seasons_played[-1]
        values = totals[team_id]
        teams_payload.append(
            {
                "id": team_id,
                "name": meta["name"],
                "short_name": meta["short_name"],
                "color": meta["color"],
                "elo": round(ratings[team_id], 2),
                "peak": round(peak_value, 2),
                "peak_season": peak_season,
                "peak_label": season_label(peak_season),
                "titles": titles.get(team_id, 0),
                "seasons": len(seasons_played),
                "matches": values["matches"],
                "won": values["won"],
                "drawn": values["drawn"],
                "lost": values["lost"],
                "goals_for": values["goals_for"],
                "goals_against": values["goals_against"],
                "first_season": first_season,
                "first_label": season_label(first_season),
                "last_season": last_season,
                "last_label": season_label(last_season),
                "start_elo": round(first_rating[team_id], 2),
                "delta": round(ratings[team_id] - first_rating[team_id], 2),
                "active": last_season == seasons[-1],
            }
        )
    teams_payload.sort(key=lambda team: (-team["elo"], team["name"]))
    for position, team in enumerate(teams_payload, start=1):
        team["position"] = position

    highest = max(teams_payload, key=lambda team: team["peak"])
    most_titles = max(teams_payload, key=lambda team: (team["titles"], team["elo"]))
    most_seasons = max(
        teams_payload, key=lambda team: (team["seasons"], team["matches"])
    )

    last_season = seasons[-1]
    completed = [season for season in seasons if season not in incomplete]
    dates = sorted(date for date in all_dates if date)
    return {
        "source": SOURCE_LABEL,
        "source_url": SOURCE_URL,
        "params": {
            "k": k,
            "home_advantage": home_advantage,
            "start_rating": start_rating,
            "elo_scale": 400,
        },
        "coverage": {
            "from_season": seasons[0],
            "to_season": last_season,
            "from_label": season_label(seasons[0]),
            "to_label": season_label(last_season),
            "seasons": len(seasons),
            "completed_seasons": len(completed),
            "matches": len(matches),
            "goals": total_goals,
            "teams": len(teams_payload),
            "first_date": dates[0] if dates else "",
            "last_date": dates[-1] if dates else "",
            "current_season": last_season if last_season in incomplete else None,
            "current_label": (
                season_label(last_season) if last_season in incomplete else None
            ),
        },
        "season_labels": [season_label(season) for season in seasons],
        "seasons": season_payloads,
        "teams": teams_payload,
        "series": series,
        "records": {
            "highest_elo": {
                "team_id": highest["id"],
                "name": highest["name"],
                "value": highest["peak"],
                "season": highest["peak_season"],
                "label": highest["peak_label"],
            },
            "most_titles": {
                "team_id": most_titles["id"],
                "name": most_titles["name"],
                "value": most_titles["titles"],
            },
            "most_seasons": {
                "team_id": most_seasons["id"],
                "name": most_seasons["name"],
                "value": most_seasons["seasons"],
                "matches": most_seasons["matches"],
                "matches_team": most_seasons["name"],
            },
            "biggest_rise": _record_with_name(biggest_rise),
            "biggest_fall": _record_with_name(biggest_fall),
        },
        "generated_from": {
            "matches": len(matches),
            "seasons": len(seasons),
            "last_date": dates[-1] if dates else "",
        },
    }


def _record_with_name(record: dict | None) -> dict | None:
    if record is None:
        return None
    meta = team_meta(record["team_id"])
    return {**record, "name": meta["name"], "short_name": meta["short_name"]}


def build_for_snapshot(snapshot: "LeagueSnapshot") -> dict:
    """Bundled history plus the live current season, when available."""
    bundled = load_bundled_matches()
    extra, current = _extra_matches(snapshot)
    incomplete = {current} if current is not None else set()
    if not extra:
        return build_historical_elo(bundled, incomplete_seasons=incomplete)
    return build_historical_elo(
        tuple(bundled) + tuple(extra),
        incomplete_seasons=incomplete,
    )


_SNAPSHOT_RATINGS_CACHE: dict[
    str, tuple[dict[str, float], dict[int, dict[str, float]]]
] = {}


def ratings_for_snapshot(
    snapshot: "LeagueSnapshot",
) -> tuple[dict[str, float], dict[int, dict[str, float]]]:
    """Return (current_ratings, elo_by_matchday) from the 1950 historical Elo."""
    cached = _SNAPSHOT_RATINGS_CACHE.get(snapshot.data_version)
    if cached is not None:
        return cached

    payload = build_for_snapshot(snapshot)
    historical_current = {
        team["id"]: float(team["elo"]) for team in payload["teams"]
    }

    season_start: dict[str, float] = {}
    if payload["coverage"].get("current_season") is not None and payload["seasons"]:
        last_season = payload["seasons"][-1]
        for entry in last_season.get("teams", []):
            season_start[entry["team_id"]] = float(entry["start_elo"])

    running: dict[str, float] = {
        team.id: season_start.get(
            team.id, historical_current.get(team.id, 1500.0)
        )
        for team in snapshot.teams
    }
    elo_by_matchday: dict[int, dict[str, float]] = {
        1: {team_id: round(val, 2) for team_id, val in running.items()}
    }

    matchdays = sorted({match.matchday for match in snapshot.matches})
    for md in matchdays:
        played_group = [
            match
            for match in snapshot.matches
            if match.matchday == md and match.is_played and match.has_score
        ]
        if not played_group:
            continue
        for match in played_group:
            if match.home_id not in running or match.away_id not in running:
                continue
            next_home, next_away = update_ratings(
                running[match.home_id],
                running[match.away_id],
                int(match.home_goals),
                int(match.away_goals),
                k=DEFAULT_K,
                home_advantage=DEFAULT_HOME_ADVANTAGE,
            )
            running[match.home_id] = next_home
            running[match.away_id] = next_away
        elo_by_matchday[md + 1] = {
            team_id: round(val, 2) for team_id, val in running.items()
        }

    current_ratings = {
        team.id: round(
            historical_current.get(team.id, running.get(team.id, 1500.0)), 2
        )
        for team in snapshot.teams
    }
    result = (current_ratings, elo_by_matchday)
    if len(_SNAPSHOT_RATINGS_CACHE) >= 8:
        _SNAPSHOT_RATINGS_CACHE.pop(next(iter(_SNAPSHOT_RATINGS_CACHE)))
    _SNAPSHOT_RATINGS_CACHE[snapshot.data_version] = result
    return result
