export type ProgrammingLanguage =
  | "cpp"
  | "python"
  | "java"
  | "javascript"
  | "rust"
  | "other";

export type AuditMode = "full" | "quick";

export type WorkspaceSectionId =
  | "overview"
  | "statement"
  | "io_format"
  | "constraints"
  | "samples"
  | "approach"
  | "solution"
  | "editorial"
  | "test_strategy";

export type FindingSeverity = "critical" | "warning" | "info";

export type FindingCategory =
  | "statement"
  | "constraints"
  | "complexity"
  | "samples"
  | "editorial"
  | "test_coverage"
  | "edge_cases"
  | "unintended_solution"
  | "cross_section";

export type RubricCategoryId =
  | "statement"
  | "constraints_complexity"
  | "samples"
  | "editorial"
  | "test_coverage"
  | "cross_section";

export type FindingSource = "rule" | "ai" | "hybrid";

export type VerificationStatus =
  | "VERIFIED_STRUCTURAL"
  | "HEURISTIC"
  | "AI_INFERRED"
  | "NOT_ASSESSED";

export type ConfidenceLevel = "high" | "medium" | "low";

export type PublicationReadiness =
  | "Review-ready"
  | "Needs revision"
  | "Major revision required"
  | "Insufficient assessment coverage";

export interface SampleCase {
  id?: string;
  input: string;
  output: string;
  explanation: string;
}

export interface ProblemInput {
  title: string;
  description?: string;
  statement: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  timeLimitMs: number;
  memoryLimitMB: number;
  intendedDifficulty?: number | null;
  intendedAlgorithm: string;
  tags?: string[];
  language: ProgrammingLanguage;
  referenceSolution: string;
  timeComplexity: string;
  spaceComplexity: string;
  editorial: string;
  testStrategy: string;
  samples: SampleCase[];
  demoId?: string;
}

export interface AuditFinding {
  id: string;
  ruleId?: string;
  category: FindingCategory;
  severity: FindingSeverity;
  title: string;
  section: WorkspaceSectionId;
  evidence: string;
  explanation: string;
  impact: string;
  recommendation: string;
  source: FindingSource;
  verification: VerificationStatus;
  confidence: ConfidenceLevel;
  dedupeKey?: string;
}

export interface PositiveFinding {
  id: string;
  category: FindingCategory;
  title: string;
  evidence: string;
  source: FindingSource;
  verification: VerificationStatus;
}

export interface EdgeCaseRecommendation {
  id: string;
  title: string;
  category: string;
  rationale: string;
  suggestedInputPattern: string;
  priority: "high" | "medium" | "low";
  source: FindingSource;
}

export interface CategoryAssessment {
  id: RubricCategoryId;
  label: string;
  weight: number;
  assessed: boolean;
  score: number | null;
  verificationScope: string;
  penaltyApplied: number;
  findingCounts: {
    critical: number;
    warning: number;
    info: number;
  };
  summary: string;
  unassessedReason?: string;
}

export interface DifficultyFactor {
  id:
    | "algorithmic_knowledge"
    | "reasoning_complexity"
    | "implementation_complexity"
    | "edge_case_sensitivity"
    | "optimization_requirements";
  label: string;
  weight: number;
  score: number;
  explanation: string;
}

export interface DifficultyAssessment {
  available: boolean;
  minRating: number | null;
  maxRating: number | null;
  midpointRating: number | null;
  bandLabel: string;
  confidence: ConfidenceLevel | "unavailable";
  source: "deterministic_heuristic" | "ai_calibrated_heuristic" | "unavailable";
  reasoning: string;
  disclaimer: string;
  comparisonWithDeclared: {
    declared: number | null;
    deltaMin: number | null;
    deltaMax: number | null;
    alignment: "aligned" | "underestimated" | "overestimated" | "not_declared";
    summary: string;
  };
  factors: DifficultyFactor[];
}

export interface ComplexityEstimate {
  declaredTimeClass: string;
  parsedMaxN: number | null;
  parsedTestCases: number | null;
  effectiveN: number | null;
  estimatedOperations: number | null;
  operationBudgetEstimate: number;
  riskLevel: "low" | "moderate" | "high" | "unknown";
  explanation: string;
  caveat: string;
}

export type ProviderStatusCode =
  | "ok"
  | "bypassed_quick_mode"
  | "missing_api_key"
  | "invalid_api_key"
  | "rate_limited"
  | "quota_exhausted"
  | "timeout"
  | "malformed_output"
  | "unsupported_model"
  | "network_error"
  | "unauthorized_access_token"
  | "provider_error";

export interface ProviderStatus {
  requestedMode: AuditMode;
  executedMode: "ai_plus_deterministic" | "deterministic_only";
  providerName: string;
  model: string | null;
  status: ProviderStatusCode;
  message: string;
  retriedRepair: boolean;
  latencyMs: number | null;
}

export interface AuditReport {
  auditId: string;
  timestamp: string;
  rubricVersion: string;
  inputFingerprint: string;
  problemTitle: string;
  auditMode: AuditMode;
  overallScore: number | null;
  isPartialScore: boolean;
  assessmentCoveragePercent: number;
  auditDepthPercent: number;
  publicationReadiness: PublicationReadiness;
  readinessReason: string;
  requiresUrgentHumanReview: boolean;
  severityCounts: {
    critical: number;
    warning: number;
    info: number;
  };
  difficulty: DifficultyAssessment;
  complexityEstimate: ComplexityEstimate;
  categoryAssessments: CategoryAssessment[];
  findings: AuditFinding[];
  positiveFindings: PositiveFinding[];
  edgeCaseRecommendations: EdgeCaseRecommendation[];
  missingAssessmentSections: string[];
  limitations: string[];
  durationMs: number;
  providerStatus: ProviderStatus;
}

export interface AuditHistoryEntry {
  report: AuditReport;
  problemSnapshot: ProblemInput;
  isIllustrativeExample?: boolean;
}
