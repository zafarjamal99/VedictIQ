"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTheme } from "@/components/layout/theme-provider";
import type {
  DifficultyAnalyticsItem,
  TimeSeriesActivityPoint,
} from "@/types/platform";

function useChartPalette() {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  return {
    primary: isDark ? "#F5F5F5" : "#000000",
    secondary: isDark ? "#737373" : "#A3A3A3",
    grid: isDark ? "#242424" : "#E8E8E8",
    axis: isDark ? "#333333" : "#DADADA",
    tick: isDark ? "#909090" : "#757575",
    label: isDark ? "#F5F5F5" : "#000000",
    tooltipBg: isDark ? "#181818" : "#FFFFFF",
    tooltipBorder: isDark ? "#333333" : "#DADADA",
    tooltipText: isDark ? "#F5F5F5" : "#000000",
    warning: isDark ? "#FBBF24" : "#B45309",
    critical: isDark ? "#F87171" : "#DC2626",
  };
}

export function ActivityTimelineChart({
  data,
}: {
  data: TimeSeriesActivityPoint[];
}) {
  const p = useChartPalette();

  if (data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center rounded-[6px] border border-dashed border-[var(--border-standard)] text-xs text-[var(--text-muted)]">
        No recorded submissions or sessions yet.
      </div>
    );
  }

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
          <CartesianGrid stroke={p.grid} strokeDasharray="3 3" />
          <XAxis
            dataKey="date"
            tick={{ fill: p.tick, fontSize: 11 }}
            axisLine={{ stroke: p.axis }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: p.tick, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: p.tooltipBg,
              borderColor: p.tooltipBorder,
              borderRadius: "6px",
              color: p.tooltipText,
              fontSize: "12px",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "11px" }} />
          <Line
            type="monotone"
            dataKey="submissions"
            name="Submissions"
            stroke={p.secondary}
            strokeWidth={2}
            dot={{ r: 3 }}
          />
          <Line
            type="monotone"
            dataKey="accepted"
            name="Accepted"
            stroke={p.primary}
            strokeWidth={2}
            dot={{ r: 3 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DifficultyPerformanceChart({
  data,
}: {
  data: DifficultyAnalyticsItem[];
}) {
  const p = useChartPalette();
  const hasAny = data.some((d) => d.uniqueAttempted > 0);
  if (!hasAny) {
    return (
      <div className="h-56 flex items-center justify-center rounded-[6px] border border-dashed border-[var(--border-standard)] text-xs text-[var(--text-muted)]">
        No attempted problems across Easy, Medium, or Hard yet.
      </div>
    );
  }

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
          <CartesianGrid stroke={p.grid} strokeDasharray="3 3" />
          <XAxis
            dataKey="difficulty"
            tick={{ fill: p.label, fontSize: 12 }}
            axisLine={{ stroke: p.axis }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: p.tick, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: p.tooltipBg,
              borderColor: p.tooltipBorder,
              borderRadius: "6px",
              color: p.tooltipText,
              fontSize: "12px",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "11px" }} />
          <Bar
            dataKey="uniqueAttempted"
            name="Attempted"
            fill={p.secondary}
            radius={[4, 4, 0, 0]}
          />
          <Bar
            dataKey="uniqueSolved"
            name="Solved"
            fill={p.primary}
            radius={[4, 4, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function VerdictMistakesChart({
  data,
}: {
  data: { verdict: string; count: number }[];
}) {
  const p = useChartPalette();
  if (data.length === 0) {
    return (
      <div className="h-52 flex items-center justify-center rounded-[6px] border border-dashed border-[var(--border-standard)] text-xs text-[var(--text-muted)]">
        No non-accepted submission verdicts recorded.
      </div>
    );
  }

  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 16, bottom: 4 }}>
          <XAxis
            type="number"
            allowDecimals={false}
            tick={{ fill: p.tick, fontSize: 11 }}
          />
          <YAxis
            type="category"
            dataKey="verdict"
            width={136}
            tick={{ fill: p.label, fontSize: 11 }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: p.tooltipBg,
              borderColor: p.tooltipBorder,
              borderRadius: "6px",
              color: p.tooltipText,
              fontSize: "12px",
            }}
          />
          <Bar dataKey="count" name="Occurrences" radius={[0, 4, 4, 0]} barSize={16}>
            {data.map((entry) => (
              <Cell
                key={entry.verdict}
                fill={entry.verdict === "Wrong Answer" ? p.critical : p.warning}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
