import { useMemo, useState } from "react";
import { Search, Swords } from "lucide-react";
import PlayerCard from "../components/PlayerCard";
import { Disclosure, EmptyState } from "../components/ui";
import { useMatch } from "../context/MatchContext";
import { cn } from "../lib/format";
import type { Player } from "../types";

type PlayerGroup = "all" | "bat" | "bowl";
const PLAYER_ROLES = [
  ["all", "All roles"],
  ["batter", "Batters"],
  ["bowler", "Bowlers"],
  ["all-rounder", "All-rounders"],
  ["wicketkeeper", "Wicketkeepers"],
] as const;

type PlayerRoleFilter = typeof PLAYER_ROLES[number][0];

function matchesRole(player: Player, filter: PlayerRoleFilter) {
  if (filter === "all") return true;
  const role = player.role.toLowerCase();
  if (filter === "wicketkeeper") return /wicket.?keeper|keeper/.test(role);
  if (filter === "all-rounder") return /all.?rounder/.test(role) || Boolean(player.batting && player.bowling);
  if (filter === "batter") {
    return /batter|batsman/.test(role) || Boolean(player.batting && !player.bowling);
  }
  return /bowler/.test(role) || Boolean(player.bowling && !player.batting);
}

function CompareStat({ label, a, b, fmt = (n: number) => String(n) }: {
  label: string;
  a: number;
  b: number;
  fmt?: (n: number) => string;
}) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl bg-bg2 px-3 py-3">
      <span className="tnum text-left text-lg font-extrabold text-lime">{fmt(a)}</span>
      <span className="text-center text-[11px] font-semibold text-mute">{label}</span>
      <span className="tnum text-right text-lg font-extrabold text-cyan">{fmt(b)}</span>
    </div>
  );
}

