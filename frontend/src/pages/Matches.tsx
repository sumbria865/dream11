import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { RefreshCw, Search } from "lucide-react";
import { useMatch } from "../context/MatchContext";
import { cn } from "../lib/format";
import { EmptyState } from "../components/ui";
import type { Match } from "../types";

type MatchTab = "live" | "upcoming" | "results";

const TABS: { id: MatchTab; label: string }[] = [
  { id: "live", label: "Live" },
  { id: "upcoming", label: "Upcoming" },
  { id: "results", label: "Results" },
];

function MatchCard({ match, live, onOpen }: { match: Match; live: boolean; onOpen: () => void }) {
  const score = match.current_score;

  return (
    <article className="rounded-2xl bg-card p-4 shadow-sm shadow-black/20 ring-1 ring-white/5 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-extrabold">{match.title}</h2>
            <span className={cn(
              "rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide",
              live ? "bg-danger/15 text-danger" : match.demo_mode ? "bg-warn/10 text-warn" : "bg-cyan/10 text-cyan",
            )}>
              {live ? "Live" : match.demo_mode ? "Sample" : "Scorecard"}
            </span>
          </div>
          <p className="mt-1 text-xs text-mute">{[match.format, match.series, match.venue].filter(Boolean).join(" · ")}</p>
        </div>
        {match.data_label && <span className="text-xs font-semibold text-mute">{match.data_label}</span>}
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-mute">{match.team_batting.name} batting</p>
          {score ? (
            <p className="tnum mt-0.5 text-2xl font-extrabold">
              {score.runs}/{score.wickets}
              <span className="ml-2 text-sm font-semibold text-mute">{score.overs} ov</span>
            </p>
          ) : (
            <p className="mt-1 text-sm font-semibold">{match.status_text || "Score not available"}</p>
          )}
          {match.phase === "chase" && (
            <p className="mt-1 text-xs text-mute">
              First innings · {match.first_innings.team} {match.first_innings.runs}/{match.first_innings.wickets}
            </p>
          )}
          {live && match.status_text && <p className="mt-1 text-xs text-mute">{match.status_text}</p>}
        </div>
        <button
          type="button"
          onClick={onOpen}
          className="min-h-11 rounded-xl bg-lime px-4 py-2 text-sm font-bold text-bg transition-colors hover:bg-lime/90 active:scale-[0.98]"
        >
          Open match centre
        </button>
      </div>
    </article>
  );
}

