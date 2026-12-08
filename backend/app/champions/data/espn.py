"""ESPN public scoreboard adapter for UEFA Champions League results and kickoffs."""

from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from pathlib import Path

import httpx

from app.champions.config import ChampionsSettings
from app.champions.names import normalize_team_key

ESPN_SCOREBOARD_URL = (
    "https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/scoreboard"
)
FINISHED_STATUSES = {
    "STATUS_FULL_TIME",
    "STATUS_FINAL_AET",
    "STATUS_FINAL_PEN",
}


def _cache_path(settings: ChampionsSettings, yyyymmdd: str) -> Path:
    return Path(settings.cache_dir) / f"champions_espn_{yyyymmdd}.json"


def _fresh(path: Path, ttl_seconds: int) -> bool:
    return path.exists() and time.time() - path.stat().st_mtime < ttl_seconds


def _normalize_kickoff(raw: str | None) -> str | None:
    if not raw:
        return None
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.isoformat()
    except ValueError:
        return raw


def parse_espn_scoreboard(payload: dict) -> list[dict]:
    """Extract normalized match dicts from an ESPN scoreboard JSON payload."""
    results: list[dict] = []
    for event in payload.get("events") or []:
        competitions = event.get("competitions") or []
        if not competitions:
            continue
        comp = competitions[0]
        competitors = comp.get("competitors") or []
        home_entry = next(
            (c for c in competitors if c.get("homeAway") == "home"), None
        )
        away_entry = next(
            (c for c in competitors if c.get("homeAway") == "away"), None
        )
        if not home_entry or not away_entry:
            continue

        home_name = (home_entry.get("team") or {}).get("displayName") or ""
        away_name = (away_entry.get("team") or {}).get("displayName") or ""
        if not home_name or not away_name:
            continue

        status_type = (event.get("status") or {}).get("type") or {}
        status_name = str(status_type.get("name") or "")
        completed = bool(status_type.get("completed")) or (
            status_name in FINISHED_STATUSES
        )

        home_goals: int | None = None
        away_goals: int | None = None
        if completed:
            try:
                home_goals = int(home_entry["score"])
                away_goals = int(away_entry["score"])
            except (KeyError, TypeError, ValueError):
                home_goals = None
                away_goals = None

        results.append(
            {
                "home": home_name,
                "away": away_name,
                "home_goals": home_goals,
                "away_goals": away_goals,
                "kickoff": _normalize_kickoff(event.get("date")),
                "completed": completed,
            }
        )
    return results


def fetch_espn_date(settings: ChampionsSettings, yyyymmdd: str) -> list[dict]:
    """Fetch and parse Champions League events for a single YYYYMMDD date."""
    cache = _cache_path(settings, yyyymmdd)
    if _fresh(cache, settings.cache_ttl_seconds):
        return parse_espn_scoreboard(json.loads(cache.read_text(encoding="utf-8")))

    try:
        response = httpx.get(
            ESPN_SCOREBOARD_URL,
            params={"dates": yyyymmdd},
            timeout=20.0,
            follow_redirects=True,
        )
        response.raise_for_status()
        payload = response.json()
        cache.parent.mkdir(parents=True, exist_ok=True)
        cache.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        return parse_espn_scoreboard(payload)
    except Exception:
        if cache.exists():
            return parse_espn_scoreboard(json.loads(cache.read_text(encoding="utf-8")))
        raise


def overlay_espn_results(
    base_matches: list[dict], settings: ChampionsSettings
) -> tuple[list[dict], int]:
    """Overlay live ESPN kickoffs and final scores onto a base fixture list.

    Only queries dates that have at least one unplayed match in ``base_matches``.
    Returns ``(updated_matches, fetched_dates_count)``.
    """
    pending_dates: list[str] = sorted(
        {
            str(match["kickoff"])[:10].replace("-", "")
            for match in base_matches
            if (match.get("home_goals") is None or match.get("away_goals") is None)
            and match.get("kickoff")
            and len(str(match["kickoff"])) >= 10
        }
    )

    espn_by_pair: dict[tuple[str, str], dict] = {}
    fetched_dates = 0
    for yyyymmdd in pending_dates:
        try:
            events = fetch_espn_date(settings, yyyymmdd)
        except Exception:  # noqa: BLE001 - best-effort per date
            continue
        fetched_dates += 1
        for event in events:
            home_key = normalize_team_key(event["home"])
            away_key = normalize_team_key(event["away"])
            if home_key and away_key:
                espn_by_pair[(home_key, away_key)] = event

    updated: list[dict] = []
    for match in base_matches:
        copy = dict(match)
        if copy.get("home_goals") is None or copy.get("away_goals") is None:
            home_key = normalize_team_key(copy.get("home", ""))
            away_key = normalize_team_key(copy.get("away", ""))
            event = espn_by_pair.get((home_key, away_key)) if (home_key and away_key) else None
            if event is not None:
                if event.get("kickoff"):
                    copy["kickoff"] = event["kickoff"]
                if event.get("home_goals") is not None and event.get("away_goals") is not None:
                    copy["home_goals"] = event["home_goals"]
                    copy["away_goals"] = event["away_goals"]
        updated.append(copy)

    return updated, fetched_dates
