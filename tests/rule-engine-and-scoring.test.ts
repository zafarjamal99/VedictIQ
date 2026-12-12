import { describe, expect, it, beforeEach } from "vitest";
import {
  analyzeComplexity,
  classifyComplexity,
  estimateOperationsForClass,
  parseConstraintsText,
  parseNumericToken,
} from "@/lib/audit/complexity";
import { runDeterministicAudit } from "@/lib/audit/rule-engine";
import {
  calculateAuditScores,
  deduplicateFindings,
} from "@/lib/audit/scoring";
import { DEMO_PROBLEMS } from "@/lib/demo-data";
import {
  computeClientCacheKey,
  loadAuditHistory,
  loadDraftProblem,
  saveAuditToHistory,
  saveDraftProblem,
} from "@/lib/storage";
import {
  aiAuditOutputSchema,
  auditRequestSchema,
} from "@/lib/validation/schemas";
import type { AuditFinding, ProblemInput } from "@/types/audit";

const BASE_CLEAN_PROBLEM: ProblemInput = DEMO_PROBLEMS[0].problem;

describe("Validation & Schema Contracts", () => {
  it("validates a standard audit request payload", () => {
    const res = auditRequestSchema.safeParse({
      problem: BASE_CLEAN_PROBLEM,
      mode: "quick",
    });
    expect(res.success).toBe(true);
  });

  it("rejects out-of-range time limits and empty titles", () => {
    const res = auditRequestSchema.safeParse({
      problem: {
        ...BASE_CLEAN_PROBLEM,
        title: "X",
        timeLimitMs: 10,
      },
      mode: "full",
    });
    expect(res.success).toBe(false);
  });
});

describe("Complexity & Constraint Parsing", () => {
  it("parses numeric tokens including powers and scientific notation", () => {
    expect(parseNumericToken("2 * 10^5")).toBe(200000);
    expect(parseNumericToken("-10^9")).toBe(-1000000000);
    expect(parseNumericToken("1,000,000")).toBe(1000000);
    expect(parseNumericToken("2e5")).toBe(200000);
  });

  it("detects invalid reversed numeric bounds", () => {
    const parsed = parseConstraintsText("100 <= n <= 50\n1 <= a_i <= 10^9");
    expect(parsed.invalidRanges).toHaveLength(1);
    expect(parsed.invalidRanges[0].variable).toBe("n");
  });

  it("classifies Big-O strings and estimates operation growth", () => {
    expect(classifyComplexity("O(n log n)")).toBe("O(n log n)");
    expect(classifyComplexity("O(n²)")).toBe("O(n^2)");
    const ops = estimateOperationsForClass("O(n^2)", 100_000, 1);
    expect(ops).toBe(10_000_000_000);
  });

  it("flags high scale risk when O(n^2) meets n <= 100,000", () => {
    const { estimate } = analyzeComplexity(DEMO_PROBLEMS[2].problem);
    expect(estimate.riskLevel).toBe("high");
    expect(estimate.parsedMaxN).toBe(100_000);
  });
});

describe("Deterministic Rule Engine", () => {
  it("flags CONSTRAINT_INVALID_RANGE when min > max", () => {
    const result = runDeterministicAudit({
      ...BASE_CLEAN_PROBLEM,
      constraints: "500 <= n <= 100",
    });
    expect(result.findings.some((f) => f.ruleId === "CONSTRAINT_INVALID_RANGE")).toBe(
      true,
    );
  });

  it("flags conflicting duplicate sample outputs", () => {
    const result = runDeterministicAudit(DEMO_PROBLEMS[2].problem);
    expect(
      result.findings.some((f) => f.ruleId?.startsWith("SAMPLE_CONFLICTING_OUTPUT")),
    ).toBe(true);
  });

  it("catches 32-bit overflow risk in Demo 2 and complexity mismatch in Demo 3", () => {
    const demo2 = runDeterministicAudit(DEMO_PROBLEMS[1].problem);
    expect(demo2.findings.some((f) => f.ruleId === "INTEGER_RANGE_RISK")).toBe(true);

    const demo3 = runDeterministicAudit(DEMO_PROBLEMS[2].problem);
    expect(demo3.findings.some((f) => f.ruleId === "COMPLEXITY_SCALE_RISK")).toBe(true);
  });

  it("passes bundled oracle verification on clean Demo 1", () => {
    const demo1 = runDeterministicAudit(DEMO_PROBLEMS[0].problem);
    expect(
      demo1.positiveFindings.some((p) => p.id === "pos-bundled-oracle"),
    ).toBe(true);
    expect(demo1.findings.filter((f) => f.severity === "critical")).toHaveLength(0);
  });
});

