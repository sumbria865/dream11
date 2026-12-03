import { useMatch } from "../context/MatchContext";
import { ballLabel, overSummaries } from "../lib/analysis";
import { cn } from "../lib/format";
import { Card, SectionTitle } from "./ui";
import { useMemo } from "react";

export default function OverTable() {
  const { bundle } = useMatch();
  const overs = useMemo(() => (bundle ? overSummaries(bundle) : []), [bundle]);
  if (!bundle) return null;
  return (
    <Card>
      <SectionTitle title="Over by over" hint="Every over built from the ball-by-ball record" />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="text-xs text-mute">
            <tr>{["Over", "Bowler", "Balls", "Runs", "Wkts", "4s/6s", "Econ", "Score"].map((h) => <th key={h} className="px-2 py-2 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {overs.map((o) => (
              <tr key={o.over} className={cn("border-t border-line", o.wickets > 0 && "bg-danger/10")}>
                <td className="tnum px-2 py-2 font-bold">{o.over}{o.partial ? "*" : ""}</td>
                <td className="px-2 py-2">{o.bowler}</td>
                <td className="tnum px-2 py-2 text-mute">{o.balls.map(ballLabel).join(" ")}</td>
                <td className="tnum px-2 py-2 font-bold">{o.runs}</td>
                <td className={cn("tnum px-2 py-2 font-bold", o.wickets > 0 && "text-danger")}>{o.wickets}</td>
                <td className="tnum px-2 py-2">{o.fours}/{o.sixes}</td>
                <td className="tnum px-2 py-2">{o.economy.toFixed(1)}</td>
                <td className="tnum px-2 py-2 text-mute">{o.scoreAfter}/{o.wicketsAfter}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-mute">* over in progress</p>
    </Card>
  );
}
