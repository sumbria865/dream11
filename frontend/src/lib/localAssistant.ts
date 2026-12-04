// OFFLINE fallback assistant. Builds answers from calculated match facts only (no AI model).
// It keeps the app usable when the backend or Gemini is unavailable, and it defines the
// answer shape the real Gemini endpoints (Day 3) must return. Every answer is labelled "local".
import { COMMENTARY_PHRASES, GLOSSARY } from "./glossary";
import {
  batterAtCrease, currentPartnership, currentState, oversDisplay, overSummaries, ballLabel, windowSummary,
} from "./analysis";
import { currentMomentum } from "./momentum";
import type {
  AskResponse, CatchupResponse, Level, MatchBundle, SimplifyResponse, SummaryResponse,
} from "../types";

const lv = (level: Level, b: string, r: string, e: string) => (level === "beginner" ? b : level === "regular" ? r : e);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function facts(b: MatchBundle) {
  const s = currentState(b);
  const w = windowSummary(b, 30, "last 5 overs");
  const part = currentPartnership(b);
  const chasing = b.match.team_batting.name;
  const m = currentMomentum(b);
  return { s, w, part, chasing, m };
}

export function localSummary(b: MatchBundle, level: Level): SummaryResponse {
  const { s, w, chasing, m } = facts(b);
  if (b.match.phase === "innings") {
    const text = `${chasing} are ${s.score}/${s.wickets} after ${s.overs} overs, scoring at ${s.crr.toFixed(1)} runs per over. ${w.runs} runs came in the last five overs, with ${w.wickets} wickets lost. The chase target and required rate are not yet in play.`;
    return { text: level === "expert" ? `${text} Internal momentum indicator: ${m.score}/100 (${m.label.toLowerCase()}).` : text, source: "local" };
  }
  if (s.runsRequired > 0 && s.ballsRemaining === 0) {
    return {
      text: `${chasing} finished on ${s.score}/${s.wickets}, ${s.runsRequired} runs short of the target.`,
      source: "local",
    };
  }
  const perOver = s.rrr !== null ? s.rrr.toFixed(1) : "n/a";
  const base = `${chasing} need ${plural(s.runsRequired, "run")} from ${plural(s.ballsRemaining, "ball")} with ${plural(s.wicketsRemaining, "wicket")} in hand. The required rate is ${perOver} per over against ${s.crr.toFixed(1)} so far.`;
  const extra = lv(
    level,
    ` In simple terms, that is about ${s.rrr !== null ? Math.round(s.rrr / 6 * 10) / 10 : 0} runs on every ball, so boundaries matter a lot now.`,
    ` In the last 5 overs ${chasing} scored ${w.runs} and lost ${plural(w.wickets, "wicket")}.`,
    ` Last 5 overs: ${w.runs}/${w.wickets} at ${w.runRate.toFixed(1)}. Internal momentum reads ${m.score}/100 (${m.label.toLowerCase()}).`,
  );
  return { text: base + extra, source: "local" };
}

