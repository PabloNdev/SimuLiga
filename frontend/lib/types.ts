export type Mode = "score" | "1x2";
export type Outcome = "H" | "D" | "A";
export type EloSource = "2020" | "1950";

export interface Team {
  id: string;
  name: string;
  short_name: string;
  color: string;
  elo: number;
}

export interface Standing {
  position: number;
  team: Team;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goals_for: number;
  goals_against: number;
  goal_difference: number;
  points: number;
}

export interface ModelInfo {
  davidson: {
    home_advantage: number;
    nu: number;
    elo_scale: number;
  };
  scoreline: {
    home_base: number;
    away_base: number;
    elo_slope: number;
    home_advantage: number;
    rho: number;
    max_goals: number;
  };
}

export interface EloTeam {
  position: number;
  id: string;
  name: string;
  short_name: string;
  color: string;
  elo: number;
  start_elo: number;
  delta: number;
  played: number;
}

export interface EloHistorySeries {
  team_id: string;
  values: (number | null)[];
}

export interface EloHistory {
  seasons: string[];
  series: EloHistorySeries[];
  origin: number;
  promoted_baseline_2025?: number;
}

export interface EloVerification {
  available: boolean;
  previous_season?: string;
  matches_total?: number;
  matches_applied?: number;
  matches_without_score?: number;
  matches_filled_from_football_data?: number;
  matches_missing?: number;
  matches_unresolved?: number;
  teams_total?: number;
  teams_resolved?: number;
  sources?: string[];
  baseline_label?: string;
  baseline?: Record<string, number | null>;
  played_previous_season?: Record<string, boolean>;
  promoted_baseline_2025?: number;
  promoted_baseline_2026?: number;
}

export interface EloTimelineSeries {
  team_id: string;
  values: (number | null)[];
}

export interface EloTimeline {
  dates: string[];
  series: EloTimelineSeries[];
}

export interface EloPayload {
  season: string;
  source: string;
  demo: boolean;
  data_note: string | null;
  updated_at: string;
  data_version: string;
  current_matchday: number;
  total_matchdays: number;
  played_matches: number;
  params: {
    k: number;
    home_advantage: number;
    elo_scale: number;
    start_rating: number;
  };
  teams: EloTeam[];
  history: EloHistory;
  verification: EloVerification;
  timeline: EloTimeline;
}

export interface HistoricalSeasonTeam {
  team_id: string;
  position: number;
  points: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goals_for: number;
  goals_against: number;
  goal_difference: number;
  start_elo: number;
  end_elo: number;
  delta: number;
}

export interface HistoricalSeason {
  season: number;
  label: string;
  complete: boolean;
  matches: number;
  goals: number;
  champion: string | null;
  champion_points: number | null;
  champion_elo: number | null;
  elo_leader: string;
  elo_leader_elo: number;
  elo_leader_is_champion: boolean;
  teams: HistoricalSeasonTeam[];
}

export interface HistoricalTeam {
  position: number;
  id: string;
  name: string;
  short_name: string;
  color: string;
  elo: number;
  peak: number;
  peak_season: number;
  peak_label: string;
  titles: number;
  seasons: number;
  matches: number;
  won: number;
  drawn: number;
  lost: number;
  goals_for: number;
  goals_against: number;
  first_season: number;
  first_label: string;
  last_season: number;
  last_label: string;
  start_elo: number;
  delta: number;
  active: boolean;
}

export interface HistoricalSeries {
  team_id: string;
  values: (number | null)[];
}

export interface HistoricalRecordTeam {
  team_id: string;
  name: string;
  value: number;
}

export interface HistoricalRecordSeason {
  team_id: string;
  name: string;
  short_name: string;
  season: number;
  label: string;
  delta: number;
  elo_start: number;
  elo_end: number;
}

export interface HistoricalRecords {
  highest_elo: HistoricalRecordTeam & { season: number; label: string };
  most_titles: HistoricalRecordTeam;
  most_seasons: HistoricalRecordTeam & {
    matches: number;
    matches_team: string;
  };
  biggest_rise: HistoricalRecordSeason | null;
  biggest_fall: HistoricalRecordSeason | null;
}

export interface HistoricalCoverage {
  from_season: number;
  to_season: number;
  from_label: string;
  to_label: string;
  seasons: number;
  completed_seasons: number;
  matches: number;
  goals: number;
  teams: number;
  first_date: string;
  last_date: string;
  current_season: number | null;
  current_label: string | null;
}

