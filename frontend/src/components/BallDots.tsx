import { ballLabel } from "../lib/analysis";
import { cn } from "../lib/format";
import type { Delivery } from "../types";

function describe(d: Delivery) {
  if (d.wicket) return "Wicket";
  if (d.extra_type === "wide") return "Wide";
  if (d.extra_type === "no_ball") return "No ball";
  if (d.extra_type === "leg_bye") return "Leg bye";
  if (d.runs_bat === 0) return "Dot ball";
  if (d.runs_bat === 4) return "Four";
  if (d.runs_bat === 6) return "Six";
  return `${d.runs_bat} run${d.runs_bat > 1 ? "s" : ""}`;
}

function tone(d: Delivery) {
  if (d.wicket) return "bg-danger text-bg border-danger";
  if (d.runs_bat === 6) return "bg-lime text-bg border-lime";
  if (d.runs_bat === 4) return "bg-cyan text-bg border-cyan";
  if (d.extra_type) return "bg-warn/15 text-warn border-warn/60";
  if (d.runs_bat === 0) return "bg-transparent text-mute border-line";
  return "bg-bg2 text-ink border-line";
}

export default function BallDots({ deliveries, size = "md" }: { deliveries: Delivery[]; size?: "sm" | "md" }) {
  return (
    <ul className="flex flex-wrap items-center gap-2" aria-label="Recent deliveries">
      {deliveries.map((d) => (
        <li
          key={d.seq}
          aria-label={describe(d)}
          title={`Over ${d.over}.${d.ball_in_over}: ${describe(d)}`}
          className={cn("tnum flex items-center justify-center rounded-full border-2 font-extrabold", size === "md" ? "h-11 w-11 text-base" : "h-8 w-8 text-xs", tone(d))}
        >
          {ballLabel(d)}
        </li>
      ))}
    </ul>
  );
}

export function BallLegend() {
  const items = [["bg-transparent border-line", "Dot"], ["bg-bg2 border-line", "1 to 3"], ["bg-cyan border-cyan", "Four"], ["bg-lime border-lime", "Six"], ["bg-danger border-danger", "Wicket"], ["bg-warn/15 border-warn/60", "Extra"]];
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-mute">
      {items.map(([c, l]) => (
        <li key={l} className="flex items-center gap-1.5"><span className={cn("h-2.5 w-2.5 rounded-full border", c)} aria-hidden />{l}</li>
      ))}
    </ul>
  );
}