export default function Matches() {
  const { matches, source, lastUpdated, setMatchId, reload } = useMatch();
  const navigate = useNavigate();
  const [tab, setTab] = useState<MatchTab>("live");
  const [search, setSearch] = useState("");
  const [format, setFormat] = useState("all");
  const [team, setTeam] = useState("all");

  const hasLiveFeed = source === "sportmonks";
  const feedMatches = hasLiveFeed ? matches.filter((match) => !match.demo_mode) : [];
  const availableRecords = hasLiveFeed ? [] : matches;
  const filterableMatches = tab === "live" ? (hasLiveFeed ? feedMatches : availableRecords) : [];
  const formats = useMemo(() => [...new Set(filterableMatches.map((match) => match.format).filter(Boolean))], [filterableMatches]);
  const teams = useMemo(() => [...new Set(filterableMatches.flatMap((match) => [
    match.team_batting.name,
    match.team_bowling.name,
  ]).filter(Boolean))], [filterableMatches]);
  const visibleMatches = useMemo(() => {
    const query = search.trim().toLowerCase();
    return filterableMatches.filter((match) => {
      const text = `${match.title} ${match.series} ${match.venue} ${match.team_batting.name} ${match.team_bowling.name}`.toLowerCase();
      return (!query || text.includes(query))
        && (format === "all" || match.format === format)
        && (team === "all" || match.team_batting.name === team || match.team_bowling.name === team);
    });
  }, [filterableMatches, format, search, team]);
  const updatedTime = lastUpdated
    ? new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(lastUpdated)
    : null;

  function openMatch(match: Match) {
    setMatchId(match.match_id);
    navigate("/");
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-lime">Match centre</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Matches</h1>
          {hasLiveFeed && (
            <p role="status" className="text-xs text-mute">
              {updatedTime ? `Updated ${updatedTime}` : "Updating live feed"} · refreshes every 15 seconds
            </p>
          )}
        </div>
        <p className="mt-1 max-w-2xl text-sm text-mute">
          Browse available scorecards. Upcoming fixtures and completed-match history are not provided by the current data connection.
        </p>
      </header>

      <div role="tablist" aria-label="Match status" className="flex gap-2">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            id={`matches-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls="matches-panel"
            onClick={() => setTab(id)}
            className={cn(
              "min-h-11 rounded-xl px-4 text-sm font-bold transition-colors",
              tab === id ? "bg-lime text-bg" : "bg-bg2 text-mute hover:text-ink",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <section id="matches-panel" role="tabpanel" aria-labelledby={`matches-tab-${tab}`} className="space-y-4">
        {tab === "live" ? (
          <>
            <div className="grid gap-2 sm:grid-cols-[minmax(12rem,1fr)_minmax(9rem,0.6fr)_minmax(9rem,0.8fr)]">
              <label className="relative block">
                <span className="sr-only">Search matches</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" aria-hidden />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search teams or series"
                  className="min-h-11 w-full rounded-xl border border-line bg-bg2 py-2 pl-9 pr-3 text-sm text-ink placeholder:text-mute"
                />
              </label>
              <label>
                <span className="sr-only">Filter by format</span>
                <select value={format} onChange={(event) => setFormat(event.target.value)} className="min-h-11 w-full rounded-xl border border-line bg-bg2 px-3 py-2 text-sm text-ink">
                  <option value="all">All formats</option>
                  {formats.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <label>
                <span className="sr-only">Filter by team</span>
                <select value={team} onChange={(event) => setTeam(event.target.value)} className="min-h-11 w-full rounded-xl border border-line bg-bg2 px-3 py-2 text-sm text-ink">
                  <option value="all">All teams</option>
                  {teams.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
            </div>

            {hasLiveFeed ? (
              visibleMatches.length ? (
                <div className="grid gap-3">
                  {visibleMatches.map((match) => (
                    <MatchCard key={match.match_id} match={match} live onOpen={() => openMatch(match)} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  title={feedMatches.length ? "No matches match these filters" : "No live matches right now"}
                  body={feedMatches.length
                    ? "Try a different search, format or team."
                    : "The live provider returned no fixtures. Sample scorecards, when available, are listed separately below."}
                />
              )
            ) : (
              <div className="space-y-3">
                <EmptyState
                  title={source === "archive"
                    ? "No live fixtures returned"
                    : source === "offline"
                      ? "Live data service unavailable"
                      : source === "api"
                        ? "No provider-confirmed live feed"
                        : "Live feed not configured"}
                  body={source === "archive"
                    ? "Sportmonks is connected, but its latest live-feed check returned no fixtures. Sample scorecards below are not live."
                    : source === "offline"
                      ? "The backend could not be reached. Available sample scorecards are shown below."
                      : source === "api"
                        ? "The backend supplied scorecards but did not confirm a live provider feed."
                        : "Connect the backend to a live provider to see live fixtures. Sample scorecards below are not live."}
                />
                <div className="text-center">
                  <button
                    type="button"
                    onClick={reload}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-bg2 px-4 py-2 text-sm font-bold text-ink transition-colors hover:bg-card"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden />
                    Check live feed again
                  </button>
                </div>
              </div>
            )}

            {availableRecords.length > 0 && (
              <div className="space-y-3 pt-2">
                <div>
                  <h2 className="text-base font-extrabold">
                    {availableRecords.every((match) => match.demo_mode) ? "Sample scorecards" : "Available scorecards"}
                  </h2>
                  <p className="mt-1 text-xs text-mute">These records are not presented as live fixtures.</p>
                </div>
                {visibleMatches.length ? (
                  <div className="grid gap-3">
                    {visibleMatches.map((match) => (
                      <MatchCard key={match.match_id} match={match} live={false} onOpen={() => openMatch(match)} />
                    ))}
                  </div>
                ) : (
                  <EmptyState title="No scorecards match these filters" body="Try a different search, format or team." />
                )}
              </div>
            )}
          </>
        ) : (
          <EmptyState
            title={tab === "upcoming" ? "Upcoming fixtures unavailable" : "Results archive unavailable"}
            body="The current integration provides live scores and individual match details, but no verified schedule or completed-match archive."
          />
        )}
      </section>
    </div>
  );
}
