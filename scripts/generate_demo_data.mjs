// Generates consistent, SIMULATED ball-by-ball cricket data for MatchMind.
// Run:  node scripts/generate_demo_data.mjs
// Output: frontend/src/data/demo_matches.json  and  backend/app/data/demo_match.json
// All player names are fictional. Nothing here is real match data.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const TEAMS = {
  IND: { name: "India", short: "IND", color: "#38BDF8" },
  AUS: { name: "Australia", short: "AUS", color: "#FBBF24" },
};

const SQUADS = {
  IND: [
    ["Arjun Rathore", "Opening batter"],
    ["Vikram Sethi", "Opening batter"],
    ["Kabir Malhotra", "Top-order batter"],
    ["Rohan Deshmukh", "Middle-order batter"],
    ["Dev Patil", "Batting all-rounder"],
    ["Ishaan Verma", "Wicketkeeper-batter"],
    ["Sameer Joshi", "All-rounder"],
    ["Nikhil Rao", "Spin bowler"],
    ["Aman Kulkarni", "Fast bowler"],
    ["Rahul Bhatt", "Fast bowler"],
    ["Tarun Mehra", "Spin bowler"],
  ],
  AUS: [
    ["Jack Holloway", "Opening batter"],
    ["Liam Brennan", "Opening batter"],
    ["Oscar Whitfield", "Top-order batter"],
    ["Callum Frost", "Middle-order batter"],
    ["Ben Thornton", "Batting all-rounder"],
    ["Harry Lockwood", "Wicketkeeper-batter"],
    ["Mitchell Hale", "Fast bowler"],
    ["Cameron Boyd", "Fast bowler"],
    ["Nathan Cross", "Spin bowler"],
    ["Adam Zane", "Spin bowler"],
    ["Tom Harker", "Fast bowler"],
  ],
};

// Token legend: 0-6 = runs off the bat (legal ball), W = wicket (legal),
// wd = wide (+1, not legal), nb = no-ball (+1, not legal), lb1 = leg bye (legal)
const MATCH_1 = {
  id: "ind-aus-t20-demo-1",
  title: "India vs Australia, 1st T20I",
  series: "Demo Series (simulated)",
  venue: "Demo Stadium, Mumbai",
  batting: "IND",
  bowling: "AUS",
  first_innings: { team: "AUS", runs: 195, wickets: 6, overs: "20.0" },
  target: 196,
  total_overs: 20,
  dls: null,
  order: ["Arjun Rathore", "Vikram Sethi", "Kabir Malhotra", "Rohan Deshmukh", "Dev Patil", "Ishaan Verma"],
  overs: [
    ["Mitchell Hale", "0 1 wd 4 0 0 0"],
    ["Cameron Boyd", "1 4 0 2 1 0"],
    ["Mitchell Hale", "4 1 6 0 W 0"],
    ["Tom Harker", "1 2 0 4 1 1"],
    ["Nathan Cross", "1 1 0 2 1 2"],
    ["Cameron Boyd", "0 6 1 4 0 1"],
    ["Adam Zane", "1 0 2 1 1 1"],
    ["Nathan Cross", "1 1 4 0 1 1"],
    ["Adam Zane", "2 1 1 W 2 1"],
    ["Tom Harker", "1 4 wd 0 1 1 2"],
    ["Nathan Cross", "1 1 0 2 1 2"],
    ["Adam Zane", "4 1 0 1 2 1"],
    ["Cameron Boyd", "1 6 0 1 1 2"],
    ["Tom Harker", "1 0 W 1 2 2"],
    ["Mitchell Hale", "2 1 4 0 6 0"],
    ["Nathan Cross", "1 1 4 1 2 0"],
    ["Adam Zane", "1 0 4 1 W 2"],
    ["Cameron Boyd", "6 1 0 4 1 2"],
    ["Mitchell Hale", "1 2"],
  ],
  dismissals: [
    { kind: "caught", fielder: "Liam Brennan" },
    { kind: "lbw", fielder: null },
    { kind: "bowled", fielder: null },
    { kind: "caught", fielder: "Oscar Whitfield" },
  ],
  status_text: "In progress: India need 32 runs from 10 balls",
};

