import type {
  AuditFinding,
  AuditMode,
  CategoryAssessment,
  FindingCategory,
  ProblemInput,
  PublicationReadiness,
  RubricCategoryId,
} from "@/types/audit";

export const RUBRIC_VERSION = "v1.0.0";

export const CATEGORY_DEFINITIONS: {
  id: RubricCategoryId;
  label: string;
  weight: number;
}[] = [
  { id: "statement", label: "Statement Clarity & Consistency", weight: 0.2 },
  {
    id: "constraints_complexity",
    label: "Constraint & Complexity Consistency",
    weight: 0.2,
  },
  { id: "samples", label: "Sample Consistency", weight: 0.15 },
  { id: "editorial", label: "Editorial Quality", weight: 0.15 },
  { id: "test_coverage", label: "Test & Edge-Case Coverage", weight: 0.2 },
  { id: "cross_section", label: "Cross-Section Consistency", weight: 0.1 },
];

export function mapFindingToRubricCategory(category: FindingCategory): RubricCategoryId {
  switch (category) {
    case "statement":
      return "statement";
    case "constraints":
    case "complexity":
      return "constraints_complexity";
    case "samples":
      return "samples";
    case "editorial":
      return "editorial";
    case "test_coverage":
    case "edge_cases":
      return "test_coverage";
    case "cross_section":
    case "unintended_solution":
      return "cross_section";
  }
}

const SEVERITY_RANK = { critical: 3, warning: 2, info: 1 } as const;
const SOURCE_RANK = { rule: 3, hybrid: 2, ai: 1 } as const;

function normalizeTextForDedupe(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenOverlap(a: string, b: string): number {
  const wordsA = new Set(a.split(" ").filter((w) => w.length > 2));
  const wordsB = new Set(b.split(" ").filter((w) => w.length > 2));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;
  let shared = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) shared += 1;
  }
  return shared / Math.min(wordsA.size, wordsB.size);
}

export function deduplicateFindings(findings: AuditFinding[]): AuditFinding[] {
  const result: AuditFinding[] = [];

  for (const candidate of findings) {
    const candidateRubric = mapFindingToRubricCategory(candidate.category);
    const candidateNorm = normalizeTextForDedupe(candidate.title);

    const matchIdx = result.findIndex((existing) => {
      if (candidate.dedupeKey && existing.dedupeKey && candidate.dedupeKey === existing.dedupeKey) {
        return true;
      }
      const existingRubric = mapFindingToRubricCategory(existing.category);
      if (existingRubric !== candidateRubric) return false;
      const existingNorm = normalizeTextForDedupe(existing.title);
      if (existingNorm === candidateNorm) return true;
      return tokenOverlap(existingNorm, candidateNorm) >= 0.72;
    });

    if (matchIdx === -1) {
      result.push(candidate);
    } else {
      const existing = result[matchIdx];
      // Preserve higher-provenance (rule over ai), mark hybrid if corroborated across sources
      const isCrossSource = existing.source !== candidate.source;
      const primary =
        SOURCE_RANK[candidate.source] > SOURCE_RANK[existing.source] ? candidate : existing;
      const secondary = primary === candidate ? existing : candidate;

      const mergedSeverity =
        SEVERITY_RANK[candidate.severity] > SEVERITY_RANK[existing.severity]
          ? candidate.severity
          : existing.severity;

      result[matchIdx] = {
        ...primary,
        severity: mergedSeverity,
        source: isCrossSource ? "hybrid" : primary.source,
        evidence:
          primary.evidence.length >= secondary.evidence.length
            ? primary.evidence
            : `${primary.evidence} | Corroborated: ${secondary.evidence}`,
      };
    }
  }

  return result.sort((a, b) => {
    const sevDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    if (sevDiff !== 0) return sevDiff;
    return SOURCE_RANK[b.source] - SOURCE_RANK[a.source];
  });
}

function getPenalty(finding: AuditFinding): number {
  if (finding.verification === "VERIFIED_STRUCTURAL" || finding.source === "rule") {
    if (finding.severity === "critical") return 35;
    if (finding.severity === "warning") return 14;
    return 4;
  }
  if (finding.verification === "HEURISTIC" || finding.source === "hybrid") {
    if (finding.severity === "critical") return 30;
    if (finding.severity === "warning") return 12;
    return 4;
  }
  // AI_INFERRED
  if (finding.severity === "critical") return 25;
  if (finding.severity === "warning") return 10;
  return 3;
}

