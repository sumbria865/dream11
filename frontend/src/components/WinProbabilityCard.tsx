import { useEffect, useRef, useState } from "react";
import { getWinProbability } from "../services/api";
import type { WinProbabilityResponse } from "../types";
import { Card, Disclosure, SectionTitle } from "./ui";

export default function WinProbabilityCard({ matchId, simulated, stateKey }: { matchId: string; simulated: boolean; stateKey: string }) {
  const [estimate, setEstimate] = useState<WinProbabilityResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const previousMatchId = useRef(matchId);

  useEffect(() => {
    let active = true;
    if (previousMatchId.current !== matchId) {
      setEstimate(null);
      setUpdatedAt(null);
      previousMatchId.current = matchId;
    }
    setError(null);
    setLoading(true);
    getWinProbability(matchId)
      .then((result) => {
        if (active) {
          setEstimate(result);
          setUpdatedAt(Date.now());
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "The estimate could not be loaded.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [matchId, stateKey]);

  return (
    <Card>
      <SectionTitle
        title="Win probability"
        hint="Historical T20 chase estimate—not a certainty."
      />
      {loading && !estimate ? (
        <p role="status" className="text-sm text-mute">Calculating estimate…</p>
      ) : estimate ? (
        <>
          {loading && <p role="status" className="mb-2 text-xs text-mute">Updating estimate from the latest score…</p>}
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold">{estimate.batting_team}</p>
              <p className="tnum text-4xl font-extrabold text-lime">{estimate.batting_team_probability.toFixed(1)}%</p>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold">{estimate.bowling_team}</p>
              <p className="tnum text-2xl font-bold text-mute">{estimate.bowling_team_probability.toFixed(1)}%</p>
            </div>
          </div>
          <div
            className="mt-3 flex h-3 overflow-hidden rounded-full bg-bg2"
            role="img"
            aria-label={`${estimate.batting_team_probability.toFixed(1)} percent batting team estimate, ${estimate.bowling_team_probability.toFixed(1)} percent bowling team estimate`}
          >
            <div className="bg-lime transition-all" style={{ width: `${estimate.batting_team_probability}%` }} />
            <div className="flex-1 bg-cyan" />
          </div>
          <p className="mt-3 text-sm text-mute">
            {estimate.runs_required} needed from {estimate.balls_remaining} balls · {estimate.wickets_remaining} wickets left.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-mute">{estimate.warning}</p>
          {updatedAt && <p className="mt-2 text-[11px] text-mute">Estimate updated {new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(updatedAt)}.</p>}
          {error && <p role="status" className="mt-2 text-xs text-warn">Refresh failed; showing the previous estimate. {error}</p>}
          <Disclosure title="Model details & data" className="mt-3 rounded-xl bg-bg2 shadow-none ring-0" contentClassName="px-3 py-2.5">
            <div className="space-y-2 text-xs leading-relaxed text-mute">
              <p>
                Held-out Brier score {estimate.training.test_brier_score.toFixed(3)} vs {estimate.training.baseline_brier_score.toFixed(3)} baseline.
                {" "}Lower scores are better; tested on {estimate.training.test_states.toLocaleString()} chase states across {estimate.training.test_matches.toLocaleString()} matches
                {" "}({estimate.training.test_years[0]}–{estimate.training.test_years[1]}).
              </p>
              <p>
                Data: <a className="underline underline-offset-2 hover:text-ink" href="https://cricsheet.org/" target="_blank" rel="noreferrer">Cricsheet</a>
                {" "}· {estimate.training.attribution} · <a className="underline underline-offset-2 hover:text-ink" href="https://opendatacommons.org/licenses/by/1-0/" target="_blank" rel="noreferrer">license</a>
              </p>
            </div>
          </Disclosure>
          {simulated && <p className="mt-2 text-xs font-semibold text-warn">This scorecard is simulated; this estimate is illustrative, not a live-match forecast.</p>}
        </>
      ) : (
        <p role="status" className="text-sm leading-relaxed text-mute">{error}</p>
      )}
    </Card>
  );
}
