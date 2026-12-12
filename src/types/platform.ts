import type { ProgrammingLanguage } from "@/types/audit";

export type ProblemDifficulty = "Easy" | "Medium" | "Hard";

export type PracticeVerdict =
  | "Accepted"
  | "Wrong Answer"
  | "Time Limit Exceeded"
  | "Memory Limit Exceeded"
  | "Runtime Error"
  | "Compilation Error"
  | "Not completed";

export type PracticeSessionStatus = "active" | "paused" | "completed" | "abandoned";

export interface UserProfile {
  id: string;
  full_name: string;
  avatar_url: string | null;
  leetcode_username: string | null;
  preferred_language: ProgrammingLanguage;
  experience_level: string;
  target_difficulty: string;
  learning_goals: string[];
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface CatalogProblem {
  id?: string;
  external_id: string;
  source: "leetcode" | "manual";
  title: string;
  slug: string;
  difficulty: ProblemDifficulty;
  topic_tags: string[];
  acceptance_rate: number | null;
  external_url: string;
  is_premium: boolean;
  permitted_content: string | null;
  fetched_at: string;
}

export interface PracticeSessionRecord {
  id: string;
  user_id: string;
  problem_id: string;
  started_at: string;
  completed_at: string | null;
  active_duration_seconds: number;
  status: PracticeSessionStatus;
  language: string;
  created_at: string;
  problem?: CatalogProblem;
}

export interface SubmissionRecord {
  id: string;
  user_id: string;
  problem_id: string;
  practice_session_id: string | null;
  external_submission_id: string | null;
  verdict: PracticeVerdict;
  verdict_source: "self_reported" | "leetcode_public_import";
  execution_time_ms: number | null;
  memory_usage_kb: number | null;
  source_code: string | null;
  submitted_at: string;
  data_source: string;
  verification_status: "SELF_REPORTED" | "EXTERNAL_PUBLIC_ACCEPTED" | "UNVERIFIED";
  problem?: CatalogProblem;
}

export interface TopicMasteryRecord {
  id?: string;
  user_id?: string;
  topic: string;
  attempted_count: number;
  solved_count: number;
  mastery_score: number | null;
  confidence: "insufficient_data" | "low" | "medium" | "high";
  updated_at?: string;
  prerequisites?: string[];
  prerequisite_gap?: string | null;
  status_label?: string;
}

export interface MistakeRecord {
  id: string;
  user_id: string;
  submission_id: string | null;
  mistake_category: string;
  supporting_evidence: string;
  confidence: "high" | "medium" | "low";
  analysis_source: "deterministic" | "ai" | "hybrid";
  explanation: string;
  suggested_improvement: string;
  created_at: string;
}

export interface RecommendationRecord {
  id?: string;
  problem_id?: string;
  problem?: CatalogProblem;
  recommendation_type:
    | "weakness_remediation"
    | "prerequisite_gap"
    | "difficulty_progression"
    | "onboarding";
  reason: string;
  supporting_evidence: string;
  expected_objective: string;
  priority: number;
  status: "active" | "completed" | "dismissed";
}

export interface SyncLogRecord {
  id: string;
  user_id: string;
  provider: string;
  status: "ok" | "partial" | "error";
  imported_record_count: number;
  metadata: Record<string, unknown>;
  error_message: string | null;
  synced_at: string;
}

export interface PublicLeetCodeProfile {
  username: string;
  totalSolved: number;
  easySolved: number;
  mediumSolved: number;
  hardSolved: number;
  topicCounts: { tagName: string; tagSlug: string; problemsSolved: number }[];
  contestStats: {
    attendedContestsCount: number;
    rating: number | null;
    globalRanking: number | null;
    topPercentage: number | null;
    badgeName: string | null;
  } | null;
  capabilities: {
    supportsFailedSubmissions: false;
    supportsSolveDurations: false;
    supportsSourceCode: false;
    note: string;
  };
}

export interface PublicLeetCodeActivityItem {
  id: string;
  title: string;
  titleSlug: string;
  timestamp: string;
}

export interface ProblemFilters {
  query?: string;
  difficulty?: ProblemDifficulty | "All";
  tags?: string[];
  limit?: number;
  skip?: number;
  excludePremium?: boolean;
}

export interface ProblemPageResult {
  ok: boolean;
  total: number;
  problems: CatalogProblem[];
  source: "leetcode_live" | "cached_db" | "unavailable";
  samplingNote: string;
  error?: string;
}

export interface ProblemProvider {
  searchProblems(filters: ProblemFilters): Promise<ProblemPageResult>;
  getProblem(slug: string): Promise<{
    ok: boolean;
    problem: CatalogProblem | null;
    error?: string;
  }>;
  getPublicProfile(username: string): Promise<{
    ok: boolean;
    profile: PublicLeetCodeProfile | null;
    error?: string;
  }>;
  getAvailableActivity(username: string): Promise<{
    ok: boolean;
    items: PublicLeetCodeActivityItem[];
    error?: string;
  }>;
}

export interface OverviewAnalytics {
  uniqueProblemsAttempted: number;
  uniqueProblemsSolved: number;
  totalRecordedSubmissions: number;
  acceptedSubmissions: number;
  submissionAcceptanceRate: number | null;
  problemSuccessRate: number | null;
  averageActiveSolveSeconds: number | null;
  eligibleSolveTimeSessionsCount: number;
  currentPracticeStreakDays: number;
  longestPracticeStreakDays: number;
  totalActivePracticeSeconds: number;
  completedAudits: number;
}

export interface DifficultyAnalyticsItem {
  difficulty: ProblemDifficulty;
  uniqueAttempted: number;
  uniqueSolved: number;
  successRate: number | null;
  recordedAttempts: number;
  averageSolveSeconds: number | null;
}

export interface TimeSeriesActivityPoint {
  date: string;
  submissions: number;
  accepted: number;
  practiceMinutes: number;
}

export interface AnalyticsBundle {
  overview: OverviewAnalytics;
  byDifficulty: DifficultyAnalyticsItem[];
  byTopic: TopicMasteryRecord[];
  timeSeries: TimeSeriesActivityPoint[];
  mistakesByVerdict: { verdict: string; count: number }[];
  mistakesByCategory: { category: string; count: number }[];
  provenanceNotes: string[];
}
