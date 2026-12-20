"use client";

import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MatchResult } from "@/domain/simulation/types";

const AXIS = { stroke: "#a3b2bb", fontSize: 11 };
const tooltipStyle = {
  background: "#172a37",
  border: "1px solid rgb(245 240 231 / 0.12)",
  borderRadius: 6,
  color: "#f5f0e7",
  fontSize: 12,
};

export function WormChart({ result, nameA, nameB, colorB }: { result: MatchResult; nameA: string; nameB: string; colorB: string }) {
  const [i1, i2] = result.innings;
  const label = (side: "A" | "B") => (side === "A" ? nameA : nameB);
  const color = (side: "A" | "B") => (side === "A" ? "#d6ad68" : colorB);
  const data = Array.from({ length: 20 }, (_, over) => {
    const cum = (runs: number[]) => (over < runs.length ? runs.slice(0, over + 1).reduce((a, b) => a + b, 0) : null);
    return { over: over + 1, first: cum(i1.overRuns), second: cum(i2.overRuns) };
  });
  return (
    <figure className="surface p-4">
      <figcaption className="mb-3 font-heading text-sm font-bold">Run progression</figcaption>
      <div className="h-56" role="img" aria-label={`Cumulative runs by over: ${label(i1.battingSide)} ${i1.runs}, ${label(i2.battingSide)} ${i2.runs}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 5, right: 10, bottom: 0, left: -20 }}>
            <CartesianGrid stroke="rgb(245 240 231 / 0.06)" vertical={false} />
            <XAxis dataKey="over" tick={AXIS} tickLine={false} axisLine={false} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={tooltipStyle} labelFormatter={(o) => `Over ${o}`} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Line type="monotone" dataKey="first" name={label(i1.battingSide)} stroke={color(i1.battingSide)} strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} />
            <Line type="monotone" dataKey="second" name={label(i2.battingSide)} stroke={color(i2.battingSide)} strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

export function ManhattanChart({ result, nameA, nameB, colorB }: { result: MatchResult; nameA: string; nameB: string; colorB: string }) {
  const [i1, i2] = result.innings;
  const label = (side: "A" | "B") => (side === "A" ? nameA : nameB);
  const color = (side: "A" | "B") => (side === "A" ? "#d6ad68" : colorB);
  const data = Array.from({ length: 20 }, (_, over) => ({
    over: over + 1,
    first: i1.overRuns[over] ?? null,
    second: i2.overRuns[over] ?? null,
  }));
  return (
    <figure className="surface p-4">
      <figcaption className="mb-3 font-heading text-sm font-bold">Runs per over</figcaption>
      <div className="h-56" role="img" aria-label="Runs scored in each over by both teams">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 5, right: 10, bottom: 0, left: -20 }}>
            <CartesianGrid stroke="rgb(245 240 231 / 0.06)" vertical={false} />
            <XAxis dataKey="over" tick={AXIS} tickLine={false} axisLine={false} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip contentStyle={tooltipStyle} labelFormatter={(o) => `Over ${o}`} cursor={{ fill: "rgb(245 240 231 / 0.04)" }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="first" name={label(i1.battingSide)} fill={color(i1.battingSide)} radius={[2, 2, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="second" name={label(i2.battingSide)} fill={color(i2.battingSide)} radius={[2, 2, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
