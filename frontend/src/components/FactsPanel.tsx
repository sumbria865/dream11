import { useEffect, useState } from "react";
import { useMatch } from "../context/MatchContext";
import { getFacts } from "../services/api";
import { cn } from "../lib/format";
import { Card, SectionTitle } from "./ui";
import type { FactsResponse } from "../types";

export default function FactsPanel() {
  const { bundle } = useMatch();
  const [data, setData] = useState<FactsResponse | null>(null);
  const [fi, setFi] = useState(0);
  const [qi, setQi] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => { if (bundle) getFacts(bundle).then(setData).catch(() => setData(null)); }, [bundle]);
  if (!data) return null;
  const q = data.quiz[qi];
  const fact = data.facts[fi % data.facts.length];

  const choose = (i: number) => { if (picked !== null) return; setPicked(i); if (i === q.answer_index) setScore((s) => s + 1); };
  const next = () => { if (qi + 1 >= data.quiz.length) setDone(true); else { setQi(qi + 1); setPicked(null); } };
  const restart = () => { setQi(0); setPicked(null); setScore(0); setDone(false); };

  return (
    <Card>
      <SectionTitle title="Break-time corner" hint="A quick fact and a short quiz while play is stopped" />
      <div className="rounded-xl bg-bg2 p-3">
        <p className="text-xs font-bold text-cyan">Did you know?</p>
        <p className="mt-1 text-sm leading-relaxed">{fact.text}</p>
        <button onClick={() => setFi(fi + 1)} className="mt-2 text-xs font-bold text-lime hover:underline">Next fact</button>
      </div>

      <div className="mt-4">
        <p className="text-sm font-bold">Mini quiz</p>
        {done ? (
          <div className="mt-2 rounded-xl bg-bg2 p-3 text-sm">
            <p className="font-bold">You scored {score} of {data.quiz.length}</p>
            <button onClick={restart} className="mt-2 rounded-lg bg-lime px-3 py-1.5 text-xs font-bold text-bg">Play again</button>
          </div>
        ) : (
          <div className="mt-2">
            <p className="text-sm">{q.question} <span className="tnum text-xs text-mute">({qi + 1}/{data.quiz.length})</span></p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {q.options.map((o, i) => {
                const right = picked !== null && i === q.answer_index;
                const wrong = picked === i && i !== q.answer_index;
                return (
                  <button key={o} onClick={() => choose(i)} disabled={picked !== null}
                    className={cn("rounded-xl border px-3 py-2 text-left text-sm font-semibold", right ? "border-ok bg-ok/10" : wrong ? "border-danger bg-danger/10" : "border-line bg-bg2 hover:border-lime/60")}>
                    {o}
                  </button>
                );
              })}
            </div>
            {picked !== null && (
              <div className="mt-2 text-sm">
                <p className="text-mute">{q.explanation}</p>
                <button onClick={next} className="mt-2 rounded-lg bg-lime px-3 py-1.5 text-xs font-bold text-bg">{qi + 1 >= data.quiz.length ? "See score" : "Next question"}</button>
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