const MATCH_2 = {
  id: "ind-aus-t20-demo-2",
  title: "Australia vs India, 2nd T20I (rain-affected)",
  series: "Demo Series (simulated)",
  venue: "Demo Oval, Chennai",
  batting: "AUS",
  bowling: "IND",
  first_innings: { team: "IND", runs: 178, wickets: 5, overs: "20.0" },
  target: 152, // revised target after the simulated interruption
  total_overs: 15, // revised overs
  dls: {
    verified: false,
    source: "Simulated sample data. Not an official DLS calculation.",
    original_target: 179,
    original_overs: 20,
    revised_target: 152,
    revised_overs: 15,
    interruption_after_balls: 54, // end of over 9
    note: "Play stopped after 9.0 overs. The chase was revised to 152 from 15 overs.",
  },
  order: ["Jack Holloway", "Liam Brennan", "Oscar Whitfield", "Callum Frost", "Ben Thornton", "Harry Lockwood"],
  overs: [
    ["Aman Kulkarni", "0 1 0 4 0 1"],
    ["Rahul Bhatt", "1 1 4 0 0 1"],
    ["Aman Kulkarni", "6 0 1 1 wd 0 2"],
    ["Nikhil Rao", "0 1 4 W 1 0"],
    ["Rahul Bhatt", "2 1 0 4 1 1"],
    ["Tarun Mehra", "1 0 6 1 4 1"],
    ["Nikhil Rao", "1 1 0 1 2 1"],
    ["Aman Kulkarni", "0 4 1 W 1 1"],
    ["Tarun Mehra", "1 2 1 0 1 2"],
    ["Sameer Joshi", "1 4 0 1 0 2"],
    ["Nikhil Rao", "0 1 6 1 W 1"],
  ],
  dismissals: [
    { kind: "caught", fielder: "Ishaan Verma" },
    { kind: "bowled", fielder: null },
    { kind: "lbw", fielder: null },
  ],
  status_text: "In progress (revised target): Australia need 63 runs from 24 balls",
};

const r1 = (n) => Math.round(n * 10) / 10;
const oversStr = (legal) => `${Math.floor(legal / 6)}.${legal % 6}`;

function targetAt(cfg, legal) {
  if (cfg.dls && legal <= cfg.dls.interruption_after_balls) {
    return { target: cfg.dls.original_target, overs: cfg.dls.original_overs };
  }
  return { target: cfg.target, overs: cfg.total_overs };
}
function rrrAt(cfg, score, legal) {
  const { target, overs } = targetAt(cfg, legal);
  const balls = overs * 6 - legal;
  if (balls <= 0) return null;
  return r1(((target - score) / balls) * 6);
}

