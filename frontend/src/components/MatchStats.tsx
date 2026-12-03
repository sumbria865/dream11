import { useMatch } from "../context/MatchContext";
import { batterAtCrease, currentBowler } from "../lib/analysis";
import { Card, SectionTitle } from "./ui";

export default function MatchStats() {
  const { bundle } = useMatch();
  if (!bundle) return null;
  const { striker, nonStriker } = batterAtCrease(bundle);
  const bowlerName = currentBowler(bundle);
  const find = (n: string | null) => bundle.players.find((p) => p.name === n);
  const bats = [striker, nonStriker].map((n) => ({ name: n, p: find(n), onStrike: n === striker }));
  const bowler = find(bowlerName);

  return (
    <Card>
      <SectionTitle title="At the crease" hint="Batters on strike and the current bowler" />
      <div className="grid gap-2 sm:grid-cols-3">
        {bats.map(({ name, p, onStrike }) => name && p?.batting && (
          <div key={name} className="rounded-xl bg-bg2 p-3">
            <p className="flex items-center gap-1.5 text-sm font-bold">
              {onStrike && <span className="h-2 w-2 rounded-full bg-lime" aria-label="On strike" />}
              {name}
            </p>
            <p className="tnum mt-1 text-2xl font-extrabold">{p.batting.runs}<span className="ml-1 text-sm font-semibold text-mute">({p.batting.balls})</span></p>
            <p className="tnum text-xs text-mute">SR {p.batting.strike_rate.toFixed(1)} · {p.batting.fours} fours · {p.batting.sixes} sixes</p>
          </div>
        ))}
        {bowler?.bowling && (
          <div className="rounded-xl bg-bg2 p-3">
            <p className="text-sm font-bold">{bowler.name} <span className="font-medium text-mute">bowling</span></p>
            <p className="tnum mt-1 text-2xl font-extrabold">{bowler.bowling.wickets}<span className="text-mute">/{bowler.bowling.runs}</span><span className="ml-1 text-sm font-semibold text-mute">({bowler.bowling.overs})</span></p>
            <p className="tnum text-xs text-mute">Economy {bowler.bowling.economy.toFixed(1)} · {bowler.bowling.dots} dots</p>
          </div>
        )}
      </div>
    </Card>
  );
}
