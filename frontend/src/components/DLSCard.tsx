import { CloudRain } from "lucide-react";
import { useMatch } from "../context/MatchContext";
import { oversDisplay } from "../lib/analysis";
import { useAnswer } from "../lib/useAnswer";
import { Card, EmptyState, SectionTitle, SourceTag } from "./ui";

function Cell({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl bg-bg2 px-3 py-2.5"><p className="text-xs text-mute">{label}</p><p className="tnum mt-0.5 text-lg font-extrabold">{value}</p></div>;
}

export default function DLSCard() {
  const { bundle, state, level } = useMatch();
  const { data, loading } = useAnswer(bundle?.match.dls ? bundle : null, "What changed because of the rain interruption?", level);
  if (!bundle || !state) return null;
  const d = bundle.match.dls;
  return (
    <Card>
      <SectionTitle title="Rain interruption and DLS" hint="Shown only when a verified provider supplies revised-target data. MatchMind never calculates DLS itself." />
      {!d ? (
        <EmptyState title="No rain interruption in this match" body="A revised target explanation appears here when the selected scorecard includes a rain interruption." />
      ) : (
        <>
          <p className="mb-3 flex items-center gap-2 text-xs font-semibold text-cyan">
            <CloudRain className="h-4 w-4" aria-hidden /> {d.verified ? "Verified data" : d.source}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Cell label="Original target" value={`${d.original_target} (${d.original_overs} ov)`} />
            <Cell label="Revised target" value={`${d.revised_target} (${d.revised_overs} ov)`} />
            <Cell label="Overs reduced" value={String(d.original_overs - d.revised_overs)} />
            <Cell label="Runs required now" value={String(state.runsRequired)} />
            <Cell label="Balls remaining" value={String(state.ballsRemaining)} />
            <Cell label="Required rate" value={state.rrr === null ? "n/a" : state.rrr.toFixed(1)} />
          </div>
          <p className="mt-3 text-xs text-mute">Play stopped after {oversDisplay(d.interruption_after_balls)} overs. {d.note}</p>
          <div className="mt-3 rounded-xl border border-line bg-bg2 p-3">
            <div className="mb-1 flex items-center gap-2"><p className="text-xs font-bold text-lime">What changed</p><SourceTag source={data?.source} /></div>
            <p className="text-sm leading-relaxed">{loading ? "Working it out" : data?.answer}</p>
          </div>
        </>
      )}
    </Card>
  );
}
