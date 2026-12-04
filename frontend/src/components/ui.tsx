import { useId, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ChevronDown, Inbox, Loader2, RefreshCw } from "lucide-react";
import { cn } from "../lib/format";
import type { AnswerSource } from "../types";

export function Card({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return <section id={id} className={cn("rounded-2xl bg-card p-4 shadow-sm shadow-black/20 ring-1 ring-white/5 sm:p-5", className)}>{children}</section>;
}

export function Disclosure({
  title,
  children,
  className,
  contentClassName,
}: {
  title: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const panelId = `disclosure-${useId()}`;

  return (
    <section className={cn("overflow-hidden rounded-2xl bg-card shadow-sm shadow-black/20 ring-1 ring-white/5", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-bold transition-colors hover:text-lime"
      >
        <span>{title}</span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-mute transition-transform duration-200", open && "rotate-180")} aria-hidden />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            role="region"
            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className={cn("border-t border-line", contentClassName)}>{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

export function SectionTitle({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-base font-bold tracking-tight text-ink sm:text-lg">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-mute sm:text-sm">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

export function LoadingState({ label = "Loading match data" }: { label?: string }) {
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-3 py-24 text-mute">
      <Loader2 className="h-6 w-6 animate-spin text-lime" aria-hidden />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="mx-auto my-16 max-w-md rounded-2xl border border-danger/40 bg-card p-6 text-center">
      <AlertTriangle className="mx-auto h-7 w-7 text-danger" aria-hidden />
      <h2 className="mt-3 text-lg font-bold">Couldn't load this match</h2>
      <p className="mt-1 text-sm text-mute">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-lime px-4 py-2 text-sm font-bold text-bg">
          <RefreshCw className="h-4 w-4" aria-hidden /> Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line px-4 py-8 text-center">
      <Inbox className="h-6 w-6 text-mute" aria-hidden />
      <p className="text-sm font-semibold">{title}</p>
      <p className="max-w-sm text-xs text-mute">{body}</p>
    </div>
  );
}

export function SourceTag({ source }: { source?: AnswerSource }) {
  if (!source) return null;
  const gem = source === "gemini";
  return (
    <span
      title={gem ? "Written by Gemini from verified match data" : "Built from calculated match facts. No AI model involved."}
      className={cn("rounded-full border px-2 py-0.5 text-[11px] font-semibold", gem ? "border-cyan/40 text-cyan" : "border-line text-mute")}
    >
      {gem ? "Gemini" : "Calculated answer"}
    </span>
  );
}

export function LevelSelector({ level, onChange }: { level: string; onChange: (l: "beginner" | "regular" | "expert") => void }) {
  const items = [["beginner", "Beginner"], ["regular", "Regular"], ["expert", "Expert"]] as const;
  return (
    <div role="radiogroup" aria-label="Explanation level" className="inline-flex rounded-xl border border-line bg-bg2 p-1">
      {items.map(([k, label]) => (
        <button
          key={k}
          role="radio"
          aria-checked={level === k}
          onClick={() => onChange(k)}
          className={cn("rounded-lg px-3 py-1.5 text-xs font-bold transition-colors sm:text-sm", level === k ? "bg-lime text-bg" : "text-mute hover:text-ink")}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function DemoBadge({ label, className }: { label: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border border-warn/50 bg-warn/10 px-2.5 py-1 text-[11px] font-bold text-warn", className)}>
      <span className="h-1.5 w-1.5 rounded-full bg-warn" aria-hidden />
      {label}
    </span>
  );
}
