"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Pause, Play, Square } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  FieldLabel,
  SelectInput,
  TextInput,
} from "@/components/ui/input-primitives";
import { ReferenceCodeEditor } from "@/components/workspace/code-editor";
import type { ForensicFindingItem } from "@/lib/forensics/analyzer";
import type {
  CatalogProblem,
  PracticeSessionRecord,
  PracticeVerdict,
} from "@/types/platform";
import type { ProgrammingLanguage } from "@/types/audit";

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function PracticeInner() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const slugParam = searchParams.get("slug") ?? "";

  const [slugInput, setSlugInput] = useState(slugParam || "two-sum");
  const [problem, setProblem] = useState<CatalogProblem | null>(null);
  const [session, setSession] = useState<PracticeSessionRecord | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [running, setRunning] = useState(false);

  const [language, setLanguage] = useState<ProgrammingLanguage>("cpp");
  const [verdict, setVerdict] = useState<PracticeVerdict>("Accepted");
  const [sourceCode, setSourceCode] = useState("");
  const [runForensics, setRunForensics] = useState(true);
  const [includeAI, setIncludeAI] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [starting, setStarting] = useState(false);
  const [forensicFindings, setForensicFindings] = useState<ForensicFindingItem[]>(
    [],
  );

  useEffect(() => {
    if (!slugParam) return;
    let active = true;
    fetch(`/api/problems/${encodeURIComponent(slugParam)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!active) return;
        setSlugInput(slugParam);
        if (body?.ok && body.problem) {
          setProblem(body.problem);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [slugParam]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  const handleLoadAndStart = async () => {
    if (!slugInput.trim()) return;
    setStarting(true);
    try {
      const res = await fetch("/api/practice/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: slugInput.trim(), language }),
      });
      const body = await res.json();
      if (!res.ok) {
        toast.error(body.error || "Sign in to start a tracked practice session.");
        return;
      }
      setSession(body.session);
      setProblem(body.session.problem);
      setElapsedSec(0);
      setRunning(true);
      setForensicFindings([]);
      queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot"] });
      toast.success(`Started session for "${body.session.problem?.title}".`);
    } finally {
      setStarting(false);
    }
  };

  const handlePauseResume = async () => {
    if (!session) return;
    const nextStatus = running ? "paused" : "active";
    setRunning(!running);
    await fetch(`/api/practice/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: nextStatus,
        active_duration_seconds: elapsedSec,
      }),
    });
  };

  const handleCompleteOrAbandon = async (status: "completed" | "abandoned") => {
    if (!session) return;
    setRunning(false);
    await fetch(`/api/practice/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status,
        active_duration_seconds: elapsedSec,
      }),
    });
    if (status === "abandoned") setSession(null);
    queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot"] });
    toast.info(`Session marked ${status}.`);
  };

  const handleLogSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!problem?.id) {
      toast.error("Start a session first so the problem record is linked.");
      return;
    }
    setSubmitting(true);
    setRunning(false);
    try {
      if (session) {
        await fetch(`/api/practice/${session.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: verdict === "Accepted" ? "completed" : "paused",
            active_duration_seconds: elapsedSec,
            language,
          }),
        });
      }

      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          problemId: problem.id,
          practiceSessionId: session?.id ?? null,
          verdict,
          language,
          sourceCode,
          runForensics,
          includeAI,
          activeDurationSeconds: elapsedSec,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        toast.error(body.error || "Failed to log submission.");
        return;
      }

      setForensicFindings(body.forensics?.findings ?? []);
      queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot"] });
      toast.success(`Logged self-reported verdict: ${verdict}.`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      pageTitle="Practice"
      breadcrumbContext={problem?.title ?? "Session"}
      headerActions={
        <div className="flex items-center gap-3">
          <div className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
            {formatClock(elapsedSec)}
          </div>
          {session && (
            <>
              <Button variant="outline" size="sm" onClick={handlePauseResume}>
                {running ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Resume</span>
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleCompleteOrAbandon("completed")}
              >
                Complete
              </Button>
            </>
          )}
        </div>
      }
    >
      <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-8 space-y-8">
        {/* Session Selector */}
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end">
          <div className="flex-1 max-w-sm">
            <FieldLabel htmlFor="practice-slug" hint="LeetCode slug">
              Problem slug
            </FieldLabel>
            <TextInput
              id="practice-slug"
              value={slugInput}
              onChange={(e) => setSlugInput(e.target.value)}
              placeholder="e.g., two-sum"
            />
          </div>
          <Button
            type="button"
            variant="primary"
            size="md"
            loading={starting}
            onClick={handleLoadAndStart}
          >
            Start session
          </Button>
          <Link href="/problems">
            <Button type="button" variant="outline" size="md">
              Choose from Explorer
            </Button>
          </Link>
          {session && (
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => handleCompleteOrAbandon("abandoned")}
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Abandon</span>
            </Button>
          )}
        </div>

        {/* Distraction-Free Split Pane: Problem Left / Editor & Verdict Right */}
        {problem && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left: Problem Information & Attempt Recording */}
            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-3 border-b border-[var(--border-subtle)] pb-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                      #{problem.external_id}. {problem.title}
                    </h2>
                    <div className="mt-1 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                      <span>{problem.difficulty}</span>
                      {problem.acceptance_rate !== null && (
                        <span>• AC {problem.acceptance_rate}%</span>
                      )}
                    </div>
                  </div>
                  <a href={problem.external_url} target="_blank" rel="noreferrer">
                    <Button variant="outline" size="sm">
                      <span>LeetCode</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </a>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {problem.topic_tags.map((t) => (
                    <Badge key={t}>{t}</Badge>
                  ))}
                </div>

                <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                  Solve the problem directly on LeetCode, then record your attempt verdict below. Self-reported verdicts are stored with explicit <code className="font-mono">SELF_REPORTED</code> provenance.
                </p>
              </div>

              <form onSubmit={handleLogSubmission} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Log attempt verdict
                  </h3>
                  <Badge>SELF_REPORTED</Badge>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <FieldLabel htmlFor="practice-verdict">Verdict</FieldLabel>
                    <SelectInput
                      id="practice-verdict"
                      value={verdict}
                      onChange={(e) => setVerdict(e.target.value as PracticeVerdict)}
                    >
                      <option value="Accepted">Accepted</option>
                      <option value="Wrong Answer">Wrong Answer</option>
                      <option value="Time Limit Exceeded">Time Limit Exceeded</option>
                      <option value="Memory Limit Exceeded">Memory Limit Exceeded</option>
                      <option value="Runtime Error">Runtime Error</option>
                      <option value="Compilation Error">Compilation Error</option>
                      <option value="Not completed">Not completed</option>
                    </SelectInput>
                  </div>

                  <div>
                    <FieldLabel htmlFor="practice-lang">Language</FieldLabel>
                    <SelectInput
                      id="practice-lang"
                      value={language}
                      onChange={(e) =>
                        setLanguage(e.target.value as ProgrammingLanguage)
                      }
                    >
                      <option value="cpp">C++</option>
                      <option value="python">Python</option>
                      <option value="java">Java</option>
                      <option value="javascript">JavaScript</option>
                      <option value="rust">Rust</option>
                    </SelectInput>
                  </div>
                </div>

                <div className="space-y-2 text-xs text-[var(--text-secondary)]">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={runForensics}
                      onChange={(e) => setRunForensics(e.target.checked)}
                      className="accent-[var(--text-primary)]"
                    />
                    <span>Run deterministic mistake forensics on pasted code</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeAI}
                      onChange={(e) => setIncludeAI(e.target.checked)}
                      disabled={!runForensics}
                      className="accent-[var(--text-primary)]"
                    />
                    <span>Include optional Gemini post-practice review</span>
                  </label>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  className="w-full"
                  loading={submitting}
                >
                  Record Submission
                </Button>
              </form>
            </div>

            {/* Right: Minimal Code Editor + Post-Practice Forensics */}
            <div className="lg:col-span-7 space-y-5">
              <div>
                <FieldLabel hint="Static post-practice review only">
                  Solution notes / code
                </FieldLabel>
                <ReferenceCodeEditor
                  value={sourceCode}
                  onChange={setSourceCode}
                  language={language}
                />
              </div>

              {forensicFindings.length > 0 && (
                <div className="space-y-3 border-t border-[var(--border-subtle)] pt-5">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    Post-practice forensics ({forensicFindings.length})
                  </h3>
                  <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                    {forensicFindings.map((f, i) => (
                      <div key={i} className="py-3.5 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {f.mistakeCategory}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--text-muted)]">
                            {f.analysisSource} • {f.confidence}
                          </span>
                        </div>
                        <div className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--text-primary)]">
                          {f.supportingEvidence}
                        </div>
                        <p className="text-[var(--text-secondary)]">{f.explanation}</p>
                        <p className="text-[var(--text-primary)]">
                          Recommendation: {f.suggestedImprovement}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function PracticePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-main)]" />}>
      <PracticeInner />
    </Suspense>
  );
}
