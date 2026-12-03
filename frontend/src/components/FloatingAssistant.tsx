import { Link, useLocation } from "react-router-dom";
import { Sparkles } from "lucide-react";

export default function FloatingAssistant() {
  const { pathname } = useLocation();
  if (pathname === "/explainer") return null;
  return (
    <Link
      to="/explainer"
      aria-label="Ask the AI match explainer"
      className="fixed bottom-20 right-4 z-40 flex lg:hidden h-12 items-center gap-2 rounded-full bg-lime px-4 text-sm font-extrabold text-bg shadow-lg shadow-black/40"
    >
      <Sparkles className="h-4 w-4" aria-hidden /> Ask
    </Link>
  );
}
