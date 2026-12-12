"use client";

import React from "react";
import dynamic from "next/dynamic";
import { AppShell } from "@/components/layout/app-shell";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useDashboardSnapshot } from "@/hooks/use-verdict-realtime";
import type { AuthenticatedDashboardSnapshot } from "@/lib/db/queries";

const ActivityTimelineChart = dynamic(
  () =>
    import("@/components/charts/analytics-charts").then(
      (m) => m.ActivityTimelineChart,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-56 animate-pulse rounded-[8px] bg-[var(--bg-elevated)]" />
    ),
  },
);

const DifficultyPerformanceChart = dynamic(
  () =>
    import("@/components/charts/analytics-charts").then(
      (m) => m.DifficultyPerformanceChart,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-56 animate-pulse rounded-[8px] bg-[var(--bg-elevated)]" />
    ),
  },
);

const VerdictMistakesChart = dynamic(
  () =>
    import("@/components/charts/analytics-charts").then(
      (m) => m.VerdictMistakesChart,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-52 animate-pulse rounded-[8px] bg-[var(--bg-elevated)]" />
    ),
  },
);

export function AnalyticsClient({
  initialSnapshot,
}: {
  initialSnapshot: AuthenticatedDashboardSnapshot;
}) {
  const { data: live } = useDashboardSnapshot(initialSnapshot.profile?.id);
  const snapshot = live ?? initialSnapshot;
  const { analytics } = snapshot;
  const ov = analytics.overview;

  return (
    <AppShell
      pageTitle="Performance Analytics"
      breadcrumbContext="Real-Time Database Telemetry"
    >
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 space-y-6">
        {/* Formula Provenance Strip */}
        <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs text-[var(--text-secondary)] space-y-1">
          {analytics.provenanceNotes.map((note, idx) => (
            <div key={idx}>• {note}</div>
          ))}
        </div>

        {/* Summary Metrics */}
        <div className="grid grid-cols-2 gap-6 border-y border-[var(--border-subtle)] py-6 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-[var(--border-subtle)]">
          <div className="lg:pr-6 space-y-1">
            <div className="text-xs text-[var(--text-muted)]">
              Problem success rate
            </div>
            <div className="font-mono text-3xl font-semibold tabular-nums text-[var(--text-primary)]">
              {ov.problemSuccessRate !== null ? `${ov.problemSuccessRate}%` : "N/A"}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              {ov.uniqueProblemsSolved} / {ov.uniqueProblemsAttempted} unique problems
            </div>
          </div>

          <div className="lg:px-6 space-y-1">
            <div className="text-xs text-[var(--text-muted)]">
              Submission acceptance
            </div>
            <div className="font-mono text-3xl font-semibold tabular-nums text-[var(--text-primary)]">
              {ov.submissionAcceptanceRate !== null
                ? `${ov.submissionAcceptanceRate}%`
                : "N/A"}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              {ov.acceptedSubmissions} / {ov.totalRecordedSubmissions} submissions
            </div>
          </div>

          <div className="lg:px-6 space-y-1">
            <div className="text-xs text-[var(--text-muted)]">
              Total practice time
            </div>
            <div className="font-mono text-3xl font-semibold tabular-nums text-[var(--text-primary)]">
              {Math.round(ov.totalActivePracticeSeconds / 60)}m
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              Measured across VerdictIQ sessions
            </div>
          </div>

          <div className="lg:pl-6 space-y-1">
            <div className="text-xs text-[var(--text-muted)]">
              Average solve time
            </div>
            <div className="font-mono text-3xl font-semibold tabular-nums text-[var(--text-primary)]">
              {ov.averageActiveSolveSeconds !== null
                ? `${Math.round(ov.averageActiveSolveSeconds / 60)}m ${ov.averageActiveSolveSeconds % 60}s`
                : "N/A"}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              {ov.eligibleSolveTimeSessionsCount} eligible completed session(s)
            </div>
          </div>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Daily Submission & Acceptance Trend
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Aggregated strictly from actual recorded submission timestamps.
                </p>
              </div>
            </CardHeader>
            <CardContent>
              <ActivityTimelineChart data={analytics.timeSeries} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Difficulty Breakdown (Easy / Medium / Hard)
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Unique attempted vs solved problems per difficulty tier.
                </p>
              </div>
            </CardHeader>
            <CardContent>
              <DifficultyPerformanceChart data={analytics.byDifficulty} />
            </CardContent>
          </Card>
        </div>

        {/* Difficulty Table + Mistakes Distribution */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Difficulty Metrics Table
              </h2>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] text-[11px] text-[var(--text-muted)]">
                      <th className="px-4 py-2.5">Difficulty</th>
                      <th className="px-4 py-2.5">Attempted</th>
                      <th className="px-4 py-2.5">Solved</th>
                      <th className="px-4 py-2.5">Success Rate</th>
                      <th className="px-4 py-2.5">Avg Solve Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] font-mono tabular-nums">
                    {analytics.byDifficulty.map((row) => (
                      <tr key={row.difficulty}>
                        <td className="px-4 py-3 font-sans font-medium text-[var(--text-primary)]">
                          {row.difficulty}
                        </td>
                        <td className="px-4 py-3">{row.uniqueAttempted}</td>
                        <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                          {row.uniqueSolved}
                        </td>
                        <td className="px-4 py-3">
                          {row.successRate !== null ? `${row.successRate}%` : "N/A"}
                        </td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">
                          {row.averageSolveSeconds !== null
                            ? `${Math.round(row.averageSolveSeconds / 60)}m ${row.averageSolveSeconds % 60}s`
                            : "N/A"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Non-Accepted Verdict Frequencies
              </h2>
            </CardHeader>
            <CardContent>
              <VerdictMistakesChart data={analytics.mistakesByVerdict} />
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
