import { Link } from "react-router-dom";
import { useMatch } from "../context/MatchContext";

export default function Footer() {
  const { bundle, source } = useMatch();
  const usesSampleData = bundle?.match.demo_mode ?? source === "local";

  return (
    <footer className="mx-auto w-full max-w-6xl border-t border-line px-4 py-5 pb-20 lg:px-8 lg:pb-5">
      <div className="flex flex-col gap-2 text-xs text-mute sm:flex-row sm:items-center sm:justify-between">
        <p><span className="font-bold text-ink">MatchMind</span> · Understand the match, not just the score.</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>{usesSampleData ? "Sample match data" : "Cricket match center"}</span>
          <Link to="/roadmap" className="font-semibold hover:text-lime">Features</Link>
          <span>© {new Date().getFullYear()} MatchMind</span>
        </div>
      </div>
    </footer>
  );
}