function build(cfg) {
  const bat = cfg.batting;
  const bowl = cfg.bowling;
  const stats = {};
  cfg.order.forEach((n, i) => {
    stats[n] = { runs: 0, balls: 0, fours: 0, sixes: 0, out: null, pos: i + 1, entered: i < 2 };
  });
  const bowlStats = {};
  const getBowl = (n) => (bowlStats[n] ??= { balls: 0, runs: 0, wickets: 0, dots: 0, overRuns: {}, overBalls: {} });

  let striker = cfg.order[0];
  let non = cfg.order[1];
  let nextIdx = 2;
  let score = 0, wkts = 0, legal = 0, seq = 0;
  let wicketIdx = 0;
  const deliveries = [];
  const events = [];
  const partnerships = [];
  let part = { wicket_no: 1, batters: [striker, non], runs: 0, balls: 0, start: 0, milestone50: false };
  let nextTeamMilestone = 50;
  let evSeq = 0;

  const pushEvent = (e) => events.push({ match_id: cfg.id, sequence_number: ++evSeq, ...e });

  cfg.overs.forEach(([bowler, line], oi) => {
    const over = oi + 1;
    let ballInOver = 0;
    let legalInOver = 0;
    const toks = line.split(" ");
    toks.forEach((tok) => {
      ballInOver += 1;
      const before = { score, legal, rrr: rrrAt(cfg, score, legal) };
      let runsBat = 0, extras = 0, extraType = null, isLegal = true, wicket = null, eventType;

      if (tok === "wd") { extras = 1; extraType = "wide"; isLegal = false; eventType = "wide"; }
      else if (tok === "nb") { extras = 1; extraType = "no_ball"; isLegal = false; eventType = "no_ball"; }
      else if (tok === "lb1") { extras = 1; extraType = "leg_bye"; eventType = "leg_bye"; }
      else if (tok === "W") {
        const d = cfg.dismissals[wicketIdx++];
        wicket = { kind: d.kind, player_out: striker, fielder: d.fielder, bowler };
        eventType = "wicket";
      } else {
        runsBat = Number(tok);
        eventType = ["dot", "single", "two", "three", "four", "five", "six"][runsBat];
        if (runsBat === 5) eventType = "five";
      }

      const total = runsBat + extras;
      if (isLegal) legal += 1, legalInOver += 1;
      score += total;
      part.runs += total;
      if (isLegal) part.balls += 1;

      const bs = stats[striker];
      if (isLegal) bs.balls += 1;
      bs.runs += runsBat;
      if (runsBat === 4) bs.fours += 1;
      if (runsBat === 6) bs.sixes += 1;

      const bw = getBowl(bowler);
      const conceded = runsBat + (extraType === "wide" || extraType === "no_ball" ? extras : 0);
      bw.runs += conceded;
      if (isLegal) { bw.balls += 1; if (total === 0 && !wicket) bw.dots += 1; }
      bw.overRuns[over] = (bw.overRuns[over] ?? 0) + conceded;
      if (isLegal) bw.overBalls[over] = (bw.overBalls[over] ?? 0) + 1;

      if (wicket) {
        wkts += 1;
        bw.wickets += 1;
        bs.out = wicket;
      }

      const d = {
        match_id: cfg.id,
        innings: 2,
        over,
        ball_in_over: ballInOver,
        legal_ball_no: legal,
        seq: ++seq,
        batter: striker,
        non_striker: non,
        bowler,
        runs_bat: runsBat,
        extras,
        extra_type: extraType,
        total_runs: total,
        is_legal: isLegal,
        wicket,
        event_type: eventType,
        score_after: score,
        wickets_after: wkts,
      };
      deliveries.push(d);

      const after = { rrr: rrrAt(cfg, score, legal) };
      const { target, overs: effOvers } = targetAt(cfg, legal);
      const runsReq = Math.max(target - score, 0);
      const ballsRem = effOvers * 6 - legal;
      const common = {
        over: oversStr(isLegal ? legal : legal),
        over_number: over,
        legal_ball_no: legal,
        score_after: score,
        wickets_after: wkts,
        runs_required_after: runsReq,
        balls_remaining_after: ballsRem,
        rrr_before: before.rrr,
        rrr_after: after.rrr,
      };
      const impactLine = (extra) =>
        `${extra}${after.rrr !== null ? ` Required rate: ${before.rrr?.toFixed(1)} to ${after.rrr.toFixed(1)}.` : ""} ${TEAMS[bat].name} need ${runsReq} from ${ballsRem}.`.trim();

      if (wicket) {
        const how = wicket.kind === "caught" ? `c ${wicket.fielder} b ${bowler}` : wicket.kind === "lbw" ? `lbw b ${bowler}` : `b ${bowler}`;
        pushEvent({
          event_type: "wicket",
          importance: "high",
          description: `WICKET! ${striker} ${how}, ${bs.runs} (${bs.balls})`,
          impact: impactLine(`${TEAMS[bat].name} are ${score}/${wkts}.`),
          ...common,
        });
      } else if (runsBat === 6 || runsBat === 4) {
        pushEvent({
          event_type: runsBat === 6 ? "six" : "four",
          importance: runsBat === 6 ? "medium" : "low",
          description: `${runsBat === 6 ? "SIX" : "FOUR"}! ${striker} off ${bowler}`,
          impact: impactLine(`${striker} is on ${bs.runs} (${bs.balls}).`),
          ...common,
        });
      }

      // milestones
      const prevRuns = bs.runs - runsBat;
      for (const m of [50, 100]) {
        if (prevRuns < m && bs.runs >= m) {
          pushEvent({
            event_type: "milestone",
            importance: "high",
            description: `${m === 50 ? "FIFTY" : "CENTURY"}! ${striker} reaches ${m} off ${bs.balls} balls`,
            impact: impactLine(`${striker} has ${bs.runs} of the ${score} runs scored.`),
            ...common,
          });
        }
      }
      if (score >= nextTeamMilestone && score - total < nextTeamMilestone) {
        pushEvent({
          event_type: "team_milestone",
          importance: "low",
          description: `${TEAMS[bat].name} reach ${nextTeamMilestone} runs in ${oversStr(legal)} overs`,
          impact: impactLine(`Score: ${score}/${wkts}.`),
          ...common,
        });
        nextTeamMilestone += 50;
      }
      if (!part.milestone50 && part.runs >= 50) {
        part.milestone50 = true;
        pushEvent({
          event_type: "partnership",
          importance: "medium",
          description: `50-run partnership between ${part.batters[0]} and ${part.batters[1]}`,
          impact: impactLine(`The pair added ${part.runs} off ${part.balls} balls.`),
          ...common,
        });
      }

      // strike rotation and wicket handling
      if (wicket) {
        partnerships.push({
          wicket_no: part.wicket_no, batters: part.batters, runs: part.runs, balls: part.balls,
          active: false, start_legal_ball: part.start, end_legal_ball: legal,
        });
        const incoming = cfg.order[nextIdx++];
        stats[incoming].entered = true;
        striker = incoming;
        part = { wicket_no: wkts + 1, batters: [non, incoming], runs: 0, balls: 0, start: legal, milestone50: false };
      } else if ((runsBat + (extraType === "leg_bye" ? extras : 0)) % 2 === 1) {
        [striker, non] = [non, striker];
      }
    });

    // end of over
    const lastLegalOver = legalInOver === 6;
    if (lastLegalOver) {
      [striker, non] = [non, striker];
      if (over === 6) {
        const { target, overs: effOvers } = targetAt(cfg, legal);
        pushEvent({
          event_type: "powerplay_end",
          importance: "low",
          description: `Powerplay over: ${TEAMS[bat].short} ${score}/${wkts} after 6 overs`,
          impact: `Fielding restrictions end. ${TEAMS[bat].name} need ${target - score} from ${effOvers * 6 - legal}.`,
          over: oversStr(legal), over_number: over, legal_ball_no: legal, score_after: score, wickets_after: wkts,
          runs_required_after: target - score, balls_remaining_after: effOvers * 6 - legal,
          rrr_before: null, rrr_after: rrrAt(cfg, score, legal),
        });
      }
      if (cfg.dls && legal === cfg.dls.interruption_after_balls) {
        pushEvent({
          event_type: "rain_interruption",
          importance: "high",
          description: `Rain stops play after ${oversStr(legal)} overs: ${TEAMS[bat].short} ${score}/${wkts}`,
          impact: `Simulated sample: target revised to ${cfg.dls.revised_target} from ${cfg.dls.revised_overs} overs. ${TEAMS[bat].name} need ${cfg.dls.revised_target - score} from ${cfg.dls.revised_overs * 6 - legal}.`,
          over: oversStr(legal), over_number: over, legal_ball_no: legal, score_after: score, wickets_after: wkts,
          runs_required_after: cfg.dls.revised_target - score, balls_remaining_after: cfg.dls.revised_overs * 6 - legal,
          rrr_before: rrrAt({ ...cfg, dls: null, target: cfg.dls.original_target, total_overs: cfg.dls.original_overs }, score, legal),
          rrr_after: r1(((cfg.dls.revised_target - score) / (cfg.dls.revised_overs * 6 - legal)) * 6),
        });
      }
    }
  });

  partnerships.push({
    wicket_no: part.wicket_no, batters: part.batters, runs: part.runs, balls: part.balls,
    active: true, start_legal_ball: part.start, end_legal_ball: null,
  });

  // players
  const players = [];
  const battingSquad = SQUADS[bat];
  const bowlingSquad = SQUADS[bowl];
  let id = 1;
  for (const [name, role] of battingSquad) {
    const s = stats[name];
    let batting = null;
    if (s) {
      const sr = s.balls ? r1((s.runs / s.balls) * 100) : 0;
      let status = "yet_to_bat";
      let dismissal = null;
      if (s.out) {
        status = "out";
        dismissal = s.out.kind === "caught" ? `c ${s.out.fielder} b ${s.out.bowler}` : s.out.kind === "lbw" ? `lbw b ${s.out.bowler}` : `b ${s.out.bowler}`;
      } else if (s.entered) status = "not_out";
      batting = { runs: s.runs, balls: s.balls, fours: s.fours, sixes: s.sixes, strike_rate: sr, status, dismissal, batting_position: s.pos };
    } else {
      batting = { runs: 0, balls: 0, fours: 0, sixes: 0, strike_rate: 0, status: "yet_to_bat", dismissal: null, batting_position: null };
    }
    players.push({ player_id: `${cfg.id}-${bat}-${id++}`, name, team: bat, role, batting, bowling: null });
  }
  for (const [name, role] of bowlingSquad) {
    const b = bowlStats[name];
    let bowling = null;
    if (b) {
      const maidens = Object.keys(b.overRuns).filter((o) => b.overBalls[o] === 6 && b.overRuns[o] === 0).length;
      bowling = {
        balls: b.balls, overs: oversStr(b.balls), runs: b.runs, wickets: b.wickets, dots: b.dots, maidens,
        economy: b.balls ? r1((b.runs / b.balls) * 6) : 0,
      };
    }
    players.push({ player_id: `${cfg.id}-${bowl}-${id++}`, name, team: bowl, role, batting: null, bowling });
  }

  const eff = targetAt(cfg, legal);
  const match = {
    match_id: cfg.id,
    title: cfg.title,
    series: cfg.series,
    venue: cfg.venue,
    format: "T20",
    demo_mode: true,
    data_label: "DEMO MATCH — SIMULATED DATA",
    status_text: cfg.status_text,
    team_batting: TEAMS[bat],
    team_bowling: TEAMS[bowl],
    first_innings: { team: cfg.first_innings.team, runs: cfg.first_innings.runs, wickets: cfg.first_innings.wickets, overs: cfg.first_innings.overs },
    chase: { target: eff.target, overs: eff.overs },
    dls: cfg.dls,
  };
  return { match, players, deliveries, events, partnerships, _final: { score, wkts, legal } };
}

