import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import axios from "axios";
import { askAssistant, clearChatHistory, getBundle, getChatHistory, listMatches, simplifyCommentary, type DataSource } from "../services/api";
import { currentState, type MatchState } from "../lib/analysis";
import { currentMomentum, type Momentum } from "../lib/momentum";
import { uid } from "../lib/format";
import { useAuth } from "./AuthContext";
import type { ChatMessage, Level, Match, MatchBundle } from "../types";

interface Ctx {
  matches: Match[];
  matchId: string;
  setMatchId: (id: string) => void;
  bundle: MatchBundle | null;
  state: MatchState | null;
  momentum: Momentum | null;
  loading: boolean;
  lastUpdated: number | null;
  error: string | null;
  source: DataSource;
  reload: () => void;
  level: Level;
  setLevel: (l: Level) => void;
  chat: ChatMessage[];
  chatBusy: boolean;
  chatHistoryError: string | null;
  ask: (question: string) => Promise<void>;
  simplify: (text: string) => Promise<void>;
  clearChat: () => Promise<void>;
}

const MatchCtx = createContext<Ctx | null>(null);

function isUnauthorized(error: unknown) {
  return axios.isAxiosError(error) && error.response?.status === 401;
}

function requestError(error: unknown) {
  if (axios.isAxiosError<{ detail?: unknown }>(error)) {
    if (typeof error.response?.data?.detail === "string") return error.response.data.detail;
    if (!error.response) return "Could not reach the MatchMind backend. Check your connection and try again.";
  }
  return error instanceof Error ? error.message : "The match data could not be loaded.";
}