export function localAsk(b: MatchBundle, question: string, level: Level): AskResponse {
  const q = question.toLowerCase();
  const { s, w, part, chasing, m } = facts(b);
  const isChase = b.match.phase !== "innings";
  const { striker, nonStriker } = batterAtCrease(b);
  const mk = (answer: string, confirmed: string[], possible: string[] = []): AskResponse => ({
    answer, confirmed_facts: confirmed, possible_reasons: possible, source: "local",
  });
  const baseFacts = [
    `${chasing} ${s.score}/${s.wickets} after ${s.overs} overs`,
    `Current run rate ${s.crr.toFixed(1)} per over`,
    ...(isChase ? [`Target ${s.target} in ${s.totalOvers} overs`, `Need ${s.runsRequired} from ${s.ballsRemaining} balls`] : []),
  ];

  // Score notation, e.g. "what does 164/4 mean"
  const sc = q.match(/(\d{1,3})\s*\/\s*(\d{1,2})/);
  if (sc && /(mean|explain|what)/.test(q)) {
    return mk(
      `${sc[1]}/${sc[2]} means ${sc[1]} runs scored and ${sc[2]} wickets lost. ${lv(level, `A team has 10 wickets in total. Once ${sc[2]} are gone, only ${10 - Number(sc[2])} batters can still get out before the innings ends.`, `That leaves ${10 - Number(sc[2])} wickets in hand.`, `${10 - Number(sc[2])} wickets in hand also limits how aggressively the lower order can bat.`)}`,
      [`Notation is runs/wickets`],
    );
  }

  // Player-specific questions
  const named = b.players.find((p) => q.includes(p.name.toLowerCase()) || q.includes(p.name.split(" ").slice(-1)[0].toLowerCase()));
  if (named) {
    const bt = named.batting && named.batting.balls > 0 ? named.batting : null;
    const bw = named.bowling && named.bowling.balls > 0 ? named.bowling : null;
    if (bt) {
      const share = Math.round((bt.runs / Math.max(s.score, 1)) * 100);
      return mk(
        `${named.name} has ${bt.runs} off ${bt.balls} balls (strike rate ${bt.strike_rate.toFixed(1)}) with ${bt.fours} fours and ${bt.sixes} sixes. That is ${share}% of ${chasing}'s ${s.score} runs. ${bt.status === "not_out" ? "Still batting." : bt.dismissal ? `Out: ${bt.dismissal}.` : ""}${level === "beginner" ? " Strike rate is how many runs a batter would score off 100 balls." : ""}`.trim(),
        [`${named.name}: ${bt.runs} (${bt.balls})`, `Strike rate ${bt.strike_rate.toFixed(1)}`, `${share}% of team runs`],
      );
    }
    if (bw) {
      return mk(
        `${named.name} has figures of ${bw.wickets}/${bw.runs} from ${bw.overs} overs, an economy of ${bw.economy.toFixed(1)}, with ${bw.dots} dot balls.${level === "beginner" ? " Economy is the average runs given away per over." : ""}`,
        [`${named.name}: ${bw.wickets}/${bw.runs} in ${bw.overs}`, `Economy ${bw.economy.toFixed(1)}`],
      );
    }
    return mk(`${named.name} (${named.role}) hasn't batted or bowled yet in this innings, so there are no performance numbers to explain.`, []);
  }

  if (/compare/.test(q) && /(batter|two|both)/.test(q)) {
    const pair = [striker, nonStriker].map((n) => b.players.find((p) => p.name === n)).filter((p) => p?.batting);
    if (pair.length === 2) {
      const [x, y] = pair as typeof b.players;
      const better = x.batting!.strike_rate >= y.batting!.strike_rate ? x : y;
      return mk(
        `${x.name}: ${x.batting!.runs} (${x.batting!.balls}), strike rate ${x.batting!.strike_rate.toFixed(1)}. ${y.name}: ${y.batting!.runs} (${y.batting!.balls}), strike rate ${y.batting!.strike_rate.toFixed(1)}. ${(x.batting!.runs >= y.batting!.runs ? x : y) === better ? `${better.name} leads on both runs and strike rate.` : `${better.name} is scoring faster, while ${(x.batting!.runs >= y.batting!.runs ? x : y).name} has more runs.`}`,
        [`${x.name} ${x.batting!.runs} (${x.batting!.balls})`, `${y.name} ${y.batting!.runs} (${y.batting!.balls})`],
      );
    }
  }

  if (/bowler/.test(q) && /(perform|doing|figures|economy)/.test(q)) {
    const cur = b.players.find((p) => p.name === b.deliveries[b.deliveries.length - 1]?.bowler);
    if (cur?.bowling) {
      return mk(
        `${cur.name} is bowling now with figures of ${cur.bowling.wickets}/${cur.bowling.runs} from ${cur.bowling.overs} overs (economy ${cur.bowling.economy.toFixed(1)}, ${cur.bowling.dots} dots).`,
        [`${cur.name}: ${cur.bowling.wickets}/${cur.bowling.runs} in ${cur.bowling.overs}`],
      );
    }
  }

  if (/dls|rain|revised target|duckworth/.test(q)) {
    const d = b.match.dls;
    if (!d) return mk("This match has no rain-revised target in the data I have, so I can't give a DLS figure. I never calculate DLS myself because the official method needs verified inputs.", ["No DLS data supplied for this match"]);
    return mk(
      `Play was stopped after ${oversDisplay(d.interruption_after_balls)} overs. The target changed from ${d.original_target} in ${d.original_overs} overs to ${d.revised_target} in ${d.revised_overs} overs. ${d.verified ? "" : "These numbers come from simulated sample data, not an official DLS calculation."}`,
      [`Original target ${d.original_target} (${d.original_overs} overs)`, `Revised target ${d.revised_target} (${d.revised_overs} overs)`, ...baseFacts.slice(2)],
    );
  }

  if (/captain|bowling change|change the bowler|changed the bowler|why did .* bowl/.test(q)) {
    const bw = b.players.find((p) => p.bowling && p.name === b.deliveries[b.deliveries.length - 1]?.bowler);
    return mk(
      `I can't know the captain's actual thinking, because that isn't in the match data. What I can show are the facts and some common reasons for a bowling change.`,
      [`Current bowler: ${bw?.name ?? "unknown"}${bw?.bowling ? ` (${bw.bowling.overs} overs, ${bw.bowling.runs} runs, ${bw.bowling.wickets} wickets)` : ""}`, ...baseFacts.slice(isChase ? 2 : 0)],
      [
        "A fresh bowler against a batter who has just come in or is set.",
        "Saving a bowler's remaining overs for the final overs.",
        "Matching pace or spin against a batter's known weaker area.",
        "Responding to a boundary-heavy over from the previous bowler.",
      ],
    );
  }

  if (/pressure|under pressure|why is .*(losing|struggl)/.test(q) || (/why/.test(q) && /(rate|increas)/.test(q))) {
    if (!isChase) {
      return mk(
        `${chasing} are ${s.score}/${s.wickets} after ${s.overs} overs, scoring at ${s.crr.toFixed(1)} per over. ${w.wickets} wickets fell in the last five overs. There is no chase target or required rate during the first innings.`,
        [`${chasing}: ${s.score}/${s.wickets}`, `Current rate ${s.crr.toFixed(1)}`, `Last five overs: ${w.runs} runs, ${w.wickets} wickets`],
      );
    }
    if (s.runsRequired > 0 && s.ballsRemaining === 0) {
      return mk(
        `${chasing} finished on ${s.score}/${s.wickets}, ${s.runsRequired} runs short of the target.`,
        baseFacts,
      );
    }
    const pace = s.rrr !== null ? s.rrr.toFixed(1) : "n/a";
    const text = lv(
      level,
      `${chasing} are under pressure because they need ${s.runsRequired} runs from only ${s.ballsRemaining} balls. That is ${pace} runs every over, but they have been scoring ${s.crr.toFixed(1)} per over so far. Wickets in the last 5 overs also hurt: ${plural(w.wickets, "wicket")} fell while they scored ${w.runs}.`,
      `${chasing} need ${s.runsRequired} from ${s.ballsRemaining}, so the required rate is ${pace} against a current rate of ${s.crr.toFixed(1)}. The last 5 overs brought ${w.runs} runs for ${w.wickets} wickets, and ${s.wicketsRemaining} wickets remain.`,
      `Required ${pace} vs current ${s.crr.toFixed(1)}; ${s.runsRequired} off ${s.ballsRemaining}. Last 5 overs: ${w.runs}/${w.wickets} at ${w.runRate.toFixed(1)}${part ? `; current partnership ${part.runs} off ${part.balls}` : ""}. Momentum indicator: ${m.score}/100 (${m.label.toLowerCase()}).`,
    );
    return mk(text, [...baseFacts, `Current rate ${s.crr.toFixed(1)}, required ${pace}`, `Last 5 overs: ${w.runs} runs, ${w.wickets} wickets`]);
  }

  if (/last over|previous over|what happened in the last/.test(q)) {
    const overs = overSummaries(b);
    const done = [...overs].reverse().find((o) => o.legalBalls === 6) ?? overs[overs.length - 1];
    const ballsText = done.balls.map(ballLabel).join(" ");
    return mk(
      `Over ${done.over}, bowled by ${done.bowler}, went for ${done.runs} run${done.runs === 1 ? "" : "s"}${done.wickets ? ` and brought ${plural(done.wickets, "wicket")}` : ""}. Ball by ball: ${ballsText}. It included ${done.fours} four${done.fours === 1 ? "" : "s"} and ${done.sixes} six${done.sixes === 1 ? "" : "es"}.`,
      [`Over ${done.over}: ${done.runs} runs, ${done.wickets} wickets`, `Score after the over: ${done.scoreAfter}/${done.wicketsAfter}`],
    );
  }

  if (/what changed|last (five|5)|recent|momentum/.test(q)) {
    if (!isChase) {
      return mk(
        `In the last 5 overs ${chasing} scored ${w.runs} runs and lost ${plural(w.wickets, "wicket")}, with ${w.fours} fours and ${w.sixes} sixes. The current rate is ${s.crr.toFixed(1)} per over; no chase rate applies yet. ${lv(level, "", "", `Internal momentum indicator: ${m.score}/100 (${m.label.toLowerCase()}); it is not an official statistic.`)}`.trim(),
        [`Last 5 overs: ${w.runs}/${w.wickets}`, `Current rate ${s.crr.toFixed(1)} per over`],
      );
    }
    return mk(
      `In the last 5 overs ${chasing} scored ${w.runs} runs and lost ${plural(w.wickets, "wicket")}, with ${w.fours} fours and ${w.sixes} sixes. The required rate moved from ${w.rrrStart?.toFixed(1) ?? "n/a"} to ${w.rrrEnd?.toFixed(1) ?? "n/a"}. ${lv(level, "A higher required rate means the batters must score faster to win.", "", `Internal momentum indicator: ${m.score}/100 (${m.label.toLowerCase()}); it is an analytical aid, not an official statistic.`)}`.trim(),
      [`Last 5 overs: ${w.runs}/${w.wickets}`, `Required rate ${w.rrrStart?.toFixed(1)} to ${w.rrrEnd?.toFixed(1)}`],
    );
  }

  if (/which player|performing|contribut|who is|best|compare/.test(q)) {
    const bats = b.players.filter((p) => p.batting && p.batting.balls > 0).sort((a, c) => c.batting!.runs - a.batting!.runs);
    const bowls = b.players.filter((p) => p.bowling && p.bowling.balls > 0).sort((a, c) => c.bowling!.wickets - a.bowling!.wickets || a.bowling!.economy - c.bowling!.economy);
    const top = bats[0], second = bats[1], tb = bowls[0];
    if (!top || !tb) return mk("There isn't enough player data yet to compare performances.", []);
    return mk(
      `With the bat, ${top.name} leads with ${top.batting!.runs} (${top.batting!.balls})${second ? `, followed by ${second.name} on ${second.batting!.runs} (${second.batting!.balls})` : ""}. For the bowling side, ${tb.name} has ${tb.bowling!.wickets} wicket${tb.bowling!.wickets === 1 ? "" : "s"} for ${tb.bowling!.runs} in ${tb.bowling!.overs} overs (economy ${tb.bowling!.economy.toFixed(1)}).${striker ? ` ${striker} is on strike now.` : ""}`,
      [`${top.name}: ${top.batting!.runs} (${top.batting!.balls}), strike rate ${top.batting!.strike_rate}`, `${tb.name}: ${tb.bowling!.wickets}/${tb.bowling!.runs} in ${tb.bowling!.overs}`],
    );
  }

  if (/next over|important|how big/.test(q)) {
    if (!isChase) {
      return mk(
        `The next over can change the scoring pace and wicket position. ${chasing} are ${s.score}/${s.wickets} after ${s.overs} overs, at ${s.crr.toFixed(1)} runs per over.`,
        baseFacts,
      );
    }
    if (s.ballsRemaining === 0) {
      return mk(localSummary(b, level).text, baseFacts);
    }
    return mk(
      `The next over matters because ${chasing} need ${s.runsRequired} from ${s.ballsRemaining} balls. ${lv(level, "If they score less than the required amount, the next one gets even harder.", "A big over here would pull the required rate down quickly.", `A 12-run over would bring the required rate down to ${((s.runsRequired - 12) / Math.max(s.ballsRemaining - 6, 1) * 6).toFixed(1)}.`)}`,
      baseFacts,
    );
  }

  if (/situation|explain the current|where are|how are|score/.test(q)) {
    return mk(localSummary(b, level).text + (striker ? ` ${striker} and ${nonStriker} are at the crease.` : ""), baseFacts);
  }

  // Rules / terminology
  const keys: [RegExp, string][] = [
    [/free hit/, "free hit"], [/no[- ]?ball/, "no-ball"], [/\bwide\b/, "wide"], [/powerplay|power play/, "powerplay"],
    [/\blbw\b|leg before/, "lbw"], [/\bdrs\b|review/, "drs"], [/strike rate/, "strike rate"], [/economy/, "economy"],
    [/run rate|rrr|crr/, "run rate"],
  ];
  for (const [re, key] of keys) {
    if (re.test(q)) {
      const g = GLOSSARY[key];
      return mk(level === "expert" ? g.expert : g.beginner, [`Rule or term: ${key}`]);
    }
  }

  return mk(
    "I can explain the current match situation, the last over, what changed recently, player performances, rules like LBW, DRS and free hits, and score notation. Try one of the suggested questions.",
    [],
  );
}

