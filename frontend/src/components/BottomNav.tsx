import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ChevronDown, MoreHorizontal } from "lucide-react";
import { MOBILE_NAV, MORE_NAV } from "./Sidebar";
import { cn } from "../lib/format";

export default function BottomNav() {
  const { pathname } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreActive = MORE_NAV.some(({ to }) => pathname === to || pathname.startsWith(`${to}/`));

  useEffect(() => setMoreOpen(false), [pathname]);

  return (
    <nav
      aria-label="Main"
      onKeyDown={(event) => {
        if (event.key === "Escape") setMoreOpen(false);
      }}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg2/95 backdrop-blur lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <ul className="grid grid-cols-5">
        {MOBILE_NAV.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink to={to} end={to === "/"} className={({ isActive }) => cn("flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors", isActive ? "text-lime" : "text-mute hover:text-ink")}>
              <Icon className="h-[18px] w-[18px]" aria-hidden />
              {label.replace("AI ", "")}
            </NavLink>
          </li>
        ))}
        <li className="relative">
          <button
            type="button"
            aria-expanded={moreOpen}
            aria-controls="mobile-more-navigation"
            onClick={() => setMoreOpen((open) => !open)}
            className={cn("flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors", moreActive || moreOpen ? "text-lime" : "text-mute hover:text-ink")}
          >
            {moreOpen ? <ChevronDown className="h-[18px] w-[18px]" aria-hidden /> : <MoreHorizontal className="h-[18px] w-[18px]" aria-hidden />}
            More
          </button>
        </li>
      </ul>
      {moreOpen && (
        <div id="mobile-more-navigation" className="absolute inset-x-3 bottom-full mb-2 rounded-2xl bg-card p-2 shadow-xl ring-1 ring-white/10">
          <nav aria-label="More navigation" className="grid gap-1">
            {MORE_NAV.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMoreOpen(false)}
                className={({ isActive }) => cn("flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors", isActive ? "bg-lime text-bg" : "text-mute hover:bg-bg2 hover:text-ink")}
              >
                <Icon className="h-4 w-4" aria-hidden />
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      )}
    </nav>
  );
}