export interface HistoricalEloPayload {
  source: string;
  source_url: string;
  params: {
    k: number;
    home_advantage: number;
    start_rating: number;
    elo_scale: number;
  };
  coverage: HistoricalCoverage;
  season_labels: string[];
  seasons: HistoricalSeason[];
  teams: HistoricalTeam[];
  series: HistoricalSeries[];
  records: HistoricalRecords;
  generated_from: {
    matches: number;
    seasons: number;
    last_date: string;
  };
}

export interface SeasonPayload {
  competition: string;
  season: string;
  source: string;
  demo: boolean;
  data_note: string | null;
  updated_at: string;
  data_version: string;
  current_matchday: number;
  total_matchdays: number;
  played_matches: number;
  pending_matches: number;
  teams: Team[];
  standings: Standing[];
  model: ModelInfo;
  tiebreak_rules: string[];
}

export interface TeamProjection {
  team: Team;
  expected_points: number;
  points_std: number;
  median_points: number;
  p10_points: number;
  p90_points: number;
  expected_position: number;
  most_likely_position: number;
  champion_probability: number;
  top4_probability: number;
  relegation_probability: number;
  position_probabilities: number[];
  points_histogram: number[];
}

export type ForecastMetric =
  | "champion"
  | "europe"
  | "relegation"
  | "points"
  | "position";

export interface ProjectionHistorySeries {
  team_id: string;
  champion: number[];
  europe: number[];
  relegation: number[];
  points: number[];
  position: number[];
}

export interface ProjectionHistoryPayload {
  mode: Mode;
  n_sims: number;
  seed: number | null;
  current_matchday: number;
  total_matchdays: number;
  europe_places: number;
  data_version: string;
  source: string;
  data_note: string | null;
  updated_at: string;
  labels: string[];
  matchdays: number[];
  played_before: number[];
  teams: Team[];
  series: ProjectionHistorySeries[];
}

export interface MatchPrediction {
  match_id: string;
  matchday: number;
  home_id: string;
  away_id: string;
  home_probability: number;
  draw_probability: number;
  away_probability: number;
  most_likely_score: [number, number] | null;
  most_likely_score_probability: number | null;
}

export interface ProjectionPayload {
  mode: Mode;
  n_sims: number;
  seed: number | null;
  elapsed_seconds: number;
  goals_available: boolean;
  start_matchday: number | null;
  base_played_matches: number;
  base_standings: Standing[];
  data_version: string;
  source: string;
  teams: TeamProjection[];
  match_predictions: MatchPrediction[];
}

export interface MatchItem {
  id: string;
  matchday: number;
  kickoff: string | null;
  home: Team;
  away: Team;
  status: "played" | "pending";
  score: [number | null, number | null] | null;
  outcome: Outcome | null;
  home_probability: number | null;
  draw_probability: number | null;
  away_probability: number | null;
  most_likely_score: [number, number] | null;
}

export interface MatchesPayload {
  source: string;
  data_version: string;
  mode: Mode;
  current_matchday: number;
  matches: MatchItem[];
}

export interface ScenarioRequest {
  mode: Mode;
  sims: number;
  start_matchday?: number | null;
  seed?: number | null;
  elo_source?: EloSource;
  elo_delta?: Record<string, number>;
  forced_results?: Record<string, Outcome>;
  forced_scores?: Record<string, [number, number]>;
  home_advantage?: number;
  nu?: number;
  rho?: number;
}

export interface JobCreated {
  job_id: string;
  status: string;
}

export interface JobPayload {
  job_id: string;
  status: "running" | "done" | "error";
  result: ProjectionPayload | null;
  error: string | null;
  progress: number;
  completed_sims: number;
  elapsed_seconds: number;
}

export interface ValidationPayload {
  status: string;
  message: string;
  metrics: {
    season: number;
    home_advantage: number;
    nu: number;
    matches: number;
    accuracy: number;
    log_loss: number;
    brier: number;
  } | null;
  calibration: {
    trained_on: number[] | null;
    fit_on?: number[] | null;
    generated_at: string | null;
  };
  model: ModelInfo;
  data: {
    source: string;
    data_version: string;
    teams: number;
    matches: number;
    played: number;
  };
}