export default function Players() {
  const { bundle } = useMatch();
  const [group, setGroup] = useState<PlayerGroup>("all");
  const [expandedPlayer, setExpandedPlayer] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedTeam, setSelectedTeam] = useState("all");
  const [selectedRole, setSelectedRole] = useState<PlayerRoleFilter>("all");
  const [aName, setA] = useState("");
  const [bName, setB] = useState("");
  const [matchupBatter, setMatchupBatter] = useState("");
  const [matchupBowler, setMatchupBowler] = useState("");
  const battingTeamShort = bundle?.match.team_batting.short;
  const bowlingTeamShort = bundle?.match.team_bowling.short;
  const batters = useMemo(
    () => (bundle?.players ?? [])
      .filter((player) => player.team === battingTeamShort && player.batting)
      .sort((a, b) => (a.batting?.batting_position ?? 99) - (b.batting?.batting_position ?? 99)),
    [bundle, battingTeamShort],
  );
  const bowlers = useMemo(
    () => (bundle?.players ?? [])
      .filter((player) => player.team === bowlingTeamShort && player.bowling)
      .sort((a, b) => (b.bowling?.wickets ?? 0) - (a.bowling?.wickets ?? 0)),
    [bundle, bowlingTeamShort],
  );
  const allPlayers = bundle?.players ?? [];
  const visiblePlayers = useMemo(() => {
    const sourcePlayers = group === "all" ? allPlayers : group === "bat" ? batters : bowlers;
    const query = search.trim().toLowerCase();
    return sourcePlayers.filter((player) => {
      const matchesSearch = !query
        || `${player.name} ${player.team} ${player.role}`.toLowerCase().includes(query);
      return matchesSearch
        && (selectedTeam === "all" || player.team === selectedTeam)
        && matchesRole(player, selectedRole);
    });
  }, [allPlayers, batters, bowlers, group, search, selectedRole, selectedTeam]);
  if (!bundle) return null;

  const battingTeam = bundle.match.team_batting;
  const bowlingTeam = bundle.match.team_bowling;
  const notOut = batters.filter((player) => player.batting?.status === "not_out");
  const a = batters.find((player) => player.name === (aName || notOut[0]?.name)) ?? batters[0];
  const b = batters.find((player) => player.name === (bName || notOut[1]?.name)) ?? batters[1];
  const duelBatters = [...new Set(bundle.deliveries.map((delivery) => delivery.batter))];
  const duelBowlers = [...new Set(bundle.deliveries.map((delivery) => delivery.bowler))];
  const selectedBatter = duelBatters.includes(matchupBatter) ? matchupBatter : duelBatters[0] ?? "";
  const selectedBowler = duelBowlers.includes(matchupBowler) ? matchupBowler : duelBowlers[0] ?? "";
  const duelDeliveries = bundle.deliveries.filter(
    (delivery) => delivery.batter === selectedBatter && delivery.bowler === selectedBowler,
  );
  const duelStats = {
    balls: duelDeliveries.filter((delivery) => delivery.extra_type !== "wide").length,
    runs: duelDeliveries.reduce((sum, delivery) => sum + delivery.runs_bat, 0),
    boundaries: duelDeliveries.filter((delivery) => delivery.runs_bat === 4 || delivery.runs_bat === 6).length,
    wickets: duelDeliveries.filter(
      (delivery) => delivery.wicket && delivery.wicket.kind !== "run_out",
    ).length,
  };

  const selectPlayer = (player: Player) => {
    setExpandedPlayer((current) => current === player.player_id ? null : player.player_id);
  };

  return (
    <div className="space-y-5">
      <header>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-lime">Match centre</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">Match players</h1>
            <p className="mt-1 text-sm text-mute">Search the selected match roster and compare its scorecard figures.</p>
          </div>
          <span className="rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold text-mute">
            {bundle.match.demo_mode ? "Sample match" : "Match stats"}
          </span>
        </div>
      </header>

      <section aria-label="Match players">
        <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Player group">
          {([
            ["all", "All players"],
            ["bat", `Batting · ${battingTeam.short}`],
            ["bowl", `Bowling · ${bowlingTeam.short}`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={group === key}
              onClick={() => {
                setGroup(key);
                setExpandedPlayer(null);
              }}
              className={cn(
                "rounded-xl border px-4 py-2 text-sm font-bold transition-colors",
                group === key
                  ? "border-lime bg-lime text-bg"
                  : "border-line bg-card text-mute hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(12rem,1fr)_minmax(9rem,0.65fr)_minmax(9rem,0.65fr)]">
          <label className="relative block">
            <span className="sr-only">Search players</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mute" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setExpandedPlayer(null);
              }}
              placeholder="Search name or role"
              className="min-h-11 w-full rounded-xl border border-line bg-bg2 py-2 pl-9 pr-3 text-sm text-ink placeholder:text-mute"
            />
          </label>
          <label>
            <span className="sr-only">Filter by team</span>
            <select
              value={selectedTeam}
              onChange={(event) => {
                setSelectedTeam(event.target.value);
                setExpandedPlayer(null);
              }}
              className="w-full rounded-xl border border-line bg-bg2 px-3 py-2 text-sm text-ink"
            >
              <option value="all">All teams</option>
              {[...new Set(allPlayers.map((player) => player.team))].filter(Boolean).map((team) => (
                <option key={team} value={team}>
                  {team === battingTeam.short ? battingTeam.name : team === bowlingTeam.short ? bowlingTeam.name : team}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Filter by role</span>
            <select
              value={selectedRole}
              onChange={(event) => {
                const nextRole = PLAYER_ROLES.find(([value]) => value === event.target.value)?.[0];
                if (nextRole) setSelectedRole(nextRole);
                setExpandedPlayer(null);
              }}
              className="w-full rounded-xl border border-line bg-bg2 px-3 py-2 text-sm text-ink"
            >
              {PLAYER_ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>

        {visiblePlayers.length === 0 ? (
          <EmptyState
            title={allPlayers.length === 0 ? "No players available" : "No players match these filters"}
            body={allPlayers.length === 0
              ? "Player details aren’t available for this match."
              : "Try another search, team or role."}
          />
        ) : (
          <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visiblePlayers.map((player) => (
              <PlayerCard
                key={player.player_id}
                player={player}
                selected={expandedPlayer === player.player_id}
                onSelect={() => selectPlayer(player)}
              />
            ))}
          </div>
        )}
      </section>

      {a && b && a !== b && (
        <Disclosure title={<>Compare two batters <span className="ml-2 text-xs font-normal text-mute">Optional</span></>}>
          <div className="p-4">
            <div className="mb-4 grid grid-cols-2 gap-2">
              <label className="sr-only" htmlFor="compare-batter-a">First batter</label>
              <select
                id="compare-batter-a"
                value={(batters.find((player) => player.name === aName) ?? a).name}
                onChange={(event) => setA(event.target.value)}
                className="w-full rounded-xl border border-line bg-bg2 px-2 py-2 text-sm font-bold text-lime"
              >
                {batters.map((player) => <option key={player.name} value={player.name}>{player.name}</option>)}
              </select>
              <label className="sr-only" htmlFor="compare-batter-b">Second batter</label>
              <select
                id="compare-batter-b"
                value={(batters.find((player) => player.name === bName) ?? b).name}
                onChange={(event) => setB(event.target.value)}
                className="w-full rounded-xl border border-line bg-bg2 px-2 py-2 text-sm font-bold text-cyan"
              >
                {batters.map((player) => <option key={player.name} value={player.name}>{player.name}</option>)}
              </select>
            </div>
            <div className="mb-3 grid grid-cols-2 gap-2 text-[11px] font-semibold">
              <span className="truncate text-lime">● {a.name}</span>
              <span className="truncate text-right text-cyan">{b.name} ●</span>
            </div>
            {(aName || notOut[0]?.name) !== (bName || notOut[1]?.name) && (
              <div className="grid gap-2 sm:grid-cols-2">
                <CompareStat label="Runs" a={a.batting?.runs ?? 0} b={b.batting?.runs ?? 0} />
                <CompareStat label="Balls" a={a.batting?.balls ?? 0} b={b.batting?.balls ?? 0} />
                <CompareStat label="Scoring speed" a={a.batting?.strike_rate ?? 0} b={b.batting?.strike_rate ?? 0} fmt={(n) => n.toFixed(1)} />
                <CompareStat label="Fours" a={a.batting?.fours ?? 0} b={b.batting?.fours ?? 0} />
                <CompareStat label="Sixes" a={a.batting?.sixes ?? 0} b={b.batting?.sixes ?? 0} />
              </div>
            )}
          </div>
        </Disclosure>
      )}

      {duelBatters.length > 0 && duelBowlers.length > 0 && (
        <Disclosure title={<><Swords className="h-4 w-4 text-lime" aria-hidden /> Batter vs bowler <span className="text-xs font-normal text-mute">This match only</span></>}>
          <div className="p-4">
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-mute">Batter</span>
                <select
                  value={selectedBatter}
                  onChange={(event) => setMatchupBatter(event.target.value)}
                  className="w-full rounded-xl border border-line bg-bg2 px-3 py-2.5 text-sm font-bold text-lime"
                >
                  {duelBatters.map((name) => <option key={name}>{name}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-mute">Bowler</span>
                <select
                  value={selectedBowler}
                  onChange={(event) => setMatchupBowler(event.target.value)}
                  className="w-full rounded-xl border border-line bg-bg2 px-3 py-2.5 text-sm font-bold text-cyan"
                >
                  {duelBowlers.map((name) => <option key={name}>{name}</option>)}
                </select>
              </label>
            </div>
            {duelDeliveries.length === 0 ? (
              <p className="mt-4 rounded-xl bg-bg2 p-3 text-sm text-mute">No deliveries between these players in this innings.</p>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <CompareFact label="Runs off bat" value={duelStats.runs} />
                <CompareFact label="Balls faced" value={duelStats.balls} />
                <CompareFact label="Boundaries" value={duelStats.boundaries} />
                <CompareFact label="Bowler wickets" value={duelStats.wickets} />
              </div>
            )}
            <p className="mt-3 text-[11px] leading-relaxed text-mute">
              Calculated from deliveries in this match only. Career and historical matchup figures are not included.
            </p>
          </div>
        </Disclosure>
      )}
    </div>
  );
}

function CompareFact({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-bg2 px-3 py-3">
      <p className="text-[11px] text-mute">{label}</p>
      <p className="tnum mt-1 text-xl font-extrabold">{value}</p>
    </div>
  );
}
