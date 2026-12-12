import crypto from "crypto";
import { GeminiAuditProvider } from "@/lib/ai/gemini";
import type { AIProviderExecutionResult, AuditAIProvider } from "@/lib/ai/provider";
import {
  buildDifficultyComparison,
  computeDeterministicDifficulty,
  DIFFICULTY_DISCLAIMER,
} from "@/lib/audit/difficulty";
import { runDeterministicAudit } from "@/lib/audit/rule-engine";
import {
  calculateAuditScores,
  deduplicateFindings,
  RUBRIC_VERSION,
} from "@/lib/audit/scoring";
import { stableHash } from "@/lib/utils";
import type {
  AuditFinding,
  AuditMode,
  AuditReport,
  DifficultyAssessment,
  EdgeCaseRecommendation,
  PositiveFinding,
  ProblemInput,
  ProviderStatus,
} from "@/types/audit";

export interface RunAuditOptions {
  problem: ProblemInput;
  mode: AuditMode;
  provider?: AuditAIProvider;
  accessToken?: string | null;
  bypassCache?: boolean;
}

// Best-effort per-instance cache to conserve free-tier AI quota on identical replays
// (not a distributed store or distributed rate limiter).
const MAX_WARM_CACHE_ENTRIES = 24;
const WARM_CACHE_TTL_MS = 5 * 60 * 1000;
const warmServerCache = new Map<
  string,
  { storedAt: number; report: AuditReport }
>();

