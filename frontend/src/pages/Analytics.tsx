import { useMemo } from "react";
import { Card, Disclosure, SectionTitle, SourceTag } from "../components/ui";
import { RunProgressionChart, RunRateChart } from "../components/Charts";
import MomentumChart from "../components/MomentumChart";
import OverTable from "../components/OverTable";
import DLSCard from "../components/DLSCard";
import MatchScenarios from "../components/MatchScenarios";
import WinProbabilityCard from "../components/WinProbabilityCard";
import { useMatch } from "../context/MatchContext";
import { overSummaries } from "../lib/analysis";
import { leadSentence } from "../lib/format";
import { useAnswer } from "../lib/useAnswer";

export default function Analytics() {
  const { bundle, level, state } = useMatch();
  const overs = useMemo(() => (bundle ? overSummaries(bundle) : []), [bundle]);
  const { data, loading } = useAnswer(bundle, "What changed in the last five overs?", level);
  if (!bundle) return null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="relative isolate overflow-hidden rounded-3xl border border-line bg-bg2 p-6 sm:p-8">
        <img src="/images/cricket-stadium.jpg" alt="" className="absolute inset-0 -z-20 h-full w-full object-cover opacity-40" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-bg/95 via-bg/80 to-bg/30" />
        <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">Match analytics</h1>
        <p className="mt-1 max-w-xl text-sm text-mute">Explore the scorecard, spot turning points, and try a clearly labeled what-if scenario.</p>
      </header>

      <Card>
        <SectionTitle title="Match story" action={<SourceTag source={data?.source} />} />
        <p className="text-sm leading-relaxed sm:text-base">
          {loading || !data ? "Reading the last five overs…" : leadSentence(data.answer)}
        </p>
        {data && leadSentence(data.answer) !== data.answer && (
          <Disclosure title="Full match story" className="mt-3 rounded-xl bg-bg2 shadow-none ring-0" contentClassName="px-3 py-2.5">
            <p className="text-sm leading-relaxed text-mute">{data.answer}</p>
          </Disclosure>
        )}
      </Card>

      <MatchScenarios bundle={bundle} />

      <WinProbabilityCard
        matchId={bundle.match.match_id}
        simulated={bundle.match.demo_mode}
        stateKey={state ? `${state.score}:${state.wickets}:${state.legalBalls}:${state.target}:${state.totalOvers}` : "unknown"}
      />

      <div>
        <SectionTitle title="Score trends" hint="Tap a chart to explore the innings." />
        <div className="grid gap-4 lg:grid-cols-2">
          <Card><SectionTitle title="Runs by over" hint="Runs scored each over and total score" /><RunProgressionChart overs={overs} /></Card>
          <Card><SectionTitle title="Run rate" hint="Scoring pace against the rate required" /><RunRateChart overs={overs} /></Card>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <MomentumChart />
        <DLSCard />
      </div>

      <OverTable />
    </div>
  );
}
