import { useMemo, useState } from "react";
import { Activity, Lightbulb, SlidersHorizontal } from "lucide-react";
import { Card, SectionTitle } from "./ui";
import { currentState, overSummaries } from "../lib/analysis";
import type { MatchBundle } from "../types";

function isTurningPoint(
  over: ReturnType<typeof overSummaries>[number],
  averageRuns: number,
) {
  if (over.wickets >= 2) {
    return { title: "Wicket cluster", detail: `${over.wickets} wickets fell in this over.` };
  }
  if (over.wickets > 0) {
    return { title: "Wicket", detail: "A wicket changed the batting side's resources." };
  }
  if (over.runs >= averageRuns + 5) {
    return { title: "Scoring surge", detail: `${over.runs} runs, above the innings average of ${averageRuns.toFixed(1)} per over.` };
  }
  if (over.runs <= averageRuns - 4 && over.legalBalls >= 5) {
    return { title: "Quiet over", detail: `${over.runs} runs, below the innings average of ${averageRuns.toFixed(1)} per over.` };
  }
  return null;
}

export default function MatchScenarios({ bundle }: { bundle: MatchBundle }) {
  const [extraRuns, setExtraRuns] = useState(6);
  const isChase = bundle.match.phase !== "innings";
  const state = useMemo(() => currentState(bundle), [bundle]);
  const overs = useMemo(() => overSummaries(bundle), [bundle]);
  const turningPoints = useMemo(() => {
    const averageRuns = overs.length
      ? overs.reduce((total, over) => total + over.runs, 0) / overs.length
      : 0;
    return overs
      .map((over) => ({ over, point: isTurningPoint(over, averageRuns) }))
      .filter((item): item is { over: typeof overs[number]; point: NonNullable<ReturnType<typeof isTurningPoint>> } => item.point !== null)
      .slice(-3)
      .reverse();
  }, [overs]);

  const requiredRate = state.rrr;
  const scenarioRunsNeeded = Math.max(0, state.runsRequired - extraRuns);
  const scenarioScore = state.score + extraRuns;
  const scenarioRate = state.ballsRemaining > 0
    ? (scenarioRunsNeeded / state.ballsRemaining) * 6
    : null;
  const rateGap = requiredRate === null ? 0 : requiredRate - state.crr;
  const pressure = requiredRate === null
    ? "Chase complete"
    : state.wicketsRemaining <= 2 || rateGap > 3
      ? "High"
      : state.wicketsRemaining >= 5 && rateGap <= 1
        ? "Lower"
        : "Building";

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <SectionTitle
          title="Turning points"
          hint="Flagged from this innings' overs, not AI predictions."
          action={<Activity className="h-5 w-5 text-lime" aria-hidden />}
        />
        {turningPoints.length === 0 ? (
          <p className="rounded-xl bg-bg2 p-3 text-sm text-mute">No unusually high-scoring or wicket-heavy overs found yet.</p>
        ) : (
          <ul className="space-y-2">
            {turningPoints.map(({ over, point }) => (
              <li key={over.over} className="flex items-start gap-3 rounded-xl bg-bg2 p-3">
                <span className="tnum rounded-lg bg-card px-2 py-1 text-xs font-bold text-mute">Over {over.over}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">{point.title} · {over.runs} runs{over.wickets ? ` · ${over.wickets} wicket${over.wickets === 1 ? "" : "s"}` : ""}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-mute">{point.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-[11px] leading-relaxed text-mute">
          Rule: highlights overs with wickets, a scoring burst 5+ above average, or a quiet over 4+ below average.
        </p>
      </Card>

      <Card>
        <SectionTitle
          title="What-if simulator"
          hint={isChase ? "Try a hypothetical score; the real score stays unchanged." : "Try a hypothetical first-innings total; the real score stays unchanged."}
          action={<SlidersHorizontal className="h-5 w-5 text-cyan" aria-hidden />}
        />
        <label htmlFor="what-if-runs" className="block text-sm font-semibold">
          What if the batting team scored{" "}
          <span className="font-extrabold text-lime">{extraRuns} extra runs</span> by now?
        </label>
        <input
          id="what-if-runs"
          type="range"
          min={0}
          max={30}
          step={1}
          value={extraRuns}
          onChange={(event) => setExtraRuns(Number(event.target.value))}
          className="mt-4 h-2 w-full cursor-pointer accent-lime"
        />
        <div className="mt-1 flex justify-between text-[11px] text-mute"><span>0 runs</span><span>30 runs</span></div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {isChase ? (
            <>
              <ScenarioValue label="Actual runs needed" value={`${state.runsRequired}`} />
              <ScenarioValue label="Hypothetical runs needed" value={`${scenarioRunsNeeded}`} />
              <ScenarioValue label="Actual required rate" value={requiredRate === null ? "—" : requiredRate.toFixed(1)} />
              <ScenarioValue label="Hypothetical rate" value={scenarioRate === null ? "—" : scenarioRate.toFixed(1)} />
            </>
          ) : (
            <>
              <ScenarioValue label="Current innings score" value={`${state.score}/${state.wickets}`} />
              <ScenarioValue label="Hypothetical innings score" value={`${scenarioScore}/${state.wickets}`} />
            </>
          )}
        </div>
        <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-mute">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden />
          The hypothetical changes only the runs total; balls and wickets remain as recorded. This is a scenario, not a match prediction.
        </p>
      </Card>

      {isChase && <Card className="lg:col-span-2">
        <SectionTitle title="Chase pressure" hint="A transparent reading of the current run-rate gap and wickets in hand." />
        <div className="flex flex-wrap items-center gap-3">
          <span className={`rounded-full px-3 py-1.5 text-sm font-extrabold ${pressure === "High" ? "bg-danger/10 text-danger" : pressure === "Lower" ? "bg-ok/10 text-ok" : "bg-warn/10 text-warn"}`}>
            {pressure} pressure
          </span>
          <p className="text-sm text-mute">
            {requiredRate === null
              ? "The target has been reached."
              : `${state.runsRequired} needed from ${state.ballsRemaining} balls · ${state.wicketsRemaining} wickets left · required rate ${requiredRate.toFixed(1)} vs current rate ${state.crr.toFixed(1)}.`}
          </p>
        </div>
        <p className="mt-3 text-[11px] text-mute">
          Pressure is a simple scorecard indicator: high means 2 or fewer wickets remain, or required rate is 3+ above current scoring rate. It is not a trained win-probability model.
        </p>
      </Card>
      }
    </div>
  );
}

function ScenarioValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-bg2 px-3 py-2.5">
      <p className="text-[11px] text-mute">{label}</p>
      <p className="tnum mt-0.5 text-xl font-extrabold">{value}</p>
    </div>
  );
}
