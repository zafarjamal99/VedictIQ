"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, RefreshCw, Search, Shuffle } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SelectInput, TextInput } from "@/components/ui/input-primitives";
import { saveDraftProblem } from "@/lib/storage";
import type { CatalogProblem, ProblemDifficulty } from "@/types/platform";

const TAG_FILTERS = [
  "",
  "array",
  "two-pointers",
  "sliding-window",
  "binary-search",
  "dynamic-programming",
  "graph",
  "tree",
  "greedy",
  "backtracking",
];

function DifficultyLabel({ difficulty }: { difficulty: ProblemDifficulty }) {
  const color =
    difficulty === "Easy"
      ? "var(--semantic-success)"
      : difficulty === "Medium"
        ? "var(--semantic-warning)"
        : "var(--semantic-critical)";
  return (
    <span className="font-mono text-xs font-medium" style={{ color }}>
      {difficulty}
    </span>
  );
}

export default function ProblemsExplorerPage() {
  const [query, setQuery] = useState("");
  const [difficulty, setDifficulty] = useState<"All" | ProblemDifficulty>("All");
  const [tag, setTag] = useState("");
  const [excludeSolved, setExcludeSolved] = useState(true);
  const [onlyAttempted, setOnlyAttempted] = useState(false);

  const [problems, setProblems] = useState<CatalogProblem[]>([]);
  const [samplingNote, setSamplingNote] = useState("");
  const [source, setSource] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [selectedProblem, setSelectedProblem] = useState<{
    problem: CatalogProblem;
    note: string;
    source: string;
  } | null>(null);
  const [recentSlugs, setRecentSlugs] = useState<string[]>([]);
  const [pickingRandom, setPickingRandom] = useState(false);

  const fetchProblems = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("query", query.trim());
      if (difficulty !== "All") params.set("difficulty", difficulty);
      if (tag) params.set("tags", tag);
      params.set("limit", "30");

      const res = await fetch(`/api/problems?${params.toString()}`, {
        cache: "no-store",
      });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        setProblems([]);
        setErrorMsg(body.error || "Unable to retrieve problems from provider.");
        setSamplingNote(body.samplingNote || "");
        return;
      }
      setProblems(body.problems ?? []);
      setSamplingNote(body.samplingNote ?? "");
      setSource(body.source ?? "");
    } catch {
      setErrorMsg("Network error while querying problem directory.");
    } finally {
      setLoading(false);
    }
  }, [query, difficulty, tag]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchProblems();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchProblems]);

  const handleFetchRandom = async () => {
    setPickingRandom(true);
    try {
      const params = new URLSearchParams();
      if (difficulty !== "All") params.set("difficulty", difficulty);
      if (tag) params.set("tags", tag);
      if (excludeSolved) params.set("excludeSolved", "true");
      if (onlyAttempted) params.set("onlyAttempted", "true");
      if (recentSlugs.length > 0) params.set("recentSlugs", recentSlugs.join(","));

      const res = await fetch(`/api/problems/random?${params.toString()}`, {
        cache: "no-store",
      });
      const body = await res.json();
      if (!res.ok || !body.ok || !body.problem) {
        toast.error(body.error || "No eligible random problem available.");
        return;
      }

      setSelectedProblem({
        problem: body.problem,
        note: body.samplingNote,
        source: body.source,
      });
      setRecentSlugs((prev) => [body.problem.slug, ...prev].slice(0, 15));
      toast.success(`Selected "${body.problem.title}".`);
    } catch {
      toast.error("Failed to fetch random problem.");
    } finally {
      setPickingRandom(false);
    }
  };

  const handleOpenInAuditor = (prob: CatalogProblem) => {
    saveDraftProblem({
      title: `${prob.title} (Pre-Publication Review)`,
      description: `Metadata from ${prob.source} (#${prob.external_id}, ${prob.difficulty}). Enter authorized materials below.`,
      statement: "",
      inputFormat: "",
      outputFormat: "",
      constraints: "",
      timeLimitMs: 2000,
      memoryLimitMB: 256,
      intendedDifficulty:
        prob.difficulty === "Easy" ? 1000 : prob.difficulty === "Medium" ? 1500 : 2100,
      intendedAlgorithm: "",
      tags: prob.topic_tags.slice(0, 12),
      language: "cpp",
      referenceSolution: "",
      timeComplexity: "",
      spaceComplexity: "",
      editorial: "",
      testStrategy: "",
      samples: [{ id: "s1", input: "", output: "", explanation: "" }],
    });
  };

  return (
    <AppShell
      pageTitle="Problem Explorer"
      headerActions={
        <Button
          variant="primary"
          size="sm"
          loading={pickingRandom}
          onClick={handleFetchRandom}
        >
          <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Random Problem</span>
        </Button>
      }
    >
      <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-8 space-y-8">
        {/* Search & Filters Bar */}
        <div className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <TextInput
                className="pl-10"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search problems by title..."
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <SelectInput
                aria-label="Filter difficulty"
                className="w-36"
                value={difficulty}
                onChange={(e) =>
                  setDifficulty(e.target.value as "All" | ProblemDifficulty)
                }
              >
                <option value="All">All difficulties</option>
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </SelectInput>

              <SelectInput
                aria-label="Filter topic"
                className="w-44"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
              >
                <option value="">All topics</option>
                {TAG_FILTERS.filter(Boolean).map((t) => (
                  <option key={t} value={t}>
                    {t.replace(/-/g, " ")}
                  </option>
                ))}
              </SelectInput>

              <Button
                variant="primary"
                size="md"
                loading={pickingRandom}
                onClick={handleFetchRandom}
              >
                <Shuffle className="h-4 w-4" aria-hidden="true" />
                <span>Random Problem</span>
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
            <div className="flex flex-wrap items-center gap-5">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={excludeSolved}
                  onChange={(e) => setExcludeSolved(e.target.checked)}
                  className="accent-[var(--text-primary)]"
                />
                <span>Unsolved only</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyAttempted}
                  onChange={(e) => setOnlyAttempted(e.target.checked)}
                  className="accent-[var(--text-primary)]"
                />
                <span>Previously attempted</span>
              </label>
            </div>

            <div className="flex items-center gap-3">
              {samplingNote && (
                <span className="text-[11px] text-[var(--text-muted)]">
                  {samplingNote}
                </span>
              )}
              <Button variant="ghost" size="sm" onClick={fetchProblems} loading={loading}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Refresh</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Selected / Random Problem Detail Strip */}
        {selectedProblem && (
          <section className="rounded-[8px] border border-[var(--border-standard)] bg-[var(--bg-sidebar)] p-5 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1.5">
              <div className="text-xs text-[var(--text-muted)]">
                Random Selection ({selectedProblem.source === "leetcode_live" ? "Live LeetCode" : "Cached Metadata"})
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  #{selectedProblem.problem.external_id}. {selectedProblem.problem.title}
                </h2>
                <DifficultyLabel difficulty={selectedProblem.problem.difficulty} />
                {selectedProblem.problem.acceptance_rate !== null && (
                  <span className="font-mono text-xs text-[var(--text-muted)]">
                    AC {selectedProblem.problem.acceptance_rate}%
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {selectedProblem.problem.topic_tags.map((t) => (
                  <Badge key={t}>{t}</Badge>
                ))}
              </div>
              <p className="text-[11px] text-[var(--text-muted)] pt-1">
                {selectedProblem.note}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href={`/practice?slug=${encodeURIComponent(selectedProblem.problem.slug)}`}
              >
                <Button variant="primary" size="sm">
                  Start Practice
                </Button>
              </Link>
              <Link
                href="/workspace"
                onClick={() => handleOpenInAuditor(selectedProblem.problem)}
              >
                <Button variant="outline" size="sm">
                  Manual Audit
                </Button>
              </Link>
              <a
                href={selectedProblem.problem.external_url}
                target="_blank"
                rel="noreferrer"
              >
                <Button variant="ghost" size="sm">
                  <span>LeetCode</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </a>
            </div>
          </section>
        )}

        {/* Directory Table or Error State */}
        {errorMsg ? (
          <div className="border-y border-[var(--border-subtle)] py-12 text-center space-y-3">
            <div className="text-sm font-medium text-[var(--text-primary)]">
              {errorMsg}
            </div>
            <p className="mx-auto max-w-md text-xs text-[var(--text-secondary)]">
              External problem data is unavailable right now. VerdictIQ never generates fake problem titles.
            </p>
            <Button variant="primary" size="sm" onClick={fetchProblems}>
              Retry
            </Button>
          </div>
        ) : (
          <>
            <div className="hidden lg:block overflow-x-auto border-y border-[var(--border-subtle)]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-xs font-medium text-[var(--text-muted)]">
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 pr-4">Problem title</th>
                    <th className="py-3 pr-4">Difficulty</th>
                    <th className="py-3 pr-4">Topics</th>
                    <th className="py-3 pr-4">Acceptance rate</th>
                    <th className="py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {loading && problems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-xs text-[var(--text-muted)]">
                        Loading problem directory...
                      </td>
                    </tr>
                  ) : problems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-xs text-[var(--text-muted)]">
                        No problems matched your search filters.
                      </td>
                    </tr>
                  ) : (
                    problems.map((p) => (
                      <tr
                        key={p.slug}
                        className="transition-colors hover:bg-[var(--bg-sidebar)]"
                      >
                        <td className="py-3.5 pr-4 font-mono text-xs text-[var(--text-muted)]">
                          {source === "cached_db" ? "Cached" : "Public"}
                        </td>
                        <td className="py-3.5 pr-4">
                          <div className="font-medium text-[var(--text-primary)]">
                            #{p.external_id}. {p.title}
                          </div>
                        </td>
                        <td className="py-3.5 pr-4">
                          <DifficultyLabel difficulty={p.difficulty} />
                        </td>
                        <td className="py-3.5 pr-4">
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {p.topic_tags.slice(0, 3).map((t) => (
                              <Badge key={t}>{t}</Badge>
                            ))}
                          </div>
                        </td>
                        <td className="py-3.5 pr-4 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                          {p.acceptance_rate !== null ? `${p.acceptance_rate}%` : "—"}
                        </td>
                        <td className="py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Link href={`/practice?slug=${encodeURIComponent(p.slug)}`}>
                              <Button variant="secondary" size="sm">
                                Practice
                              </Button>
                            </Link>
                            <Link href="/workspace" onClick={() => handleOpenInAuditor(p)}>
                              <Button variant="ghost" size="sm">
                                Audit
                              </Button>
                            </Link>
                            <a href={p.external_url} target="_blank" rel="noreferrer">
                              <Button variant="ghost" size="icon" aria-label={`Open ${p.title} on LeetCode`}>
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Button>
                            </a>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile / Tablet Compact Rows */}
            <div className="lg:hidden divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
              {problems.map((p) => (
                <div key={p.slug} className="py-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-medium text-[var(--text-primary)]">
                      #{p.external_id}. {p.title}
                    </div>
                    <DifficultyLabel difficulty={p.difficulty} />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {p.topic_tags.slice(0, 4).map((t) => (
                      <Badge key={t}>{t}</Badge>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      AC {p.acceptance_rate !== null ? `${p.acceptance_rate}%` : "—"}
                    </span>
                    <div className="flex items-center gap-2">
                      <Link href={`/practice?slug=${encodeURIComponent(p.slug)}`}>
                        <Button variant="primary" size="sm">
                          Practice
                        </Button>
                      </Link>
                      <a href={p.external_url} target="_blank" rel="noreferrer">
                        <Button variant="outline" size="sm">
                          LeetCode
                        </Button>
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