function verifyAccessToken(providedToken: string | null | undefined): boolean {
  const expected = process.env.AUDIT_ACCESS_TOKEN?.trim();
  if (!expected) return true;
  if (!providedToken) return false;
  const a = Buffer.from(providedToken.trim());
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function mergeDifficulty(
  deterministic: DifficultyAssessment,
  aiResult: AIProviderExecutionResult | null,
  problem: ProblemInput,
): DifficultyAssessment {
  if (!aiResult?.ok || !aiResult.data) {
    return deterministic;
  }

  const aiDiff = aiResult.data.difficulty;
  const minRating = Math.min(aiDiff.estimatedMinRating, aiDiff.estimatedMaxRating);
  const maxRating = Math.max(aiDiff.estimatedMinRating, aiDiff.estimatedMaxRating);
  const midpoint = Math.round((minRating + maxRating) / 2);

  let divisionHint = "Div. 2 A–B";
  if (midpoint >= 2300) divisionHint = "Div. 1 C–D";
  else if (midpoint >= 1900) divisionHint = "Div. 1 A–B / Div. 2 D–E";
  else if (midpoint >= 1600) divisionHint = "Div. 2 C–D";
  else if (midpoint >= 1300) divisionHint = "Div. 2 B–C";
  else if (midpoint >= 1000) divisionHint = "Div. 2 A–B";
  else divisionHint = "Div. 3 / Div. 4";

  return {
    available: true,
    minRating,
    maxRating,
    midpointRating: midpoint,
    bandLabel: `${minRating}–${maxRating} (${divisionHint})`,
    confidence: aiDiff.confidence,
    source: "ai_calibrated_heuristic",
    reasoning: aiDiff.reasoning,
    disclaimer: DIFFICULTY_DISCLAIMER,
    comparisonWithDeclared: buildDifficultyComparison(
      minRating,
      maxRating,
      problem.intendedDifficulty,
    ),
    factors: [
      {
        id: "algorithmic_knowledge",
        label: "Algorithmic knowledge",
        weight: 0.3,
        score: Math.round(aiDiff.factors.algorithmicKnowledge.score),
        explanation: aiDiff.factors.algorithmicKnowledge.explanation,
      },
      {
        id: "reasoning_complexity",
        label: "Reasoning complexity",
        weight: 0.3,
        score: Math.round(aiDiff.factors.reasoningComplexity.score),
        explanation: aiDiff.factors.reasoningComplexity.explanation,
      },
      {
        id: "implementation_complexity",
        label: "Implementation complexity",
        weight: 0.2,
        score: Math.round(aiDiff.factors.implementationComplexity.score),
        explanation: aiDiff.factors.implementationComplexity.explanation,
      },
      {
        id: "edge_case_sensitivity",
        label: "Edge-case sensitivity",
        weight: 0.1,
        score: Math.round(aiDiff.factors.edgeCaseSensitivity.score),
        explanation: aiDiff.factors.edgeCaseSensitivity.explanation,
      },
      {
        id: "optimization_requirements",
        label: "Optimization requirements",
        weight: 0.1,
        score: Math.round(aiDiff.factors.optimizationRequirements.score),
        explanation: aiDiff.factors.optimizationRequirements.explanation,
      },
    ],
  };
}

export async function runAuditOrchestrator(
  options: RunAuditOptions,
): Promise<AuditReport> {
  const startedAt = Date.now();
  const { problem, mode, bypassCache = false } = options;
  const modelConfigured = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
  const serverCacheKey = stableHash({
    problem,
    mode,
    rubricVersion: RUBRIC_VERSION,
    model: mode === "full" ? modelConfigured : "deterministic",
  });

  if (mode === "full" && !bypassCache && !options.provider) {
    const cached = warmServerCache.get(serverCacheKey);
    if (cached && Date.now() - cached.storedAt < WARM_CACHE_TTL_MS) {
      return {
        ...cached.report,
        auditId: `aud_${crypto.randomUUID().slice(0, 12)}`,
        timestamp: new Date().toISOString(),
        durationMs: Math.max(1, Date.now() - startedAt),
      };
    }
  }

  // 1. Always execute deterministic rules independently first
  const deterministic = runDeterministicAudit(problem);
  const deterministicDifficulty = computeDeterministicDifficulty(
    problem,
    deterministic.parsedConstraints,
  );

  let aiResult: AIProviderExecutionResult | null = null;
  let providerStatus: ProviderStatus;

  if (mode === "quick") {
    providerStatus = {
      requestedMode: "quick",
      executedMode: "deterministic_only",
      providerName: "Deterministic Rule Engine",
      model: null,
      status: "bypassed_quick_mode",
      message:
        "Deterministic Quick Check completed locally without external AI calls.",
      retriedRepair: false,
      latencyMs: null,
    };
  } else if (!verifyAccessToken(options.accessToken)) {
    providerStatus = {
      requestedMode: "full",
      executedMode: "deterministic_only",
      providerName: "Google Gemini",
      model: modelConfigured,
      status: "unauthorized_access_token",
      message:
        "Full AI audit requires a valid server access token (AUDIT_ACCESS_TOKEN). Deterministic audit completed without external AI analysis.",
      retriedRepair: false,
      latencyMs: null,
    };
  } else {
    const provider = options.provider ?? new GeminiAuditProvider();
    const summaryForAI =
      deterministic.findings
        .map((f) => `- [${f.severity.toUpperCase()}] ${f.ruleId}: ${f.title} (${f.evidence})`)
        .join("\n") || "No deterministic rule violations flagged.";

    aiResult = await provider.analyzeProblem(problem, summaryForAI);
    providerStatus = {
      requestedMode: "full",
      executedMode: aiResult.ok ? "ai_plus_deterministic" : "deterministic_only",
      providerName: aiResult.providerName,
      model: aiResult.model,
      status: aiResult.status,
      message: aiResult.message,
      retriedRepair: aiResult.retriedRepair,
      latencyMs: aiResult.latencyMs,
    };
  }

  const aiExecuted = Boolean(aiResult?.ok && aiResult.data);

  // 2. Normalize AI findings & merge with deterministic findings
  const aiFindings: AuditFinding[] =
    aiResult?.ok && aiResult.data
      ? aiResult.data.findings.map((f, idx) => ({
          id: `ai-finding-${idx + 1}`,
          category: f.category,
          severity: f.severity,
          title: f.title,
          section: f.section,
          evidence: f.evidence,
          explanation: f.explanation,
          impact: f.impact,
          recommendation: f.recommendation,
          source: "ai",
          verification: "AI_INFERRED",
          confidence: f.confidence,
        }))
      : [];

  const mergedFindings = deduplicateFindings([
    ...deterministic.findings,
    ...aiFindings,
  ]);

  const aiPositives: PositiveFinding[] =
    aiResult?.ok && aiResult.data
      ? aiResult.data.positiveFindings.map((p, idx) => ({
          id: `ai-pos-${idx + 1}`,
          category: p.category,
          title: p.title,
          evidence: p.evidence,
          source: "ai",
          verification: "AI_INFERRED",
        }))
      : [];

  const aiEdgeCases: EdgeCaseRecommendation[] =
    aiResult?.ok && aiResult.data
      ? aiResult.data.edgeCaseRecommendations.map((e, idx) => ({
          id: `ai-edge-${idx + 1}`,
          title: e.title,
          category: e.category,
          rationale: e.rationale,
          suggestedInputPattern: e.suggestedInputPattern,
          priority: e.priority,
          source: "ai",
        }))
      : [];

  // Deduplicate edge case recommendations by normalized title
  const edgeMap = new Map<string, EdgeCaseRecommendation>();
  for (const item of [...deterministic.edgeCaseRecommendations, ...aiEdgeCases]) {
    const key = item.title.toLowerCase().trim();
    if (!edgeMap.has(key)) {
      edgeMap.set(key, item);
    }
  }

  const missingSections = [...deterministic.missingAssessmentSections];
  if (!aiExecuted) {
    missingSections.push(
      "AI semantic analysis (statement ambiguity, unintended solutions, and deep editorial proof verification) was not executed.",
    );
  }
  if (aiResult?.ok && aiResult.data?.unassessedAreas.length) {
    missingSections.push(...aiResult.data.unassessedAreas);
  }

  // 3. Calculate transparent weighted scoring & overrides
  const scoring = calculateAuditScores(problem, mergedFindings, mode, aiExecuted);
  const difficulty = mergeDifficulty(deterministicDifficulty, aiResult, problem);

  const limitations: string[] = [
    "VerdictIQ never compiles or executes user-submitted code on the server; reference solution complexity and runtime safety are inferred statically or heuristically.",
    "Complexity operation counts represent mathematical growth approximations, not hardware runtime guarantees.",
    "Hidden judge test suites are not uploaded; test coverage reflects samples and stated generation strategy only.",
    "Heuristic difficulty bands are decision-support estimates and do not represent official Codeforces calibration.",
  ];
  if (!aiExecuted) {
    limitations.unshift(
      `Executed in deterministic-only mode (${providerStatus.status}): semantic ambiguities, subtle proof flaws, and unintended solution paths require AI-assisted or human review.`,
    );
  }

  const inputFingerprint = stableHash({
    problem,
    mode,
    rubricVersion: RUBRIC_VERSION,
    model: aiExecuted ? providerStatus.model : "deterministic",
  });

  const report: AuditReport = {
    auditId: `aud_${crypto.randomUUID().slice(0, 12)}`,
    timestamp: new Date().toISOString(),
    rubricVersion: RUBRIC_VERSION,
    inputFingerprint,
    problemTitle: problem.title,
    auditMode: mode,
    overallScore: scoring.overallScore,
    isPartialScore: scoring.isPartialScore,
    assessmentCoveragePercent: scoring.assessmentCoveragePercent,
    auditDepthPercent: scoring.auditDepthPercent,
    publicationReadiness: scoring.publicationReadiness,
    readinessReason: scoring.readinessReason,
    requiresUrgentHumanReview: scoring.requiresUrgentHumanReview,
    severityCounts: scoring.severityCounts,
    difficulty,
    complexityEstimate: deterministic.complexityEstimate,
    categoryAssessments: scoring.categoryAssessments,
    findings: mergedFindings,
    positiveFindings: [...deterministic.positiveFindings, ...aiPositives],
    edgeCaseRecommendations: Array.from(edgeMap.values()),
    missingAssessmentSections: Array.from(new Set(missingSections)),
    limitations,
    durationMs: Math.max(1, Date.now() - startedAt),
    providerStatus,
  };

  if (mode === "full" && aiExecuted && !options.provider) {
    if (warmServerCache.size >= MAX_WARM_CACHE_ENTRIES) {
      const oldestKey = warmServerCache.keys().next().value;
      if (oldestKey) warmServerCache.delete(oldestKey);
    }
    warmServerCache.set(serverCacheKey, {
      storedAt: Date.now(),
      report,
    });
  }

  return report;
}
