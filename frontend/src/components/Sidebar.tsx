import { useState } from "react";
import { NavLink } from "react-router-dom";
import { BarChart3, CalendarDays, History, Home, LogOut, Map, Sparkles, Users } from "lucide-react";
import { cn } from "../lib/format";
import { useAuth } from "../context/AuthContext";
import { sendVerificationEmail } from "../services/auth";

const HOME = { to: "/", label: "Home", icon: Home };
const MATCHES = { to: "/matches", label: "Matches", icon: CalendarDays };
const EXPLAINER = { to: "/explainer", label: "AI Explainer", icon: Sparkles };
const PLAYERS = { to: "/players", label: "Players", icon: Users };
const ANALYTICS = { to: "/analytics", label: "Analytics", icon: BarChart3 };
const CATCHUP = { to: "/catchup", label: "Catch-up", icon: History };
const FEATURES = { to: "/roadmap", label: "Features", icon: Map };

export const NAV = [HOME, MATCHES, EXPLAINER, PLAYERS, ANALYTICS, CATCHUP, FEATURES];
export const MOBILE_NAV = [HOME, MATCHES, PLAYERS, EXPLAINER];
export const MORE_NAV = [ANALYTICS, CATCHUP, FEATURES];

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <svg width="30" height="30" viewBox="0 0 64 64" aria-hidden>
        <rect width="64" height="64" rx="16" fill="#172033" />
        <circle cx="32" cy="32" r="17" fill="none" stroke="#A3FF12" strokeWidth="4" />
        <path d="M22 36c4-10 16-10 20 0" fill="none" stroke="#22D3EE" strokeWidth="4" strokeLinecap="round" />
      </svg>
      <span className="text-lg font-extrabold tracking-tight">MatchMind</span>
    </div>
  );
}

export default function Sidebar() {
  const { user, logout } = useAuth();
  const [logoutError, setLogoutError] = useState("");
  const [verificationMessage, setVerificationMessage] = useState("");
  const [verificationError, setVerificationError] = useState("");

  async function handleLogout() {
    setLogoutError("");
    try {
      await logout();
    } catch {
      setLogoutError("Could not sign out. Please try again.");
    }
  }

  async function handleVerification() {
    setVerificationMessage("");
    setVerificationError("");
    try {
      setVerificationMessage(await sendVerificationEmail());
    } catch (error) {
      const detail = typeof error === "object" && error !== null && "response" in error
        ? (error as { response?: { data?: { detail?: unknown } } }).response?.data?.detail
        : null;
      setVerificationError(typeof detail === "string" ? detail : "Could not send the verification email. Try again.");
    }
  }

  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-bg2 p-5 lg:flex">
      <Logo />
      <nav aria-label="Main" className="mt-8 flex flex-col gap-1">
        <p className="mb-2 px-3 text-[10px] font-extrabold uppercase tracking-[0.18em] text-mute">Match center</p>
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            className={({ isActive }) =>
              cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors", isActive ? "bg-lime text-bg" : "text-mute hover:bg-card hover:text-ink")
            }
          >
            <Icon className="h-[18px] w-[18px]" aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto border-t border-line pt-4">
        <div className="flex items-center gap-3 px-3 pb-2">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lime/10 text-xs font-extrabold text-lime" aria-hidden>
            {(user?.email?.trim().charAt(0) || "M").toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-ink">My account</p>
            <p className="truncate text-[11px] text-mute">{user?.email_verified ? "Email verified" : "Email not verified"}</p>
          </div>
        </div>
        {user && !user.email_verified && (
          <div className="px-3">
            <button type="button" onClick={() => void handleVerification()} className="text-xs font-bold text-lime hover:underline">
              Send verification email
            </button>
            {verificationMessage && <p role="status" className="mt-1 text-[11px] text-ok">{verificationMessage}</p>}
            {verificationError && <p role="alert" className="mt-1 text-[11px] text-warn">{verificationError}</p>}
          </div>
        )}
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="mt-2 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-mute transition-colors hover:bg-card hover:text-ink"
        >
          <LogOut className="h-[18px] w-[18px]" aria-hidden />
          Sign out
        </button>
        {logoutError && <p role="alert" className="mt-2 px-3 text-xs text-warn">{logoutError}</p>}
        <p className="mt-4 px-3 text-xs leading-relaxed text-mute">Understand the match, not just the score.</p>
      </div>
    </aside>
  );
}
