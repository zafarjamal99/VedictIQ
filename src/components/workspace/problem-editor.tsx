"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import {
  Controller,
  useFieldArray,
  useFormContext,
} from "react-hook-form";
import {
  AlertCircle,
  BookText,
  Code2,
  Cpu,
  FileText,
  FlaskConical,
  Gauge,
  ListChecks,
  Maximize2,
  Minimize2,
  Plus,
  SlidersHorizontal,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  FieldError,
  FieldLabel,
  SelectInput,
  TextArea,
  TextInput,
} from "@/components/ui/input-primitives";
import { cn } from "@/lib/utils";
import type {
  AuditFinding,
  ProblemInput,
  ProgrammingLanguage,
  WorkspaceSectionId,
} from "@/types/audit";

const ReferenceCodeEditor = dynamic(
  () =>
    import("@/components/workspace/code-editor").then(
      (mod) => mod.ReferenceCodeEditor,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-[360px] animate-pulse rounded-[8px] border border-[var(--border-standard)] bg-[var(--bg-elevated)]" />
    ),
  },
);

export const WORKSPACE_SECTIONS: {
  id: WorkspaceSectionId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "overview", label: "Problem Info", shortLabel: "Info", icon: FileText },
  { id: "statement", label: "Problem Statement", shortLabel: "Statement", icon: BookText },
  { id: "io_format", label: "I/O Format", shortLabel: "I/O", icon: Terminal },
  { id: "constraints", label: "Constraints", shortLabel: "Bounds", icon: SlidersHorizontal },
  { id: "samples", label: "Sample Cases", shortLabel: "Samples", icon: ListChecks },
  { id: "approach", label: "Intended Approach", shortLabel: "Approach", icon: Gauge },
  { id: "solution", label: "Reference Solution", shortLabel: "Code", icon: Code2 },
  { id: "editorial", label: "Editorial & Proof", shortLabel: "Editorial", icon: Cpu },
  { id: "test_strategy", label: "Test Strategy", shortLabel: "Tests", icon: FlaskConical },
];

export function getSectionStatus(
  id: WorkspaceSectionId,
  values: ProblemInput,
): "complete" | "partial" | "empty" {
  switch (id) {
    case "overview":
      if (
        values.title.trim().length >= 2 &&
        (values.description?.trim() || (values.tags?.length ?? 0) > 0)
      ) {
        return "complete";
      }
      return values.title.trim().length > 0 ? "partial" : "empty";
    case "statement":
      if (values.statement.trim().length >= 40) return "complete";
      return values.statement.trim().length > 0 ? "partial" : "empty";
    case "io_format":
      if (values.inputFormat.trim() && values.outputFormat.trim()) return "complete";
      return values.inputFormat.trim() || values.outputFormat.trim()
        ? "partial"
        : "empty";
    case "constraints":
      if (
        values.constraints.trim() &&
        values.timeLimitMs > 0 &&
        values.memoryLimitMB > 0
      ) {
        return "complete";
      }
      return values.constraints.trim() ? "partial" : "empty";
    case "samples": {
      const filled = values.samples.filter(
        (s) => s.input.trim() && s.output.trim(),
      );
      if (filled.length >= 2) return "complete";
      return filled.length > 0 ? "partial" : "empty";
    }
    case "approach":
      if (
        values.intendedAlgorithm.trim() &&
        values.timeComplexity.trim() &&
        values.spaceComplexity.trim()
      ) {
        return "complete";
      }
      return values.intendedAlgorithm.trim() || values.timeComplexity.trim()
        ? "partial"
        : "empty";
    case "solution":
      return values.referenceSolution.trim().length >= 20 ? "complete" : "empty";
    case "editorial":
      if (values.editorial.trim().length >= 100) return "complete";
      return values.editorial.trim().length > 0 ? "partial" : "empty";
    case "test_strategy":
      if (values.testStrategy.trim().length >= 40) return "complete";
      return values.testStrategy.trim().length > 0 ? "partial" : "empty";
  }
}

