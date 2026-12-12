import { describe, expect, it, vi, afterEach } from "vitest";
import { GET as analyticsOverviewHandler } from "@/app/api/analytics/overview/route";
import { POST as performanceAnalysisHandler } from "@/app/api/analysis/performance/route";
import { POST as practiceStartHandler } from "@/app/api/practice/start/route";
import { GET as profileHandler } from "@/app/api/profile/route";
import { computeUserAnalytics, deduplicateSubmissions } from "@/lib/analytics/engine";
import { runDeterministicCodeForensics } from "@/lib/forensics/analyzer";
import { LeetCodePublicProvider } from "@/lib/leetcode/provider";
import { computeTopicMastery } from "@/lib/mastery/engine";
import { generateRealRecommendations } from "@/lib/recommendations/engine";
import type {
  CatalogProblem,
  PracticeSessionRecord,
  SubmissionRecord,
} from "@/types/platform";

afterEach(() => {
  vi.restoreAllMocks();
});

const SAMPLE_PROBLEMS: CatalogProblem[] = [
  {
    id: "p1",
    external_id: "1",
    source: "leetcode",
    title: "Two Sum",
    slug: "two-sum",
    difficulty: "Easy",
    topic_tags: ["Array", "Hash Table"],
    acceptance_rate: 52.1,
    external_url: "https://leetcode.com/problems/two-sum/",
    is_premium: false,
    permitted_content: null,
    fetched_at: "2026-12-12T10:00:00Z",
  },
  {
    id: "p2",
    external_id: "33",
    source: "leetcode",
    title: "Search in Rotated Sorted Array",
    slug: "search-in-rotated-sorted-array",
    difficulty: "Medium",
    topic_tags: ["Array", "Binary Search"],
    acceptance_rate: 41.2,
    external_url: "https://leetcode.com/problems/search-in-rotated-sorted-array/",
    is_premium: false,
    permitted_content: null,
    fetched_at: "2026-12-12T10:00:00Z",
  },
  {
    id: "p3",
    external_id: "875",
    source: "leetcode",
    title: "Koko Eating Bananas",
    slug: "koko-eating-bananas",
    difficulty: "Medium",
    topic_tags: ["Array", "Binary Search"],
    acceptance_rate: 49.0,
    external_url: "https://leetcode.com/problems/koko-eating-bananas/",
    is_premium: false,
    permitted_content: null,
    fetched_at: "2026-12-12T10:00:00Z",
  },
  {
    id: "p4",
    external_id: "4",
    source: "leetcode",
    title: "Median of Two Sorted Arrays",
    slug: "median-of-two-sorted-arrays",
    difficulty: "Hard",
    topic_tags: ["Array", "Binary Search"],
    acceptance_rate: 40.5,
    external_url: "https://leetcode.com/problems/median-of-two-sorted-arrays/",
    is_premium: false,
    permitted_content: null,
    fetched_at: "2026-12-12T10:00:00Z",
  },
];

describe("Analytics & Deduplication Engine", () => {
  it("returns null rates and zero counts for a brand-new user with zero activity", () => {
    const bundle = computeUserAnalytics({
      sessions: [],
      submissions: [],
      problemsById: new Map(),
      mistakes: [],
      completedAuditsCount: 0,
    });
    expect(bundle.overview.uniqueProblemsAttempted).toBe(0);
    expect(bundle.overview.submissionAcceptanceRate).toBeNull();
    expect(bundle.overview.problemSuccessRate).toBeNull();
    expect(bundle.overview.averageActiveSolveSeconds).toBeNull();
    expect(bundle.byTopic).toEqual([]);
    expect(bundle.timeSeries).toEqual([]);
  });

  it("separates submission acceptance rate from problem success rate and excludes unknown durations", () => {
    const problemsById = new Map(SAMPLE_PROBLEMS.map((p) => [p.id!, p]));
    const sessions: PracticeSessionRecord[] = [
      {
        id: "s1",
        user_id: "u1",
        problem_id: "p1",
        started_at: "2026-12-12T08:00:00Z",
        completed_at: "2026-12-12T08:10:00Z",
        active_duration_seconds: 600,
        status: "completed",
        language: "cpp",
        created_at: "2026-12-12T08:00:00Z",
      },
      {
        id: "s2",
        user_id: "u1",
        problem_id: "p2",
        started_at: "2026-12-12T09:00:00Z",
        completed_at: null,
        active_duration_seconds: 0, // incomplete / unknown duration must be excluded
        status: "active",
        language: "cpp",
        created_at: "2026-12-12T09:00:00Z",
      },
    ];

    const submissions: SubmissionRecord[] = [
      {
        id: "sub1",
        user_id: "u1",
        problem_id: "p1",
        practice_session_id: "s1",
        external_submission_id: null,
        verdict: "Wrong Answer",
        verdict_source: "self_reported",
        execution_time_ms: null,
        memory_usage_kb: null,
        source_code: null,
        submitted_at: "2026-12-12T08:05:00Z",
        data_source: "verdictiq_practice",
        verification_status: "SELF_REPORTED",
      },
      {
        id: "sub2",
        user_id: "u1",
        problem_id: "p1",
        practice_session_id: "s1",
        external_submission_id: null,
        verdict: "Accepted",
        verdict_source: "self_reported",
        execution_time_ms: null,
        memory_usage_kb: null,
        source_code: null,
        submitted_at: "2026-12-12T08:10:00Z",
        data_source: "verdictiq_practice",
        verification_status: "SELF_REPORTED",
      },
    ];

    const bundle = computeUserAnalytics({
      sessions,
      submissions,
      problemsById,
      mistakes: [],
      completedAuditsCount: 1,
    });

    expect(bundle.overview.uniqueProblemsAttempted).toBe(2);
    expect(bundle.overview.uniqueProblemsSolved).toBe(1);
    expect(bundle.overview.problemSuccessRate).toBe(50);
    expect(bundle.overview.submissionAcceptanceRate).toBe(50);
    expect(bundle.overview.averageActiveSolveSeconds).toBe(600);
    expect(bundle.overview.eligibleSolveTimeSessionsCount).toBe(1);
  });

  it("deduplicates overlapping imported LeetCode activity and local self-reported solves", () => {
    const subs: SubmissionRecord[] = [
      {
        id: "local-1",
        user_id: "u1",
        problem_id: "p1",
        practice_session_id: "s1",
        external_submission_id: null,
        verdict: "Accepted",
        verdict_source: "self_reported",
        execution_time_ms: null,
        memory_usage_kb: null,
        source_code: null,
        submitted_at: "2026-12-12T10:00:00Z",
        data_source: "verdictiq_practice",
        verification_status: "SELF_REPORTED",
      },
      {
        id: "ext-1",
        user_id: "u1",
        problem_id: "p1",
        practice_session_id: null,
        external_submission_id: "lc_999",
        verdict: "Accepted",
        verdict_source: "leetcode_public_import",
        execution_time_ms: null,
        memory_usage_kb: null,
        source_code: null,
        submitted_at: "2026-12-12T10:02:00Z",
        data_source: "leetcode_graphql_public",
        verification_status: "EXTERNAL_PUBLIC_ACCEPTED",
      },
    ];

    const deduped = deduplicateSubmissions(subs);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].id).toBe("local-1");
  });
});

