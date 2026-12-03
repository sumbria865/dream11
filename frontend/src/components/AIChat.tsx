import { useEffect, useRef, useState } from "react";
import { Eraser, Send, Sparkles, Wand2 } from "lucide-react";
import { useMatch } from "../context/MatchContext";
import { cn } from "../lib/format";
import { Card, LevelSelector, SourceTag } from "./ui";
import type { ChatMessage } from "../types";

export const suggestedQuestions = (team: string) => [
  `Why is ${team} under pressure?`,
  "What changed in the last five overs?",
  "Explain the current match situation",
  "Which player is performing well?",
  "What happened in the last over?",
  "Why did the captain change the bowler?",
  "What is a free hit?",
  "Explain LBW",
];

const SAMPLE_COMMENTARY = "The batter is struggling to rotate the strike against the off-spinner.";

function Bubble({ m }: { m: ChatMessage }) {
  const mine = m.role === "user";
  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[80%]", mine ? "bg-lime text-bg" : m.isError ? "border border-danger/50 bg-bg2" : "border border-line bg-bg2")}>
        {!mine && (
          <div className="mb-1.5 flex items-center gap-2">
            <span className="text-xs font-bold text-lime">MatchMind</span>
            <SourceTag source={m.source} />
          </div>
        )}
        {mine && m.kind === "simplify" && <p className="mb-1 text-xs font-bold opacity-70">Simplify this commentary</p>}
        <p className="whitespace-pre-wrap">{m.text}</p>
        {m.terms && m.terms.length > 0 && (
          <dl className="mt-3 space-y-1.5 border-t border-line pt-2 text-xs">
            {m.terms.map((t) => (
              <div key={t.term}><dt className="inline font-bold text-cyan">{t.term}: </dt><dd className="inline text-mute">{t.meaning}</dd></div>
            ))}
          </dl>
        )}
        {m.facts && m.facts.length > 0 && (
          <div className="mt-3 border-t border-line pt-2">
            <p className="mb-1.5 text-xs font-bold text-mute">Confirmed match facts</p>
            <ul className="flex flex-wrap gap-1.5">
              {m.facts.map((f) => <li key={f} className="tnum rounded-full bg-card px-2.5 py-1 text-[11px] font-semibold text-ink">{f}</li>)}
            </ul>
          </div>
        )}
        {m.possible && m.possible.length > 0 && (
          <div className="mt-3 border-t border-line pt-2">
            <p className="mb-1.5 text-xs font-bold text-warn">Possible reasons (not confirmed)</p>
            <ul className="list-disc space-y-1 pl-4 text-xs text-mute">
              {m.possible.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AIChat() {
  const { bundle, state, level, setLevel, chat, chatBusy, chatHistoryError, ask, simplify, clearChat } = useMatch();
  const [mode, setMode] = useState<"ask" | "simplify">("ask");
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [chat.length, chatBusy]);

  if (!bundle || !state) return null;
  const team = bundle.match.team_batting.name;

  const submit = async (override?: string) => {
    const t = (override ?? text).trim();
    if (!t || chatBusy) return;
    setText("");
    if (mode === "ask" || override) { if (override) setMode("ask"); await ask(t); } else await simplify(t);
  };

  return (
    <Card className="flex min-h-[70vh] flex-col p-0 sm:p-0">
      {/* Match context indicator */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <p className="tnum text-xs text-mute" aria-label="Match context">
          <span className="font-bold text-ink">Context:</span> {team} {state.score}/{state.wickets} ({state.overs}) · target {state.target} · {bundle.match.demo_mode ? "sample scorecard" : "live match feed"}
        </p>
        <div className="flex items-center gap-2">
          <LevelSelector level={level} onChange={setLevel} />
          <button onClick={clearChat} disabled={chat.length === 0} aria-label="Clear conversation"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-mute hover:text-ink disabled:opacity-40">
            <Eraser className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      <div className="flex gap-2 px-4 pt-3" role="tablist" aria-label="Assistant mode">
        {([["ask", "Ask a question", Sparkles], ["simplify", "Simplify commentary", Wand2]] as const).map(([k, l, Icon]) => (
          <button key={k} role="tab" aria-selected={mode === k} onClick={() => setMode(k)}
            className={cn("flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold sm:text-sm", mode === k ? "border-lime text-lime" : "border-line text-mute hover:text-ink")}>
            <Icon className="h-3.5 w-3.5" aria-hidden /> {l}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
        {chatHistoryError && (
          <p role="status" className="rounded-xl border border-warn/30 bg-warn/5 px-3 py-2 text-xs text-warn">
            {chatHistoryError}
          </p>
        )}
        {chat.length === 0 && (
          <div className="py-4">
            <p className="text-base font-bold">{mode === "ask" ? "Ask anything about this match" : "Paste commentary you don't follow"}</p>
            <p className="mt-1 max-w-lg text-sm text-mute">
              {mode === "ask"
                ? "Answers use the verified match numbers on this screen. When something isn't in the data, I'll say so."
                : "I'll rewrite it in plain language and explain any cricket terms."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {mode === "ask"
                ? suggestedQuestions(team).map((q) => (
                    <button key={q} onClick={() => submit(q)} className="rounded-full border border-line bg-bg2 px-3 py-1.5 text-left text-xs font-semibold hover:border-lime sm:text-sm">{q}</button>
                  ))
                : <button onClick={() => setText(SAMPLE_COMMENTARY)} className="rounded-full border border-line bg-bg2 px-3 py-1.5 text-left text-xs font-semibold hover:border-lime sm:text-sm">Try an example</button>}
            </div>
          </div>
        )}
        {chat.map((m) => <Bubble key={m.id} m={m} />)}
        {chatBusy && (
          <div className="flex" role="status" aria-label="MatchMind is typing">
            <div className="flex items-center gap-1.5 rounded-2xl border border-line bg-bg2 px-4 py-3">
              {[0, 1, 2].map((i) => <span key={i} className="typing-dot h-2 w-2 rounded-full bg-mute" />)}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {chat.length > 0 && mode === "ask" && (
        <div className="flex gap-2 overflow-x-auto px-4 pb-2">
          {suggestedQuestions(team).slice(0, 5).map((q) => (
            <button key={q} onClick={() => submit(q)} className="shrink-0 rounded-full border border-line px-3 py-1 text-xs font-semibold text-mute hover:border-lime hover:text-ink">{q}</button>
          ))}
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="flex items-end gap-2 border-t border-line p-3">
        <label htmlFor="chat-input" className="sr-only">{mode === "ask" ? "Your question" : "Commentary to simplify"}</label>
        <textarea
          id="chat-input" rows={mode === "simplify" ? 3 : 1} value={text} maxLength={800}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void submit(); } }}
          placeholder={mode === "ask" ? "Ask about the match, a rule or a player" : "Paste commentary here"}
          className="min-h-11 flex-1 resize-none rounded-xl border border-line bg-bg2 px-3 py-2.5 text-sm placeholder:text-mute"
        />
        <button type="submit" disabled={!text.trim() || chatBusy} aria-label="Send"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-lime text-bg disabled:opacity-40">
          <Send className="h-4 w-4" aria-hidden />
        </button>
      </form>
    </Card>
  );
}