function determineCategoryAssessability(
  id: RubricCategoryId,
  problem: ProblemInput,
  aiExecuted: boolean,
): { assessed: boolean; reason?: string; scope: string } {
  switch (id) {
    case "statement": {
      if (!problem.statement.trim() && !problem.inputFormat.trim() && !problem.outputFormat.trim()) {
        return {
          assessed: false,
          reason: "No statement or I/O specification provided.",
          scope: "Not Assessed",
        };
      }
      return {
        assessed: true,
        scope: aiExecuted ? "Structural + Heuristic + AI Semantic" : "Structural + Heuristic Only",
      };
    }
    case "constraints_complexity": {
      if (!problem.constraints.trim() && !problem.timeComplexity.trim()) {
        return {
          assessed: false,
          reason: "Constraints and declared time complexity are both absent.",
          scope: "Not Assessed",
        };
      }
      return {
        assessed: true,
        scope: aiExecuted ? "Parsed Bounds + Growth Heuristic + AI" : "Parsed Bounds + Growth Heuristic",
      };
    }
    case "samples": {
      if (problem.samples.length === 0) {
        return {
          assessed: false,
          reason: "No sample test cases supplied.",
          scope: "Not Assessed",
        };
      }
      return {
        assessed: true,
        scope: problem.demoId
          ? "Structural + Bundled Demo Validator"
          : aiExecuted
            ? "Structural + AI Consistency (No Code Execution)"
            : "Structural Checks Only",
      };
    }
    case "editorial": {
      if (!problem.editorial.trim()) {
        return {
          assessed: false,
          reason: "No editorial text provided.",
          scope: "Not Assessed",
        };
      }
      return {
        assessed: true,
        scope: aiExecuted ? "Heuristic + AI Proof Review" : "Structural & Keyword Heuristics",
      };
    }
    case "test_coverage": {
      if (!problem.testStrategy.trim() && problem.samples.length === 0) {
        return {
          assessed: false,
          reason: "No test strategy or sample cases provided.",
          scope: "Not Assessed",
        };
      }
      return {
        assessed: true,
        scope: "Strategy & Sample Heuristics (No Hidden Test Data)",
      };
    }
    case "cross_section": {
      const populatedSections = [
        problem.statement.trim().length > 0,
        problem.constraints.trim().length > 0,
        problem.referenceSolution.trim().length > 0,
        problem.editorial.trim().length > 0,
        problem.samples.length > 0,
        problem.timeComplexity.trim().length > 0,
      ].filter(Boolean).length;

      if (populatedSections < 2) {
        return {
          assessed: false,
          reason: "At least two populated sections are required for cross-section checks.",
          scope: "Not Assessed",
        };
      }
      return {
        assessed: true,
        scope: aiExecuted ? "Deterministic + AI Cross-Referencing" : "Deterministic Cross-Checks Only",
      };
    }
  }
}

export interface ScoringResult {
  overallScore: number | null;
  isPartialScore: boolean;
  assessmentCoveragePercent: number;
  auditDepthPercent: number;
  publicationReadiness: PublicationReadiness;
  readinessReason: string;
  requiresUrgentHumanReview: boolean;
  severityCounts: { critical: number; warning: number; info: number };
  categoryAssessments: CategoryAssessment[];
}

