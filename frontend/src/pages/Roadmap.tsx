import { Link } from "react-router-dom";
import {
  Activity, ArrowRight, BarChart3, BookmarkCheck, Check, CircleHelp,
  GitCompareArrows, History, LockKeyhole, Play, Users,
} from "lucide-react";
import { useMatch } from "../context/MatchContext";

const available = [
  {
    title: "Match center",
    description: "Score, chase progress, player figures and a ball-by-ball match view.",
    icon: Play,
    link: "/",
    action: "Open match center",
  },
  {
    title: "Match analytics",
    description: "Run-rate charts, transparent pressure, turning points and what-if scenarios.",
    icon: BarChart3,
    link: "/analytics",
    action: "Explore analytics",
  },
  {
    title: "Players & matchups",
    description: "Compare batter scorecards and inspect batter-vs-bowler results from this match.",
    icon: GitCompareArrows,
    link: "/players",
    action: "View players",
  },
  {
    title: "Catch-up & saved moments",
    description: "Get a short recap, browse key moments and bookmark the ones you want to keep.",
    icon: BookmarkCheck,
    link: "/catchup",
    action: "Catch up",
  },
  {
    title: "Cricket explainer",
    description: "Ask questions and simplify commentary using the local match data.",
    icon: CircleHelp,
    link: "/explainer",
    action: "Ask a question",
  },
  {
    title: "Account security",
    description: "Email and password accounts with server-side sessions.",
    icon: LockKeyhole,
    link: "/",
    action: "Back to match",
  },
];

export default function Roadmap() {
  const { bundle, source } = useMatch();
  const usesSampleData = bundle?.match.demo_mode ?? source === "local";

  const matchDescription = usesSampleData
    ? "Score, chase progress, player figures and a ball-by-ball sample replay."
    : "Score, chase progress, player figures and recent ball-by-ball updates.";

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="relative isolate overflow-hidden rounded-3xl border border-line bg-bg2 p-6 sm:p-8">
        <img
          src="/images/cricket-stadium.jpg"
          alt=""
          className="absolute inset-0 -z-20 h-full w-full object-cover opacity-45"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-bg/95 via-bg/85 to-bg/35" />
        <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.18em] text-lime">
          <Check className="h-4 w-4" aria-hidden /> Available in this build
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">MatchMind features</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-white/75">
          These are the features you can try right now. We only list working parts here—not future ideas.
        </p>
      </header>

      <section aria-label="Available MatchMind features" className="grid gap-3 sm:grid-cols-2">
        {available.map(({ title, description, icon: Icon, link, action }) => (
          <article key={title} className="rounded-2xl border border-line bg-card p-4 sm:p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-lime/10 text-lime">
              <Icon className="h-5 w-5" aria-hidden />
            </div>
            <h2 className="mt-4 text-base font-extrabold">{title}</h2>
            <p className="mt-1 min-h-10 text-sm leading-relaxed text-mute">
              {title === "Match center" ? matchDescription : description}
            </p>
            <Link to={link} className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-lime hover:underline">
              {action}<ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </article>
        ))}
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-card p-4">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Activity className="h-4 w-4 text-cyan" aria-hidden />Calculated from scorecard
          </div>
          <p className="mt-2 text-xs leading-relaxed text-mute">
            Pressure labels and turning points use the recorded balls, runs and wickets. What-if results are hypothetical calculations, not predictions.
          </p>
        </div>
        {usesSampleData && (
          <div className="rounded-2xl border border-warn/30 bg-warn/5 p-4">
            <div className="flex items-center gap-2 text-sm font-bold">
              <History className="h-4 w-4 text-warn" aria-hidden />Sample match data
            </div>
            <p className="mt-2 text-xs leading-relaxed text-mute">
              This match uses bundled sample scorecard data. The assistant uses local explanations.
            </p>
          </div>
        )}
      </section>

      <p className="flex items-start gap-2 rounded-xl border border-line bg-card px-4 py-3 text-xs leading-relaxed text-mute">
        <Users className="mt-0.5 h-4 w-4 shrink-0 text-lime" aria-hidden />
        Figures use the selected match only; these are not career or historical statistics.
      </p>
    </div>
  );
}
