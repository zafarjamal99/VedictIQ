"use client";

import React from "react";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTheme } from "@/components/layout/theme-provider";
import type { DifficultyFactor } from "@/types/audit";

export function DifficultyFactorsChart({ factors }: { factors: DifficultyFactor[] }) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const barFillPrimary = isDark ? "#F5F5F5" : "#000000";
  const barFillAlt = isDark ? "#737373" : "#757575";

  if (!factors.length) {
    return (
      <p className="text-sm text-[var(--text-muted)]">
        Factor breakdown is unavailable for insufficient problem inputs.
      </p>
    );
  }

  const data = factors.map((f) => ({
    name: `${f.label.split(" ")[0]} (${Math.round(f.weight * 100)}%)`,
    score: f.score,
  }));

  return (
    <div className="space-y-2">
      <div className="h-44 w-full" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 4 }}>
            <XAxis
              type="number"
              domain={[0, 100]}
              tick={{ fill: isDark ? "#909090" : "#757575", fontSize: 11 }}
              axisLine={{ stroke: isDark ? "#333333" : "#DADADA" }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={130}
              tick={{ fill: isDark ? "#F5F5F5" : "#000000", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)" }}
              contentStyle={{
                backgroundColor: isDark ? "#181818" : "#FFFFFF",
                borderColor: isDark ? "#333333" : "#DADADA",
                borderRadius: "6px",
                color: isDark ? "#F5F5F5" : "#000000",
                fontSize: "12px",
              }}
              formatter={(value) => [`${String(value ?? 0)} / 100`, "Index"]}
            />
            <Bar dataKey="score" radius={[0, 4, 4, 0]} barSize={14}>
              {data.map((entry, idx) => (
                <Cell
                  key={entry.name}
                  fill={idx % 2 === 0 ? barFillPrimary : barFillAlt}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="sr-only">
        Difficulty factor breakdown:
        {factors.map((f) => `${f.label} (${Math.round(f.weight * 100)}%): ${f.score}/100`).join("; ")}
      </div>
    </div>
  );
}

export function SeverityBarChart({
  critical,
  warning,
  info,
}: {
  critical: number;
  warning: number;
  info: number;
}) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const data = [
    { name: "Critical", count: critical, color: isDark ? "#F87171" : "#DC2626" },
    { name: "Warning", count: warning, color: isDark ? "#FBBF24" : "#B45309" },
    { name: "Info", count: info, color: isDark ? "#909090" : "#545454" },
  ];

  return (
    <div>
      <div className="h-36 w-full" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
            <XAxis
              dataKey="name"
              tick={{ fill: isDark ? "#B3B3B3" : "#545454", fontSize: 12 }}
              axisLine={{ stroke: isDark ? "#333333" : "#DADADA" }}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: isDark ? "#909090" : "#757575", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)" }}
              contentStyle={{
                backgroundColor: isDark ? "#181818" : "#FFFFFF",
                borderColor: isDark ? "#333333" : "#DADADA",
                borderRadius: "6px",
                color: isDark ? "#F5F5F5" : "#000000",
                fontSize: "12px",
              }}
            />
            <Bar dataKey="count" radius={[4, 4, 0, 0]} barSize={32}>
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="sr-only">
        Findings by severity: {critical} critical, {warning} warnings, {info} informational.
      </div>
    </div>
  );
}
