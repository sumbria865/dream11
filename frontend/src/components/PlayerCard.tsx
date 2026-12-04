import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { cn } from "../lib/format";
import type { Player } from "../types";

interface PlayerCardProps {
  player: Player;
  selected: boolean;
  onSelect: () => void;
}

export default function PlayerCard({ player, selected, onSelect }: PlayerCardProps) {
  const reduceMotion = useReducedMotion();
  const batting = player.batting;
  const bowling = player.bowling;
  const hasBatted = batting && batting.status !== "yet_to_bat";
  const status = batting?.status === "not_out"
    ? "Still batting"
    : batting?.status === "out"
      ? "Out"
      : batting?.status === "yet_to_bat"
        ? "Yet to bat"
        : "No figures yet";
  const panelId = `player-details-${player.player_id}`;
  const initials = player.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();

  return (
    <article className={cn(
      "overflow-hidden rounded-2xl bg-card shadow-sm shadow-black/20 ring-1 transition-[box-shadow,ring-color,transform] duration-200",
      selected ? "ring-lime/60 shadow-lg shadow-lime/5" : "ring-white/5 hover:-translate-y-0.5 hover:shadow-lg",
    )}>
      <button
        type="button"
        aria-expanded={selected}
        aria-controls={panelId}
        onClick={onSelect}
        className="w-full text-left focus-visible:outline-offset-[-3px]"
      >
        <div className="flex items-center gap-3 p-4 sm:gap-4">
          <div
            className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-lime/20 bg-gradient-to-br from-lime/15 to-cyan/10 text-base font-extrabold tracking-wide text-lime"
            aria-hidden="true"
          >
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold">{player.name}</p>
            <p className="mt-1 truncate text-xs text-mute">{player.role} <span aria-hidden="true">·</span> {player.team}</p>
            <p className="mt-2 text-sm font-bold text-ink">
              {hasBatted
                ? <>{batting.runs}<span className="ml-1 text-xs font-medium text-mute">runs · {batting.balls} balls</span></>
                : bowling
                  ? <>{bowling.wickets}<span className="ml-1 text-xs font-medium text-mute">wickets · {bowling.runs} runs</span></>
                  : <span className="text-xs font-semibold text-mute">{status}</span>}
            </p>
          </div>
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-mute transition-transform", selected && "rotate-180")} aria-hidden />
        </div>
      </button>

      <AnimatePresence initial={false}>
        {selected && (
        <motion.div
          id={panelId}
          role="region"
          aria-label={`${player.name} match details`}
          initial={reduceMotion ? false : { height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeInOut" }}
          className="overflow-hidden border-t border-line"
        >
          <div className="px-3 pb-3 pt-3">
            {hasBatted && (
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-mute">Batting</p>
                <div className="grid grid-cols-2 gap-2">
                  <Stat label="Runs (balls)" value={`${batting.runs} (${batting.balls})`} />
                  <Stat label="Scoring speed" value={batting.strike_rate.toFixed(1)} />
                  <Stat label="Fours" value={String(batting.fours)} />
                  <Stat label="Sixes" value={String(batting.sixes)} />
                </div>
                <p className={cn("mt-2 text-xs font-semibold", batting.status === "not_out" ? "text-ok" : "text-mute")}>
                  {status}{batting.dismissal ? ` · ${batting.dismissal}` : ""}
                </p>
              </div>
            )}

            {!hasBatted && batting && (
              <p className="text-sm text-mute">{status}. No batting figures yet.</p>
            )}

            {bowling && (
              <div className={cn(hasBatted && "mt-4 border-t border-line pt-3")}>
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-mute">Bowling</p>
                <div className="grid grid-cols-2 gap-2">
                  <Stat label="Wickets · runs" value={`${bowling.wickets} · ${bowling.runs}`} />
                  <Stat label="Overs" value={bowling.overs} />
                  <Stat label="Runs per over" value={bowling.economy.toFixed(1)} />
                  <Stat label="Dot balls" value={String(bowling.dots)} />
                  <Stat label="Maidens" value={String(bowling.maidens)} />
                </div>
              </div>
            )}

            {!hasBatted && !bowling && (
              <p className="text-sm text-mute">No scorecard figures yet.</p>
            )}
          </div>
        </motion.div>
        )}
      </AnimatePresence>
    </article>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-bg2 px-2.5 py-2">
      <p className="text-[11px] text-mute">{label}</p>
      <p className="tnum mt-0.5 text-sm font-bold">{value}</p>
    </div>
  );
}
