"""Tests for the ESPN LaLiga kickoff and score overlay."""

from __future__ import annotations

from datetime import date
from pathlib import Path

from app.data import espn_laliga


SAMPLE_LALIGA = {
    "events": [
        {
            "date": "2026-12-11T20:00Z",
            "status": {"type": {"name": "STATUS_SCHEDULED", "completed": False}},
            "competitions": [
                {
                    "competitors": [
                        {"homeAway": "home", "team": {"displayName": "Elche"}, "score": "0"},
                        {"homeAway": "away", "team": {"displayName": "Sevilla"}, "score": "0"},
                    ]
                }
            ],
        },
        {
            "date": "2026-12-12T20:00Z",
            "status": {"type": {"name": "STATUS_FULL_TIME", "completed": True}},
            "competitions": [
                {
                    "competitors": [
                        {"homeAway": "home", "team": {"displayName": "Real Betis"}, "score": "2"},
                        {
                            "homeAway": "away",
                            "team": {"displayName": "Racing Santander"},
                            "score": "1",
                        },
                    ]
                }
            ],
        },
    ]
}


def test_overlay_espn_laliga_updates_kickoffs_and_scores(
    monkeypatch, tmp_path: Path
) -> None:
    parsed = espn_laliga.parse_espn_laliga_scoreboard(SAMPLE_LALIGA)
    monkeypatch.setattr(
        espn_laliga,
        "fetch_espn_laliga_date",
        lambda yyyymmdd, _cache, _ttl: [
            e for e in parsed if e["date"].replace("-", "") == yyyymmdd
        ],
    )

    base = [
        {
            "round": 16,
            "date": "2026-12-13",
            "time": "",
            "home": "Elche CF",
            "away": "Sevilla FC",
            "ft": None,
        },
        {
            "round": 16,
            "date": "2026-12-13",
            "time": "",
            "home": "Real Betis Balompié",
            "away": "Real Racing Club de Santander",
            "ft": None,
        },
    ]

    updated = espn_laliga.overlay_espn_laliga(
        base, str(tmp_path), today=date(2026, 12, 11)
    )
    assert updated[0]["date"] == "2026-12-11"
    assert updated[0]["time"] == "20:00"
    assert updated[0]["ft"] is None

    assert updated[1]["date"] == "2026-12-12"
    assert updated[1]["time"] == "20:00"
    assert updated[1]["ft"] == (2, 1)
