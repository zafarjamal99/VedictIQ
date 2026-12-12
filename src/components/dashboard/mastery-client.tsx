"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, GitBranch, ArrowRight } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useDashboardSnapshot } from "@/hooks/use-verdict-realtime";
import type { AuthenticatedDashboardSnapshot } from "@/lib/db/queries";
import { CONCEPT_PREREQUISITE_GRAPH } from "@/lib/mastery/engine";

export function MasteryClient({
  initialSnapshot,
}: {
  initialSnapshot: AuthenticatedDashboardSnapshot;
}) {
  const { data: live } = useDashboardSnapshot(initialSnapshot.profile?.id);
  const snapshot = live ?? initialSnapshot;
  const topics = snapshot.analytics.byTopic;
  const byName = new Map(topics.map((t) => [t.topic, t]));

  return (
    <AppShell
      pageTitle="Topic Mastery"
      breadcrumbContext="Prerequisite Graph & Evidence-Weighted Scores"
    >
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 space-y-6">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Topic Mastery Table / Bars */}
          <Card className="lg:col-span-7">
            <CardHeader>
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Calculated Topic Mastery ({topics.length})
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Requires minimum evidence (at least 2 attempts or 1 solve) before assigning a score.
                </p>
              </div>
              <Link href="/problems">
                <Button variant="outline" size="sm">
                  Practice Topic
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {topics.length === 0 ? (
                <div className="rounded-[8px] border border-dashed border-[var(--border-standard)] p-8 text-center space-y-2.5">
                  <GitBranch className="mx-auto h-7 w-7 text-[var(--text-muted)]" />
                  <div className="text-sm font-medium text-[var(--text-primary)]">
                    Insufficient Data
                  </div>
                  <p className="mx-auto max-w-md text-xs text-[var(--text-secondary)]">
                    New accounts begin with insufficient-data status rather than arbitrary mastery scores. Log practice attempts or sync public LeetCode activity to build evidence.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {topics.map((t) => (
                    <div
                      key={t.topic}
                      className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-[var(--text-primary)]">
                            {t.topic}
                          </span>
                          <Badge className="font-mono text-[10px] border-[var(--border-standard)]">
                            conf: {t.confidence}
                          </Badge>
                        </div>
                        <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                          {t.mastery_score !== null
                            ? `${t.mastery_score} / 100`
                            : "Insufficient evidence"}
                        </span>
                      </div>

                      <div className="h-1.5 w-full bg-[var(--bg-hover)]">
                        <div
                          className="h-full transition-all"
                          style={{
                            width: `${t.mastery_score ?? 0}%`,
                            backgroundColor:
                              t.mastery_score === null
                                ? "transparent"
                                : t.mastery_score >= 75
                                  ? "var(--semantic-success)"
                                  : t.mastery_score >= 52
                                    ? "var(--text-primary)"
                                    : "var(--semantic-critical)",
                          }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                        <span className="font-mono">
                          {t.solved_count} solved / {t.attempted_count} attempted
                        </span>
                        <span>{t.status_label}</span>
                      </div>

                      {t.prerequisite_gap && (
                        <div className="flex items-start gap-2 rounded-[6px] border border-[rgba(251,191,36,0.3)] bg-[rgba(251,191,36,0.06)] px-2.5 py-2 text-xs text-[var(--semantic-warning)]">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{t.prerequisite_gap}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Concept Prerequisite Graph Configuration */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Concept Prerequisite Graph
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Domain configuration mapping foundational prerequisites to advanced topics.
                </p>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {Object.entries(CONCEPT_PREREQUISITE_GRAPH).map(
                ([topic, prereqs]) => {
                  const rec = byName.get(topic);
                  return (
                    <div
                      key={topic}
                      className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[var(--text-primary)]">
                          {topic}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {rec?.mastery_score !== null && rec?.mastery_score !== undefined
                            ? `${rec.mastery_score}/100`
                            : "Unproven"}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                        <span className="text-[var(--text-muted)]">Requires:</span>
                        {prereqs.map((p, idx) => (
                          <React.Fragment key={p}>
                            <span className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[var(--text-primary)]">
                              {p}
                            </span>
                            {idx < prereqs.length - 1 && (
                              <ArrowRight className="h-3 w-3 text-[var(--text-disabled)]" />
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  );
                },
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
