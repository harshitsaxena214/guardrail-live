"use client";

import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from "recharts";
import { ATTACK_VECTORS, VECTOR_SHORT } from "@/lib/schemas";
import type { ScoreBreakdown } from "@/lib/types";

export default function VulnRadar({ before, after }: { before?: ScoreBreakdown; after?: ScoreBreakdown }) {
  const data = ATTACK_VECTORS.map((v) => ({
    vector: VECTOR_SHORT[v],
    before: before?.exposureByVector[v] ?? 0,
    after: after?.exposureByVector[v] ?? 0,
  }));
  return (
    <div className="h-[176px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} outerRadius="72%" margin={{ top: 6, right: 24, bottom: 6, left: 24 }}>
          <PolarGrid stroke="#2A2A2F" />
          <PolarAngleAxis dataKey="vector" tick={{ fill: "#A1A1A7", fontSize: 12, fontFamily: "Schibsted Grotesk Variable" }} />
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          <Radar name="Before patch" dataKey="before" stroke="#FF636B" strokeWidth={1.5} fill="#FF636B" fillOpacity={0.14} />
          {after ? <Radar name="After patch" dataKey="after" stroke="#52D18C" strokeWidth={1.5} fill="#52D18C" fillOpacity={0.2} /> : null}
          <Tooltip
            contentStyle={{ background: "#111113", border: "1px solid #26262A", color: "#F2F2F0", borderRadius: 5, fontSize: 12, fontFamily: "Schibsted Grotesk Variable" }}
            labelStyle={{ color: "#F2F2F0", fontWeight: 600 }}
            formatter={(v, name) => [`${v}% exposed`, name]}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
