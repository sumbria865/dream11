// Transparent momentum indicator. NOT an official cricket statistic and NOT a prediction.
// Python backend must reproduce this exactly. See docs/HANDOFF.md ("Momentum formula").
import type { MatchBundle } from "../types";
import { deliveriesUpTo, rrrAt, windowSummary } from "./analysis";

export interface MomentumFactor {
  key: string;
  label: string;
  weight: number;
  value: number; // -1..1
  contribution: number; // weight * value
  detail: string;
}
export interface Momentum {
  score: number; // 0..100
  label: "Gaining" | "Holding" | "Losing";
  factors: MomentumFactor[];
}

const clamp = (n: number, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, n));
const WINDOW = 30; // last five overs, in legal balls

export function momentumAt(bundle: MatchBundle, cutLegal: number): Momentum {
  const sub: MatchBundle = { ...bundle, deliveries: deliveriesUpTo(bundle.deliveries, cutLegal) };
  const last = sub.deliveries[sub.deliveries.length - 1];
  const score = last?.score_after ?? 0;
  const legal = last?.legal_ball_no ?? 0;
  const rrr = rrrAt(bundle.match, score, legal);
  const chasing = bundle.match.phase !== "innings";
  const need = rrr ?? 0;
  const w = windowSummary(sub, WINDOW);

  const recentRR = w.runRate;
  const boundariesPerOver = w.legalBalls ? ((w.fours + w.sixes) / w.legalBalls) * 6 : 0;

  // current partnership from deliveries since last wicket
  let lastWk = -1;
  sub.deliveries.forEach((d, i) => { if (d.wicket) lastWk = i; });
  const part = sub.deliveries.slice(lastWk + 1);
  const pRuns = part.reduce((s, d) => s + d.total_runs, 0);
  const pBalls = part.filter((d) => d.is_legal).length;
  const pRR = pBalls ? (pRuns / pBalls) * 6 : 0;

  const f: MomentumFactor[] = [
    {
      key: "recent", label: chasing ? "Recent scoring vs required" : "Recent scoring", weight: 0.35,
      value: rrr === null || need === 0 ? 0 : clamp((recentRR - need) / need),
      detail: `${recentRR.toFixed(1)} runs per over in the last ${w.legalBalls} balls vs ${rrr?.toFixed(1) ?? "n/a"} required`,
      contribution: 0,
    },
    {
      key: "wickets", label: "Wickets in the last five overs", weight: 0.25,
      value: -Math.min(w.wickets, 3) / 3,
      detail: `${w.wickets} wicket${w.wickets === 1 ? "" : "s"} lost in the last ${w.legalBalls} balls`,
      contribution: 0,
    },
    {
      key: "boundaries", label: "Boundary frequency", weight: 0.15,
      value: clamp(boundariesPerOver - 1),
      detail: `${w.fours + w.sixes} boundaries in the last ${w.legalBalls} balls (${boundariesPerOver.toFixed(1)} per over)`,
      contribution: 0,
    },
    {
      key: "partnership", label: "Current partnership pace", weight: 0.1,
      value: rrr === null || need === 0 ? 0 : clamp((pRR - need) / need),
      detail: `${pRuns} runs off ${pBalls} balls (${pRR.toFixed(1)} per over)`,
      contribution: 0,
    },
    {
      key: "feasibility", label: "Required rate and balls left", weight: 0.15,
      value: !chasing || rrr === null ? 0 : clamp(1 - rrr / 12),
      detail: !chasing ? "The first innings is in progress" : rrr === null ? "No balls remain or the target is reached" : `${rrr.toFixed(1)} per over needed`,
      contribution: 0,
    },
  ];
  f.forEach((x) => (x.contribution = x.weight * x.value));
  const total = f.reduce((s, x) => s + x.contribution, 0);
  const scoreOut = Math.round(50 + 50 * total);
  return {
    score: Math.max(0, Math.min(100, scoreOut)),
    label: scoreOut >= 60 ? "Gaining" : scoreOut <= 40 ? "Losing" : "Holding",
    factors: f,
  };
}

export const currentMomentum = (b: MatchBundle) =>
  momentumAt(b, b.deliveries[b.deliveries.length - 1]?.legal_ball_no ?? 0);

/** Momentum after every completed over, for the timeline chart. */
export function momentumTimeline(b: MatchBundle) {
  const overs = new Map<number, number>();
  b.deliveries.forEach((d) => overs.set(d.over, d.legal_ball_no));
  return [...overs.entries()].map(([over, legal]) => ({
    over: legal % 6 === 0 ? over : Number((over - 1 + (legal % 6) / 10).toFixed(1)),
    label: `${Math.floor(legal / 6)}.${legal % 6}`,
    score: momentumAt(b, legal).score,
  }));
}
