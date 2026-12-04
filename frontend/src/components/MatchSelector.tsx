import { useMatch } from "../context/MatchContext";
import { DemoBadge } from "./ui";

export default function MatchSelector({ compact = false }: { compact?: boolean }) {
  const { matches, matchId, setMatchId, bundle, source } = useMatch();
  const m = bundle?.match;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor="match-select">Select match</label>
      <select
        id="match-select"
        value={matchId}
        onChange={(e) => setMatchId(e.target.value)}
        className="w-full min-w-0 rounded-xl border border-line bg-bg2 px-3 py-2 text-sm font-semibold text-ink"
      >
        {matches.map((x) => (
          <option key={x.match_id} value={x.match_id}>{x.title}</option>
        ))}
      </select>
      {!compact && m && (
        <>
          <span className="rounded-full border border-line px-2.5 py-1 text-[11px] font-bold text-mute">{m.format}</span>
          {m.demo_mode
            ? <DemoBadge label="Sample scorecard" />
            : source === "sportmonks"
              ? <span className="rounded-full border border-ok/40 bg-ok/10 px-2.5 py-1 text-[11px] font-bold text-ok">LIVE</span>
              : <span className="rounded-full border border-line px-2.5 py-1 text-[11px] font-bold text-mute">Scorecard</span>}
        </>
      )}
    </div>
  );
}
