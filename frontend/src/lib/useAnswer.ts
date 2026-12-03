import { useEffect, useState } from "react";
import { askAssistant } from "../services/api";
import type { AskResponse, Level, MatchBundle } from "../types";

/** Fetches one assistant answer for a fixed question whenever the match or level changes. */
export function useAnswer(bundle: MatchBundle | null, question: string, level: Level) {
  const [data, setData] = useState<AskResponse | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!bundle) return;
    let alive = true;
    setLoading(true);
    askAssistant(bundle, question, level, [])
      .then((r) => { if (alive) setData(r); })
      .catch(() => { if (alive) setData(null); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [bundle, question, level]);
  return { data, loading };
}
