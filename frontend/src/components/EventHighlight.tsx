import { motion, useReducedMotion } from "framer-motion";
import { Bookmark, BookmarkCheck, Flame, Target, Trophy, Users, CloudRain, Zap, Flag } from "lucide-react";
import { cn } from "../lib/format";
import type { EventType, MatchEvent } from "../types";

export const EVENT_STYLE: Record<EventType, { label: string; color: string; ring: string; icon: typeof Flame }> = {
  wicket: { label: "Wicket", color: "text-danger", ring: "border-danger/60", icon: Target },
  six: { label: "Six", color: "text-lime", ring: "border-lime/60", icon: Flame },
  four: { label: "Four", color: "text-cyan", ring: "border-cyan/60", icon: Zap },
  milestone: { label: "Milestone", color: "text-warn", ring: "border-warn/60", icon: Trophy },
  partnership: { label: "Partnership", color: "text-ok", ring: "border-ok/60", icon: Users },
  team_milestone: { label: "Team total", color: "text-mute", ring: "border-line", icon: Flag },
  powerplay_end: { label: "Powerplay", color: "text-mute", ring: "border-line", icon: Flag },
  rain_interruption: { label: "Rain", color: "text-cyan", ring: "border-cyan/60", icon: CloudRain },
};

/** Animated event card. Motion is a UI effect on first appearance only; it is not a replay. */
export default function EventHighlight({
  event,
  delay = 0,
  saved = false,
  onToggleSave,
}: {
  event: MatchEvent;
  delay?: number;
  saved?: boolean;
  onToggleSave?: () => void;
}) {
  const reduce = useReducedMotion();
  const st = EVENT_STYLE[event.event_type];
  const Icon = st.icon;
  const big = event.event_type === "wicket" || event.event_type === "six" || event.event_type === "milestone";

  return (
    <motion.article
      initial={reduce ? false : { opacity: 0, scale: big ? 0.92 : 0.98, x: event.event_type === "wicket" ? -10 : 0 }}
      animate={{ opacity: 1, scale: 1, x: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 22, delay }}
      className={cn("rounded-2xl border bg-card p-4", st.ring)}
    >
      <div className="flex items-center justify-between gap-2">
        <p className={cn("flex items-center gap-2 text-sm font-extrabold", st.color)}>
          <Icon className="h-4 w-4" aria-hidden /> {st.label}
        </p>
        <div className="flex items-center gap-2">
          <p className="tnum text-xs font-semibold text-mute">Over {event.over}</p>
          {onToggleSave && (
            <button
              type="button"
              onClick={onToggleSave}
              aria-pressed={saved}
              aria-label={saved ? "Remove saved moment" : "Save moment"}
              title={saved ? "Remove saved moment" : "Save moment"}
              className="rounded-lg p-1.5 text-mute transition hover:bg-bg2 hover:text-lime"
            >
              {saved
                ? <BookmarkCheck className="h-4 w-4 text-lime" aria-hidden />
                : <Bookmark className="h-4 w-4" aria-hidden />}
            </button>
          )}
        </div>
      </div>
      <p className="mt-2 text-sm font-bold sm:text-base">{event.description}</p>
      <p className="mt-1 text-xs leading-relaxed text-mute sm:text-sm">{event.impact}</p>
      <p className="tnum mt-2 text-xs font-semibold text-ink">Score {event.score_after}/{event.wickets_after}</p>
    </motion.article>
  );
}
