import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { Card, SectionTitle } from "./ui";
import BallDots from "./BallDots";
import { stateFrom } from "../lib/analysis";
import { fmt1 } from "../lib/format";
import type { Delivery, MatchBundle } from "../types";

function description(delivery: Delivery) {
  if (delivery.wicket) return `Wicket — ${delivery.wicket.player_out}`;
  if (delivery.extra_type === "wide") return "Wide";
  if (delivery.extra_type === "no_ball") return "No ball";
  if (delivery.extra_type === "leg_bye") return "Leg bye";
  if (delivery.runs_bat === 0) return "Dot ball";
  if (delivery.runs_bat === 4) return "Four";
  if (delivery.runs_bat === 6) return "Six";
  return `${delivery.runs_bat} run${delivery.runs_bat === 1 ? "" : "s"}`;
}

export default function DeliveryReplay({ bundle }: { bundle: MatchBundle }) {
  const [deliveryIndex, setDeliveryIndex] = useState(bundle.deliveries.length - 1);
  const [playing, setPlaying] = useState(false);
  const current = bundle.deliveries[deliveryIndex];
  const visibleDeliveries = bundle.deliveries.slice(Math.max(0, deliveryIndex - 5), deliveryIndex + 1);
  const state = stateFrom(bundle.match, visibleDeliveries);
  const progress = bundle.deliveries.length > 1
    ? (deliveryIndex / (bundle.deliveries.length - 1)) * 100
    : 100;

  useEffect(() => {
    setDeliveryIndex(bundle.deliveries.length - 1);
    setPlaying(false);
  }, [bundle]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setDeliveryIndex((currentIndex) => {
        return Math.min(currentIndex + 1, bundle.deliveries.length - 1);
      });
    }, 850);
    return () => window.clearInterval(timer);
  }, [bundle.deliveries.length, playing]);

  useEffect(() => {
    if (playing && deliveryIndex >= bundle.deliveries.length - 1) setPlaying(false);
  }, [bundle.deliveries.length, deliveryIndex, playing]);

  if (!bundle.match.demo_mode) {
    return (
      <Card>
        <SectionTitle title="Latest deliveries" hint="Live feed snapshot · refreshes every 15 seconds." />
        {bundle.deliveries.length
          ? <BallDots deliveries={bundle.deliveries.slice(-6)} />
          : <p className="rounded-xl bg-bg2 px-3 py-2.5 text-sm text-mute">
              Ball-by-ball details are not available in the current provider response.
            </p>}
      </Card>
    );
  }

  if (!current) return null;

  const moveTo = (index: number) => {
    setPlaying(false);
    setDeliveryIndex(Math.max(0, Math.min(bundle.deliveries.length - 1, index)));
  };

  return (
    <Card>
      <SectionTitle
        title="Ball-by-ball replay"
        hint="Step through the selected sample innings."
        action={
          <span className="rounded-full border border-warn/40 bg-warn/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-warn">
            Sample replay
          </span>
        }
      />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="tnum text-3xl font-extrabold tracking-tight">
            {state.score}/{state.wickets}
            <span className="ml-2 text-sm font-bold text-mute">{state.overs} overs</span>
          </p>
          <p className="mt-1 text-sm font-bold text-lime">{description(current)}</p>
          <p className="mt-0.5 text-xs text-mute">
            {current.batter} vs {current.bowler} · run rate {fmt1(state.crr)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous delivery"
            onClick={() => moveTo(deliveryIndex - 1)}
            disabled={deliveryIndex === 0}
            className="rounded-lg border border-line p-2 text-mute hover:text-ink disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => {
              if (deliveryIndex === bundle.deliveries.length - 1) setDeliveryIndex(0);
              setPlaying((value) => !value);
            }}
            aria-label={playing ? "Pause replay" : "Play replay"}
            className="flex items-center gap-2 rounded-lg bg-lime px-3 py-2 text-xs font-extrabold text-bg"
          >
            {playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
            {playing ? "Pause" : "Play"}
          </button>
          <button
            type="button"
            aria-label="Next delivery"
            onClick={() => moveTo(deliveryIndex + 1)}
            disabled={deliveryIndex === bundle.deliveries.length - 1}
            className="rounded-lg border border-line p-2 text-mute hover:text-ink disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Restart replay"
            onClick={() => moveTo(0)}
            className="rounded-lg border border-line p-2 text-mute hover:text-ink"
          >
            <RotateCcw className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      <input
        type="range"
        min={0}
        max={Math.max(0, bundle.deliveries.length - 1)}
        value={deliveryIndex}
        aria-label="Choose replay delivery"
        aria-valuetext={`Delivery ${deliveryIndex + 1} of ${bundle.deliveries.length}`}
        onChange={(event) => moveTo(Number(event.target.value))}
        className="mt-5 h-2 w-full cursor-pointer accent-lime"
      />
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-mute">
          Ball {deliveryIndex + 1} of {bundle.deliveries.length}
        </span>
        <span className="text-xs font-semibold text-mute">Last six up to this ball</span>
      </div>
      <div className="mt-3">
        <BallDots deliveries={visibleDeliveries} size="sm" />
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-mute">
        This replay uses a sample scorecard. Live match updates appear here when available.
      </p>
      <div className="h-1 overflow-hidden rounded-full bg-bg2" aria-hidden>
        <div className="h-full rounded-full bg-lime transition-[width] duration-300" style={{ width: `${progress}%` }} />
      </div>
    </Card>
  );
}