export function localSimplify(b: MatchBundle, commentary: string, level: Level): SimplifyResponse {
  let text = commentary.trim();
  const terms: { term: string; meaning: string }[] = [];
  COMMENTARY_PHRASES.forEach((p) => {
    if (p.match.test(text)) {
      text = text.replace(p.match, p.plain);
      if (p.term && p.meaning && !terms.some((t) => t.term === p.term)) terms.push({ term: p.term, meaning: p.meaning });
    }
    p.match.lastIndex = 0;
  });
  const changed = text !== commentary.trim();
  const simplified = changed
    ? text.charAt(0).toUpperCase() + text.slice(1)
    : "I couldn't find cricket terms in this text that I know how to simplify offline. When the AI service is connected it will handle any commentary.";
  void b; void level;
  return { simplified, terms, source: "local" };
}

export type CatchupKey = "2" | "5" | "10" | "innings";
export const CATCHUP_OPTIONS: { key: CatchupKey; label: string; overs: number | null }[] = [
  { key: "2", label: "Last 2 overs", overs: 2 },
  { key: "5", label: "Last 5 overs", overs: 5 },
  { key: "10", label: "Last 10 overs", overs: 10 },
  { key: "innings", label: "Full innings", overs: null },
];

export function localCatchup(b: MatchBundle, key: CatchupKey, level: Level): CatchupResponse {
  const opt = CATCHUP_OPTIONS.find((o) => o.key === key)!;
  const total = b.deliveries[b.deliveries.length - 1]?.legal_ball_no ?? 0;
  const n = opt.overs === null ? total : opt.overs * 6;
  const label = opt.overs === null ? "full innings" : `last ${opt.overs} overs`;
  const w = windowSummary(b, n, label);
  const team = b.match.team_batting.name;
  const bullets: string[] = [];

  w.wicketDeliveries.forEach((d) => {
    const how = d.wicket!.kind === "caught" ? `c ${d.wicket!.fielder} b ${d.wicket!.bowler}` : d.wicket!.kind === "lbw" ? `lbw b ${d.wicket!.bowler}` : `b ${d.wicket!.bowler}`;
    bullets.push(`Wicket: ${d.wicket!.player_out} ${how} in over ${d.over}, with ${team} ${d.score_after}/${d.wickets_after}.`);
  });
  const topBat = w.batterRuns[0];
  if (topBat && topBat.runs > 0) bullets.push(`${topBat.name} scored ${topBat.runs} off ${topBat.balls} balls in this period.`);
  if (w.fours + w.sixes > 0) bullets.push(`${w.fours + w.sixes} boundaries: ${plural(w.fours, "four")} and ${plural(w.sixes, "six").replace("sixs", "sixes")}.`);
  if (w.rrrStart !== null && w.rrrEnd !== null) bullets.push(`The required rate went from ${w.rrrStart.toFixed(1)} to ${w.rrrEnd.toFixed(1)} per over.`);
  const bestBowler = [...w.bowlerFigures].filter((x) => x.balls >= 6).sort((a, c) => a.runs / a.balls - c.runs / c.balls)[0];
  if (bestBowler) bullets.push(`${bestBowler.name} was the tightest bowler: ${bestBowler.runs} runs off ${oversDisplay(bestBowler.balls)} overs.`);

  const headline = `${team} scored ${w.runs} and lost ${plural(w.wickets, "wicket")} in the ${label}`;
  const summary = lv(
    level,
    `In the ${label}, ${team} scored ${w.runs} runs and lost ${plural(w.wickets, "wicket")}. They scored at ${w.runRate.toFixed(1)} runs per over. ${w.wickets > 0 ? "Losing wickets makes it harder to keep scoring fast." : "They kept all their wickets in this period."}`,
    `${team} made ${w.runs}/${w.wickets} in the ${label} at ${w.runRate.toFixed(1)} an over, with ${w.fours} fours and ${w.sixes} sixes. ${w.dots} dot balls.`,
    `${label}: ${w.runs}/${w.wickets} (${w.startScore}/${w.startWickets} to ${w.endScore}/${w.endWickets}), ${w.runRate.toFixed(2)} rpo, ${w.dots} dots, ${w.fours}x4 ${w.sixes}x6. RRR ${w.rrrStart?.toFixed(1) ?? "n/a"} to ${w.rrrEnd?.toFixed(1) ?? "n/a"}.`,
  );
  const evs = b.events.filter((e) => e.legal_ball_no > w.fromLegal && e.legal_ball_no <= w.toLegal).map((e) => e.sequence_number);

  return {
    headline, summary, bullets, source: "local", event_sequence_numbers: evs,
    stats: {
      window_label: label, legal_balls: w.legalBalls, runs: w.runs, wickets: w.wickets, fours: w.fours, sixes: w.sixes,
      dots: w.dots, run_rate: w.runRate, start_score: `${w.startScore}/${w.startWickets}`, end_score: `${w.endScore}/${w.endWickets}`,
      rrr_start: w.rrrStart, rrr_end: w.rrrEnd,
    },
  };
}
