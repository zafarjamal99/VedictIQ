"use client";

import React from "react";
import Link from "next/link";
import { Microscope, Timer } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useDashboardSnapshot } from "@/hooks/use-verdict-realtime";
import type { AuthenticatedDashboardSnapshot } from "@/lib/db/queries";
import { formatTimestamp } from "@/lib/utils";

export function ForensicsClient({
  initialSnapshot,
}: {
  initialSnapshot: AuthenticatedDashboardSnapshot;
}) {
  const { data: live } = useDashboardSnapshot(initialSnapshot.profile?.id);
  const snapshot = live ?? initialSnapshot;
  const mistakes = snapshot.recentMistakes;
  const categoryCounts = snapshot.analytics.mistakesByCategory;

  return (
    <AppShell
      pageTitle="Mistake Forensics"
      breadcrumbContext="Post-Practice Defect Classification"
      headerActions={
        <Link href="/practice">
          <Button variant="primary" size="sm">
            <Timer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open Practice Workspace</span>
          </Button>
        </Link>
      }
    >
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 space-y-6">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Category Frequency */}
          <Card className="lg:col-span-4">
            <CardHeader>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Recorded Mistake Categories
              </h2>
            </CardHeader>
            <CardContent>
              {categoryCounts.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No mistake records analyzed yet.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {categoryCounts.map((c) => (
                    <div
                      key={c.category}
                      className="flex items-center justify-between py-2.5 text-xs"
                    >
                      <span className="text-[var(--text-primary)]">{c.category}</span>
                      <span className="font-mono font-semibold tabular-nums text-[var(--semantic-warning)]">
                        {c.count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Evidence-Backed Mistake Records */}
          <Card className="lg:col-span-8">
            <CardHeader>
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Post-Practice Forensics Log ({mistakes.length})
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Deterministic static checks and optional AI-assisted review on voluntarily submitted practice solutions.
                </p>
              </div>
            </CardHeader>
            <CardContent>
              {mistakes.length === 0 ? (
                <div className="rounded-[8px] border border-dashed border-[var(--border-standard)] p-8 text-center space-y-2.5">
                  <Microscope className="mx-auto h-7 w-7 text-[var(--text-muted)]" />
                  <div className="text-sm font-medium text-[var(--text-primary)]">
                    No post-practice forensics records yet
                  </div>
                  <p className="mx-auto max-w-md text-xs text-[var(--text-secondary)]">
                    When logging a practice attempt in Practice Workspace, paste your solution to run static & optional AI forensics.
                  </p>
                  <Link href="/practice">
                    <Button variant="primary" size="sm">
                      Go to Practice Workspace
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {mistakes.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-[8px] border border-[var(--border-subtle)] border-l-2 border-l-[var(--semantic-warning)] bg-[var(--bg-surface)] p-4 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {m.mistake_category}
                          </span>
                          <Badge className="font-mono text-[10px] border-[var(--border-standard)]">
                            {m.analysis_source}
                          </Badge>
                          <Badge className="font-mono text-[10px] border-[var(--border-subtle)] text-[var(--text-muted)]">
                            conf: {m.confidence}
                          </Badge>
                        </div>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {formatTimestamp(m.created_at)}
                        </span>
                      </div>

                      <div className="rounded bg-[var(--bg-secondary)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--text-secondary)]">
                        {m.supporting_evidence}
                      </div>

                      {m.explanation && (
                        <p className="text-[var(--text-secondary)] leading-relaxed">
                          {m.explanation}
                        </p>
                      )}
                      {m.suggested_improvement && (
                        <p className="font-medium text-[var(--text-primary)]">
                          Improvement: {m.suggested_improvement}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
