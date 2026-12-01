"""Regenera el histórico de resultados que alimenta el ELO desde 1950/51.

Fuentes:

* ``jalapic/engsoccerdata`` (``spain.csv``), con todos los partidos de Primera
  División desde 1929 y nombres de club normalizados.
* ``football-data.co.uk`` para completar 2025/26, que aún no está en la copia
  publicada de engsoccerdata.

El resultado se guarda comprimido en
``app/data/historical_elo_matches.csv.gz`` con los ids canónicos de SimuLiga.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import io
import sys
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.data.football_data_csv import fetch_results  # noqa: E402
from app.data.historical_elo import (  # noqa: E402
    DATA_PATH,
    FIRST_SEASON,
    SOURCE_URL,
    HistoricalMatch,
    canonical_team_id,
    season_label,
)


def _download(url: str) -> str:
    response = httpx.get(url, timeout=60.0, follow_redirects=True)
    response.raise_for_status()
    return response.content.decode("utf-8-sig", errors="replace")


def _read_engsoccerdata(text: str) -> tuple[list[HistoricalMatch], list[str]]:
    matches: list[HistoricalMatch] = []
    unknown: list[str] = []
    for row in csv.DictReader(io.StringIO(text.lstrip("\ufeff"))):
        try:
            season = int((row.get("Season") or "").strip())
        except ValueError:
            continue
        if season < FIRST_SEASON:
            continue
        home_name = (row.get("home") or "").strip()
        away_name = (row.get("visitor") or "").strip()
        if not home_name or not away_name:
            continue
        home = canonical_team_id(home_name)
        away = canonical_team_id(away_name)
        if home is None:
            unknown.append(home_name)
            continue
        if away is None:
            unknown.append(away_name)
            continue
        matches.append(
            HistoricalMatch(
                season=season,
                date=(row.get("Date") or "").strip(),
                home=home,
                away=away,
                home_goals=int(row["hgoal"]),
                away_goals=int(row["vgoal"]),
            )
        )
    return matches, sorted(set(unknown))


def _from_football_data_rows(
    rows: list[dict], season: int
) -> tuple[list[HistoricalMatch], list[str]]:
    matches: list[HistoricalMatch] = []
    unknown: list[str] = []
    for row in rows:
        home_name = (row.get("home") or "").strip()
        away_name = (row.get("away") or "").strip()
        home = canonical_team_id(home_name)
        away = canonical_team_id(away_name)
        if home is None:
            unknown.append(home_name)
            continue
        if away is None:
            unknown.append(away_name)
            continue
        matches.append(
            HistoricalMatch(
                season=season,
                date=(row.get("date") or "").strip(),
                home=home,
                away=away,
                home_goals=int(row["home_goals"]),
                away_goals=int(row["away_goals"]),
            )
        )
    return matches, sorted(set(unknown))


def _read_football_data(path: Path, season: int) -> tuple[list[HistoricalMatch], list[str]]:
    if not path.exists():
        return [], []
    rows: list[dict] = []
    for row in csv.DictReader(path.open(encoding="utf-8-sig")):
        home_goals = (row.get("FTHG") or "").strip()
        away_goals = (row.get("FTAG") or "").strip()
        raw_date = (row.get("Date") or "").strip()
        if not home_goals or not away_goals or not raw_date:
            continue
        day, month, year = raw_date.split("/")
        rows.append(
            {
                "date": f"{year}-{month}-{day}",
                "home": (row.get("HomeTeam") or "").strip(),
                "away": (row.get("AwayTeam") or "").strip(),
                "home_goals": int(home_goals),
                "away_goals": int(away_goals),
            }
        )
    return _from_football_data_rows(rows, season)


def _write(matches: list[HistoricalMatch], out: Path) -> None:
    matches.sort(key=lambda match: (match.season, match.date, match.home, match.away))
    out.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(out, "wt", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["date", "season", "home", "away", "home_goals", "away_goals"])
        for match in matches:
            writer.writerow(
                [
                    match.date,
                    match.season,
                    match.home,
                    match.away,
                    match.home_goals,
                    match.away_goals,
                ]
            )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--input",
        type=Path,
        help="CSV local de engsoccerdata. Si se omite, se descarga.",
    )
    parser.add_argument(
        "--football-data",
        type=Path,
        default=Path(".cache") / "football_data_SP1_2526.csv",
        help="CSV local de football-data.co.uk para 2025/26.",
    )
    parser.add_argument("--season", type=int, default=2025)
    parser.add_argument("--out", type=Path, default=DATA_PATH)
    args = parser.parse_args()

    text = (
        args.input.read_text(encoding="utf-8-sig")
        if args.input is not None
        else _download(SOURCE_URL)
    )
    matches, unknown = _read_engsoccerdata(text)
    if unknown:
        raise SystemExit(f"Equipos sin mapear: {', '.join(unknown)}")

    extra, extra_unknown = _read_football_data(args.football_data, args.season)
    if not extra:
        code = f"{str(args.season)[-2:]}{str(args.season + 1)[-2:]}"
        try:
            extra = _from_football_data_rows(fetch_results(code), args.season)[0]
        except Exception as error:  # noqa: BLE001 - optional secondary source
            print(f"  AVISO: no se pudo descargar football-data {code}: {error}")
            extra = []
    if extra_unknown:
        raise SystemExit(f"Equipos sin mapear (football-data): {', '.join(extra_unknown)}")
    matches.extend(extra)

    _write(matches, args.out)
    seasons = sorted({match.season for match in matches})
    print(f"Histórico escrito en {args.out}")
    print(
        f"  temporadas: {len(seasons)} ({season_label(seasons[0])}–"
        f"{season_label(seasons[-1])}) · partidos: {len(matches)}"
    )
    print(f"  fuente extra: {args.football_data} ({len(extra)} partidos)")
    if not extra:
        print(
            "  AVISO: no se añadió 2025/26; copia el CSV de football-data o "
            "descárgalo con app.data.football_data_csv.fetch_results."
        )


if __name__ == "__main__":
    main()
