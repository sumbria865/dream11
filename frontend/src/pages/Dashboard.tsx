import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Zap } from "lucide-react";
import ScoreCard from "../components/ScoreCard";
import MatchStats from "../components/MatchStats";
import { BallLegend } from "../components/BallDots";
import DeliveryReplay from "../components/DeliveryReplay";
import { Card, Disclosure, SectionTitle, SourceTag } from "../components/ui";
import { suggestedQuestions } from "../components/AIChat";
import { EVENT_STYLE } from "../components/EventHighlight";
import { useMatch } from "../context/MatchContext";
import { getSummary } from "../services/api";
import { cn, leadSentence } from "../lib/format";
import type { SummaryResponse } from "../types";

export default function Dashboard() {
  const { bundle, level, state, source, reload } = useMatch();
  const nav = useNavigate();
  const [summary, setSummary] = useState<SummaryResponse | null>(null);

  useEffect(() => {
    if (!bundle) return;
    let alive = true;
    setSummary(null);
    getSummary(bundle, level).then((r) => alive && setSummary(r)).catch(() => alive && setSummary(null));
    return () => { alive = false; };
  }, [bundle, level]);

  if (!bundle || !state) return null;
  const key = bundle.events.filter((e) => e.importance !== "low").slice(-3).reverse();
  const team = bundle.match.team_batting.name;
  const summaryLead = summary ? leadSentence(summary.text) : "Reading the match…";

  return (
    <div className="space-y-6">
      {source === "archive" && (
        <div className="flex flex-col gap-3 rounded-2xl border border-warn/30 bg-warn/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-bold">No live fixtures right now</p>
            <p className="mt-0.5 text-xs text-mute">
              Showing a sample match so you can still explore MatchMind. This scorecard is not live.
            </p>
          </div>
          <button
            type="button"
            onClick={reload}
            className="shrink-0 rounded-lg border border-line bg-card px-3 py-2 text-xs font-bold hover:border-lime"
          >
            Check for live matches
          </button>
        </div>
      )}
      <header className="relative isolate flex min-h-56 items-end justify-between gap-4 overflow-hidden rounded-3xl border border-line bg-bg2 p-5 sm:min-h-72 sm:p-8">
        <img
          src="/images/cricket-stadium.jpg"
          alt="Cricket ground at sunset"
          className="absolute inset-0 -z-20 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-bg/95 via-bg/65 to-bg/15" />
        <div className="max-w-xl">
          <p className="mb-2 text-xs font-extrabold uppercase tracking-[0.18em] text-lime">
            {bundle.match.format} · {bundle.match.demo_mode ? "Sample scorecard" : bundle.match.data_label}
          </p>
          <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">{bundle.match.title}</h1>
          <p className="mt-1 text-sm text-white/80">{bundle.match.venue} · {bundle.match.status_text}</p>
        </div>
        <Link to="/catchup" className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-lime px-4 py-3 text-sm font-extrabold text-bg shadow-lg shadow-lime/10 sm:px-5">
          <Zap className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">Catch Me Up</span><span className="sm:hidden">Catch up</span>
        </Link>
      </header>

      <div className="grid gap-4 lg:grid-cols-[1.3fr_0.9fr]">
        <div className="space-y-5">
          <ScoreCard />
          <DeliveryReplay bundle={bundle} />
          <Disclosure title={<>Delivery colours <span className="ml-1 text-xs font-normal text-mute">What the dots mean</span></>} contentClassName="px-4 py-3">
            <BallLegend />
          </Disclosure>
          <MatchStats />
        </div>

        <div className="space-y-5">
          <Card>
            <SectionTitle title="Match snapshot" action={<SourceTag source={summary?.source} />} />
            <p className="text-sm leading-relaxed sm:text-base">{summaryLead}</p>
            {summary && summaryLead !== summary.text && (
              <Disclosure title="Full match insight" className="mt-3 rounded-xl bg-bg2 shadow-none ring-0" contentClassName="px-3 py-2.5">
                <p className="text-sm leading-relaxed text-mute">{summary.text}</p>
              </Disclosure>
            )}
            <Link to="/explainer" className="mt-3 inline-flex text-xs font-bold text-lime hover:underline">Ask about this match</Link>
          </Card>

          <Card>
            <SectionTitle title="Big moments" action={<Link to="/catchup" className="text-xs font-bold text-lime hover:underline">See all</Link>} />
            <ul className="space-y-3">
              {key.map((e) => {
                const st = EVENT_STYLE[e.event_type];
                return (
                  <li key={e.sequence_number} className="flex gap-3">
                    <span className="tnum w-10 shrink-0 pt-0.5 text-xs font-bold text-mute">{e.over}</span>
                    <div>
                      <p className="text-sm font-semibold"><span className={cn("mr-1.5", st.color)}>{st.label}</span>{e.description.replace(/^[A-Z ]+! /, "")}</p>
                      <p className="text-xs text-mute">{e.impact}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Disclosure title={<>Ask a quick question <span className="ml-1 text-xs font-normal text-mute">Optional</span></>}>
            <div className="p-4">
              <div className="flex flex-wrap gap-2">
                {suggestedQuestions(team).slice(0, 3).map((question) => (
                  <button
                    key={question}
                    onClick={() => nav("/explainer", { state: { q: question } })}
                    className="rounded-full border border-line bg-bg2 px-3 py-1.5 text-left text-xs font-semibold hover:border-lime"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          </Disclosure>
        </div>
      </div>
    </div>
  );
}