describe("Deduplication & Weighted Scoring", () => {
  it("deduplicates matching rule and AI findings and upgrades provenance to hybrid", () => {
    const f1: AuditFinding = {
      id: "rule-1",
      ruleId: "INTEGER_RANGE_RISK",
      category: "constraints",
      severity: "critical",
      title: "Potential 32-bit integer overflow in reference solution",
      section: "solution",
      evidence: "int sum = 0",
      explanation: "Overflow risk",
      impact: "Wrong answer",
      recommendation: "Use long long",
      source: "rule",
      verification: "HEURISTIC",
      confidence: "high",
    };
    const f2: AuditFinding = {
      ...f1,
      id: "ai-1",
      ruleId: undefined,
      source: "ai",
      verification: "AI_INFERRED",
    };
    const deduped = deduplicateFindings([f1, f2]);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].source).toBe("hybrid");
  });

  it("marks unassessed categories as null and computes partial normalized score", () => {
    const partialProblem: ProblemInput = {
      ...BASE_CLEAN_PROBLEM,
      editorial: "",
      testStrategy: "",
    };
    const det = runDeterministicAudit(partialProblem);
    const scoring = calculateAuditScores(partialProblem, det.findings, "quick", false);

    const editorialCat = scoring.categoryAssessments.find((c) => c.id === "editorial");
    expect(editorialCat?.assessed).toBe(false);
    expect(editorialCat?.score).toBeNull();
    expect(scoring.isPartialScore).toBe(true);
    expect(scoring.assessmentCoveragePercent).toBe(85);
  });

  it("overrides favorable score when a VERIFIED_STRUCTURAL critical finding exists", () => {
    const verifiedCritical: AuditFinding = {
      id: "rule-sample",
      ruleId: "SAMPLE_CONFLICTING_OUTPUT_2",
      category: "samples",
      severity: "critical",
      title: "Conflicting duplicate sample output",
      section: "samples",
      evidence: "Input maps to two outputs",
      explanation: "Contradiction",
      impact: "Invalid specification",
      recommendation: "Fix sample output",
      source: "rule",
      verification: "VERIFIED_STRUCTURAL",
      confidence: "high",
    };
    const scoring = calculateAuditScores(
      BASE_CLEAN_PROBLEM,
      [verifiedCritical],
      "full",
      true,
    );
    expect(scoring.overallScore).toBeGreaterThanOrEqual(85);
    expect(scoring.publicationReadiness).toBe("Major revision required");
  });

  it("flags urgent human review for AI-only critical findings", () => {
    const aiCritical: AuditFinding = {
      id: "ai-crit",
      category: "statement",
      severity: "critical",
      title: "Subtle wording ambiguity",
      section: "statement",
      evidence: "Unclear tie-breaking rule",
      explanation: "Could alter answers",
      impact: "WA risk",
      recommendation: "Clarify tie-breaking",
      source: "ai",
      verification: "AI_INFERRED",
      confidence: "medium",
    };
    const scoring = calculateAuditScores(BASE_CLEAN_PROBLEM, [aiCritical], "full", true);
    expect(scoring.requiresUrgentHumanReview).toBe(true);
    expect(scoring.publicationReadiness).toBe("Needs revision");
  });
});

