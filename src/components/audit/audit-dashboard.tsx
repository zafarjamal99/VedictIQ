"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Download,
  Edit3,
  Filter,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { VerdictIQLogo } from "@/components/shared/verdictiq-logo";
import {
  Badge,
  ReadinessBadge,
  SeverityBadge,
  SourceBadge,
  VerificationBadge,
} from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SelectInput, TextInput } from "@/components/ui/input-primitives";
import { exportReportAsJson, formatReportSummaryMarkdown } from "@/lib/export";
import { cn, formatDuration, formatTimestamp } from "@/lib/utils";
import type {
  AuditFinding,
  AuditReport,
  FindingCategory,
  FindingSeverity,
  FindingSource,
  VerificationStatus,
  WorkspaceSectionId,
} from "@/types/audit";

const DifficultyFactorsChart = dynamic(
  () =>
    import("@/components/charts/audit-charts").then(
      (mod) => mod.DifficultyFactorsChart,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-44 animate-pulse rounded-[6px] bg-[var(--bg-sidebar)]" />
    ),
  },
);

const SeverityBarChart = dynamic(
  () =>
    import("@/components/charts/audit-charts").then((mod) => mod.SeverityBarChart),
  {
    ssr: false,
    loading: () => (
      <div className="h-36 animate-pulse rounded-[6px] bg-[var(--bg-sidebar)]" />
    ),
  },
);

const SECTION_LABELS: Record<WorkspaceSectionId, string> = {
  overview: "Problem Info",
  statement: "Statement",
  io_format: "I/O Format",
  constraints: "Constraints",
  samples: "Samples",
  approach: "Intended Approach",
  solution: "Reference Code",
  editorial: "Editorial",
  test_strategy: "Test Strategy",
};

const CATEGORY_LABELS: Record<FindingCategory, string> = {
  statement: "Statement",
  constraints: "Constraints",
  complexity: "Complexity",
  samples: "Samples",
  editorial: "Editorial",
  test_coverage: "Test Coverage",
  edge_cases: "Edge Cases",
  unintended_solution: "Unintended Solutions",
  cross_section: "Cross-Section",
};

function DifficultyRangeBar({
  minRating,
  maxRating,
  declared,
}: {
  minRating: number;
  maxRating: number;
  declared: number | null;
}) {
  const scaleMin = 600;
  const scaleMax = 3200;
  const pct = (val: number) =>
    Math.max(0, Math.min(100, ((val - scaleMin) / (scaleMax - scaleMin)) * 100));

  const leftPct = pct(minRating);
  const widthPct = Math.max(4, pct(maxRating) - leftPct);
  const declaredPct = declared !== null ? pct(declared) : null;

  return (
    <div className="space-y-1.5">
      <div className="relative h-2 w-full bg-[var(--bg-hover)]">
        <div
          className="absolute top-0 bottom-0 bg-[var(--text-primary)]"
          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
          title={`Estimated band ${minRating}–${maxRating}`}
        />
        {declaredPct !== null && (
          <div
            className="absolute -top-1 -bottom-1 w-0.5 bg-[var(--semantic-info)]"
            style={{ left: `${declaredPct}%` }}
            title={`Setter declared: ${declared}`}
          />
        )}
      </div>
      <div className="flex justify-between font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
        <span>800</span>
        <span>1600</span>
        <span>2400</span>
        <span>3000+</span>
      </div>
    </div>
  );
}

