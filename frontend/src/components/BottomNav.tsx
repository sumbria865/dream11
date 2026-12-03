import { NavLink } from "react-router-dom";
import { NAV } from "./Sidebar";
import { cn } from "../lib/format";

export default function BottomNav() {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg2/95 backdrop-blur lg:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
      <ul className="grid grid-cols-6">
        {NAV.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink to={to} end={to === "/"} className={({ isActive }) => cn("flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-semibold", isActive ? "text-lime" : "text-mute")}>
              <Icon className="h-[18px] w-[18px]" aria-hidden />
              {label.replace("AI ", "")}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
