"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowLeftRight,
  ArrowRight,
  ExternalLink,
  History,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { AuditDashboard } from "@/components/audit/audit-dashboard";
import { AppShell } from "@/components/layout/app-shell";
import { Badge, ReadinessBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { SelectInput, TextInput } from "@/components/ui/input-primitives";
import {
  deleteAuditFromHistory,
  loadAuditHistory,
  saveDraftProblem,
} from "@/lib/storage";
import { cn, formatTimestamp } from "@/lib/utils";
import type { AuditHistoryEntry, PublicationReadiness } from "@/types/audit";

export default function ReportsPage() {
  const router = useRouter();
  const [entries, setEntries] = useState<AuditHistoryEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [readinessFilter, setReadinessFilter] = useState<
    "all" | PublicationReadiness
  >("all");
  const [sortBy, setSortBy] = useState<"date_desc" | "score_desc" | "title_asc">(
    "date_desc",
  );
  const [compareBeforeId, setCompareBeforeId] = useState<string>("");
  const [compareAfterId, setCompareAfterId] = useState<string>("");
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [viewTab, setViewTab] = useState<"table" | "inspect">("table");

  useEffect(() => {
    let active = true;
    async function hydrateHistory() {
      const { entries: localEntries, recoveredFromCorruption } = loadAuditHistory();
      if (recoveredFromCorruption) {
        toast.warning("Corrupted local audit history was safely cleared.");
      }

      let merged = [...localEntries];
      try {
        const res = await fetch("/api/audits", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as {
            audits?: {
              id: string;
              structured_report: AuditHistoryEntry["report"];
              authorized_problem_input: AuditHistoryEntry["problemSnapshot"];
            }[];
          };
          const dbEntries: AuditHistoryEntry[] = (data.audits ?? [])
            .filter((row) => row.structured_report && row.authorized_problem_input)
            .map((row) => ({
              report: {
                ...row.structured_report,
                auditId: row.structured_report.auditId || row.id,
              },
              problemSnapshot: row.authorized_problem_input,
            }));

          const byId = new Map<string, AuditHistoryEntry>();
          for (const item of [...dbEntries, ...localEntries]) {
            if (!byId.has(item.report.auditId)) {
              byId.set(item.report.auditId, item);
            }
          }
          merged = Array.from(byId.values());
        }
      } catch {
        // Unauthenticated or Supabase unconfigured -> local history remains
      }

      if (!active) return;
      setEntries(merged);
      if (merged.length > 0) {
        setSelectedId(merged[0].report.auditId);
      }
      if (merged.length >= 2) {
        setCompareBeforeId(merged[1].report.auditId);
        setCompareAfterId(merged[0].report.auditId);
      }
    }

    hydrateHistory();
    return () => {
      active = false;
    };
  }, []);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = entries.filter((e) => {
      if (
        readinessFilter !== "all" &&
        e.report.publicationReadiness !== readinessFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${e.report.problemTitle} ${e.report.auditId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "score_desc") {
        return (b.report.overallScore ?? -1) - (a.report.overallScore ?? -1);
      }
      if (sortBy === "title_asc") {
        return a.report.problemTitle.localeCompare(b.report.problemTitle);
      }
      return (
        new Date(b.report.timestamp).getTime() -
        new Date(a.report.timestamp).getTime()
      );
    });
  }, [entries, searchQuery, readinessFilter, sortBy]);

  const activeEntry = useMemo(
    () => entries.find((e) => e.report.auditId === selectedId) ?? null,
    [entries, selectedId],
  );

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    const next = deleteAuditFromHistory(deleteTargetId);
    setEntries((prev) => prev.filter((e) => e.report.auditId !== deleteTargetId));
    if (selectedId === deleteTargetId) {
      setSelectedId(next[0]?.report.auditId ?? null);
    }
    setDeleteTargetId(null);
    toast.success("Removed report from audit history.");
  };

  const comparison = useMemo(() => {
    const before = entries.find((e) => e.report.auditId === compareBeforeId);
    const after = entries.find((e) => e.report.auditId === compareAfterId);
    if (!before || !after || before.report.auditId === after.report.auditId) {
      return null;
    }

    const r1 = before.report;
    const r2 = after.report;

    const commonCategories = r1.categoryAssessments.filter((c1) => {
      const c2 = r2.categoryAssessments.find((x) => x.id === c1.id);
      return c1.assessed && c2?.assessed && c1.score !== null && c2.score !== null;
    });

    const coverageDiff = Math.abs(
      r1.assessmentCoveragePercent - r2.assessmentCoveragePercent,
    );
    const modeMismatch =
      r1.providerStatus.executedMode !== r2.providerStatus.executedMode;
    const substantiallyDifferentCoverage =
      coverageDiff >= 15 || commonCategories.length < 4 || modeMismatch;

    const categoryDeltas = r1.categoryAssessments.map((c1) => {
      const c2 = r2.categoryAssessments.find((x) => x.id === c1.id);
      const afterScore = c2?.score ?? null;
      const comparable =
        c1.assessed &&
        Boolean(c2?.assessed) &&
        c1.score !== null &&
        afterScore !== null;
      return {
        id: c1.id,
        label: c1.label,
        comparable,
        beforeScore: c1.score,
        afterScore,
        delta:
          comparable && c1.score !== null && afterScore !== null
            ? afterScore - c1.score
            : null,
      };
    });

    const comparableWeight = commonCategories.reduce((acc, c) => acc + c.weight, 0);
    const comparableScoreBefore =
      comparableWeight > 0
        ? Math.round(
            commonCategories.reduce((acc, c1) => acc + (c1.score ?? 0) * c1.weight, 0) /
              comparableWeight,
          )
        : null;
    const comparableScoreAfter =
      comparableWeight > 0
        ? Math.round(
            commonCategories.reduce((acc, c1) => {
              const c2 = r2.categoryAssessments.find((x) => x.id === c1.id);
              return acc + (c2?.score ?? 0) * c1.weight;
            }, 0) / comparableWeight,
          )
        : null;

    // Track actual changed findings
    const beforeTitles = new Set(r1.findings.map((f) => f.title));
    const afterTitles = new Set(r2.findings.map((f) => f.title));
    const resolvedFindings = r1.findings.filter((f) => !afterTitles.has(f.title));
    const newFindings = r2.findings.filter((f) => !beforeTitles.has(f.title));

    return {
      before: r1,
      after: r2,
      substantiallyDifferentCoverage,
      modeMismatch,
      coverageDiff,
      comparableScoreBefore,
      comparableScoreAfter,
      comparableDelta:
        comparableScoreBefore !== null && comparableScoreAfter !== null
          ? comparableScoreAfter - comparableScoreBefore
          : null,
      categoryDeltas,
      resolvedFindings,
      newFindings,
    };
  }, [entries, compareBeforeId, compareAfterId]);

  return (
    <AppShell
      pageTitle="Audit History"
      breadcrumbContext={`${entries.length} report(s)`}
      headerActions={
        entries.length > 0 ? (
          <div className="flex items-center gap-1 rounded-[8px] border border-[var(--border-standard)] bg-[var(--bg-secondary)] p-0.5">
            <button
              type="button"
              onClick={() => setViewTab("table")}
              className={cn(
                "rounded-[6px] px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors",
                viewTab === "table"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent",
              )}
            >
              History Table
            </button>
            <button
              type="button"
              disabled={!activeEntry}
              onClick={() => activeEntry && setViewTab("inspect")}
              className={cn(
                "rounded-[6px] px-2.5 py-1 text-xs font-medium disabled:opacity-40 cursor-pointer transition-colors",
                viewTab === "inspect"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent",
              )}
            >
              Inspect Report
            </button>
          </div>
        ) : undefined
      }
    >
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 space-y-6">
        {entries.length === 0 ? (
          <Card>
            <CardContent className="py-14 text-center space-y-3">
              <History
                className="mx-auto h-8 w-8 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                No audits yet. Run your first problem review to build your audit history.
              </h2>
              <p className="mx-auto max-w-md text-xs text-[var(--text-secondary)]">
                Completed audits save automatically to your browser history (and PostgreSQL when signed in).
              </p>
              <div className="pt-2">
                <Link href="/workspace">
                  <Button variant="primary" size="sm">
                    <span>Open Problem Auditor</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        ) : viewTab === "inspect" && activeEntry ? (
          <AuditDashboard
            report={activeEntry.report}
            onEditProblem={() => {
              saveDraftProblem(activeEntry.problemSnapshot);
              router.push(`/workspace?reportId=${encodeURIComponent(activeEntry.report.auditId)}`);
            }}
          />
        ) : (
          <>
            {/* Search & Filter Controls */}
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex flex-1 flex-col gap-2.5 lg:flex-row lg:items-center">
                <div className="relative flex-1 min-w-0">
                  <Search
                    className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
                  <TextInput
                    className="pl-9"
                    placeholder="Search problem title or audit ID..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <SelectInput
                  aria-label="Filter by readiness"
                  className="lg:w-48 shrink-0"
                  value={readinessFilter}
                  onChange={(e) =>
                    setReadinessFilter(e.target.value as "all" | PublicationReadiness)
                  }
                >
                  <option value="all">All Readiness Statuses</option>
                  <option value="Review-ready">Review-ready</option>
                  <option value="Needs revision">Needs revision</option>
                  <option value="Major revision required">Major revision required</option>
                  <option value="Insufficient assessment coverage">
                    Insufficient coverage
                  </option>
                </SelectInput>
                <SelectInput
                  aria-label="Sort audits"
                  className="lg:w-40 shrink-0"
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as "date_desc" | "score_desc" | "title_asc",
                    )
                  }
                >
                  <option value="date_desc">Newest First</option>
                  <option value="score_desc">Highest Score</option>
                  <option value="title_asc">Title A–Z</option>
                </SelectInput>
              </div>
              <Link href="/workspace" className="shrink-0">
                <Button variant="primary" size="sm">
                  New Audit
                </Button>
              </Link>
            </div>

            {/* Desktop Data Table (>= 1024px) */}
            <div className="hidden lg:block rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[11px] font-medium text-[var(--text-muted)]">
                    <th className="px-4 py-3">Problem</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Quality Score</th>
                    <th className="px-4 py-3">Difficulty</th>
                    <th className="px-4 py-3">Readiness</th>
                    <th className="px-4 py-3">Audit Mode</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                  {filteredEntries.map((entry) => {
                    const r = entry.report;
                    return (
                      <tr
                        key={r.auditId}
                        className="transition-colors hover:bg-[var(--bg-hover)]/60"
                      >
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-[var(--text-primary)]">
                            {r.problemTitle}
                          </div>
                          <div className="font-mono text-[11px] text-[var(--text-muted)]">
                            {r.auditId}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-[var(--text-secondary)] whitespace-nowrap">
                          {formatTimestamp(r.timestamp)}
                        </td>
                        <td className="px-4 py-3.5 font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                          {r.overallScore !== null ? `${r.overallScore}/100` : "N/A"}
                        </td>
                        <td className="px-4 py-3.5 font-mono tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                          {r.difficulty.available
                            ? `${r.difficulty.minRating}–${r.difficulty.maxRating}`
                            : "—"}
                        </td>
                        <td className="px-4 py-3.5">
                          <ReadinessBadge readiness={r.publicationReadiness} />
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge className="border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] font-mono">
                            {r.providerStatus.executedMode === "ai_plus_deterministic"
                              ? "Hybrid AI"
                              : "Deterministic"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedId(r.auditId);
                                setViewTab("inspect");
                              }}
                            >
                              Open Report
                            </Button>
                            <Link
                              href={`/workspace?reportId=${encodeURIComponent(r.auditId)}`}
                              onClick={() => saveDraftProblem(entry.problemSnapshot)}
                            >
                              <Button size="sm" variant="ghost" title="Edit in Workspace">
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Button>
                            </Link>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Delete ${r.problemTitle}`}
                              onClick={() => setDeleteTargetId(r.auditId)}
                              className="text-[var(--text-muted)] hover:text-[var(--semantic-critical)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Compact Summary List (< 1024px) */}
            <div className="lg:hidden space-y-2.5">
              {filteredEntries.map((entry) => {
                const r = entry.report;
                return (
                  <div
                    key={r.auditId}
                    className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-[var(--text-primary)]">
                          {r.problemTitle}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {formatTimestamp(r.timestamp)}
                        </div>
                      </div>
                      <span className="font-mono text-base font-bold tabular-nums text-[var(--text-primary)]">
                        {r.overallScore ?? "N/A"}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ReadinessBadge readiness={r.publicationReadiness} />
                      <Badge className="font-mono text-[10px] border-[var(--border-subtle)]">
                        {r.providerStatus.executedMode === "ai_plus_deterministic"
                          ? "Hybrid AI"
                          : "Deterministic"}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedId(r.auditId);
                          setViewTab("inspect");
                        }}
                      >
                        Open Report
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeleteTargetId(r.auditId)}
                        className="text-[var(--semantic-critical)]"
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Before vs After Comparison */}
            {entries.length >= 2 && (
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <ArrowLeftRight
                      className="h-4 w-4 text-[var(--text-primary)]"
                      aria-hidden="true"
                    />
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        Before & After Audit Comparison
                      </h3>
                      <p className="text-xs text-[var(--text-muted)]">
                        Compares actual changed findings and mutually assessed rubric categories without fabricating trends.
                      </p>
                    </div>
                  </div>
                  <ArrowDownUp className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div>
                      <label
                        htmlFor="cmp-before"
                        className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Baseline Audit
                      </label>
                      <SelectInput
                        id="cmp-before"
                        value={compareBeforeId}
                        onChange={(e) => setCompareBeforeId(e.target.value)}
                      >
                        {entries.map((e) => (
                          <option key={e.report.auditId} value={e.report.auditId}>
                            {e.report.problemTitle} ({e.report.overallScore ?? "N/A"}/100) —{" "}
                            {formatTimestamp(e.report.timestamp)}
                          </option>
                        ))}
                      </SelectInput>
                    </div>
                    <div>
                      <label
                        htmlFor="cmp-after"
                        className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Revised Audit
                      </label>
                      <SelectInput
                        id="cmp-after"
                        value={compareAfterId}
                        onChange={(e) => setCompareAfterId(e.target.value)}
                      >
                        {entries.map((e) => (
                          <option key={e.report.auditId} value={e.report.auditId}>
                            {e.report.problemTitle} ({e.report.overallScore ?? "N/A"}/100) —{" "}
                            {formatTimestamp(e.report.timestamp)}
                          </option>
                        ))}
                      </SelectInput>
                    </div>
                  </div>

                  {comparison && (
                    <div className="space-y-4">
                      {comparison.substantiallyDifferentCoverage && (
                        <div className="flex items-start gap-2.5 rounded-[8px] border border-[var(--semantic-warning)]/30 bg-[var(--semantic-warning-bg)] p-3 text-xs">
                          <AlertTriangle
                            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--semantic-warning)]"
                            aria-hidden="true"
                          />
                          <span className="text-[var(--text-secondary)]">
                            <strong className="text-[var(--text-primary)]">
                              Limited Comparability:{" "}
                            </strong>
                            These two audits differ in execution mode or assessed section coverage ({comparison.coverageDiff}% difference). Only mutually assessed categories are compared below.
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3">
                          <div className="text-[11px] text-[var(--text-muted)]">
                            Comparable Score Delta
                          </div>
                          <div className="mt-1 font-mono text-sm font-semibold tabular-nums">
                            {comparison.comparableScoreBefore ?? "N/A"} →{" "}
                            {comparison.comparableScoreAfter ?? "N/A"}{" "}
                            {comparison.comparableDelta !== null && (
                              <span
                                className={
                                  comparison.comparableDelta > 0
                                    ? "text-[var(--semantic-success)]"
                                    : comparison.comparableDelta < 0
                                      ? "text-[var(--semantic-critical)]"
                                      : "text-[var(--text-muted)]"
                                }
                              >
                                ({comparison.comparableDelta > 0 ? "+" : ""}
                                {comparison.comparableDelta})
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
                          <div className="text-[11px] text-[var(--text-muted)]">
                            Resolved Findings
                          </div>
                          <div className="mt-1 font-mono text-sm font-semibold text-[var(--semantic-success)]">
                            {comparison.resolvedFindings.length} fixed
                          </div>
                        </div>

                        <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
                          <div className="text-[11px] text-[var(--text-muted)]">
                            Newly Surfaced Findings
                          </div>
                          <div className="mt-1 font-mono text-sm font-semibold text-[var(--semantic-warning)]">
                            {comparison.newFindings.length} new
                          </div>
                        </div>
                      </div>

                      {(comparison.resolvedFindings.length > 0 ||
                        comparison.newFindings.length > 0) && (
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
                          <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3 space-y-1.5">
                            <div className="font-semibold text-[var(--semantic-success)]">
                              Resolved Since Baseline
                            </div>
                            {comparison.resolvedFindings.length === 0 ? (
                              <p className="text-[var(--text-muted)]">None resolved.</p>
                            ) : (
                              <ul className="list-disc pl-4 space-y-1 text-[var(--text-secondary)]">
                                {comparison.resolvedFindings.map((f) => (
                                  <li key={f.id}>{f.title}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                          <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-main)] p-3 space-y-1.5">
                            <div className="font-semibold text-[var(--semantic-warning)]">
                              New in Revised Audit
                            </div>
                            {comparison.newFindings.length === 0 ? (
                              <p className="text-[var(--text-muted)]">No new issues introduced.</p>
                            ) : (
                              <ul className="list-disc pl-4 space-y-1 text-[var(--text-secondary)]">
                                {comparison.newFindings.map((f) => (
                                  <li key={f.id}>{f.title}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTargetId)}
        onOpenChange={(open) => !open && setDeleteTargetId(null)}
      >
        <DialogContent
          title="Delete Audit Report?"
          description="This permanently removes the selected report from browser history."
        >
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleteTargetId(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleConfirmDelete}>
              Delete Report
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