export function AuditDashboard({
  report,
  onEditProblem,
  onNavigateToSection,
  onRerunAudit,
  isRerunning = false,
  isIllustrativeExample = false,
}: {
  report: AuditReport;
  onEditProblem?: () => void;
  onNavigateToSection?: (section: WorkspaceSectionId) => void;
  onRerunAudit?: (mode: "full" | "quick", bypassCache: boolean) => void;
  isRerunning?: boolean;
  isIllustrativeExample?: boolean;
}) {
  const [severityFilter, setSeverityFilter] = useState<"all" | FindingSeverity>("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | FindingCategory>("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | FindingSource>("all");
  const [verificationFilter, setVerificationFilter] = useState<
    "all" | VerificationStatus
  >("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    report.findings.slice(0, 2).forEach((f) => {
      init[f.id] = true;
    });
    return init;
  });
  const [activeBottomTab, setActiveBottomTab] = useState<
    "edge_cases" | "positives" | "limitations"
  >("edge_cases");

  const filteredFindings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return report.findings.filter((f) => {
      if (severityFilter !== "all" && f.severity !== severityFilter) return false;
      if (categoryFilter !== "all" && f.category !== categoryFilter) return false;
      if (sourceFilter !== "all" && f.source !== sourceFilter) return false;
      if (verificationFilter !== "all" && f.verification !== verificationFilter) {
        return false;
      }
      if (q) {
        const hay = `${f.title} ${f.evidence} ${f.explanation} ${f.recommendation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    report.findings,
    severityFilter,
    categoryFilter,
    sourceFilter,
    verificationFilter,
    searchQuery,
  ]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(formatReportSummaryMarkdown(report));
      toast.success("Audit summary copied.");
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  };

  const handleExportJson = () => {
    const ok = exportReportAsJson(report);
    if (ok) {
      toast.success("Exported audit report JSON.");
    } else {
      toast.error("Failed to generate JSON export.");
    }
  };

  const resetFilters = () => {
    setSeverityFilter("all");
    setCategoryFilter("all");
    setSourceFilter("all");
    setVerificationFilter("all");
    setSearchQuery("");
  };

  const aiDegraded =
    report.providerStatus.requestedMode === "full" &&
    report.providerStatus.executedMode === "deterministic_only";

  return (
    <div className="space-y-8">
      {/* Print-Only Header */}
      <div className="hidden print-only border-b pb-4 mb-4">
        <div className="flex items-center justify-between">
          <VerdictIQLogo size={26} showWordmark showTagline />
          <div className="text-right text-xs font-mono">
            <div>Audit ID: {report.auditId}</div>
            <div>{formatTimestamp(report.timestamp)}</div>
          </div>
        </div>
        <h2 className="mt-3 text-xl font-bold">{report.problemTitle}</h2>
      </div>

      {/* Report Header */}
      <div className="no-print flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="truncate text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              {report.problemTitle}
            </h2>
            <ReadinessBadge readiness={report.publicationReadiness} />
            {isIllustrativeExample && <Badge>Illustrative Example</Badge>}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
            <span className="font-mono">{report.auditId}</span>
            <span>
              {formatTimestamp(report.timestamp)} ({formatDuration(report.durationMs)})
            </span>
            <span>
              {report.providerStatus.executedMode === "ai_plus_deterministic"
                ? `Hybrid (${report.providerStatus.model})`
                : "Deterministic-only"}
            </span>
            <span className="font-mono">
              Coverage: {report.assessmentCoveragePercent}%
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onEditProblem && (
            <Button variant="outline" size="sm" onClick={onEditProblem}>
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit problem</span>
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={handleCopySummary}>
            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Copy</span>
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportJson}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export JSON</span>
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print</span>
          </Button>
          {onRerunAudit && (
            <Button
              variant="primary"
              size="sm"
              loading={isRerunning}
              onClick={() => onRerunAudit(report.auditMode, true)}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Rerun audit</span>
            </Button>
          )}
        </div>
      </div>

      {/* Degradation / Urgent Review Notices */}
      {aiDegraded && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-[8px] border border-[rgba(180,83,9,0.3)] bg-[rgba(180,83,9,0.05)] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--semantic-warning)]"
              aria-hidden="true"
            />
            <div>
              <div className="font-semibold text-[var(--text-primary)]">
                AI analysis unavailable ({report.providerStatus.status}) — deterministic findings preserved
              </div>
              <p className="mt-0.5 text-[var(--text-secondary)]">
                {report.providerStatus.message}
              </p>
            </div>
          </div>
          {onRerunAudit && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onRerunAudit("full", true)}
              loading={isRerunning}
              className="shrink-0"
            >
              Retry AI audit
            </Button>
          )}
        </div>
      )}

      {report.requiresUrgentHumanReview && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[8px] border border-[var(--border-standard)] bg-[var(--bg-sidebar)] p-4 text-xs"
        >
          <ShieldAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--semantic-critical)]"
            aria-hidden="true"
          />
          <div>
            <span className="font-semibold text-[var(--text-primary)]">
              Human review required:{" "}
            </span>
            <span className="text-[var(--text-secondary)]">
              AI-inferred critical concern surfaced without code execution. Verify manually before publication.
            </span>
          </div>
        </div>
      )}

      {/* Main Assessment — Typography-First Layout */}
      <section className="grid grid-cols-1 gap-8 border-b border-[var(--border-subtle)] pb-8 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-3">
          <div className="text-xs font-medium text-[var(--text-muted)]">
            Quality assessment
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-5xl font-semibold tracking-tight tabular-nums text-[var(--text-primary)]">
              {report.overallScore !== null ? report.overallScore : "N/A"}
            </span>
            {report.overallScore !== null && (
              <span className="font-mono text-lg text-[var(--text-muted)]">
                / 100
              </span>
            )}
          </div>
          {report.overallScore !== null && (
            <div className="h-1.5 w-full max-w-xs bg-[var(--bg-hover)]">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${report.overallScore}%`,
                  backgroundColor:
                    report.overallScore < 65
                      ? "var(--semantic-critical)"
                      : report.overallScore < 85
                        ? "var(--semantic-warning)"
                        : "var(--text-primary)",
                }}
              />
            </div>
          )}
          <div className="pt-1">
            <ReadinessBadge readiness={report.publicationReadiness} />
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)] max-w-md">
            {report.readinessReason}
          </p>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 gap-6 sm:grid-cols-3 lg:border-l lg:border-[var(--border-subtle)] lg:pl-8">
          <div className="space-y-2">
            <div className="text-xs text-[var(--text-muted)]">Estimated difficulty</div>
            <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
              {report.difficulty.available
                ? `${report.difficulty.minRating}–${report.difficulty.maxRating}`
                : "Unavailable"}
            </div>
            {report.difficulty.available &&
              report.difficulty.minRating !== null &&
              report.difficulty.maxRating !== null && (
                <DifficultyRangeBar
                  minRating={report.difficulty.minRating}
                  maxRating={report.difficulty.maxRating}
                  declared={report.difficulty.comparisonWithDeclared.declared}
                />
              )}
            <p className="text-[11px] text-[var(--text-secondary)]">
              {report.difficulty.comparisonWithDeclared.summary}
            </p>
          </div>

          <div className="space-y-2">
            <div className="text-xs text-[var(--text-muted)]">Findings breakdown</div>
            <div className="space-y-1.5 font-mono text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-[var(--semantic-critical)]">Critical</span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {report.severityCounts.critical}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--semantic-warning)]">Warning</span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {report.severityCounts.warning}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Info</span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {report.severityCounts.info}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs text-[var(--text-muted)]">Assessment coverage</div>
            <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
              {report.assessmentCoveragePercent}%
            </div>
            <div className="text-xs text-[var(--text-secondary)]">
              Effective depth:{" "}
              <span className="font-mono">{report.auditDepthPercent}%</span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              {report.isPartialScore
                ? "Partial score normalized across assessed weights only."
                : "All 6 rubric categories assessed."}
            </p>
          </div>
        </div>
      </section>

      {/* Category Assessment & Difficulty/Complexity Breakdown */}
      <section className="grid grid-cols-1 gap-10 border-b border-[var(--border-subtle)] pb-8 lg:grid-cols-12">
        <div className="lg:col-span-6 space-y-5">
          <div className="flex items-baseline justify-between">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Category assessment
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Unassessed categories are excluded rather than scored 0 or 100.
              </p>
            </div>
            <span className="font-mono text-xs text-[var(--text-muted)]">
              {report.rubricVersion}
            </span>
          </div>

          <div className="space-y-4">
            {report.categoryAssessments.map((cat) => {
              const barColor =
                !cat.assessed || cat.score === null
                  ? "transparent"
                  : cat.score < 65
                    ? "var(--semantic-critical)"
                    : cat.score < 85
                      ? "var(--semantic-warning)"
                      : "var(--text-primary)";

              return (
                <div key={cat.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[var(--text-primary)]">
                      {cat.label}{" "}
                      <span className="font-mono text-[var(--text-muted)]">
                        ({Math.round(cat.weight * 100)}%)
                      </span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                      {cat.assessed && cat.score !== null
                        ? `${cat.score} / 100`
                        : "Not Assessed"}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[var(--bg-hover)]">
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: cat.assessed && cat.score !== null ? `${cat.score}%` : "0%",
                        backgroundColor: barColor,
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
                    <span>{cat.verificationScope}</span>
                    {cat.assessed && cat.penaltyApplied > 0 && (
                      <span className="font-mono">-{cat.penaltyApplied} pts</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-6 lg:border-l lg:border-[var(--border-subtle)] lg:pl-8">
          <div className="space-y-3">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Difficulty factors
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Heuristic breakdown ({report.difficulty.confidence} confidence)
              </p>
            </div>
            <DifficultyFactorsChart factors={report.difficulty.factors} />
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {report.difficulty.reasoning}
            </p>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 items-center">
            <div className="space-y-2 text-xs">
              <div className="font-semibold text-[var(--text-primary)]">
                Complexity scale ({report.complexityEstimate.riskLevel.toUpperCase()})
              </div>
              <div className="flex justify-between border-b border-[var(--border-subtle)] py-1">
                <span className="text-[var(--text-muted)]">Declared</span>
                <span className="font-mono text-[var(--text-primary)]">
                  {report.complexityEstimate.declaredTimeClass}
                </span>
              </div>
              <div className="flex justify-between border-b border-[var(--border-subtle)] py-1">
                <span className="text-[var(--text-muted)]">Parsed max n</span>
                <span className="font-mono tabular-nums text-[var(--text-primary)]">
                  {report.complexityEstimate.parsedMaxN?.toLocaleString() ?? "N/A"}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-[var(--text-muted)]">Est. ops</span>
                <span className="font-mono tabular-nums text-[var(--text-primary)]">
                  {report.complexityEstimate.estimatedOperations !== null
                    ? `~${report.complexityEstimate.estimatedOperations.toExponential(2)}`
                    : "N/A"}
                </span>
              </div>
            </div>

            <SeverityBarChart
              critical={report.severityCounts.critical}
              warning={report.severityCounts.warning}
              info={report.severityCounts.info}
            />
          </div>
        </div>
      </section>

      {/* Technical Findings (Primary Analytical List) */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Technical findings ({filteredFindings.length} of {report.findings.length})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Expand any finding to view technical rationale and impact.
            </p>
          </div>
          {(severityFilter !== "all" ||
            categoryFilter !== "all" ||
            sourceFilter !== "all" ||
            verificationFilter !== "all" ||
            searchQuery) && (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              Reset filters
            </Button>
          )}
        </div>

        <div className="no-print grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <TextInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search findings..."
            aria-label="Search findings"
          />
          <SelectInput
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) =>
              setSeverityFilter(e.target.value as "all" | FindingSeverity)
            }
          >
            <option value="all">All severities</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
            <option value="info">Info</option>
          </SelectInput>
          <SelectInput
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as "all" | FindingCategory)
            }
          >
            <option value="all">All categories</option>
            {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </SelectInput>
          <SelectInput
            aria-label="Filter by source"
            value={sourceFilter}
            onChange={(e) =>
              setSourceFilter(e.target.value as "all" | FindingSource)
            }
          >
            <option value="all">All sources</option>
            <option value="rule">Rule Engine</option>
            <option value="hybrid">Rule + AI</option>
            <option value="ai">AI Engine</option>
          </SelectInput>
          <SelectInput
            aria-label="Filter by verification"
            value={verificationFilter}
            onChange={(e) =>
              setVerificationFilter(e.target.value as "all" | VerificationStatus)
            }
          >
            <option value="all">All verification</option>
            <option value="VERIFIED_STRUCTURAL">Verified Structural</option>
            <option value="HEURISTIC">Heuristic</option>
            <option value="AI_INFERRED">AI Inferred</option>
          </SelectInput>
        </div>

        {filteredFindings.length === 0 ? (
          <div className="rounded-[8px] border border-dashed border-[var(--border-standard)] p-10 text-center space-y-2">
            {report.findings.length === 0 ? (
              <>
                <ShieldCheck
                  className="mx-auto h-6 w-6 text-[var(--semantic-success)]"
                  aria-hidden="true"
                />
                <div className="text-sm font-medium text-[var(--text-primary)]">
                  No findings flagged in audited scope
                </div>
              </>
            ) : (
              <>
                <Filter className="mx-auto h-6 w-6 text-[var(--text-muted)]" />
                <div className="text-sm font-medium text-[var(--text-primary)]">
                  No findings match active filters
                </div>
                <Button size="sm" variant="outline" onClick={resetFilters}>
                  Clear filters
                </Button>
              </>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {filteredFindings.map((finding: AuditFinding) => {
              const isExpanded = Boolean(expandedIds[finding.id]);
              const markerColor =
                finding.severity === "critical"
                  ? "var(--semantic-critical)"
                  : finding.severity === "warning"
                    ? "var(--semantic-warning)"
                    : "var(--semantic-info)";

              return (
                <article
                  key={finding.id}
                  className="print-break-inside-avoid border-l-2 py-4 pl-4 transition-colors hover:bg-[var(--bg-sidebar)]/50"
                  style={{ borderLeftColor: markerColor }}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleExpand(finding.id)}
                      className="flex flex-1 items-start gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] rounded-[6px] cursor-pointer"
                    >
                      <span className="mt-1 text-[var(--text-muted)] shrink-0">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        )}
                      </span>
                      <div className="space-y-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <SeverityBadge severity={finding.severity} />
                          <VerificationBadge status={finding.verification} />
                          <SourceBadge source={finding.source} />
                          <Badge className="font-mono">
                            {SECTION_LABELS[finding.section]}
                          </Badge>
                        </div>
                        <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                          {finding.title}
                        </h4>
                      </div>
                    </button>

                    {onNavigateToSection && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onNavigateToSection(finding.section)}
                        className="no-print shrink-0"
                      >
                        <span>Fix in {SECTION_LABELS[finding.section]}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    )}
                  </div>

                  {/* Neutral Monospace Evidence Block */}
                  <div className="mt-3 ml-6 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] break-words">
                    {finding.evidence}
                  </div>

                  {isExpanded && (
                    <div className="mt-3 ml-6 grid grid-cols-1 gap-4 pt-2 text-xs md:grid-cols-2">
                      <div className="space-y-1.5">
                        <p className="text-[var(--text-secondary)] leading-relaxed">
                          <strong className="text-[var(--text-primary)]">
                            Explanation:{" "}
                          </strong>
                          {finding.explanation}
                        </p>
                        <p className="text-[var(--text-secondary)]">
                          <strong className="text-[var(--text-primary)]">
                            Impact:{" "}
                          </strong>
                          {finding.impact}
                        </p>
                      </div>
                      <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                        <div className="font-semibold text-[var(--text-primary)]">
                          Recommended correction
                        </div>
                        <p className="mt-1 text-[var(--text-secondary)] leading-relaxed">
                          {finding.recommendation}
                        </p>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Edge Cases, Positive Findings & Assessment Limitations */}
      <section className="space-y-4">
        <div
          className="flex flex-wrap gap-1 border-b border-[var(--border-subtle)]"
          role="tablist"
          aria-label="Supplementary Audit Details"
        >
          {[
            {
              id: "edge_cases" as const,
              label: `Edge cases (${report.edgeCaseRecommendations.length})`,
            },
            {
              id: "positives" as const,
              label: `Positive findings (${report.positiveFindings.length})`,
            },
            {
              id: "limitations" as const,
              label: `Limitations (${report.missingAssessmentSections.length + report.limitations.length})`,
            },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeBottomTab === t.id}
              onClick={() => setActiveBottomTab(t.id)}
              className={cn(
                "border-b-2 px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
                activeBottomTab === t.id
                  ? "border-[var(--text-primary)] text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {activeBottomTab === "edge_cases" && (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {report.edgeCaseRecommendations.map((ec) => (
              <div
                key={ec.id}
                className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-3.5 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {ec.title}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)] uppercase">
                    {ec.priority}
                  </span>
                </div>
                <p className="text-[var(--text-secondary)]">{ec.rationale}</p>
                <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-main)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--text-primary)]">
                  {ec.suggestedInputPattern}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeBottomTab === "positives" && (
          <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
            {report.positiveFindings.length === 0 ? (
              <p className="py-4 text-xs text-[var(--text-muted)]">
                No positive verification items recorded yet.
              </p>
            ) : (
              report.positiveFindings.map((pos) => (
                <div
                  key={pos.id}
                  className="py-3 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                      <CheckCircle2
                        className="h-3.5 w-3.5 text-[var(--semantic-success)] shrink-0"
                        aria-hidden="true"
                      />
                      <span>{pos.title}</span>
                    </div>
                    <p className="mt-1 pl-5 font-mono text-[11px] text-[var(--text-muted)]">
                      {pos.evidence}
                    </p>
                  </div>
                  <VerificationBadge status={pos.verification} />
                </div>
              ))
            )}
          </div>
        )}

        {activeBottomTab === "limitations" && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 text-xs text-[var(--text-secondary)]">
            <div className="space-y-2">
              <h4 className="font-semibold text-[var(--text-primary)]">
                Unassessed or partial areas
              </h4>
              <ul className="space-y-1.5 list-disc pl-4">
                {report.missingAssessmentSections.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-2">
              <h4 className="font-semibold text-[var(--text-primary)]">
                Methodology & execution guardrails
              </h4>
              <ul className="space-y-1.5 list-disc pl-4">
                {report.limitations.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
