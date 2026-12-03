import { useEffect, useMemo, useState } from "react";
import { Bookmark, BookmarkCheck, ChevronDown, Clock3, RefreshCw, Trash2 } from "lucide-react";
import { Card, EmptyState, ErrorState, SectionTitle, SourceTag } from "../components/ui";
import EventHighlight from "../components/EventHighlight";
import MatchTimeline from "../components/MatchTimeline";
import FactsPanel from "../components/FactsPanel";
import { useMatch } from "../context/MatchContext";
import { CATCHUP_OPTIONS, getCatchup } from "../services/api";
import { cn, fmt1 } from "../lib/format";
import type { CatchupResponse, MatchEvent } from "../types";
import type { CatchupKey } from "../lib/localAssistant";

const SAVED_MOMENTS_KEY = "mm_saved_moments";

interface SavedMoment {
  id: string;
  matchId: string;
  matchTitle: string;
  event: MatchEvent;
}

function readSavedMoments(): SavedMoment[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SAVED_MOMENTS_KEY) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((item): item is SavedMoment =>
      typeof item?.id === "string"
      && typeof item?.matchId === "string"
      && typeof item?.matchTitle === "string"
      && typeof item?.event?.sequence_number === "number",
    );
  } catch {
    return [];
  }
}

function Tile({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl bg-bg2 px-3 py-2.5"><p className="text-xs text-mute">{label}</p><p className="tnum mt-0.5 text-lg font-extrabold">{value}</p></div>;
}

export default function CatchUp() {
  const { bundle, level, setMatchId } = useMatch();
  const [key, setKey] = useState<CatchupKey>("5");
  const [data, setData] = useState<CatchupResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [savedMoments, setSavedMoments] = useState<SavedMoment[]>(readSavedMoments);

  useEffect(() => {
    localStorage.setItem(SAVED_MOMENTS_KEY, JSON.stringify(savedMoments));
  }, [savedMoments]);

  useEffect(() => {
    if (!bundle) return;
    let alive = true;
    setLoading(true);
    setError(null);
    setData(null);
    getCatchup(bundle, key, level)
      .then((response) => { if (alive) setData(response); })
      .catch((requestError: unknown) => {
        if (alive) setError(
          requestError instanceof Error
            ? requestError.message
            : "Could not load this recap. Check your connection and try again.",
        );
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [bundle, key, level, retry]);

  const events = useMemo(
    () => bundle && data
      ? bundle.events.filter((event) => data.event_sequence_numbers.includes(event.sequence_number))
      : [],
    [bundle, data],
  );
  const highlights = events.filter((event) => event.importance !== "low").slice(-3).reverse();
  const savedIds = useMemo(() => new Set(savedMoments.map((moment) => moment.id)), [savedMoments]);

  const toggleSavedMoment = (event: MatchEvent) => {
    if (!bundle) return;
    const id = `${bundle.match.match_id}:${event.sequence_number}`;
    setSavedMoments((current) => current.some((moment) => moment.id === id)
      ? current.filter((moment) => moment.id !== id)
      : [{
          id,
          matchId: bundle.match.match_id,
          matchTitle: bundle.match.title,
          event,
        }, ...current]);
  };

  if (!bundle) return null;

  return (
    <div className="space-y-6">
      <header className="relative isolate flex min-h-56 items-end overflow-hidden rounded-3xl border border-line bg-bg2 p-5 sm:min-h-72 sm:p-8">
        <img
          src="/images/cricket-ball.jpg"
          alt="Cricket ball resting on the grass"
          className="absolute inset-0 -z-20 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-bg/95 via-bg/65 to-bg/15" />
        <div className="max-w-xl">
          <p className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.18em] text-lime">
            <Clock3 className="h-4 w-4" aria-hidden /> Quick match recap
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Catch me up</h1>
          <p className="mt-2 text-sm text-white/80 sm:text-base">
            Missed a few overs? Get the important bits without reading every ball.
          </p>
          <p className="mt-4 text-xs font-semibold text-white/70">{bundle.match.title} · {bundle.match.status_text}</p>
        </div>
      </header>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Catch-up window">
        {CATCHUP_OPTIONS.map((option) => (
          <button
            key={option.key}
            aria-pressed={key === option.key}
            onClick={() => setKey(option.key)}
            className={cn(
              "rounded-xl border px-4 py-2.5 text-sm font-bold",
              key === option.key
                ? "border-lime bg-lime text-bg"
                : "border-line bg-card text-ink hover:border-lime/60",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState message={error} onRetry={() => setRetry((count) => count + 1)} />
      ) : (
      <Card>
        {loading || !data ? <p className="flex items-center gap-2 text-sm text-mute" role="status">
          <RefreshCw className="h-4 w-4 animate-spin" aria-hidden /> Catching up…
        </p> : (
          <>
            <SectionTitle title={data.headline} action={<SourceTag source={data.source} />} />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Tile label="Score change" value={`${data.stats.start_score} to ${data.stats.end_score}`} />
              <Tile label="Runs / wickets" value={`${data.stats.runs} / ${data.stats.wickets}`} />
              <Tile label="Run rate" value={fmt1(data.stats.run_rate)} />
              <Tile label="Fours / sixes" value={`${data.stats.fours} / ${data.stats.sixes}`} />
            </div>
            <p className="mt-4 text-sm leading-relaxed sm:text-base">{data.summary}</p>
            {data.bullets.length > 0 && (
              <details className="mt-3 rounded-xl bg-bg2 px-3 py-2.5">
                <summary className="cursor-pointer text-sm font-bold text-lime">More detail</summary>
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-mute">
                  {data.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                </ul>
              </details>
            )}
          </>
        )}
      </Card>
      )}

      <section>
        <SectionTitle title="Big moments" hint="Save the moments you want to remember." />
        {highlights.length === 0 ? (
          <EmptyState title="No key moments here" body="Only fours and singles in this window. Try a longer one." />
        ) : (
          <div key={key + bundle.match.match_id} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {highlights.map((event, index) => {
              const id = `${bundle.match.match_id}:${event.sequence_number}`;
              return (
                <EventHighlight
                  key={event.sequence_number}
                  event={event}
                  delay={index * 0.07}
                  saved={savedIds.has(id)}
                  onToggleSave={() => toggleSavedMoment(event)}
                />
              );
            })}
          </div>
        )}
      </section>

      <Card>
        <SectionTitle
          title="Saved moments"
          hint="Your picks stay saved on this device."
          action={<Bookmark className="h-5 w-5 text-lime" aria-hidden />}
        />
        {savedMoments.length === 0 ? (
          <p className="rounded-xl bg-bg2 px-4 py-3 text-sm text-mute">
            Tap the bookmark on a big moment to keep it here.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {savedMoments.map((moment) => (
              <li key={moment.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <BookmarkCheck className="h-4 w-4 shrink-0 text-lime" aria-hidden />
                <button
                  type="button"
                  onClick={() => setMatchId(moment.matchId)}
                  className="min-w-0 flex-1 text-left"
                  title="Switch to this match"
                >
                  <span className="block truncate text-sm font-bold">{moment.event.description}</span>
                  <span className="mt-0.5 block truncate text-xs text-mute">
                    {moment.matchTitle} · Over {moment.event.over}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove saved moment: ${moment.event.description}`}
                  onClick={() => setSavedMoments((current) => current.filter((item) => item.id !== moment.id))}
                  className="rounded-lg p-2 text-mute hover:bg-bg2 hover:text-danger"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <details className="group rounded-2xl border border-line bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 font-bold marker:hidden">
          <span>Event timeline & cricket quiz</span>
          <ChevronDown className="h-4 w-4 text-mute transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="grid gap-4 border-t border-line p-4 lg:grid-cols-2">
          <Card className="border-0 p-0 shadow-none">
            <SectionTitle title="Event timeline" />
            <MatchTimeline events={events} newestFirst />
          </Card>
          <FactsPanel />
        </div>
      </details>
    </div>
  );
}
