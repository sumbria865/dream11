// Pure calculation helpers. Ball-by-ball deliveries are the source of truth.
// The Python backend (Day 2) must reproduce these formulas exactly. See docs/HANDOFF.md.
import type { Delivery, Match, MatchBundle } from "../types";

export const r1 = (n: number) => Math.round(n * 10) / 10;
export const oversDisplay = (legal: number) => `${Math.floor(legal / 6)}.${legal % 6}`;

export interface TargetInfo { target: number; overs: number }

/** Target and overs in force after `legal` legal balls (handles a mid-innings revision). */
export function targetAt(match: Match, legal: number): TargetInfo {
  if (match.dls && legal <= match.dls.interruption_after_balls) {
    return { target: match.dls.original_target, overs: match.dls.original_overs };
  }
  return { target: match.chase.target, overs: match.chase.overs };
}

export interface MatchState {
  score: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  target: number;
  totalOvers: number;
  runsRequired: number;
  ballsRemaining: number;
  wicketsRemaining: number;
  crr: number;
  rrr: number | null;
}

export function deliveriesUpTo(deliveries: Delivery[], cutLegal: number): Delivery[] {
  return deliveries.filter((d) => d.legal_ball_no <= cutLegal);
}

export function stateFrom(match: Match, deliveries: Delivery[]): MatchState {
  const last = deliveries[deliveries.length - 1];
  const score = last?.score_after ?? 0;
  const wickets = last?.wickets_after ?? 0;
  const legal = last?.legal_ball_no ?? 0;
  const { target, overs } = targetAt(match, legal);
  const ballsRemaining = Math.max(overs * 6 - legal, 0);
  const runsRequired = match.phase === "innings" ? 0 : Math.max(target - score, 0);
  return {
    score, wickets, legalBalls: legal, overs: oversDisplay(legal), target, totalOvers: overs,
    runsRequired, ballsRemaining, wicketsRemaining: 10 - wickets,
    crr: legal ? r1((score / legal) * 6) : 0,
    rrr: match.phase !== "innings" && runsRequired > 0 && ballsRemaining > 0
      ? r1((runsRequired / ballsRemaining) * 6)
      : null,
  };
}

export function currentState(b: MatchBundle): MatchState {
  const state = stateFrom(b.match, b.deliveries);
  const current = b.match.current_score;
  if (!current) return state;

  const legalBalls = current.legal_balls;
  const { target, overs } = targetAt(b.match, legalBalls);
  const ballsRemaining = Math.max(overs * 6 - legalBalls, 0);
  const runsRequired = b.match.phase === "innings"
    ? 0
    : Math.max(target - current.runs, 0);
  return {
    score: current.runs,
    wickets: current.wickets,
    legalBalls,
    overs: current.overs,
    target,
    totalOvers: overs,
    runsRequired,
    ballsRemaining,
    wicketsRemaining: 10 - current.wickets,
    crr: legalBalls ? r1((current.runs / legalBalls) * 6) : 0,
    rrr: b.match.phase === "innings"
      ? null
      : runsRequired > 0 && ballsRemaining > 0 ? r1((runsRequired / ballsRemaining) * 6) : null,
  };
}

// ---------- windows ----------
export interface WindowSummary {
  label: string;
  legalBalls: number;
  runs: number;
  wickets: number;
  fours: number;
  sixes: number;
  dots: number;
  runRate: number;
  startScore: number;
  startWickets: number;
  endScore: number;
  endWickets: number;
  rrrStart: number | null;
  rrrEnd: number | null;
  wicketDeliveries: Delivery[];
  batterRuns: { name: string; runs: number; balls: number }[];
  bowlerFigures: { name: string; balls: number; runs: number; wickets: number }[];
  fromLegal: number;
  toLegal: number;
}

/** Summary of the last N legal balls (N = overs * 6). */
export function windowSummary(b: MatchBundle, nBalls: number, label?: string): WindowSummary {
  const all = b.deliveries;
  const endLegal = all[all.length - 1]?.legal_ball_no ?? 0;
  const startLegal = Math.max(0, endLegal - nBalls);
  const inWin = all.filter((d) => (d.is_legal ? d.legal_ball_no > startLegal : d.legal_ball_no >= startLegal));
  const before = all.filter((d) => !inWin.includes(d));
  const startScore = before[before.length - 1]?.score_after ?? 0;
  const startWickets = before[before.length - 1]?.wickets_after ?? 0;
  const last = inWin[inWin.length - 1];
  const endScore = last?.score_after ?? startScore;
  const endWickets = last?.wickets_after ?? startWickets;
  const legalBalls = inWin.filter((d) => d.is_legal).length;
  const runs = endScore - startScore;

  const batters = new Map<string, { runs: number; balls: number }>();
  const bowlers = new Map<string, { balls: number; runs: number; wickets: number }>();
  inWin.forEach((d) => {
    const bt = batters.get(d.batter) ?? { runs: 0, balls: 0 };
    bt.runs += d.runs_bat;
    if (d.extra_type !== "wide") bt.balls += 1;
    batters.set(d.batter, bt);
    const bw = bowlers.get(d.bowler) ?? { balls: 0, runs: 0, wickets: 0 };
    if (d.is_legal) bw.balls += 1;
    bw.runs += bowlerConcededRuns(d);
    if (d.wicket && d.wicket.kind !== "run_out") bw.wickets += 1;
    bowlers.set(d.bowler, bw);
  });

  return {
    label: label ?? `last ${legalBalls} balls`,
    legalBalls,
    runs,
    wickets: endWickets - startWickets,
    fours: inWin.filter((d) => d.runs_bat === 4).length,
    sixes: inWin.filter((d) => d.runs_bat === 6).length,
    dots: inWin.filter((d) => d.is_legal && d.total_runs === 0 && !d.wicket).length,
    runRate: legalBalls ? r1((runs / legalBalls) * 6) : 0,
    startScore, startWickets, endScore, endWickets,
    rrrStart: rrrAt(b.match, startScore, startLegal),
    rrrEnd: rrrAt(b.match, endScore, endLegal),
    wicketDeliveries: inWin.filter((d) => d.wicket),
    batterRuns: [...batters.entries()].map(([name, v]) => ({ name, ...v })).sort((a, c) => c.runs - a.runs),
    bowlerFigures: [...bowlers.entries()].map(([name, v]) => ({ name, ...v })),
    fromLegal: startLegal,
    toLegal: endLegal,
  };
}

