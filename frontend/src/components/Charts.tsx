import { Area, AreaChart, Bar, CartesianGrid, ComposedChart, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from "recharts";
import type { OverSummary } from "../lib/analysis";

const AX = { stroke: "#94A3B8", fontSize: 11 } as const;
const tip = { contentStyle: { background: "#111827", border: "1px solid #263449", borderRadius: 12, fontSize: 12, color: "#F8FAFC" }, labelStyle: { color: "#94A3B8" } };

export function RunProgressionChart({ overs }: { overs: OverSummary[] }) {
  const data = overs.map((o) => ({ over: o.over, runs: o.runs, total: o.scoreAfter, wickets: o.wickets }));
  return (
    <div className="h-64 w-full sm:h-72" role="img" aria-label="Runs per over with total score progression and wickets">
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 10, right: 8, left: -14, bottom: 0 }}>
          <CartesianGrid stroke="#263449" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="over" {...AX} tickLine={false} />
          <YAxis yAxisId="l" {...AX} tickLine={false} axisLine={false} />
          <YAxis yAxisId="r" orientation="right" {...AX} tickLine={false} axisLine={false} />
          <Tooltip {...tip} formatter={(v, n) => [v, n === "runs" ? "Runs in over" : n === "total" ? "Total score" : "Wickets"]} labelFormatter={(l) => `Over ${l}`} />
          <Bar yAxisId="l" dataKey="runs" radius={[4, 4, 0, 0]}>
            {data.map((d) => <Cell key={d.over} fill={d.wickets > 0 ? "#F87171" : "#22D3EE"} />)}
          </Bar>
          <Line yAxisId="r" type="monotone" dataKey="total" stroke="#A3FF12" strokeWidth={2.5} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
      <p className="mt-1 flex gap-4 text-[11px] text-mute"><span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-cyan" />Runs in over</span><span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-danger" />Over with a wicket</span><span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-lime" />Total score</span></p>
    </div>
  );
}

export function RunRateChart({ overs }: { overs: OverSummary[] }) {
  const data = overs.filter((o) => !o.partial).map((o) => ({ over: o.over, crr: o.crrAfter, rrr: o.rrrAfter ?? undefined, over_rate: o.runs }));
  return (
    <div className="h-64 w-full sm:h-72" role="img" aria-label="Current run rate versus required run rate after each over">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 10, right: 8, left: -14, bottom: 0 }}>
          <CartesianGrid stroke="#263449" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="over" {...AX} tickLine={false} />
          <YAxis {...AX} tickLine={false} axisLine={false} />
          <Tooltip {...tip} formatter={(v, n) => [v, n === "crr" ? "Current rate" : "Required rate"]} labelFormatter={(l) => `After over ${l}`} />
          <Line type="monotone" dataKey="crr" stroke="#22D3EE" strokeWidth={2.5} dot={false} />
          <Line type="monotone" dataKey="rrr" stroke="#FBBF24" strokeWidth={2.5} dot={false} />
        </LineChart>
      </ResponsiveContainer>
      <p className="mt-1 flex gap-4 text-[11px] text-mute"><span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-cyan" />Current rate</span><span><span className="mr-1 inline-block h-2 w-2 rounded-sm bg-warn" />Required rate</span></p>
    </div>
  );
}

export function MomentumTimelineChart({ data }: { data: { label: string; score: number }[] }) {
  return (
    <div className="h-44 w-full" role="img" aria-label="Momentum indicator after each over">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
          <defs>
            <linearGradient id="mm" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#A3FF12" stopOpacity={0.35} /><stop offset="100%" stopColor="#A3FF12" stopOpacity={0} /></linearGradient>
          </defs>
          <CartesianGrid stroke="#263449" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" {...AX} tickLine={false} />
          <YAxis domain={[0, 100]} ticks={[0, 50, 100]} {...AX} tickLine={false} axisLine={false} />
          <ReferenceLine y={50} stroke="#94A3B8" strokeDasharray="4 4" />
          <Tooltip {...tip} formatter={(v) => [v, "Momentum"]} labelFormatter={(l) => `After ${l} overs`} />
          <Area type="monotone" dataKey="score" stroke="#A3FF12" strokeWidth={2.5} fill="url(#mm)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
