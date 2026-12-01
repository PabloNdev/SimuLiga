# ELO histórico desde 1950/51

Esta nota documenta la sección `/historico` y la reconstrucción del ELO de
todos los clubes que han jugado en Primera División desde la temporada
**1950/51**.

## 1. Resumen

- Cubre **76 temporadas completas** (1950/51–2025/26) y añade la temporada
  actual desde el snapshot real de SimuLiga.
- Incluye **25.009 partidos** de liga de esas temporadas completas y **60
  clubes**; la temporada en curso añade los partidos ya jugados.
- Todos los equipos parten de **1500** en 1950/51.
- La fórmula es la misma que usa el resto de SimuLiga: `K = 20`, ventaja de
  casa de 60 puntos y multiplicador por margen de goles.
- La sección muestra el ranking histórico, el pico de cada club, los títulos,
  la evolución temporada a temporada y la tabla de cada temporada.

## 2. Fuentes

| Dato | Fuente | Cobertura |
| --- | --- | --- |
| Resultados de liga | [`jalapic/engsoccerdata`](https://github.com/jalapic/engsoccerdata) (`data-raw/spain.csv`) | 1950/51–2024/25 |
| Resultados 2025/26 | football-data.co.uk (`SP1`) | 2025/26 |
| Temporada actual | Snapshot de SimuLiga (OpenFootball / football-data) | 2026/27 en adelante |

El CSV original de engsoccerdata contiene resultados desde 1929. El importador
descarta todo lo anterior a 1950 y normaliza los nombres de los clubes a los ids
canónicos de SimuLiga. El resultado se guarda comprimido en:

```text
backend/app/data/historical_elo_matches.csv.gz
```

Columnas: `date, season, home, away, home_goals, away_goals`.

## 3. Fórmulas

```text
E_local = 1 / (1 + 10^(-((Elo_local + 60) - Elo_visitante) / 400))

ΔElo = 20 · multiplicador_margen · (resultado − E_local)

resultado = 1 victoria · 0,5 empate · 0 derrota
```

Multiplicador por margen:

```text
margen 0–1 → ×1,0
margen 2   → ×1,5
margen ≥3  → ×(11 + margen) / 8
```

Los puntos que gana un club los pierde el rival. El rating total se conserva.

## 4. Decisiones de la reconstrucción

1. **Origen único.** Todos los clubes empiezan en 1500 en 1950/51. No se usan
   ratings de ClubElo ni semillas externas para el bloque histórico.
2. **Ascendidos.** El histórico solo contiene Primera División, así que un club
   que asciende entra con 1500. Si vuelve tras un descenso, conserva el rating
   con el que salió.
3. **Clubes ausentes.** Un club que pasa temporadas fuera de Primera conserva su
   último rating, pero no aparece en la tabla de esas temporadas y su serie
   dibuja un hueco.
4. **Orden cronológico.** Los partidos se aplican por fecha dentro de cada
   temporada. El orden exacto de un mismo día no cambia el rating final salvo
   por redondeos.
5. **Puntos.** Se usan dos puntos por victoria hasta 1994/95 y tres desde
   1995/96.
6. **Desempates.** Para ordenar la tabla de cada temporada se aplican puntos
   particulares, diferencia particular, diferencia general y goles a favor. Así
   se recuperan campeones que dependían del enfrentamiento directo, como
   1970/71 (Valencia), 1980/81 (Real Sociedad) o 2006/07 (Real Madrid).
7. **Temporada en curso.** La temporada actual se añade como bloque incompleto:
   mueve ratings y series, pero no reparte títulos.
8. **Modo demo.** En modo demostración no se mezclan los partidos simulados con
   el histórico real.

## 5. Títulos y campeones

Los títulos se cuentan con la primera posición de cada temporada completa. La
reconstrucción reproduce los recuentos oficiales del periodo 1950/51–2024/25:

| Club | Títulos |
| --- | ---: |
| Real Madrid | 34 |
| Barcelona | 24 |
| Atlético de Madrid | 8 |
| Athletic Club | 3 |
| Valencia | 3 |
| Real Sociedad | 2 |
| Deportivo de A Coruña | 1 |

Con 2025/26 incluida, Barcelona suma un título más en la ejecución actual.

## 6. API

```text
GET /api/elo/historical
```

Devuelve:

```json
{
  "source": "engsoccerdata (Primera División 1950/51–2024/25) + football-data.co.uk (2025/26)",
  "source_url": "https://raw.githubusercontent.com/jalapic/engsoccerdata/master/data-raw/spain.csv",
  "params": { "k": 20, "home_advantage": 60, "start_rating": 1500, "elo_scale": 400 },
  "coverage": {
    "from_season": 1950,
    "to_season": 2026,
    "from_label": "1950/51",
    "to_label": "2026/27",
    "seasons": 77,
    "completed_seasons": 76,
    "matches": 25148,
    "goals": 68017,
    "teams": 60,
    "current_season": 2026,
    "current_label": "2026/27"
  },
  "season_labels": ["1950/51", "..."],
  "seasons": [
    {
      "season": 1950,
      "label": "1950/51",
      "complete": true,
      "matches": 240,
      "goals": 1038,
      "champion": "atletico",
      "champion_points": 40,
      "elo_leader": "atletico",
      "elo_leader_is_champion": true,
      "teams": [
        {
          "team_id": "atletico",
          "position": 1,
          "points": 40,
          "played": 30,
          "start_elo": 1500.0,
          "end_elo": 1600.18,
          "delta": 100.18
        }
      ]
    }
  ],
  "teams": [
    {
      "id": "barcelona",
      "name": "Barcelona",
      "elo": 1994.07,
      "peak": 1994.07,
      "peak_label": "2013/14",
      "titles": 25,
      "seasons": 76,
      "last_label": "2026/27",
      "active": true
    }
  ],
  "series": [{ "team_id": "barcelona", "values": [1500.0, 1512.3, null] }],
  "records": {
    "highest_elo": { "team_id": "barcelona", "value": 1994.07, "label": "2013/14" },
    "most_titles": { "team_id": "real-madrid", "value": 34 }
  }
}
```

En modo demo el histórico termina en 2025/26 y `current_season` es `null`.

## 7. Frontend

La ruta `/historico` incluye:

- Cabecera con cobertura, partidos, goles y clubes.
- Tarjetas de récords: ELO más alto, más títulos, más temporadas, mayor subida
  y mayor caída.
- Ranking histórico ordenable por ELO, pico, títulos o temporadas.
- Gráfico comparado con selector de clubes y rango de temporadas. Al pasar el
  cursor por una temporada se muestra una ventana con todos los ratings
  seleccionados para esa fecha.
- Explorador de temporada con campeón, líder ELO y tabla completa.
- Metodología y enlace al ELO de la temporada actual.

El frontend publicado lee `frontend/public/data/historical-elo.json`.

## 8. Regenerar el histórico

Desde `backend/`:

```powershell
python scripts/import_historical_elo.py
```

El script descarga `spain.csv` de engsoccerdata, añade 2025/26 desde
`.cache/football_data_SP1_2526.csv` y escribe el CSV comprimido. Para usar una
copia local:

```powershell
python scripts/import_historical_elo.py --input ruta\a\spain.csv
```

Después, para publicar el JSON del frontend:

```powershell
python scripts/export_frontend_snapshot.py
```

El exportador incluye `historical-elo.json` en el snapshot.

## 9. Limitaciones

- Solo hay resultados de Primera División: los ascensos no traen consigo un
  rating de Segunda.
- Un club desaparecido conserva su último rating; por eso el ranking mezcla
  fuerza actual y fuerza histórica. La columna **Última** indica cuándo jugó.
- El pico se calcula tras cada partido, no solo al final de temporada. Un pico
  puede ser un máximo puntual dentro de una campaña.
- El ELO no incorpora lesiones, fichajes, contexto ni sanciones. Es una
  reconstrucción retrospectiva, no una predicción.
- Las temporadas antiguas tienen menos partidos y menos equipos; la escala ELO
  se mueve menos por temporada, pero el origen es común.
- La temporada 1986/87 se jugó en dos fases. El CSV incluye los 396 partidos y
  la tabla se calcula con el total, no con la clasificación oficial de cada
  fase. La temporada 1979/80 tiene 305 partidos porque la fuente excluye un
  encuentro anulado.

## 10. Mapa de archivos

| Archivo | Responsabilidad |
| --- | --- |
| `backend/app/data/historical_elo.py` | Carga, cálculo, títulos y payload |
| `backend/app/data/historical_elo_matches.csv.gz` | Resultados normalizados 1950/51–2025/26 |
| `backend/scripts/import_historical_elo.py` | Importación y regeneración del CSV |
| `backend/app/api/main.py` | `GET /api/elo/historical` |
| `frontend/app/historico/page.tsx` | Ruta `/historico` |
| `frontend/components/HistoricalEloSheet.tsx` | Ranking, récords y temporada a temporada |
| `frontend/components/HistoricalEloChart.tsx` | Gráfico comparado |
| `frontend/public/data/historical-elo.json` | Snapshot publicado |
