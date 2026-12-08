"""Tests for the ESPN Champions League scoreboard adapter."""

from __future__ import annotations

from pathlib import Path

from app.champions.config import ChampionsSettings
from app.champions.data import espn


SAMPLE_SCOREBOARD = {
    "events": [
        {
            "date": "2026-12-08T17:45Z",
            "status": {"type": {"name": "STATUS_FULL_TIME", "completed": True}},
            "competitions": [
                {
                    "competitors": [
                        {
                            "homeAway": "home",
                            "team": {"displayName": "Viking FK"},
                            "score": "3",
                        },
                        {
                            "homeAway": "away",
                            "team": {"displayName": "Feyenoord Rotterdam"},
                            "score": "2",
                        },
                    ]
                }
            ],
        },
        {
            "date": "2026-12-09T17:45Z",
            "status": {"type": {"name": "STATUS_SCHEDULED", "completed": False}},
            "competitions": [
                {
                    "competitors": [
                        {
                            "homeAway": "home",
                            "team": {"displayName": "Real Betis"},
                            "score": "0",
                        },
                        {
                            "homeAway": "away",
                            "team": {"displayName": "Como"},
                            "score": "0",
                        },
                    ]
                }
            ],
        },
    ]
}


def test_parse_espn_scoreboard_extracts_finished_and_scheduled() -> None:
    parsed = espn.parse_espn_scoreboard(SAMPLE_SCOREBOARD)
    assert len(parsed) == 2

    finished = parsed[0]
    assert finished["home"] == "Viking FK"
    assert finished["away"] == "Feyenoord Rotterdam"
    assert finished["home_goals"] == 3
    assert finished["away_goals"] == 2
    assert finished["kickoff"] == "2026-12-08T17:45:00+00:00"
    assert finished["completed"] is True

    scheduled = parsed[1]
    assert scheduled["home_goals"] is None
    assert scheduled["away_goals"] is None
    assert scheduled["kickoff"] == "2026-12-09T17:45:00+00:00"
    assert scheduled["completed"] is False


def test_overlay_espn_results_updates_scores_and_kickoffs(
    monkeypatch, tmp_path: Path
) -> None:
    settings = ChampionsSettings(cache_dir=str(tmp_path))
    base = [
        {
            "phase": "league",
            "matchday": 6,
            "leg": 0,
            "home": "Viking",
            "away": "Feyenoord",
            "home_goals": None,
            "away_goals": None,
            "kickoff": "2026-12-08T21:00:00+00:00",
            "neutral": False,
        },
        {
            "phase": "league",
            "matchday": 6,
            "leg": 0,
            "home": "Real Betis",
            "away": "Como",
            "home_goals": None,
            "away_goals": None,
            "kickoff": "2026-12-09T21:00:00+00:00",
            "neutral": False,
        },
    ]

    parsed = espn.parse_espn_scoreboard(SAMPLE_SCOREBOARD)
    monkeypatch.setattr(
        espn,
        "fetch_espn_date",
        lambda _settings, date_str: [
            e for e in parsed if e["kickoff"][:10].replace("-", "") == date_str
        ],
    )

    updated, fetched = espn.overlay_espn_results(base, settings)
    assert fetched == 2
    assert updated[0]["home_goals"] == 3
    assert updated[0]["away_goals"] == 2
    assert updated[0]["kickoff"] == "2026-12-08T17:45:00+00:00"
    assert updated[1]["home_goals"] is None
    assert updated[1]["away_goals"] is None
    assert updated[1]["kickoff"] == "2026-12-09T17:45:00+00:00"