export function ProblemEditor({
  activeSection,
  onSelectSection,
  findings = [],
}: {
  activeSection: WorkspaceSectionId;
  onSelectSection: (section: WorkspaceSectionId) => void;
  findings?: AuditFinding[];
}) {
  const {
    register,
    control,
    watch,
    setValue,
    formState: { errors },
  } = useFormContext<ProblemInput>();

  const { fields, append, remove } = useFieldArray({
    control,
    name: "samples",
  });

  const [tagDraft, setTagDraft] = useState("");
  const [expandedLongText, setExpandedLongText] = useState(false);
  const watchedValues = watch();

  const handleAddTag = () => {
    const clean = tagDraft.trim().toLowerCase();
    if (!clean) return;
    const current = watchedValues.tags ?? [];
    if (current.length >= 12 || current.includes(clean)) {
      setTagDraft("");
      return;
    }
    setValue("tags", [...current, clean], { shouldDirty: true });
    setTagDraft("");
  };

  const handleRemoveTag = (tag: string) => {
    const current = watchedValues.tags ?? [];
    setValue(
      "tags",
      current.filter((t) => t !== tag),
      { shouldDirty: true },
    );
  };

  const currentMeta =
    WORKSPACE_SECTIONS.find((s) => s.id === activeSection) ?? WORKSPACE_SECTIONS[0];
  const currentIdx = WORKSPACE_SECTIONS.findIndex((s) => s.id === activeSection);

  return (
    <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
      {/* Compact Horizontal Section Tab Strip */}
      <div
        role="tablist"
        aria-label="Problem Sections"
        className="flex flex-wrap items-center gap-1 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-2"
      >
        {WORKSPACE_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const isActive = sec.id === activeSection;
          const status = getSectionStatus(sec.id, watchedValues);
          const issueCount = findings.filter((f) => f.section === sec.id).length;

          return (
            <button
              key={sec.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectSection(sec.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)] cursor-pointer transition-colors duration-150",
                isActive
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-standard)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] border border-transparent",
              )}
            >
              <Icon
                className={cn(
                  "h-3.5 w-3.5 shrink-0",
                  isActive ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]",
                )}
                aria-hidden="true"
              />
              <span>{sec.shortLabel}</span>
              {issueCount > 0 ? (
                <span className="rounded bg-[var(--semantic-critical-bg)] px-1 font-mono text-[10px] text-[var(--semantic-critical)]">
                  {issueCount}
                </span>
              ) : (
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    status === "complete"
                      ? "bg-[var(--semantic-success)]"
                      : status === "partial"
                        ? "bg-[var(--semantic-warning)]"
                        : "bg-[var(--border-strong)]",
                  )}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Section Header */}
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs text-[var(--text-muted)]">
            0{currentIdx + 1}
          </span>
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
            {currentMeta.label}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {(activeSection === "statement" || activeSection === "editorial") && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setExpandedLongText((v) => !v)}
            >
              {expandedLongText ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Compact</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Expand</span>
                </>
              )}
            </Button>
          )}
          {currentIdx > 0 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onSelectSection(WORKSPACE_SECTIONS[currentIdx - 1].id)}
            >
              Previous
            </Button>
          )}
          {currentIdx < WORKSPACE_SECTIONS.length - 1 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onSelectSection(WORKSPACE_SECTIONS[currentIdx + 1].id)}
            >
              Next
            </Button>
          )}
        </div>
      </div>

      {/* Authoring Body */}
      <div className="p-5 sm:p-6 space-y-5">
        {activeSection === "overview" && (
          <div className="space-y-5">
            <div>
              <FieldLabel htmlFor="problem-title" required hint="2–200 chars">
                Problem Title
              </FieldLabel>
              <TextInput
                id="problem-title"
                placeholder="e.g., Minimum Length Target Window"
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? "title-err" : undefined}
                {...register("title")}
              />
              <FieldError id="title-err" message={errors.title?.message} />
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-5">
              <FieldLabel
                htmlFor="problem-description"
                hint="Concise internal context for co-testers"
              >
                Setter Summary / Notes
              </FieldLabel>
              <TextArea
                id="problem-description"
                rows={3}
                placeholder="Summary of core problem concept and contest slot..."
                {...register("description")}
              />
              <FieldError message={errors.description?.message} />
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-5">
              <FieldLabel htmlFor="problem-tag-input" hint="Up to 12 topic tags">
                Algorithm & Topic Tags
              </FieldLabel>
              <div className="flex gap-2">
                <TextInput
                  id="problem-tag-input"
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder="two pointers, dp, graphs..."
                />
                <Button type="button" variant="outline" onClick={handleAddTag}>
                  Add Tag
                </Button>
              </div>
              {(watchedValues.tags?.length ?? 0) > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {watchedValues.tags?.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-standard)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                    >
                      <span>{tag}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(tag)}
                        aria-label={`Remove tag ${tag}`}
                        className="text-[var(--text-muted)] hover:text-[var(--semantic-critical)] cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeSection === "statement" && (
          <div className="space-y-3">
            <FieldLabel
              htmlFor="problem-statement"
              required
              hint={`${watchedValues.statement.length} / 25,000 chars`}
            >
              Problem Statement
            </FieldLabel>
            <TextArea
              id="problem-statement"
              rows={expandedLongText ? 20 : 12}
              placeholder="Define every variable, indexing convention (0-based or 1-based), edge rules, and sentinel outputs (-1, YES/NO)."
              {...register("statement")}
            />
            <FieldError message={errors.statement?.message} />
          </div>
        )}

        {activeSection === "io_format" && (
          <div className="space-y-5">
            <div>
              <FieldLabel htmlFor="input-format" required>
                Input Format
              </FieldLabel>
              <TextArea
                id="input-format"
                rows={5}
                placeholder="Line 1: n and k... Line 2: n space-separated integers..."
                {...register("inputFormat")}
              />
              <FieldError message={errors.inputFormat?.message} />
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-5">
              <FieldLabel htmlFor="output-format" required>
                Output Format
              </FieldLabel>
              <TextArea
                id="output-format"
                rows={5}
                placeholder="Output a single integer, or -1 if no solution exists."
                {...register("outputFormat")}
              />
              <FieldError message={errors.outputFormat?.message} />
            </div>
          </div>
        )}

        {activeSection === "constraints" && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="time-limit-ms" required hint="100 – 60,000 ms">
                  Time Limit (ms)
                </FieldLabel>
                <TextInput
                  id="time-limit-ms"
                  type="number"
                  className="font-mono tabular-nums"
                  {...register("timeLimitMs", { valueAsNumber: true })}
                />
                <FieldError message={errors.timeLimitMs?.message} />
              </div>

              <div>
                <FieldLabel htmlFor="memory-limit-mb" required hint="16 – 4,096 MB">
                  Memory Limit (MB)
                </FieldLabel>
                <TextInput
                  id="memory-limit-mb"
                  type="number"
                  className="font-mono tabular-nums"
                  {...register("memoryLimitMB", { valueAsNumber: true })}
                />
                <FieldError message={errors.memoryLimitMB?.message} />
              </div>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-5">
              <FieldLabel
                htmlFor="constraints-text"
                required
                hint="Explicit inequalities e.g. 1 <= n <= 2 * 10^5"
              >
                Constraints Specification
              </FieldLabel>
              <TextArea
                id="constraints-text"
                rows={7}
                className="font-mono text-xs"
                placeholder={"1 <= n <= 2 * 10^5\n-10^9 <= a_i <= 10^9"}
                {...register("constraints")}
              />
              <FieldError message={errors.constraints?.message} />
            </div>
          </div>
        )}

        {activeSection === "samples" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[var(--text-secondary)]">
                Input/output pairs checked structurally for emptiness, duplicate conflicts, and bound consistency.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={fields.length >= 20}
                onClick={() =>
                  append({
                    id: `sample-${Date.now()}`,
                    input: "",
                    output: "",
                    explanation: "",
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Sample</span>
              </Button>
            </div>

            {fields.length === 0 ? (
              <div className="rounded-[8px] border border-dashed border-[var(--border-standard)] p-6 text-center text-xs text-[var(--text-muted)]">
                No sample test cases added yet.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                {fields.map((field, index) => (
                  <div key={field.id} className="py-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-[var(--accent-mint)]">
                        Sample #{index + 1}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => remove(index)}
                        aria-label={`Remove Sample #${index + 1}`}
                        className="text-[var(--text-muted)] hover:text-[var(--semantic-critical)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </Button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div>
                        <FieldLabel htmlFor={`sample-in-${index}`}>Input</FieldLabel>
                        <TextArea
                          id={`sample-in-${index}`}
                          rows={4}
                          className="font-mono text-xs"
                          {...register(`samples.${index}.input`)}
                        />
                      </div>
                      <div>
                        <FieldLabel htmlFor={`sample-out-${index}`}>
                          Expected Output
                        </FieldLabel>
                        <TextArea
                          id={`sample-out-${index}`}
                          rows={4}
                          className="font-mono text-xs"
                          {...register(`samples.${index}.output`)}
                        />
                      </div>
                    </div>

                    <div>
                      <FieldLabel htmlFor={`sample-exp-${index}`}>
                        Explanation
                      </FieldLabel>
                      <TextArea
                        id={`sample-exp-${index}`}
                        rows={2}
                        {...register(`samples.${index}.explanation`)}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeSection === "approach" && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <FieldLabel htmlFor="intended-difficulty" hint="Optional (400–3500)">
                  Intended Difficulty
                </FieldLabel>
                <Controller
                  control={control}
                  name="intendedDifficulty"
                  render={({ field }) => (
                    <TextInput
                      id="intended-difficulty"
                      type="number"
                      className="font-mono tabular-nums"
                      placeholder="1400"
                      value={field.value ?? ""}
                      onChange={(e) => {
                        const v = e.target.value;
                        field.onChange(v === "" ? null : Number(v));
                      }}
                    />
                  )}
                />
                <FieldError message={errors.intendedDifficulty?.message} />
              </div>

              <div>
                <FieldLabel htmlFor="time-complexity" hint="e.g., O(n log n)">
                  Time Complexity
                </FieldLabel>
                <TextInput
                  id="time-complexity"
                  className="font-mono"
                  placeholder="O(n log n)"
                  {...register("timeComplexity")}
                />
                <FieldError message={errors.timeComplexity?.message} />
              </div>

              <div>
                <FieldLabel htmlFor="space-complexity" hint="e.g., O(n)">
                  Space Complexity
                </FieldLabel>
                <TextInput
                  id="space-complexity"
                  className="font-mono"
                  placeholder="O(n)"
                  {...register("spaceComplexity")}
                />
                <FieldError message={errors.spaceComplexity?.message} />
              </div>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-5">
              <FieldLabel htmlFor="intended-algorithm">
                Intended Algorithm & Core Observations
              </FieldLabel>
              <TextArea
                id="intended-algorithm"
                rows={5}
                placeholder="Outline the intended algorithm, key invariants, and data structures..."
                {...register("intendedAlgorithm")}
              />
              <FieldError message={errors.intendedAlgorithm?.message} />
            </div>
          </div>
        )}

        {activeSection === "solution" && (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="w-full sm:w-56">
                <FieldLabel htmlFor="solution-language">
                  Programming Language
                </FieldLabel>
                <SelectInput id="solution-language" {...register("language")}>
                  <option value="cpp">C++ (GCC / C++20)</option>
                  <option value="python">Python 3 / PyPy</option>
                  <option value="java">Java</option>
                  <option value="javascript">JavaScript / Node.js</option>
                  <option value="rust">Rust</option>
                  <option value="other">Other</option>
                </SelectInput>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <AlertCircle className="h-3.5 w-3.5 text-[var(--text-primary)]" aria-hidden="true" />
                <span>Static & semantic audit only — code is never executed on server.</span>
              </div>
            </div>

            <div>
              <FieldLabel hint={`${watchedValues.referenceSolution.length} / 35,000 chars`}>
                Reference Solution Source
              </FieldLabel>
              <Controller
                control={control}
                name="referenceSolution"
                render={({ field }) => (
                  <ReferenceCodeEditor
                    value={field.value}
                    onChange={field.onChange}
                    language={watchedValues.language as ProgrammingLanguage}
                  />
                )}
              />
              <FieldError message={errors.referenceSolution?.message} />
            </div>
          </div>
        )}

        {activeSection === "editorial" && (
          <div className="space-y-3">
            <FieldLabel
              htmlFor="editorial-text"
              hint={`${watchedValues.editorial.length} / 25,000 chars`}
            >
              Editorial & Correctness Proof
            </FieldLabel>
            <TextArea
              id="editorial-text"
              rows={expandedLongText ? 20 : 12}
              placeholder="Document key observations, invariant/correctness proof, edge cases, and time/space complexity..."
              {...register("editorial")}
            />
            <FieldError message={errors.editorial?.message} />
          </div>
        )}

        {activeSection === "test_strategy" && (
          <div className="space-y-3">
            <FieldLabel
              htmlFor="test-strategy-text"
              hint={`${watchedValues.testStrategy.length} / 12,000 chars`}
            >
              Test-Generation & Stress-Testing Strategy
            </FieldLabel>
            <TextArea
              id="test-strategy-text"
              rows={10}
              placeholder="List min/max boundaries, equal/sorted/reverse-sorted cases, overflow checks, anti-heuristic cases, and brute-force stress comparisons..."
              {...register("testStrategy")}
            />
            <FieldError message={errors.testStrategy?.message} />
          </div>
        )}
      </div>
    </div>
  );
}
