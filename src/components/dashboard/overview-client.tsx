"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink, Timer } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, ReadinessBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useDashboardSnapshot } from "@/hooks/use-verdict-realtime";
import type { AuthenticatedDashboardSnapshot } from "@/lib/db/queries";
import { formatTimestamp } from "@/lib/utils";

interface AIAnalysisData {
  summary: string;
  insights: {
    area: string;
    observation: string;
    supportingEvidence: string;
    nextAction: string;
  }[];
}

export function OverviewClient({
  initialSnapshot,
}: {
  initialSnapshot: AuthenticatedDashboardSnapshot;
}) {
  const userId = initialSnapshot.profile?.id;
  const { data: liveSnapshot } = useDashboardSnapshot(userId);
  const snapshot = liveSnapshot ?? initialSnapshot;

  const [aiAnalysis, setAiAnalysis] = useState<{
    model: string;
    data: AIAnalysisData;
  } | null>(null);
  const [loadingAI, setLoadingAI] = useState(false);

  const {
    profile,
    userEmail,
    analytics,
    recentSubmissions,
    recentAudits,
    recommendations,
  } = snapshot;

  const displayName =
    profile?.full_name?.trim() || userEmail || "Problem Setter";
  const ov = analytics.overview;
  const hasAnyActivity =
    ov.uniqueProblemsAttempted > 0 || ov.totalRecordedSubmissions > 0;

  const handleGenerateInsights = async () => {
    setLoadingAI(true);
    try {
      const res = await fetch("/api/analysis/performance", { method: "POST" });
      const body = await res.json();
      if (!res.ok) {
        toast.error(body.error || "Unable to generate AI performance insights.");
        return;
      }
      setAiAnalysis({ model: body.model, data: body.analysis });
      toast.success("Performance analysis ready.");
    } catch {
      toast.error("Failed to request AI performance analysis.");
    } finally {
      setLoadingAI(false);
    }
  };

  return (
    <AppShell
      pageTitle="Overview"
      headerActions={
        <div className="flex items-center gap-2">
          <Link href="/problems">
            <Button variant="outline" size="sm">
              Problem Explorer
            </Button>
          </Link>
          <Link href="/workspace">
            <Button variant="primary" size="sm">
              Problem Auditor
            </Button>
          </Link>
        </div>
      }
    >
      <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-8 space-y-10">
        {/* Welcome Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[var(--border-subtle)] pb-6">
          <div className="space-y-1.5">
            <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
              Welcome back, {displayName}.
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              {hasAnyActivity
                ? `${ov.uniqueProblemsSolved} unique problem(s) solved across ${ov.totalRecordedSubmissions} recorded submission(s) and ${ov.completedAudits} audit(s).`
                : "Your activity metrics update automatically as you solve problems, record practice sessions, or audit problem sets."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasAnyActivity && (
              <Button
                variant="outline"
                size="sm"
                loading={loadingAI}
                onClick={handleGenerateInsights}
              >
                Analyze Performance
              </Button>
            )}
            <Link href="/practice">
              <Button variant="primary" size="sm">
                Start Practice
              </Button>
            </Link>
          </div>
        </div>

        {/* Typography-First Hairline-Separated Metrics */}
        <section
          aria-label="Key Performance Metrics"
          className="grid grid-cols-2 gap-6 border-b border-[var(--border-subtle)] pb-8 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-[var(--border-subtle)]"
        >
          <div className="lg:pr-8 space-y-1">
            <div className="text-xs text-[var(--text-muted)]">Problems solved</div>
            <div className="font-mono text-3xl font-semibold tabular-nums text-[var(--text-primary)]">
              {ov.uniqueProblemsSolved}
            </div>
            <div className="text-xs text-[var(--text-secondary)]">
              {ov.uniqueProblemsAttempted} unique attempted
            </div>
          </div>

          <div className="lg:px-8 space-y-1">
            <div className="text-xs text-[var(--text-muted)]">Acceptance rate</div>
            <div className="font-mono text-3xl font-semibold tabular-nums text-[var(--text-primary)]">
              {ov.submissionAcceptanceRate !== null
                ? `${ov.submissionAcceptanceRate}%`
                : "—"}
            </div>
            <div className="text-xs text-[var(--text-secondary)]">
              {ov.acceptedSubmissions} / {ov.totalRecordedSubmissions} submissions
            </div>
          </div>

          <div className="lg:px-8 space-y-1">
            <div className="text-xs text-[var(--text-muted)]">Practice time</div>
            <div className="font-mono text-3xl font-semibold tabular-nums text-[var(--text-primary)]">
              {Math.round(ov.totalActivePracticeSeconds / 60)}m
            </div>
            <div className="text-xs text-[var(--text-secondary)]">
              {ov.averageActiveSolveSeconds !== null
                ? `Avg ${Math.round(ov.averageActiveSolveSeconds / 60)}m / solve`
                : "No timed solves yet"}
            </div>
          </div>

          <div className="lg:pl-8 space-y-1">
            <div className="text-xs text-[var(--text-muted)]">Current streak</div>
            <div className="font-mono text-3xl font-semibold tabular-nums text-[var(--text-primary)]">
              {ov.currentPracticeStreakDays}d
            </div>
            <div className="text-xs text-[var(--text-secondary)]">
              Longest: {ov.longestPracticeStreakDays} day(s)
            </div>
          </div>
        </section>

        {/* Empty State for Brand-New Users */}
        {!hasAnyActivity && recentAudits.length === 0 && (
          <section className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl space-y-1.5">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Begin your practice or auditing history
              </h3>
              <p className="text-sm text-[var(--text-secondary)]">
                Select a real LeetCode problem to start a timed session, connect your public LeetCode handle in Profile, or audit a problem before contest publication.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link href="/problems">
                <Button variant="primary" size="md">
                  <span>Start Practice</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link href="/workspace">
                <Button variant="outline" size="md">
                  Open Problem Auditor
                </Button>
              </Link>
            </div>
          </section>
        )}

        {/* On-Demand AI Interpretation */}
        {aiAnalysis && (
          <section className="rounded-[8px] border border-[var(--border-standard)] bg-[var(--bg-sidebar)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Performance Interpretation ({aiAnalysis.model})
              </h3>
            </div>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {aiAnalysis.data.summary}
            </p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 border-t border-[var(--border-subtle)] pt-4">
              {aiAnalysis.data.insights.map((ins, idx) => (
                <div key={idx} className="space-y-1 text-xs">
                  <div className="font-semibold text-[var(--text-primary)]">
                    {ins.area}
                  </div>
                  <p className="text-[var(--text-secondary)]">{ins.observation}</p>
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">
                    Evidence: {ins.supportingEvidence}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Difficulty Distribution & Topic Performance */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <section className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Difficulty distribution
              </h3>
              <Link
                href="/analytics"
                className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Full analytics →
              </Link>
            </div>
            <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
              {analytics.byDifficulty.map((row) => (
                <div
                  key={row.difficulty}
                  className="py-3 flex items-center justify-between text-sm"
                >
                  <span className="font-medium text-[var(--text-primary)]">
                    {row.difficulty}
                  </span>
                  <div className="flex items-center gap-6 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                    <span>
                      {row.uniqueSolved} / {row.uniqueAttempted} solved
                    </span>
                    <span className="w-14 text-right text-[var(--text-primary)]">
                      {row.successRate !== null ? `${row.successRate}%` : "—"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Topic performance
              </h3>
              <Link
                href="/mastery"
                className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Topic mastery →
              </Link>
            </div>

            {analytics.byTopic.length === 0 ? (
              <div className="border-y border-[var(--border-subtle)] py-6 text-xs text-[var(--text-muted)]">
                Insufficient topic history yet. Complete practice sessions or sync your public LeetCode handle.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                {analytics.byTopic.slice(0, 6).map((t) => (
                  <div
                    key={t.topic}
                    className="py-3 flex items-center justify-between gap-4 text-xs"
                  >
                    <span className="font-medium text-[var(--text-primary)]">
                      {t.topic}
                    </span>
                    <div className="flex items-center gap-4">
                      <span className="font-mono text-[var(--text-muted)] tabular-nums">
                        {t.solved_count}/{t.attempted_count}
                      </span>
                      <span className="w-16 text-right font-mono font-medium text-[var(--text-primary)] tabular-nums">
                        {t.mastery_score !== null ? `${t.mastery_score}/100` : "Unproven"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Recommended Next Problems */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Recommended next problems
            </h3>
            <Link
              href="/problems"
              className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Browse catalog →
            </Link>
          </div>

          {recommendations.length === 0 ? (
            <div className="border-y border-[var(--border-subtle)] py-6 text-xs text-[var(--text-muted)]">
              Open Problem Explorer to sync eligible LeetCode problems for personalized recommendations.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
              {recommendations.map((rec) => (
                <div
                  key={rec.problem?.slug ?? rec.reason}
                  className="py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-[var(--text-primary)]">
                        {rec.problem?.title}
                      </span>
                      {rec.problem && <Badge>{rec.problem.difficulty}</Badge>}
                      <Badge>
                        {rec.recommendation_type === "onboarding"
                          ? "Onboarding"
                          : rec.recommendation_type.replace("_", " ")}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {rec.reason}
                    </p>
                    <p className="font-mono text-[11px] text-[var(--text-muted)]">
                      {rec.supporting_evidence}
                    </p>
                  </div>

                  {rec.problem && (
                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        href={`/practice?slug=${encodeURIComponent(rec.problem.slug)}`}
                      >
                        <Button variant="primary" size="sm">
                          <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Practice</span>
                        </Button>
                      </Link>
                      <a
                        href={rec.problem.external_url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open ${rec.problem.title} on LeetCode`}
                      >
                        <Button variant="outline" size="icon">
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Activity & Audits */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
          <section className="space-y-3">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Recent activity
            </h3>
            {recentSubmissions.length === 0 ? (
              <div className="border-y border-[var(--border-subtle)] py-6 text-xs text-[var(--text-muted)]">
                No recorded submissions yet.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                {recentSubmissions.slice(0, 6).map((sub) => (
                  <div
                    key={sub.id}
                    className="py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-[var(--text-primary)]">
                        {sub.problem?.title ?? "Problem"}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {formatTimestamp(sub.submitted_at)} • {sub.verification_status}
                      </div>
                    </div>
                    <span
                      className="font-medium shrink-0"
                      style={{
                        color:
                          sub.verdict === "Accepted"
                            ? "var(--semantic-success)"
                            : "var(--semantic-warning)",
                      }}
                    >
                      {sub.verdict}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Recent audits
              </h3>
              <Link
                href="/reports"
                className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                All history →
              </Link>
            </div>
            {recentAudits.length === 0 ? (
              <div className="border-y border-[var(--border-subtle)] py-6 text-xs text-[var(--text-muted)]">
                No persisted problem audits yet.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                {recentAudits.slice(0, 6).map((a) => (
                  <div
                    key={a.id}
                    className="py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-[var(--text-primary)]">
                        {a.problem_title}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {formatTimestamp(a.created_at)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-medium tabular-nums">
                        {a.overall_score ?? "N/A"}
                      </span>
                      <ReadinessBadge
                        readiness={
                          a.publication_readiness as
                            | "Review-ready"
                            | "Needs revision"
                            | "Major revision required"
                            | "Insufficient assessment coverage"
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
