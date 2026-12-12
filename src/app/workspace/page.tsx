"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Cpu,
  FileUp,
  FolderOpen,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { AuditDashboard } from "@/components/audit/audit-dashboard";
import { AppShell, fetchHealthOnce, type HealthInfo } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { TextArea } from "@/components/ui/input-primitives";
import {
  getSectionStatus,
  ProblemEditor,
  WORKSPACE_SECTIONS,
} from "@/components/workspace/problem-editor";
import { RUBRIC_VERSION } from "@/lib/audit/scoring";
import { DEMO_PROBLEMS } from "@/lib/demo-data";
import { parseImportedProblemData } from "@/lib/export";
import {
  clearDraftProblem,
  computeClientCacheKey,
  DEFAULT_EMPTY_PROBLEM,
  getCachedAuditReport,
  getSessionAccessToken,
  loadAuditHistory,
  loadDraftProblem,
  saveAuditToHistory,
  saveDraftProblem,
  setCachedAuditReport,
} from "@/lib/storage";
import { cn } from "@/lib/utils";
import { problemInputSchema } from "@/lib/validation/schemas";
import type {
  AuditMode,
  AuditReport,
  ProblemInput,
  WorkspaceSectionId,
} from "@/types/audit";

function WorkspaceInner() {
  const searchParams = useSearchParams();
  const [viewMode, setViewMode] = useState<"editor" | "results">("editor");
  const [activeSection, setActiveSection] = useState<WorkspaceSectionId>("overview");
  const [activeReport, setActiveReport] = useState<AuditReport | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditStage, setAuditStage] = useState<string>("");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [draftSavedLabel, setDraftSavedLabel] = useState("Draft ready");
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const inFlightRef = useRef(false);
  const hydratedRef = useRef(false);

  const methods = useForm<ProblemInput>({
    resolver: zodResolver(problemInputSchema) as never,
    defaultValues: DEFAULT_EMPTY_PROBLEM,
    mode: "onChange",
  });

  const {
    reset,
    getValues,
    control,
    formState: { errors },
  } = methods;
  const watchedProblem = useWatch({ control });

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const demoParam = searchParams.get("demo");
      const reportIdParam = searchParams.get("reportId");
      const isNewParam = searchParams.get("new");

      if (isNewParam === "1") {
        clearDraftProblem();
        reset(DEFAULT_EMPTY_PROBLEM);
        setActiveReport(null);
        setViewMode("editor");
        setActiveSection("overview");
        hydratedRef.current = true;
        return;
      }

      if (reportIdParam) {
        const { entries, recoveredFromCorruption } = loadAuditHistory();
        if (recoveredFromCorruption) {
          toast.warning("Corrupted audit history was safely reset.");
        }
        const match = entries.find((e) => e.report.auditId === reportIdParam);
        if (match) {
          reset(match.problemSnapshot);
          setActiveReport(match.report);
          setViewMode("results");
          hydratedRef.current = true;
          return;
        }
      }

      if (demoParam) {
        const demo = DEMO_PROBLEMS.find((d) => d.id === demoParam);
        if (demo) {
          reset(demo.problem);
          saveDraftProblem(demo.problem);
          setActiveReport(null);
          setViewMode("editor");
          toast.success(`Loaded demo: ${demo.problem.title}`);
          hydratedRef.current = true;
          return;
        }
      }

      const { problem, recoveredFromCorruption } = loadDraftProblem();
      if (recoveredFromCorruption) {
        toast.warning("Recovered from corrupted local draft storage.");
      }
      reset(problem);
      hydratedRef.current = true;
    });
    return () => {
      active = false;
    };
  }, [searchParams, reset]);

  useEffect(() => {
    let active = true;
    fetchHealthOnce().then((data) => {
      if (active && data) setHealth(data);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    const timer = setTimeout(() => {
      saveDraftProblem(watchedProblem as ProblemInput);
      setDraftSavedLabel("Draft saved locally");
    }, 350);
    return () => clearTimeout(timer);
  }, [watchedProblem]);

  // Real elapsed timer while audit request is active
  useEffect(() => {
    if (!isAuditing) return;
    const interval = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isAuditing]);

  const executeAudit = useCallback(
    async (mode: AuditMode, bypassCache = false) => {
      if (inFlightRef.current) return;

      setAuditStage("Validating problem materials");
      const valid = await methods.trigger();
      const problemValues = getValues();
      if (!valid) {
        toast.error("Please fix highlighted form validation errors before auditing.");
        setActiveSection("overview");
        setViewMode("editor");
        setAuditStage("");
        return;
      }

      const configuredModel = health?.capabilities.configuredModel ?? null;
      const cacheKey = computeClientCacheKey(
        problemValues,
        mode,
        RUBRIC_VERSION,
        configuredModel,
      );

      if (!bypassCache) {
        const cached = getCachedAuditReport(cacheKey);
        if (cached) {
          setActiveReport(cached);
          setViewMode("results");
          toast.info("Loaded matching cached audit result. Click 'Rerun Audit' for a fresh pass.");
          setAuditStage("");
          return;
        }
      }

      inFlightRef.current = true;
      setElapsedSec(0);
      setIsAuditing(true);
      setAuditStage(
        mode === "full"
          ? "Running deterministic checks & performing AI-assisted analysis"
          : "Running deterministic checks",
      );

      try {
        const token = getSessionAccessToken();
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (token) {
          headers["x-verdictiq-access-token"] = token;
        }

        const res = await fetch("/api/audit", {
          method: "POST",
          headers,
          body: JSON.stringify({ problem: problemValues, mode, bypassCache }),
        });

        setAuditStage("Preparing audit report");
        const payload = await res.json();
        if (!res.ok) {
          toast.error(payload.message || "Audit request failed validation.");
          return;
        }

        const report = payload as AuditReport;
        setActiveReport(report);
        setViewMode("results");
        saveAuditToHistory(report, problemValues);
        setCachedAuditReport(cacheKey, report);

        if (
          report.auditMode === "full" &&
          report.providerStatus.executedMode === "deterministic_only"
        ) {
          toast.warning(
            `AI unavailable (${report.providerStatus.status}). Deterministic audit completed.`,
          );
        } else {
          toast.success(
            mode === "quick"
              ? "Deterministic quick audit completed."
              : "Full hybrid audit completed.",
          );
        }
      } catch {
        toast.error("Network error while reaching /api/audit.");
      } finally {
        inFlightRef.current = false;
        setIsAuditing(false);
        setAuditStage("");
      }
    },
    [methods, getValues, health],
  );

  const handleLoadDemo = (demoId: string) => {
    const found = DEMO_PROBLEMS.find((d) => d.id === demoId);
    if (!found) return;
    reset(found.problem);
    saveDraftProblem(found.problem);
    setActiveReport(null);
    setViewMode("editor");
    setActiveSection("overview");
    setDemoModalOpen(false);
    toast.success(`Loaded "${found.problem.title}" (${found.badge}).`);
  };

  const handleImportSubmit = () => {
    try {
      const parsed = parseImportedProblemData(importText);
      const current = getValues();
      const merged: ProblemInput = {
        ...current,
        ...parsed,
        demoId: undefined,
      };
      reset(merged);
      saveDraftProblem(merged);
      setImportModalOpen(false);
      setImportText("");
      toast.success("Imported problem data into workspace.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not parse imported problem data.",
      );
    }
  };

  const handleConfirmReset = () => {
    clearDraftProblem();
    reset(DEFAULT_EMPTY_PROBLEM);
    setActiveReport(null);
    setViewMode("editor");
    setActiveSection("overview");
    setResetModalOpen(false);
    toast.success("Workspace reset to a clean blank problem.");
  };

  const completedSectionsCount = WORKSPACE_SECTIONS.filter(
    (s) => getSectionStatus(s.id, watchedProblem as ProblemInput) === "complete",
  ).length;
  const errorKeys = Object.keys(errors);

  return (
    <AppShell
      pageTitle="Problem Auditor"
      breadcrumbContext={watchedProblem?.title?.trim() || "Untitled Problem"}
      health={health}
      headerActions={
        <div className="flex items-center gap-1 rounded-[8px] border border-[var(--border-standard)] bg-[var(--bg-secondary)] p-0.5">
          <button
            type="button"
            onClick={() => setViewMode("editor")}
            className={cn(
              "rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
              viewMode === "editor"
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent",
            )}
          >
            Editor
          </button>
          <button
            type="button"
            disabled={!activeReport}
            onClick={() => activeReport && setViewMode("results")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-40 cursor-pointer",
              viewMode === "results"
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent",
            )}
          >
            <span>Audit Report</span>
            {activeReport && activeReport.overallScore !== null && (
              <span className="rounded bg-[var(--bg-secondary)] px-1.5 py-0.5 font-mono text-[10px] tabular-nums">
                {activeReport.overallScore}
              </span>
            )}
          </button>
        </div>
      }
    >
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 space-y-5">
        {/* Compact Editor Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setDemoModalOpen(true)}
            >
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Load Demo</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setImportModalOpen(true)}
            >
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Import</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setResetModalOpen(true)}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </Button>
            <span className="inline-flex items-center gap-1.5 px-2 text-[11px] text-[var(--text-muted)]">
              <Check className="h-3 w-3 text-[var(--semantic-success)]" aria-hidden="true" />
              {draftSavedLabel}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={isAuditing}
              onClick={() => executeAudit("quick", false)}
            >
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Deterministic Quick Check</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              loading={isAuditing}
              onClick={() => executeAudit("full", false)}
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Run Full Audit</span>
            </Button>
          </div>
        </div>

        {/* Honest Stage-Based Loading Banner (No fake progress percentage) */}
        {isAuditing && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-[8px] border border-[var(--border-standard)] bg-[var(--bg-surface)] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-3">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--text-primary)]" aria-hidden="true" />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  {auditStage}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Validating schema, executing deterministic rules, and normalizing evidence...
                </div>
              </div>
            </div>
            <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
              Elapsed: {elapsedSec}s
            </span>
          </div>
        )}

        {viewMode === "editor" || !activeReport ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            {/* Main Authoring Environment (8 cols) */}
            <div className="lg:col-span-8">
              <FormProvider {...methods}>
                <ProblemEditor
                  activeSection={activeSection}
                  onSelectSection={setActiveSection}
                  findings={activeReport?.findings}
                />
              </FormProvider>
            </div>

            {/* Supporting Inspector Panel (4 cols, stacked on smaller screens) */}
            <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
              {/* Primary Run Audit Control */}
              <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                    Audit Configuration
                  </h3>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {completedSectionsCount}/9 complete
                  </span>
                </div>

                <div className="space-y-2">
                  <Button
                    type="button"
                    variant="primary"
                    className="w-full"
                    loading={isAuditing}
                    onClick={() => executeAudit("full", false)}
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Run Full Audit</span>
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    className="w-full"
                    loading={isAuditing}
                    onClick={() => executeAudit("quick", false)}
                  >
                    <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Deterministic Quick Check</span>
                  </Button>
                </div>

                <p className="flex items-start gap-2 text-[11px] leading-snug text-[var(--text-muted)]">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
                  <span>
                    Full AI Audit sends problem text to the configured Gemini provider. Use Quick Check for 100% local deterministic review.
                  </span>
                </p>
              </div>

              {/* Validation Warnings if present */}
              {errorKeys.length > 0 && (
                <div
                  role="alert"
                  className="rounded-[8px] border border-[var(--semantic-critical)]/30 bg-[var(--semantic-critical-bg)] p-4 space-y-1.5"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--semantic-critical)]">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{errorKeys.length} validation error(s)</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Check fields in: {errorKeys.join(", ")}
                  </p>
                </div>
              )}

              {/* Section Completion List */}
              <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                  Section Completion
                </h3>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {WORKSPACE_SECTIONS.map((sec, idx) => {
                    const status = getSectionStatus(
                      sec.id,
                      watchedProblem as ProblemInput,
                    );
                    const isActive = sec.id === activeSection;
                    const issueCount =
                      activeReport?.findings.filter((f) => f.section === sec.id)
                        .length ?? 0;

                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => setActiveSection(sec.id)}
                        className={cn(
                          "flex w-full items-center justify-between py-2 text-left text-xs transition-colors cursor-pointer",
                          isActive
                            ? "text-[var(--text-primary)] font-semibold"
                            : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                        )}
                      >
                        <span className="flex items-center gap-2">
                          <span className="font-mono text-[10px] text-[var(--text-muted)]">
                            0{idx + 1}
                          </span>
                          <span>{sec.label}</span>
                        </span>
                        <span className="flex items-center gap-2">
                          {issueCount > 0 && (
                            <span className="font-mono text-[10px] text-[var(--semantic-critical)]">
                              {issueCount} issue{issueCount > 1 ? "s" : ""}
                            </span>
                          )}
                          {status === "complete" ? (
                            <CheckCircle2
                              className="h-3.5 w-3.5 text-[var(--semantic-success)]"
                              aria-hidden="true"
                            />
                          ) : (
                            <span
                              className={cn(
                                "h-2 w-2 rounded-full",
                                status === "partial"
                                  ? "bg-[var(--semantic-warning)]"
                                  : "bg-[var(--border-strong)]",
                              )}
                            />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Problem Metadata Summary */}
              <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5 text-xs">
                <h3 className="font-semibold text-[var(--text-primary)]">
                  Problem Metadata
                </h3>
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Time / Memory</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {watchedProblem?.timeLimitMs ?? 2000}ms /{" "}
                    {watchedProblem?.memoryLimitMB ?? 256}MB
                  </span>
                </div>
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Samples</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {watchedProblem?.samples?.length ?? 0} case(s)
                  </span>
                </div>
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Declared Complexity</span>
                  <span className="font-mono text-[var(--text-primary)]">
                    {watchedProblem?.timeComplexity || "Not set"}
                  </span>
                </div>
              </div>
            </aside>
          </div>
        ) : (
          <AuditDashboard
            report={activeReport}
            isRerunning={isAuditing}
            onEditProblem={() => setViewMode("editor")}
            onRerunAudit={(mode, bypass) => executeAudit(mode, bypass)}
            onNavigateToSection={(section) => {
              setActiveSection(section);
              setViewMode("editor");
            }}
          />
        )}
      </div>

      {/* Load Demo Modal */}
      <Dialog open={demoModalOpen} onOpenChange={setDemoModalOpen}>
        <DialogContent
          className="max-w-2xl"
          title="Load Curated Demo Problem"
          description="Optional problem-setting examples with real deterministic checks and bundled sample validators."
        >
          <div className="space-y-3">
            {DEMO_PROBLEMS.map((demo) => (
              <div
                key={demo.id}
                className="rounded-[10px] border border-[var(--border-standard)] bg-[var(--bg-elevated)]/60 p-4 space-y-2"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {demo.problem.title}
                      </span>
                      <span className="rounded bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent-mint)]">
                        {demo.badge}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {demo.summary}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() => handleLoadDemo(demo.id)}
                    className="shrink-0"
                  >
                    Load Demo
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Import Problem Modal */}
      <Dialog open={importModalOpen} onOpenChange={setImportModalOpen}>
        <DialogContent
          className="max-w-xl"
          title="Import Problem JSON or Structured Text"
          description="Paste a VerdictIQ JSON object or Markdown sections (# Title, ## Statement, ## Input, ## Output, ## Constraints)."
        >
          <div className="space-y-4">
            <TextArea
              rows={9}
              className="font-mono text-xs"
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder='{"title": "My Problem", "statement": "...", "constraints": "1 <= n <= 10^5"}'
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setImportModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="button" variant="primary" onClick={handleImportSubmit}>
                Import into Editor
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Reset Confirmation Modal */}
      <Dialog open={resetModalOpen} onOpenChange={setResetModalOpen}>
        <DialogContent
          title="Reset Workspace Form?"
          description="This clears your current unsaved problem draft and active audit view from the editor."
        >
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setResetModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" variant="danger" onClick={handleConfirmReset}>
              Reset Form
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--bg-main)] p-8 text-sm text-[var(--text-muted)]">
          Loading Audit Workspace...
        </div>
      }
    >
      <WorkspaceInner />
    </Suspense>
  );
}