const bundles = [build(MATCH_1), build(MATCH_2)];

// self-check against the brief
const b1 = bundles[0]._final;
if (!(b1.score === 164 && b1.wkts === 4 && b1.legal === 110)) {
  throw new Error(`Match 1 mismatch: ${JSON.stringify(b1)}`);
}
const b2 = bundles[1]._final;
if (!(b2.score === 89 && b2.wkts === 3 && b2.legal === 66)) {
  throw new Error(`Match 2 mismatch: ${JSON.stringify(b2)}`);
}
bundles.forEach((b) => delete b._final);

const out = { generated_by: "scripts/generate_demo_data.mjs", simulated: true, bundles };
const frontendOut = path.join(root, "frontend/src/data/demo_matches.json");
const backendOut = path.join(root, "backend/app/data/demo_match.json");
fs.writeFileSync(frontendOut, JSON.stringify(out, null, 1));
fs.writeFileSync(backendOut, JSON.stringify(out, null, 1));

for (const b of bundles) {
  console.log(`\n${b.match.title}: ${b.deliveries.length} deliveries, ${b.events.length} events`);
  for (const p of b.players) {
    if (p.batting && p.batting.status !== "yet_to_bat") console.log(`  BAT ${p.name}: ${p.batting.runs} (${p.batting.balls}) 4s:${p.batting.fours} 6s:${p.batting.sixes} ${p.batting.status} ${p.batting.dismissal ?? ""}`);
    if (p.bowling) console.log(`  BOWL ${p.name}: ${p.bowling.overs}-${p.bowling.maidens}-${p.bowling.runs}-${p.bowling.wickets} econ ${p.bowling.economy}`);
  }
  console.log("  Partnerships:", b.partnerships.map((x) => `${x.batters.join("&")} ${x.runs}(${x.balls})${x.active ? "*" : ""}`).join(" | "));
  console.log("  Events:", b.events.map((e) => `${e.over} ${e.event_type}`).join(", "));
}