describe("Storage Serialization & Recovery", () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => {
            store.set(k, v);
          },
          removeItem: (k: string) => {
            store.delete(k);
          },
        },
      },
      configurable: true,
    });
  });

  it("recovers gracefully from corrupted draft and history JSON", () => {
    store.set("verdictiq_v1_draft", "{broken-json");
    const draft = loadDraftProblem();
    expect(draft.recoveredFromCorruption).toBe(true);
    expect(store.has("verdictiq_v1_draft")).toBe(false);

    store.set("verdictiq_v1_history", '{"schemaVersion":999,"entries":"invalid"}');
    const history = loadAuditHistory();
    expect(history.recoveredFromCorruption).toBe(true);
    expect(history.entries).toEqual([]);
  });

  it("persists drafts, history, and builds distinct cache keys when inputs change", () => {
    saveDraftProblem(BASE_CLEAN_PROBLEM);
    const loaded = loadDraftProblem();
    expect(loaded.recoveredFromCorruption).toBe(false);
    expect(loaded.problem.title).toBe(BASE_CLEAN_PROBLEM.title);

    const k1 = computeClientCacheKey(BASE_CLEAN_PROBLEM, "full", "v1.0.0", "gemini-3.8-flash");
    const k2 = computeClientCacheKey(
      { ...BASE_CLEAN_PROBLEM, timeLimitMs: 1000 },
      "full",
      "v1.0.0",
      "gemini-3.8-flash",
    );
    expect(k1).not.toBe(k2);

    const det = runDeterministicAudit(BASE_CLEAN_PROBLEM);
    const scoring = calculateAuditScores(BASE_CLEAN_PROBLEM, det.findings, "quick", false);
    const fakeReport = {
      auditId: "aud_test123",
      timestamp: new Date().toISOString(),
      rubricVersion: "v1.0.0",
      inputFingerprint: k1,
      problemTitle: BASE_CLEAN_PROBLEM.title,
      auditMode: "quick" as const,
      overallScore: scoring.overallScore,
      isPartialScore: scoring.isPartialScore,
      assessmentCoveragePercent: scoring.assessmentCoveragePercent,
      auditDepthPercent: scoring.auditDepthPercent,
      publicationReadiness: scoring.publicationReadiness,
      readinessReason: scoring.readinessReason,
      requiresUrgentHumanReview: scoring.requiresUrgentHumanReview,
      severityCounts: scoring.severityCounts,
      difficulty: {
        available: false,
        minRating: null,
        maxRating: null,
        midpointRating: null,
        bandLabel: "Unavailable",
        confidence: "unavailable" as const,
        source: "unavailable" as const,
        reasoning: "test",
        disclaimer: "test",
        comparisonWithDeclared: {
          declared: null,
          deltaMin: null,
          deltaMax: null,
          alignment: "not_declared" as const,
          summary: "test",
        },
        factors: [],
      },
      complexityEstimate: det.complexityEstimate,
      categoryAssessments: scoring.categoryAssessments,
      findings: det.findings,
      positiveFindings: det.positiveFindings,
      edgeCaseRecommendations: det.edgeCaseRecommendations,
      missingAssessmentSections: det.missingAssessmentSections,
      limitations: [],
      durationMs: 5,
      providerStatus: {
        requestedMode: "quick" as const,
        executedMode: "deterministic_only" as const,
        providerName: "Rule",
        model: null,
        status: "bypassed_quick_mode" as const,
        message: "ok",
        retriedRepair: false,
        latencyMs: null,
      },
    };

    const next = saveAuditToHistory(fakeReport, BASE_CLEAN_PROBLEM);
    expect(next).toHaveLength(1);
    expect(loadAuditHistory().entries).toHaveLength(1);
  });

  it("validates AI structured output schema and rejects malformed payloads", () => {
    const bad = aiAuditOutputSchema.safeParse({ findings: "not-an-array" });
    expect(bad.success).toBe(false);
  });
});
