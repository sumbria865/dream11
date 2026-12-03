import { useState } from "react";
import { cn } from "../lib/format";
import { EVENT_STYLE } from "./EventHighlight";
import { EmptyState } from "./ui";
import type { MatchEvent } from "../types";

export default function MatchTimeline({ events, newestFirst = false }: { events: MatchEvent[]; newestFirst?: boolean }) {
  const [keyOnly, setKeyOnly] = useState(false);
  const list = events
    .filter((e) => (keyOnly ? e.importance !== "low" : true))
    .sort((a, b) => (newestFirst ? b.sequence_number - a.sequence_number : a.sequence_number - b.sequence_number));

  return (
    <div>
      <div className="mb-3 flex gap-2" role="group" aria-label="Timeline filter">
        {[[false, "All events"], [true, "Key moments"]].map(([v, l]) => (
          <button key={String(l)} aria-pressed={keyOnly === v} onClick={() => setKeyOnly(v as boolean)}
            className={cn("rounded-lg border px-3 py-1.5 text-xs font-bold", keyOnly === v ? "border-lime bg-lime text-bg" : "border-line text-mute hover:text-ink")}>
            {l as string}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <EmptyState title="No events in this period" body="Try a longer catch-up window or show all events." />
      ) : (
        <ol className="relative space-y-3 border-l border-line pl-5">
          {list.map((e) => {
            const st = EVENT_STYLE[e.event_type];
            return (
              <li key={e.sequence_number} className="relative">
                <span className={cn("absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-bg", e.event_type === "wicket" ? "bg-danger" : e.event_type === "six" ? "bg-lime" : e.event_type === "four" ? "bg-cyan" : "bg-mute")} aria-hidden />
                <p className="flex flex-wrap items-center gap-x-2 text-xs">
                  <span className="tnum font-bold text-ink">Over {e.over}</span>
                  <span className={cn("font-semibold", st.color)}>{st.label}</span>
                  <span className="tnum text-mute">{e.score_after}/{e.wickets_after}</span>
                </p>
                <p className="text-sm font-semibold">{e.description}</p>
                {e.importance !== "low" && <p className="text-xs text-mute">{e.impact}</p>}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