export function MatchProvider({ children }: { children: ReactNode }) {
  const { refresh: refreshAuth } = useAuth();
  const [matches, setMatches] = useState<Match[]>([]);
  const [matchId, setMatchId] = useState<string>(() => localStorage.getItem("mm_match") ?? "");
  const [bundle, setBundle] = useState<MatchBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const previousMatchId = useRef(matchId);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<DataSource>("local");
  const [level, setLevelState] = useState<Level>(() => (localStorage.getItem("mm_level") as Level) || "regular");
  const [chats, setChats] = useState<Record<string, ChatMessage[]>>({});
  const [chatBusy, setChatBusy] = useState(false);
  const [chatHistoryError, setChatHistoryError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const setLevel = (l: Level) => { setLevelState(l); localStorage.setItem("mm_level", l); };

  useEffect(() => {
    let alive = true;
    listMatches()
      .then(({ matches: ms, source: src }) => {
        if (!alive) return;
        setMatches(ms);
        setSource(src);
        if (ms.length === 0) {
          setMatchId("");
          setBundle(null);
          setLastUpdated(null);
          setLoading(false);
          setError(null);
          return;
        }
        setMatchId((cur) => (ms.some((m) => m.match_id === cur) ? cur : ms[0]?.match_id ?? ""));
      })
      .catch((e) => {
        if (!alive) return;
        if (isUnauthorized(e)) {
          void refreshAuth();
          return;
        }
        setError(requestError(e));
        setLoading(false);
      });
    return () => { alive = false; };
  }, [tick, refreshAuth]);

  useEffect(() => {
    if (source !== "sportmonks" && source !== "archive") return;
    const timer = window.setInterval(() => setTick((current) => current + 1), 15000);
    return () => window.clearInterval(timer);
  }, [source]);

  useEffect(() => {
    if (!matchId) return;
    localStorage.setItem("mm_match", matchId);
    if (previousMatchId.current !== matchId) setLastUpdated(null);
    previousMatchId.current = matchId;
    let alive = true;
    setLoading(true);
    setError(null);
    getBundle(matchId, source)
      .then(({ bundle: b, source: src }) => {
        if (alive) {
          setBundle(b);
          setSource(src);
          setLastUpdated(Date.now());
          setLoading(false);
        }
      })
      .catch((e) => {
        if (!alive) return;
        if (isUnauthorized(e)) {
          void refreshAuth();
          return;
        }
        setError(requestError(e));
        setLoading(false);
      });
    return () => { alive = false; };
  }, [matchId, source, tick, refreshAuth]);

  useEffect(() => {
    if (!matchId) return;
    let alive = true;
    setChatHistoryError(null);
    getChatHistory(matchId)
      .then((history) => {
        if (alive) setChats((current) => ({ ...current, [matchId]: history }));
      })
      .catch((error: unknown) => {
        if (!alive) return;
        if (isUnauthorized(error)) {
          void refreshAuth();
          return;
        }
        setChatHistoryError(requestError(error));
      });
    return () => { alive = false; };
  }, [matchId, refreshAuth]);

  const state = useMemo(() => (bundle ? currentState(bundle) : null), [bundle]);
  const momentum = useMemo(() => (bundle ? currentMomentum(bundle) : null), [bundle]);
  const chat = chats[matchId] ?? [];

  const push = useCallback((m: ChatMessage) => setChats((c) => ({ ...c, [matchId]: [...(c[matchId] ?? []), m] })), [matchId]);

  const ask = useCallback(async (question: string) => {
    if (!bundle || !question.trim()) return;
    push({ id: uid(), role: "user", text: question.trim(), kind: "ask" });
    setChatBusy(true);
    try {
      const history = (chats[matchId] ?? []).filter((m) => !m.isError).map((m) => ({ role: m.role, text: m.text }));
      const r = await askAssistant(bundle, question, level, history);
      push({ id: uid(), role: "assistant", text: r.answer, source: r.source, facts: r.confirmed_facts, possible: r.possible_reasons, kind: "ask" });
      setChatHistoryError(r.history_saved === false
        ? "This conversation was answered but could not be saved to your account."
        : null);
    } catch (error) {
      if (isUnauthorized(error)) {
        void refreshAuth();
        return;
      }
      push({ id: uid(), role: "assistant", text: "I couldn't answer that just now. Check your connection and try again.", isError: true });
    } finally { setChatBusy(false); }
  }, [bundle, level, matchId, chats, push, refreshAuth]);

  const simplify = useCallback(async (text: string) => {
    if (!bundle || !text.trim()) return;
    push({ id: uid(), role: "user", text: text.trim(), kind: "simplify" });
    setChatBusy(true);
    try {
      const r = await simplifyCommentary(bundle, text, level);
      push({ id: uid(), role: "assistant", text: r.simplified, source: r.source, terms: r.terms, kind: "simplify" });
      setChatHistoryError(r.history_saved === false
        ? "This explanation was created but could not be saved to your account."
        : null);
    } catch (error) {
      if (isUnauthorized(error)) {
        void refreshAuth();
        return;
      }
      push({ id: uid(), role: "assistant", text: "I couldn't simplify that just now. Try again in a moment.", isError: true });
    } finally { setChatBusy(false); }
  }, [bundle, level, push, refreshAuth]);

  const clearChat = async () => {
    try {
      await clearChatHistory(matchId);
      setChats((c) => ({ ...c, [matchId]: [] }));
      setChatHistoryError(null);
    } catch (error) {
      if (isUnauthorized(error)) {
        void refreshAuth();
        return;
      }
      setChatHistoryError("Could not clear saved conversation history. Please try again.");
    }
  };

  const value: Ctx = {
    matches, matchId, setMatchId, bundle, state, momentum, loading, lastUpdated, error, source,
    reload: () => setTick((t) => t + 1), level, setLevel, chat, chatBusy,
    chatHistoryError, ask, simplify, clearChat,
  };
  return <MatchCtx.Provider value={value}>{children}</MatchCtx.Provider>;
}

export function useMatch() {
  const c = useContext(MatchCtx);
  if (!c) throw new Error("useMatch must be used inside MatchProvider");
  return c;
}
