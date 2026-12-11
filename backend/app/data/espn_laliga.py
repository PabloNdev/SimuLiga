"""ESPN public scoreboard adapter for LaLiga real kickoff times and live final scores."""

from __future__ import annotations

import json
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import httpx

from app.data.names import normalize_name
from app.data.teams import team_by_name_map

ESPN_LALIGA_URL = (
    "https://site.api.espn.com/apis/site/v2/sports/soccer/esp.1/scoreboard"
)
FINISHED_STATUSES = {
    "STATUS_FULL_TIME",
    "STATUS_FINAL_AET",
    "STATUS_FINAL_PEN",
}


def _cache_path(cache_dir: str, yyyymmdd: str) -> Path:
    return Path(cache_dir) / f"laliga_espn_{yyyymmdd}.json"


def _fresh(path: Path, ttl_seconds: int) -> bool:
    return path.exists() and time.time() - path.stat().st_mtime < ttl_seconds


def parse_espn_laliga_scoreboard(payload: dict) -> list[dict]:
    """Parse ESPN LaLiga scoreboard events into normalized match dicts."""
    events_out: list[dict] = []
    for event in payload.get("events") or []:
        competitions = event.get("competitions") or []
        if not competitions:
            continue
        competitors = competitions[0].get("competitors") or []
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

        raw_date = event.get("date") or ""
        date_str = ""
        time_str = ""
        if raw_date:
            try:
                dt = datetime.fromisoformat(raw_date.replace("Z", "+00:00"))
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                dt_utc = dt.astimezone(timezone.utc)
                date_str = dt_utc.strftime("%Y-%m-%d")
                time_str = dt_utc.strftime("%H:%M")
            except ValueError:
                pass

        status_type = (event.get("status") or {}).get("type") or {}
        status_name = str(status_type.get("name") or "")
        completed = bool(status_type.get("completed")) or (
            status_name in FINISHED_STATUSES
        )

        ft: tuple[int, int] | None = None
        if completed:
            try:
                ft = (int(home_entry["score"]), int(away_entry["score"]))
            except (KeyError, TypeError, ValueError):
                ft = None

        events_out.append(
            {
                "home": home_name,
                "away": away_name,
                "date": date_str,
                "time": time_str,
                "ft": ft,
            }
        )
    return events_out


def fetch_espn_laliga_date(
    yyyymmdd: str, cache_dir: str = ".cache", ttl_seconds: int = 21_600
) -> list[dict]:
    cache = _cache_path(cache_dir, yyyymmdd)
    if _fresh(cache, ttl_seconds):
        return parse_espn_laliga_scoreboard(
            json.loads(cache.read_text(encoding="utf-8"))
        )

    try:
        response = httpx.get(
            ESPN_LALIGA_URL,
            params={"dates": yyyymmdd},
            timeout=20.0,
            follow_redirects=True,
        )
        response.raise_for_status()
        payload = response.json()
        cache.parent.mkdir(parents=True, exist_ok=True)
        cache.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        return parse_espn_laliga_scoreboard(payload)
    except Exception:
        if cache.exists():
            return parse_espn_laliga_scoreboard(
                json.loads(cache.read_text(encoding="utf-8"))
            )
        raise


def overlay_espn_laliga(
    season_matches: list[dict],
    cache_dir: str = ".cache",
    ttl_seconds: int = 21_600,
    *,
    today: date | None = None,
) -> list[dict]:
    """Overlay real UTC kickoffs and final scores from ESPN onto pending matches.

    Only queries dates around pending matches within ``[today - 3d, today + 14d]``
    to keep HTTP requests minimal.
    """
    ref_day = today or datetime.now(timezone.utc).date()
    min_day = ref_day - timedelta(days=3)
    max_day = ref_day + timedelta(days=14)

    query_dates: set[date] = set()
    for match in season_matches:
        if match.get("ft") is not None:
            continue
        raw_date = str(match.get("date") or "")[:10]
        if len(raw_date) != 10:
            continue
        try:
            d = date.fromisoformat(raw_date)
        except ValueError:
            continue
        if min_day <= d <= max_day:
            # OpenFootball often lists the whole matchday on Sunday; check Fri..Tue.
            for offset in (-2, -1, 0, 1, 2):
                query_dates.add(d + timedelta(days=offset))

    if not query_dates:
        return season_matches

    name_map = team_by_name_map()
    espn_by_pair: dict[tuple[str, str], dict] = {}
    for d in sorted(query_dates):
        try:
            events = fetch_espn_laliga_date(
                d.strftime("%Y%m%d"), cache_dir, ttl_seconds
            )
        except Exception:  # noqa: BLE001 - best-effort per date
            continue
        for event in events:
            home_id = (name_map.get(normalize_name(event["home"])) or {}).get("id")
            away_id = (name_map.get(normalize_name(event["away"])) or {}).get("id")
            if home_id and away_id:
                espn_by_pair[(home_id, away_id)] = event

    if not espn_by_pair:
        return season_matches

    updated: list[dict] = []
    for match in season_matches:
        copy = dict(match)
        if copy.get("ft") is None:
            home_id = (name_map.get(normalize_name(copy.get("home", ""))) or {}).get("id")
            away_id = (name_map.get(normalize_name(copy.get("away", ""))) or {}).get("id")
            event = espn_by_pair.get((home_id, away_id)) if (home_id and away_id) else None
            if event is not None:
                if event.get("date"):
                    copy["date"] = event["date"]
                if event.get("time"):
                    copy["time"] = event["time"]
                if event.get("ft") is not None:
                    copy["ft"] = event["ft"]
        updated.append(copy)
    return updated