describe("Topic Mastery & Recommendations Engine", () => {
  it("diagnoses prerequisite gaps only when sufficient failure evidence exists", () => {
    const problemsById = new Map(SAMPLE_PROBLEMS.map((p) => [p.id!, p]));
    const failedBinarySearch: SubmissionRecord[] = ["p2", "p3", "p4"].map(
      (pid, idx) => ({
        id: `sub-${idx}`,
        user_id: "u1",
        problem_id: pid,
        practice_session_id: null,
        external_submission_id: null,
        verdict: "Wrong Answer",
        verdict_source: "self_reported",
        execution_time_ms: null,
        memory_usage_kb: null,
        source_code: null,
        submitted_at: "2026-12-12T10:00:00Z",
        data_source: "verdictiq_practice",
        verification_status: "SELF_REPORTED",
      }),
    );

    const mastery = computeTopicMastery({
      submissions: failedBinarySearch,
      problemsById,
      mistakes: [],
    });

    const bs = mastery.find((m) => m.topic === "Binary Search");
    expect(bs).toBeDefined();
    expect(bs?.confidence).toBe("low");
    expect(bs?.prerequisite_gap).toContain("Sorting");
  });

  it("returns labeled onboarding recommendations for new users and excludes solved problems", () => {
    const recs = generateRealRecommendations({
      profile: {
        target_difficulty: "medium",
        learning_goals: ["Binary Search"],
      },
      mastery: [],
      candidateProblems: SAMPLE_PROBLEMS,
      solvedProblemSlugs: new Set(["two-sum"]),
    });

    expect(recs.length).toBeGreaterThan(0);
    expect(recs.every((r) => r.recommendation_type === "onboarding")).toBe(true);
    expect(recs.some((r) => r.problem?.slug === "two-sum")).toBe(false);
  });
});

describe("Mistake Forensics & LeetCode Provider Resilience", () => {
  it("detects C++ integer overflow, off-by-one <= size(), and endl bottlenecks", () => {
    const findings = runDeterministicCodeForensics(
      `int sum = 0;\nfor (int i = 0; i <= arr.size(); i++) { sum += arr[i]; cout << sum << endl; }`,
      "cpp",
      "Wrong Answer",
    );
    const categories = findings.map((f) => f.mistakeCategory);
    expect(categories).toContain("Integer Overflow");
    expect(categories).toContain("Off-by-One / Out-of-Bounds");
    expect(categories).toContain("I/O Bottleneck");
  });

  it("never invents fake problems when external LeetCode GraphQL fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("Service Unavailable", { status: 503 }),
    );
    const provider = new LeetCodePublicProvider();
    const result = await provider.searchProblems({ difficulty: "Medium" });
    expect(result.ok).toBe(false);
    expect(result.problems).toEqual([]);
    expect(result.source).toBe("unavailable");
  });
});

describe("Protected Endpoints without Supabase Auth", () => {
  it("returns 503/401 cleanly on unconfigured or unauthenticated protected endpoints", async () => {
    const [ovRes, profRes, pracRes, aiRes] = await Promise.all([
      analyticsOverviewHandler(),
      profileHandler(),
      practiceStartHandler(
        new Request("http://localhost/api/practice/start", {
          method: "POST",
          body: JSON.stringify({ slug: "two-sum" }),
        }),
      ),
      performanceAnalysisHandler(),
    ]);

    expect([401, 503]).toContain(ovRes.status);
    expect([401, 503]).toContain(profRes.status);
    expect([401, 503]).toContain(pracRes.status);
    expect([400, 401, 503]).toContain(aiRes.status);
  });
});
