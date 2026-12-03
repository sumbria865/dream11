import { useMatch } from "../context/MatchContext";
import { Card } from "./ui";
import { cn, fmt1 } from "../lib/format";

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-bg2 px-3 py-2.5">
      <p className="text-xs text-mute">{label}</p>
      <p className={cn("tnum mt-0.5 text-xl font-extrabold", tone)}>{value}</p>
    </div>
  );
}

export default function ScoreCard() {
  const { bundle, state } = useMatch();
  if (!bundle || !state) return null;
  const { match } = bundle;
  const s = state;
  const isChase = match.phase !== "innings";
  const ballsTotal = s.totalOvers * 6;
  const ballsPct = Math.min(100, (s.legalBalls / ballsTotal) * 100);
  const runsPct = Math.min(100, (s.score / s.target) * 100);
  const gap = ballsPct - runsPct;
  const rrrTone = s.rrr === null ? "" : s.rrr > 12 ? "text-danger" : s.rrr > 9 ? "text-warn" : "text-ok";
  const bat = match.team_batting;
  const fi = match.first_innings;

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-2 font-bold">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: bat.color }} aria-hidden />
          {bat.name} <span className="text-mute">{isChase ? "chasing" : "batting"}</span>
        </div>
        {isChase && <p className="tnum text-mute">{fi.team} {fi.runs}/{fi.wickets} ({fi.overs})</p>}
      </div>

      <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <p className="tnum text-6xl font-extrabold leading-none tracking-tight sm:text-7xl" aria-label={`${s.score} for ${s.wickets}`}>
          {s.score}<span className="text-mute">/{s.wickets}</span>
        </p>
        <p className="tnum text-xl font-bold text-mute">{s.overs} <span className="text-sm font-semibold">overs</span></p>
      </div>

      {isChase ? (
        <>
          <p className="mt-2 text-base font-semibold sm:text-lg">
            {s.runsRequired > 0
              ? <>{bat.name} need <span className="text-lime">{s.runsRequired} runs</span> from <span className="text-cyan">{s.ballsRemaining} balls</span></>
              : <>{bat.name} have reached the target</>}
          </p>
          <p className="tnum mt-0.5 text-sm text-mute">
            Target {s.target} in {s.totalOvers} overs{match.dls ? ` (revised from ${match.dls.original_target} in ${match.dls.original_overs})` : ""}
          </p>
        </>
      ) : (
        <p className="mt-2 text-base font-semibold sm:text-lg">
          First innings in progress
          <span className="ml-2 text-sm font-medium text-mute">· {s.wicketsRemaining} wickets in hand</span>
        </p>
      )}

      {/* The chase rails: when the runs rail trails the balls rail, that gap is the pressure. */}
      {isChase && (
        <>
          <div className="mt-5 space-y-3" aria-label="Chase progress">
            <Rail label="Balls used" value={`${s.legalBalls}/${ballsTotal}`} pct={ballsPct} color="bg-cyan" />
            <Rail label="Runs scored" value={`${s.score}/${s.target}`} pct={runsPct} color="bg-lime" />
          </div>
          <p className="mt-2 text-xs text-mute">
            {gap > 0.5
              ? `The runs rail trails the balls rail by ${gap.toFixed(0)} points. That gap is the pressure.`
              : "The runs rail is level with or ahead of the balls rail, so the chase is on track."}
          </p>
        </>
      )}

      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Current rate" value={fmt1(s.crr)} />
        {isChase && <Stat label="Required rate" value={fmt1(s.rrr)} tone={rrrTone} />}
        {isChase && <Stat label="Balls left" value={String(s.ballsRemaining)} />}
        <Stat label="Wickets left" value={String(s.wicketsRemaining)} />
      </div>
    </Card>
  );
}

function Rail({ label, value, pct, color }: { label: string; value: string; pct: number; color: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="font-semibold text-mute">{label}</span>
        <span className="tnum font-bold">{value}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-bg2" role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <div className={cn("h-full rounded-full transition-[width] duration-700", color)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
