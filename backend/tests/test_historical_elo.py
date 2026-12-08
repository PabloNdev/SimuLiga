from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.api.main import app
from app.data.historical_elo import (
    build_for_snapshot,
    build_historical_elo,
    canonical_team_id,
    load_bundled_matches,
    season_label,
)
from app.domain.elo import update_ratings
from app.domain.models import Match

client = TestClient(app)


def _champion_by_season(payload: dict) -> dict[int, str | None]:
    return {season["season"]: season["champion"] for season in payload["seasons"]}


def test_bundled_history_covers_every_season_since_1950():
    matches = load_bundled_matches()
    seasons = sorted({match.season for match in matches})

    assert seasons[0] == 1950
    assert seasons[-1] == 2025
    assert len(seasons) == 76
    assert len(matches) >= 25_000
    assert all(len(match.date) == 10 for match in matches if match.date)
    assert all(match.home_goals >= 0 and match.away_goals >= 0 for match in matches)


def test_historical_names_keep_distinct_clubs_apart():
    assert canonical_team_id("FC Barcelona") == "barcelona"
    assert canonical_team_id("Real Madrid") == "real-madrid"
    assert canonical_team_id("CD Malaga") == "cd-malaga"
    assert canonical_team_id("Malaga CF") == "malaga"
    assert canonical_team_id("AD Almeria") == "ad-almeria"
    assert canonical_team_id("UD Almeria") == "almeria"
    assert canonical_team_id("Burgos CF") == "burgos-cf"
    assert canonical_team_id("Real Burgos") == "real-burgos"
    assert canonical_team_id("Real Betis") == "betis"
    assert canonical_team_id("Unknown Club") is None


def test_historical_elo_keeps_known_champions_and_title_counts():
    payload = build_historical_elo(load_bundled_matches())
    champions = _champion_by_season(payload)

    # Temporadas con desempate por resultados particulares.
    assert champions[1950] == "atletico"
    assert champions[1959] == "barcelona"
    assert champions[1970] == "valencia"
    assert champions[1980] == "real-sociedad"
    assert champions[1983] == "athletic"
    assert champions[2006] == "real-madrid"
    assert champions[2013] == "atletico"
    assert champions[2024] == "barcelona"
    assert champions[2025] == "barcelona"

    titles = {
        team["id"]: team["titles"] for team in payload["teams"] if team["titles"]
    }
    assert titles == {
        "real-madrid": 34,
        "barcelona": 25,
        "atletico": 8,
        "athletic": 3,
        "valencia": 3,
        "real-sociedad": 2,
        "deportivo": 1,
    }

    coverage = payload["coverage"]
    assert coverage["from_label"] == "1950/51"
    assert coverage["to_label"] == "2025/26"
    assert coverage["seasons"] == 76
    assert coverage["completed_seasons"] == 76
    assert coverage["matches"] == len(load_bundled_matches())
    assert coverage["teams"] == 60

    labels = payload["season_labels"]
    assert len(labels) == 76
    assert labels[0] == "1950/51"
    assert labels[-1] == "2025/26"
    assert all(len(entry["values"]) == len(labels) for entry in payload["series"])
    assert all(
        entry["values"][index] is None or isinstance(entry["values"][index], float)
        for entry in payload["series"]
        for index in range(len(labels))
    )


def test_historical_elo_applies_current_season_but_does_not_award_a_title():
    match = Match(
        id="current-1",
        matchday=1,
        home_id="barcelona",
        away_id="real-madrid",
        home_goals=2,
        away_goals=0,
        kickoff="2026-11-01",
    )
    snapshot = SimpleNamespace(demo=False, season="2026/27", matches=[match])

    payload = build_for_snapshot(snapshot)
    current = payload["seasons"][-1]

    assert payload["coverage"]["to_label"] == "2026/27"
    assert payload["coverage"]["current_season"] == 2026
    assert payload["coverage"]["completed_seasons"] == 76
    assert payload["coverage"]["matches"] == len(load_bundled_matches()) + 1
    assert current["complete"] is False
    assert current["champion"] is None
    assert current["matches"] == 1
    assert len(current["teams"]) == 2

    before = next(
        entry
        for entry in payload["series"]
        if entry["team_id"] == "barcelona"
    )["values"][-2]
    after = next(
        entry
        for entry in payload["series"]
        if entry["team_id"] == "barcelona"
    )["values"][-1]
    madrid_before = next(
        entry
        for entry in payload["series"]
        if entry["team_id"] == "real-madrid"
    )["values"][-2]
    assert after is not None and before is not None and madrid_before is not None

    shift = 1500.0 - (before + madrid_before) / 2.0
    barca_start = before + shift
    madrid_start = madrid_before + shift
    assert after > barca_start

    home_after, away_after = update_ratings(barca_start, madrid_start, 2, 0)
    assert after == pytest.approx(home_after, abs=0.01)
    assert next(
        entry for entry in payload["series"] if entry["team_id"] == "real-madrid"
    )["values"][-1] == pytest.approx(away_after, abs=0.01)


def test_historical_elo_skips_simulated_current_season_in_demo():
    match = Match(
        id="demo-1",
        matchday=1,
        home_id="barcelona",
        away_id="real-madrid",
        home_goals=2,
        away_goals=0,
        kickoff="2026-11-01",
    )
    snapshot = SimpleNamespace(demo=True, season="2026/27", matches=[match])

    payload = build_for_snapshot(snapshot)

    assert payload["coverage"]["to_season"] == 2025
    assert payload["coverage"]["current_season"] is None


def test_historical_elo_endpoint_returns_the_full_reconstruction():
    response = client.get("/api/elo/historical")

    assert response.status_code == 200
    payload = response.json()
    assert payload["coverage"]["from_season"] == 1950
    assert payload["coverage"]["to_season"] == 2025
    assert payload["coverage"]["teams"] == 60
    assert "engsoccerdata" in payload["source"]
    assert payload["params"]["home_advantage"] == 60
    assert payload["params"]["k"] == 20
    assert payload["teams"][0]["elo"] >= payload["teams"][-1]["elo"]
    assert payload["seasons"][0]["label"] == "1950/51"
    assert season_label(1950) == "1950/51"
    assert season_label(1999) == "1999/00"
    assert season_label(2026) == "2026/27"
