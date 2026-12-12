import { computeUserAnalytics } from "@/lib/analytics/engine";
import { leetCodeProvider } from "@/lib/leetcode/provider";
import { generateRealRecommendations } from "@/lib/recommendations/engine";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import type {
  AnalyticsBundle,
  CatalogProblem,
  MistakeRecord,
  PracticeSessionRecord,
  RecommendationRecord,
  SubmissionRecord,
  SyncLogRecord,
  UserProfile,
} from "@/types/platform";
import type { AuditReport } from "@/types/audit";

export interface AuthenticatedDashboardSnapshot {
  configured: boolean;
  authenticated: boolean;
  userEmail: string | null;
  profile: UserProfile | null;
  analytics: AnalyticsBundle;
  recentSessions: PracticeSessionRecord[];
  recentSubmissions: SubmissionRecord[];
  recentAudits: {
    id: string;
    problem_title: string;
    audit_mode: string;
    overall_score: number | null;
    assessment_coverage: number;
    publication_readiness: string;
    difficulty_estimate: AuditReport["difficulty"];
    created_at: string;
  }[];
  recentMistakes: MistakeRecord[];
  recommendations: RecommendationRecord[];
  lastSync: SyncLogRecord | null;
}

export async function cacheProblemsInDatabase(
  problems: CatalogProblem[],
): Promise<CatalogProblem[]> {
  if (problems.length === 0) return [];
  const { supabase, user } = await getAuthenticatedUser();
  if (!supabase || !user) return problems;

  const payload = problems.map((p) => ({
    external_id: p.external_id,
    source: p.source,
    title: p.title,
    slug: p.slug,
    difficulty: p.difficulty,
    topic_tags: p.topic_tags,
    acceptance_rate: p.acceptance_rate,
    external_url: p.external_url,
    is_premium: p.is_premium,
  }));

  const { data, error } = await supabase.rpc("upsert_catalog_problems", {
    p_rows: payload,
  });

  if (error || !Array.isArray(data)) {
    return problems;
  }

  return data as CatalogProblem[];
}

export async function loadUserAnalyticsSnapshot(): Promise<AuthenticatedDashboardSnapshot> {
  const emptyAnalytics = computeUserAnalytics({
    sessions: [],
    submissions: [],
    problemsById: new Map(),
    mistakes: [],
    completedAuditsCount: 0,
  });

  const { supabase, user, configured } = await getAuthenticatedUser();
  if (!configured || !supabase || !user) {
    return {
      configured,
      authenticated: false,
      userEmail: null,
      profile: null,
      analytics: emptyAnalytics,
      recentSessions: [],
      recentSubmissions: [],
      recentAudits: [],
      recentMistakes: [],
      recommendations: [],
      lastSync: null,
    };
  }

  const [
    profileRes,
    sessionsRes,
    submissionsRes,
    mistakesRes,
    auditsRes,
    syncRes,
    cachedProblemsRes,
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("practice_sessions")
      .select("*, problem:problems(*)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("submissions")
      .select("*, problem:problems(*)")
      .eq("user_id", user.id)
      .order("submitted_at", { ascending: false })
      .limit(400),
    supabase
      .from("mistake_records")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("audit_reports")
      .select(
        "id, problem_title, audit_mode, overall_score, assessment_coverage, publication_readiness, difficulty_estimate, created_at",
      )
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("sync_logs")
      .select("*")
      .eq("user_id", user.id)
      .order("synced_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("problems")
      .select("*")
      .eq("is_premium", false)
      .order("fetched_at", { ascending: false })
      .limit(80),
  ]);

  const profile = (profileRes.data as UserProfile | null) ?? null;
  const sessions = (sessionsRes.data as PracticeSessionRecord[] | null) ?? [];
  const submissions = (submissionsRes.data as SubmissionRecord[] | null) ?? [];
  const mistakes = (mistakesRes.data as MistakeRecord[] | null) ?? [];
  const audits =
    (auditsRes.data as AuthenticatedDashboardSnapshot["recentAudits"] | null) ??
    [];
  const lastSync = (syncRes.data as SyncLogRecord | null) ?? null;

  const problemsById = new Map<string, CatalogProblem>();
  for (const s of sessions) {
    if (s.problem && s.problem_id) problemsById.set(s.problem_id, s.problem);
  }
  for (const sub of submissions) {
    if (sub.problem && sub.problem_id) problemsById.set(sub.problem_id, sub.problem);
  }

  const analytics = computeUserAnalytics({
    sessions,
    submissions,
    problemsById,
    mistakes,
    completedAuditsCount: audits.length,
  });

  // Persist recalculated topic_mastery deterministically for user
  if (analytics.byTopic.length > 0) {
    const masteryUpserts = analytics.byTopic.map((t) => ({
      user_id: user.id,
      topic: t.topic,
      attempted_count: t.attempted_count,
      solved_count: t.solved_count,
      mastery_score: t.mastery_score,
      confidence: t.confidence,
      updated_at: new Date().toISOString(),
    }));
    await supabase
      .from("topic_mastery")
      .upsert(masteryUpserts, { onConflict: "user_id,topic" });
  }

  // Generate real recommendations from cached catalog problems (or live LeetCode if cache empty)
  let candidateProblems = (cachedProblemsRes.data as CatalogProblem[] | null) ?? [];
  if (candidateProblems.length < 10) {
    const live = await leetCodeProvider.searchProblems({
      limit: 30,
      excludePremium: true,
    });
    if (live.ok && live.problems.length > 0) {
      candidateProblems = await cacheProblemsInDatabase(live.problems);
    }
  }

  const solvedSlugs = new Set<string>();
  for (const sub of submissions) {
    if (sub.verdict === "Accepted" && sub.problem?.slug) {
      solvedSlugs.add(sub.problem.slug);
    }
  }

  const recommendations = generateRealRecommendations({
    profile,
    mastery: analytics.byTopic,
    candidateProblems,
    solvedProblemSlugs: solvedSlugs,
  });

  return {
    configured: true,
    authenticated: true,
    userEmail: user.email ?? null,
    profile,
    analytics,
    recentSessions: sessions.slice(0, 15),
    recentSubmissions: submissions.slice(0, 20),
    recentAudits: audits,
    recentMistakes: mistakes.slice(0, 20),
    recommendations,
    lastSync,
  };
}
