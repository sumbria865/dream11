import { useMemo } from "react";
import { useMatch } from "../context/MatchContext";
import { momentumTimeline } from "../lib/momentum";
import { cn } from "../lib/format";
import { MomentumTimelineChart } from "./Charts";
import { Card, SectionTitle } from "./ui";

export default function MomentumChart() {
  const { bundle, momentum } = useMatch();
  const timeline = useMemo(() => (bundle ? momentumTimeline(bundle) : []), [bundle]);
  if (!bundle || !momentum) return null;
  const team = bundle.match.team_batting.name;
  const tone = momentum.label === "Gaining" ? "text-ok" : momentum.label === "Losing" ? "text-danger" : "text-warn";
  const bar = momentum.label === "Gaining" ? "bg-ok" : momentum.label === "Losing" ? "bg-danger" : "bg-warn";

  return (
    <Card>
      <SectionTitle title="Momentum indicator" hint={`Is ${team}'s batting side gaining or losing the match? An internal analytical score, not an official statistic or a prediction.`} />
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <p className="tnum text-5xl font-extrabold leading-none">{momentum.score}<span className="text-lg text-mute">/100</span></p>
          <p className={cn("mt-1 text-lg font-bold", tone)}>{momentum.label}</p>
        </div>
        <div className="min-w-[200px] flex-1">
          <div className="relative h-3 rounded-full bg-bg2" role="meter" aria-label="Momentum" aria-valuenow={momentum.score} aria-valuemin={0} aria-valuemax={100}>
            <div className={cn("h-full rounded-full", bar)} style={{ width: `${momentum.score}%` }} />
            <span className="absolute left-1/2 top-[-3px] h-[18px] w-px bg-mute" aria-hidden />
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-mute"><span>Losing</span><span>Even</span><span>Gaining</span></div>
        </div>
      </div>

      <div className="mt-5">
        <p className="mb-2 text-sm font-bold">What feeds the score</p>
        <ul className="space-y-2.5">
          {momentum.factors.map((f) => (
            <li key={f.key}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-semibold">{f.label} <span className="font-normal text-mute">(weight {Math.round(f.weight * 100)}%)</span></span>
                <span className={cn("tnum text-xs font-bold", f.value >= 0 ? "text-ok" : "text-danger")}>{f.value >= 0 ? "+" : ""}{(f.contribution * 50).toFixed(1)} pts</span>
              </div>
              <p className="text-xs text-mute">{f.detail}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-mute">Score = 50 + 50 × the weighted total of these factors, each scaled from −1 to +1.</p>
      </div>

      <div className="mt-5">
        <p className="mb-1 text-sm font-bold">Momentum after each over</p>
        <MomentumTimelineChart data={timeline} />
      </div>
    </Card>
  );
}
