import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import AIChat from "../components/AIChat";
import { useMatch } from "../context/MatchContext";

export default function Explainer() {
  const { ask, bundle } = useMatch();
  const loc = useLocation();
  const nav = useNavigate();
  const fired = useRef<string | null>(null);

  // A quick question from the dashboard arrives via router state and is asked once.
  useEffect(() => {
    const q = (loc.state as { q?: string } | null)?.q;
    if (q && bundle && fired.current !== q + loc.key) {
      fired.current = q + loc.key;
      nav(loc.pathname, { replace: true, state: null });
      void ask(q);
    }
  }, [loc, bundle, ask, nav]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">AI match explainer</h1>
        <p className="text-sm text-mute">Ask in plain language. Confirmed facts and possible reasons are always shown separately.</p>
      </div>
      <AIChat />
    </div>
  );
}
