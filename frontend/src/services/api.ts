// Match data may fall back to local demo content on non-auth backend errors.
// Authentication is handled separately and never falls back to a local account.
import axios from "axios";
import demoFile from "../data/demo_matches.json";
import factsFile from "../data/cricket_facts.json";
import {
  CATCHUP_OPTIONS, localAsk, localCatchup, localSimplify, localSummary, type CatchupKey,
} from "../lib/localAssistant";
import { uid } from "../lib/format";
import type {
  AskResponse, CatchupResponse, ChatMessage, DemoFile, FactsResponse, Level, Match, MatchBundle, SimplifyResponse, SummaryResponse, WinProbabilityResponse,
} from "../types";

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
const http = BASE ? axios.create({
  baseURL: BASE.replace(/\/$/, ""),
  timeout: 20000,
  withCredentials: true,
}) : null;
const demo = demoFile as unknown as DemoFile;

export type DataSource = "api" | "local" | "offline" | "sportmonks" | "archive";
export const backendConfigured = Boolean(http);

function preserveHttpFailure(error: unknown) {
  if (axios.isAxiosError(error) && error.response && error.response.status >= 400) throw error;
}

const localBundle = (id: string): MatchBundle => {
  const b = demo.bundles.find((x) => x.match.match_id === id);
  if (!b) throw new Error(`Unknown match: ${id}`);
  return b;
};

const isLocalMatch = (id: string) => demo.bundles.some((bundle) => bundle.match.match_id === id);

export async function listMatches(): Promise<{ matches: Match[]; source: DataSource }> {
  if (http) {
    try {
      const { data } = await http.get<{ matches: Match[]; source?: string }>("/matches");
      if (data.source === "sportmonks" && data.matches.length === 0) {
        return { matches: demo.bundles.map((bundle) => bundle.match), source: "archive" };
      }
      return {
        matches: data.matches,
        source: data.source === "sportmonks" ? "sportmonks" : "api",
      };
    } catch (error) {
      preserveHttpFailure(error);
      if (axios.isAxiosError(error) && !error.response) {
        return { matches: demo.bundles.map((bundle) => bundle.match), source: "offline" };
      }
      throw error;
    }
  }
  return { matches: demo.bundles.map((b) => b.match), source: "local" };
}

export async function getBundle(id: string, requestedSource?: DataSource): Promise<{ bundle: MatchBundle; source: DataSource }> {
  if (isLocalMatch(id) && (!http || requestedSource === "local" || requestedSource === "offline" || requestedSource === "archive")) {
    return {
      bundle: localBundle(id),
      source: requestedSource === "archive" ? "archive" : requestedSource === "offline" ? "offline" : "local",
    };
  }
  if (http) {
    try {
      const [m, sc, pl, ev] = await Promise.all([
        http.get(`/matches/${id}`),
        http.get(`/matches/${id}/scorecard`),
        http.get(`/matches/${id}/players`),
        http.get(`/matches/${id}/events`),
      ]);
      return {
        bundle: { match: m.data.match, deliveries: sc.data.deliveries, partnerships: sc.data.partnerships, players: pl.data.players, events: ev.data.events },
        source: m.data.match?.demo_mode === false ? "sportmonks" : "api",
      };
    } catch (error) { preserveHttpFailure(error); }
  }
  return { bundle: localBundle(id), source: "local" };
}

export async function askAssistant(b: MatchBundle, question: string, level: Level, history: { role: "user" | "assistant"; text: string }[]): Promise<AskResponse> {
  if (http) {
    const { data } = await http.post<AskResponse>("/assistant/ask", { match_id: b.match.match_id, question, level, history: history.slice(-6) });
    return data;
  }
  await new Promise((r) => setTimeout(r, 450)); // lets the typing indicator show
  return localAsk(b, question, level);
}

export async function simplifyCommentary(b: MatchBundle, commentary: string, level: Level): Promise<SimplifyResponse> {
  if (http) {
    const { data } = await http.post<SimplifyResponse>("/assistant/simplify-commentary", { match_id: b.match.match_id, commentary, level });
    return data;
  }
  await new Promise((r) => setTimeout(r, 400));
  return localSimplify(b, commentary, level);
}

export async function getCatchup(b: MatchBundle, key: CatchupKey, level: Level): Promise<CatchupResponse> {
  if (http && !b.match.demo_mode) {
    try {
      const { data } = await http.get<CatchupResponse>(`/matches/${b.match.match_id}/catchup`, { params: { window: key, level } });
      return data;
    } catch (error) { preserveHttpFailure(error); }
  }
  return localCatchup(b, key, level);
}

export async function getSummary(b: MatchBundle, level: Level): Promise<SummaryResponse> {
  if (http && !b.match.demo_mode) {
    try {
      const { data } = await http.post<SummaryResponse>("/assistant/summarize", { match_id: b.match.match_id, scope: "match", level });
      return data;
    } catch (error) { preserveHttpFailure(error); }
  }
  return localSummary(b, level);
}

export async function getFacts(b: MatchBundle): Promise<FactsResponse> {
  if (http && !b.match.demo_mode) {
    try {
      const { data } = await http.get<FactsResponse>(`/matches/${b.match.match_id}/facts`);
      return data;
    } catch (error) { preserveHttpFailure(error); }
  }
  return { facts: factsFile.facts, quiz: factsFile.quiz };
}

export async function getChatHistory(matchId: string): Promise<ChatMessage[]> {
  if (!http) return [];
  const { data } = await http.get<{ messages: ChatMessage[] }>("/assistant/history", {
    params: { match_id: matchId },
  });
  return data.messages.map((message) => ({
    ...message,
    id: uid(),
  }));
}

export async function clearChatHistory(matchId: string): Promise<void> {
  if (!http) return;
  await http.delete("/assistant/history", { params: { match_id: matchId } });
}

export async function getWinProbability(matchId: string): Promise<WinProbabilityResponse> {
  if (!http) throw new Error("Connect to the backend to request a win-probability estimate.");
  try {
    const { data } = await http.get<WinProbabilityResponse>(`/matches/${matchId}/win-probability`);
    return data;
  } catch (error) {
    if (axios.isAxiosError<{ detail?: unknown }>(error) && typeof error.response?.data?.detail === "string") {
      throw new Error(error.response.data.detail);
    }
    throw error;
  }
}

export { CATCHUP_OPTIONS };