export function rrrAt(match: Match, score: number, legal: number): number | null {
  if (match.phase === "innings") return null;
  const { target, overs } = targetAt(match, legal);
  const balls = overs * 6 - legal;
  const runsRequired = target - score;
  if (balls <= 0 || runsRequired <= 0) return null;
  return r1((runsRequired / balls) * 6);
}

// ---------- over by over ----------
function bowlerConcededRuns(delivery: Delivery): number {
  if (typeof delivery.bowler_runs === "number") return delivery.bowler_runs;
  return delivery.runs_bat + (
    delivery.extra_type === "wide" || delivery.extra_type === "no_ball" ? delivery.extras : 0
  );
}

export interface OverSummary {
  over: number;
  bowler: string;
  runs: number;
  wickets: number;
  fours: number;
  sixes: number;
  dots: number;
  legalBalls: number;
  extras: number;
  economy: number;
  scoreAfter: number;
  wicketsAfter: number;
  legalAfter: number;
  crrAfter: number;
  rrrAtStart: number | null;
  rrrAfter: number | null;
  partial: boolean;
  balls: Delivery[];
}

export function overSummaries(b: MatchBundle): OverSummary[] {
  const byOver = new Map<number, Delivery[]>();
  b.deliveries.forEach((d) => byOver.set(d.over, [...(byOver.get(d.over) ?? []), d]));
  const out: OverSummary[] = [];
  let prevScore = 0, prevLegal = 0, prevWk = 0;
  [...byOver.keys()].sort((a, c) => a - c).forEach((over) => {
    const balls = byOver.get(over)!;
    const last = balls[balls.length - 1];
    const legalBalls = balls.filter((d) => d.is_legal).length;
    const runs = last.score_after - prevScore;
    out.push({
      over,
      bowler: balls[0].bowler,
      runs,
      wickets: last.wickets_after - prevWk,
      fours: balls.filter((d) => d.runs_bat === 4).length,
      sixes: balls.filter((d) => d.runs_bat === 6).length,
      dots: balls.filter((d) => d.is_legal && d.total_runs === 0 && !d.wicket).length,
      legalBalls,
      extras: balls.reduce((s, d) => s + d.extras, 0),
      economy: legalBalls
        ? r1((balls.reduce((sum, delivery) => sum + bowlerConcededRuns(delivery), 0) / legalBalls) * 6)
        : 0,
      scoreAfter: last.score_after,
      wicketsAfter: last.wickets_after,
      legalAfter: last.legal_ball_no,
      crrAfter: last.legal_ball_no ? r1((last.score_after / last.legal_ball_no) * 6) : 0,
      rrrAtStart: rrrAt(b.match, prevScore, prevLegal),
      rrrAfter: rrrAt(b.match, last.score_after, last.legal_ball_no),
      partial: legalBalls < 6,
      balls,
    });
    prevScore = last.score_after; prevLegal = last.legal_ball_no; prevWk = last.wickets_after;
  });
  return out;
}

// ---------- ball presentation ----------
export function ballLabel(d: Delivery): string {
  if (d.wicket) return "W";
  if (d.extra_type === "wide") return "Wd";
  if (d.extra_type === "no_ball") return "Nb";
  if (d.extra_type === "leg_bye") return "Lb";
  return d.runs_bat === 0 ? "0" : String(d.runs_bat);
}

export function currentPartnership(b: MatchBundle) {
  return b.partnerships.find((p) => p.active) ?? null;
}

export function batterAtCrease(b: MatchBundle) {
  const last = b.deliveries[b.deliveries.length - 1];
  if (!last) return { striker: null, nonStriker: null };
  // recompute who is on strike for the NEXT ball
  let striker = last.batter, non = last.non_striker;
  if (last.wicket) {
    const incoming = b.partnerships.find((p) => p.active)?.batters.find((n) => n !== non) ?? striker;
    striker = incoming;
  } else if ((last.runs_bat + (last.extra_type === "leg_bye" ? last.extras : 0)) % 2 === 1) {
    [striker, non] = [non, striker];
  }
  const endOfOver = last.is_legal && last.legal_ball_no % 6 === 0;
  if (endOfOver) [striker, non] = [non, striker];
  return { striker, nonStriker: non };
}

export function currentBowler(b: MatchBundle): string | null {
  const last = b.deliveries[b.deliveries.length - 1];
  return last ? last.bowler : null;
}

export const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
