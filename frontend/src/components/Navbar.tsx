import { useState } from "react";
import { LogOut } from "lucide-react";
import { Logo } from "./Sidebar";
import MatchSelector from "./MatchSelector";
import { useMatch } from "../context/MatchContext";
import { useAuth } from "../context/AuthContext";

/** Top bar. On mobile it carries the logo and match picker; on desktop just the picker. */
export default function Navbar() {
  const { source, lastUpdated } = useMatch();
  const { logout } = useAuth();
  const [logoutError, setLogoutError] = useState("");

  async function handleLogout() {
    setLogoutError("");
    try {
      await logout();
    } catch {
      setLogoutError("Could not sign out. Check your connection and try again.");
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
      <div className="flex flex-col gap-2 px-4 py-3 lg:px-8">
        <div className="flex items-center justify-between gap-3">
          <div className="hidden min-w-0 flex-1 lg:block"><MatchSelector /></div>
          <div className="flex min-w-0 flex-1 items-center justify-between gap-3 lg:hidden">
            <Logo />
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded-lg p-2 text-mute hover:bg-card hover:text-ink"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </div>
        <div className="lg:hidden"><MatchSelector /></div>
        {logoutError && <p role="alert" className="text-xs text-warn">{logoutError}</p>}
        {source === "offline" && (
          <p role="status" className="text-xs font-semibold text-warn">
            Backend unavailable · showing a bundled sample scorecard
          </p>
        )}
        {source === "local" && (
          <p role="status" className="text-xs font-semibold text-warn">
            Demo mode · bundled sample scorecard
          </p>
        )}
        {source === "archive" && (
          <p role="status" className="text-xs font-semibold text-warn">
            No live fixtures right now · showing a sample match instead
          </p>
        )}
        {source === "sportmonks" && (
          <p role="status" className="text-xs font-semibold text-ok">
            Live · {lastUpdated ? `updated ${new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(lastUpdated)}` : "updating"} · refreshes every 15 seconds
          </p>
        )}
      </div>
    </header>
  );
}