export function calculateAuditScores(
  problem: ProblemInput,
  dedupedFindings: AuditFinding[],
  mode: AuditMode,
  aiExecuted: boolean,
): ScoringResult {
  const categoryAssessments: CategoryAssessment[] = CATEGORY_DEFINITIONS.map((def) => {
    const assessability = determineCategoryAssessability(def.id, problem, aiExecuted);
    const catFindings = dedupedFindings.filter(
      (f) => mapFindingToRubricCategory(f.category) === def.id,
    );

    const counts = {
      critical: catFindings.filter((f) => f.severity === "critical").length,
      warning: catFindings.filter((f) => f.severity === "warning").length,
      info: catFindings.filter((f) => f.severity === "info").length,
    };

    if (!assessability.assessed) {
      return {
        id: def.id,
        label: def.label,
        weight: def.weight,
        assessed: false,
        score: null,
        verificationScope: assessability.scope,
        penaltyApplied: 0,
        findingCounts: counts,
        summary: assessability.reason ?? "Category could not be assessed.",
        unassessedReason: assessability.reason,
      };
    }

    const rawPenalty = catFindings.reduce((acc, f) => acc + getPenalty(f), 0);
    const score = Math.max(0, Math.min(100, Math.round(100 - rawPenalty)));

    let summary = "No material issues detected in assessed inputs.";
    if (counts.critical > 0) {
      summary = `${counts.critical} critical issue(s) identified requiring correction before publication.`;
    } else if (counts.warning > 0) {
      summary = `${counts.warning} warning(s) flagged for review and refinement.`;
    } else if (counts.info > 0) {
      summary = `${counts.info} informational note(s) surfaced.`;
    }

    return {
      id: def.id,
      label: def.label,
      weight: def.weight,
      assessed: true,
      score,
      verificationScope: assessability.scope,
      penaltyApplied: rawPenalty,
      findingCounts: counts,
      summary,
    };
  });

  const assessedCategories = categoryAssessments.filter((c) => c.assessed && c.score !== null);
  const totalAssessedWeight = assessedCategories.reduce((acc, c) => acc + c.weight, 0);
  const assessmentCoveragePercent = Math.round(totalAssessedWeight * 100);
  const isPartialScore = assessmentCoveragePercent < 100 || !aiExecuted;

  // Audit depth accounts for both rubric section coverage and whether AI semantic checks also ran
  const aiDepthFactor = aiExecuted ? 1.0 : mode === "quick" ? 0.65 : 0.65;
  const auditDepthPercent = Math.round(assessmentCoveragePercent * aiDepthFactor);

  const overallScore =
    totalAssessedWeight >= 0.3
      ? Math.round(
          assessedCategories.reduce((acc, c) => acc + (c.score ?? 0) * c.weight, 0) /
            totalAssessedWeight,
        )
      : null;

  const severityCounts = {
    critical: dedupedFindings.filter((f) => f.severity === "critical").length,
    warning: dedupedFindings.filter((f) => f.severity === "warning").length,
    info: dedupedFindings.filter((f) => f.severity === "info").length,
  };

  const verifiedCriticalCount = dedupedFindings.filter(
    (f) => f.severity === "critical" && f.verification === "VERIFIED_STRUCTURAL",
  ).length;
  const heuristicCriticalCount = dedupedFindings.filter(
    (f) => f.severity === "critical" && f.verification === "HEURISTIC",
  ).length;
  const aiOnlyCriticalCount = dedupedFindings.filter(
    (f) => f.severity === "critical" && f.verification === "AI_INFERRED",
  ).length;

  const requiresUrgentHumanReview = aiOnlyCriticalCount > 0;

  let publicationReadiness: PublicationReadiness;
  let readinessReason: string;

  if (overallScore === null || assessmentCoveragePercent < 50) {
    publicationReadiness = "Insufficient assessment coverage";
    readinessReason = `Only ${assessmentCoveragePercent}% of weighted audit sections could be evaluated; supply missing core problem fields before making a readiness decision.`;
  } else if (verifiedCriticalCount > 0) {
    publicationReadiness = "Major revision required";
    readinessReason = `${verifiedCriticalCount} verified structural critical issue(s) override numeric score (${overallScore}/100) and block review readiness.`;
  } else if (heuristicCriticalCount > 0) {
    publicationReadiness =
      overallScore < 70 || heuristicCriticalCount >= 2
        ? "Major revision required"
        : "Needs revision";
    readinessReason = `${heuristicCriticalCount} deterministic heuristic critical issue(s) (such as complexity scale or overflow risk) override an otherwise favorable score (${overallScore}/100).`;
  } else if (aiOnlyCriticalCount > 0) {
    publicationReadiness = "Needs revision";
    readinessReason = `${aiOnlyCriticalCount} AI-inferred critical concern(s) flagged for urgent human review before publication (not execution-verified).`;
  } else if (
    overallScore >= 85 &&
    severityCounts.warning <= 2 &&
    assessmentCoveragePercent >= 80
  ) {
    publicationReadiness = "Review-ready";
    readinessReason = aiExecuted
      ? "No critical findings detected across deterministic and AI checks; ready for human setter/tester sign-off (not a correctness guarantee)."
      : "No critical deterministic findings detected; ready for AI/human semantic review (deterministic-only mode does not verify algorithmic proof correctness).";
  } else if (overallScore >= 65) {
    publicationReadiness = "Needs revision";
    readinessReason = `Score ${overallScore}/100 with ${severityCounts.warning} warning(s) indicates targeted revisions are needed before review sign-off.`;
  } else {
    publicationReadiness = "Major revision required";
    readinessReason = `Score ${overallScore}/100 reflects multiple substantive weaknesses across audited sections.`;
  }

  return {
    overallScore,
    isPartialScore,
    assessmentCoveragePercent,
    auditDepthPercent,
    publicationReadiness,
    readinessReason,
    requiresUrgentHumanReview,
    severityCounts,
    categoryAssessments,
  };
}
