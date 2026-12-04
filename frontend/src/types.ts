// Shared data contracts. The FastAPI backend (Day 2) must return these exact shapes.

export type Level = "beginner" | "regular" | "expert";

export interface TeamInfo {
  name: string;
  short: string;
  color: string;
}

export interface DLSInfo {
  verified: boolean; // only show as "verified" when true
  source: string;
  original_target: number;
  original_overs: number;
  revised_target: number;
  revised_overs: number;
  interruption_after_balls: number;
  note: string;
}

export interface Match {
  match_id: string;
  title: string;
  series: string;
  venue: string;
  format: string;
  phase?: "innings" | "chase";
  demo_mode: boolean;
  data_label: string;
  status_text: string;
  current_score?: { runs: number; wickets: number; overs: string; legal_balls: number };
  team_batting: TeamInfo;
  team_bowling: TeamInfo;
  first_innings: { team: string; runs: number; wickets: number; overs: string };
  chase: { target: number; overs: number }; // current (possibly revised) target and overs
  dls: DLSInfo | null;
}

export type BallType =
  | "dot" | "single" | "two" | "three" | "four" | "five" | "six"
  | "wicket" | "wide" | "no_ball" | "leg_bye";

export interface Wicket {
  kind: "bowled" | "caught" | "lbw" | "run_out" | "stumped";
  player_out: string;
  fielder: string | null;
  bowler: string;
}

export interface Delivery {
  match_id: string;
  innings: number;
  over: number; // 1-based over number
  ball_in_over: number; // includes extras
  legal_ball_no: number; // cumulative legal balls after this delivery
  seq: number;
  batter: string;
  non_striker: string;
  bowler: string;
  runs_bat: number;
  extras: number;
  bowler_runs?: number;
  extra_type: "wide" | "no_ball" | "leg_bye" | null;
  total_runs: number;
  is_legal: boolean;
  wicket: Wicket | null;
  event_type: BallType;
  score_after: number;
  wickets_after: number;
}

export type EventType =
  | "wicket" | "four" | "six" | "milestone" | "partnership"
  | "team_milestone" | "powerplay_end" | "rain_interruption";

export interface MatchEvent {
  match_id: string;
  sequence_number: number;
  event_type: EventType;
  importance: "high" | "medium" | "low";
  over: string; // display, e.g. "18.2"
  over_number: number;
  legal_ball_no: number;
  description: string;
  impact: string; // factual "why it matters" line computed by Python/generator
  score_after: number;
  wickets_after: number;
  runs_required_after: number | null;
  balls_remaining_after: number | null;
  rrr_before: number | null;
  rrr_after: number | null;
}

export interface Player {
  player_id: string;
  name: string;
  team: string;
  role: string;
  batting: null | {
    runs: number; balls: number; fours: number; sixes: number; strike_rate: number;
    status: "not_out" | "out" | "yet_to_bat"; dismissal: string | null; batting_position: number | null;
  };
  bowling: null | {
    balls: number; overs: string; runs: number; wickets: number; dots: number; maidens: number; economy: number;
  };
}

export interface Partnership {
  wicket_no: number;
  batters: [string, string];
  runs: number;
  balls: number;
  active: boolean;
  start_legal_ball: number;
  end_legal_ball: number | null;
}

export interface MatchBundle {
  match: Match;
  players: Player[];
  deliveries: Delivery[];
  events: MatchEvent[];
  partnerships: Partnership[];
}

export interface DemoFile {
  simulated: boolean;
  bundles: MatchBundle[];
}

// ---- Assistant contracts (backend must match) ----
export type AnswerSource = "gemini" | "local";

export interface AskRequest {
  match_id: string;
  question: string;
  level: Level;
  history?: { role: "user" | "assistant"; text: string }[];
}
export interface AskResponse {
  answer: string;
  confirmed_facts: string[]; // verified numbers used in the answer
  possible_reasons: string[]; // clearly separated tactical possibilities, may be empty
  source: AnswerSource;
  history_saved?: boolean;
}

export interface SimplifyRequest { match_id: string; commentary: string; level: Level }
export interface SimplifyResponse {
  simplified: string;
  terms: { term: string; meaning: string }[];
  source: AnswerSource;
  history_saved?: boolean;
}

export interface CatchupStats {
  window_label: string;
  legal_balls: number;
  runs: number;
  wickets: number;
  fours: number;
  sixes: number;
  dots: number;
  run_rate: number;
  start_score: string;
  end_score: string;
  rrr_start: number | null;
  rrr_end: number | null;
}
export interface CatchupResponse {
  headline: string;
  summary: string;
  bullets: string[];
  stats: CatchupStats;
  event_sequence_numbers: number[];
  source: AnswerSource;
}

export interface SummaryResponse { text: string; source: AnswerSource }

export interface WinProbabilityResponse {
  batting_team: string;
  bowling_team: string;
  batting_team_probability: number;
  bowling_team_probability: number;
  target: number;
  runs_required: number;
  balls_remaining: number;
  wickets_remaining: number;
  model_name: string;
  training: {
    dataset: string;
    attribution: string;
    training_years: [number, number];
    test_years: [number, number];
    test_states: number;
    test_matches: number;
    test_brier_score: number;
    baseline_brier_score: number;
  };
  warning: string;
}

export interface Fact { id: string; text: string }
export interface QuizQuestion { id: string; question: string; options: string[]; answer_index: number; explanation: string }
export interface FactsResponse { facts: Fact[]; quiz: QuizQuestion[] }

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  source?: AnswerSource;
  facts?: string[];
  possible?: string[];
  kind?: "ask" | "simplify";
  terms?: { term: string; meaning: string }[];
  isError?: boolean;
}
