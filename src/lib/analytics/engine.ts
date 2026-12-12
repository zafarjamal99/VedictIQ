import { computeTopicMastery } from "@/lib/mastery/engine";
import type {
  AnalyticsBundle,
  CatalogProblem,
  DifficultyAnalyticsItem,
  MistakeRecord,
  PracticeSessionRecord,
  ProblemDifficulty,
  SubmissionRecord,
  TimeSeriesActivityPoint,
} from "@/types/platform";

export function deduplicateSubmissions(
  submissions: SubmissionRecord[],
): SubmissionRecord[] {
  const seenExternalIds = new Set<string>();
  const seenLocalKeys = new Set<string>();
  const result: SubmissionRecord[] = [];

  // Prefer VerdictIQ self-reported/local sessions over imported duplicates on the same problem & day
  const sorted = [...submissions].sort((a, b) => {
    if (a.verdict_source !== b.verdict_source) {
      return a.verdict_source === "self_reported" ? -1 : 1;
    }
    return new Date(b.submitted_at).getTime() - new Date(a.submitted_at).getTime();
  });

  for (const sub of sorted) {
    if (sub.external_submission_id) {
      if (seenExternalIds.has(sub.external_submission_id)) continue;
      seenExternalIds.add(sub.external_submission_id);
    }

    const dayKey = sub.submitted_at.slice(0, 10);
    const localMatchKey = `${sub.problem_id}:${sub.verdict}:${dayKey}`;
    if (sub.verdict_source === "leetcode_public_import" && seenLocalKeys.has(localMatchKey)) {
      continue;
    }

    seenLocalKeys.add(localMatchKey);
    result.push(sub);
  }

  return result;
}

function computeStreaks(datesIso: string[]): {
  currentStreakDays: number;
  longestStreakDays: number;
} {
  if (datesIso.length === 0) {
    return { currentStreakDays: 0, longestStreakDays: 0 };
  }

  const uniqueDays = Array.from(
    new Set(datesIso.map((d) => d.slice(0, 10))),
  ).sort();

  const dayTimestamps = uniqueDays.map((d) => Date.parse(`${d}T00:00:00Z`));
  const ONE_DAY_MS = 86_400_000;

  let longest = 1;
  let running = 1;
  for (let i = 1; i < dayTimestamps.length; i += 1) {
    if (dayTimestamps[i] - dayTimestamps[i - 1] === ONE_DAY_MS) {
      running += 1;
      longest = Math.max(longest, running);
    } else {
      running = 1;
    }
  }

  // Current streak must touch today or yesterday (UTC)
  const todayUtc = new Date().toISOString().slice(0, 10);
  const todayMs = Date.parse(`${todayUtc}T00:00:00Z`);
  const lastMs = dayTimestamps[dayTimestamps.length - 1];

  if (todayMs - lastMs > ONE_DAY_MS) {
    return { currentStreakDays: 0, longestStreakDays: longest };
  }

  let current = 1;
  for (let i = dayTimestamps.length - 1; i > 0; i -= 1) {
    if (dayTimestamps[i] - dayTimestamps[i - 1] === ONE_DAY_MS) {
      current += 1;
    } else {
      break;
    }
  }

  return { currentStreakDays: current, longestStreakDays: longest };
}

export function computeUserAnalytics(params: {
  sessions: PracticeSessionRecord[];
  submissions: SubmissionRecord[];
  problemsById: Map<string, CatalogProblem>;
  mistakes: MistakeRecord[];
  completedAuditsCount: number;
}): AnalyticsBundle {
  const { sessions, problemsById, mistakes, completedAuditsCount } = params;
  const dedupedSubmissions = deduplicateSubmissions(params.submissions);

  const attemptedProblemIds = new Set<string>();
  const solvedProblemIds = new Set<string>();

  for (const s of sessions) {
    attemptedProblemIds.add(s.problem_id);
  }
  for (const sub of dedupedSubmissions) {
    attemptedProblemIds.add(sub.problem_id);
    if (sub.verdict === "Accepted") {
      solvedProblemIds.add(sub.problem_id);
    }
  }

  const totalRecordedSubmissions = dedupedSubmissions.length;
  const acceptedSubmissions = dedupedSubmissions.filter(
    (s) => s.verdict === "Accepted",
  ).length;

  // Documented formulas (null when denominator is 0 — never fake 0%)
  const submissionAcceptanceRate =
    totalRecordedSubmissions > 0
      ? Number(((acceptedSubmissions / totalRecordedSubmissions) * 100).toFixed(1))
      : null;

  const uniqueProblemsAttempted = attemptedProblemIds.size;
  const uniqueProblemsSolved = solvedProblemIds.size;
  const problemSuccessRate =
    uniqueProblemsAttempted > 0
      ? Number(((uniqueProblemsSolved / uniqueProblemsAttempted) * 100).toFixed(1))
      : null;

  // Exclude unknown/zero durations on non-completed sessions rather than treating unknown as 0
  const eligibleDurationSessions = sessions.filter(
    (s) => s.status === "completed" && s.active_duration_seconds > 0,
  );
  const totalActivePracticeSeconds = sessions.reduce(
    (acc, s) => acc + Math.max(0, s.active_duration_seconds),
    0,
  );
  const averageActiveSolveSeconds =
    eligibleDurationSessions.length > 0
      ? Math.round(
          eligibleDurationSessions.reduce(
            (acc, s) => acc + s.active_duration_seconds,
            0,
          ) / eligibleDurationSessions.length,
        )
      : null;

  const activityDates = [
    ...sessions.map((s) => s.started_at),
    ...dedupedSubmissions.map((s) => s.submitted_at),
  ];
  const {
    currentStreakDays: currentPracticeStreakDays,
    longestStreakDays: longestPracticeStreakDays,
  } = computeStreaks(activityDates);

  // Difficulty breakdown
  const difficulties: ProblemDifficulty[] = ["Easy", "Medium", "Hard"];
  const byDifficulty: DifficultyAnalyticsItem[] = difficulties.map((diff) => {
    const diffAttempted = new Set<string>();
    const diffSolved = new Set<string>();

    for (const pid of attemptedProblemIds) {
      if (problemsById.get(pid)?.difficulty === diff) {
        diffAttempted.add(pid);
      }
    }
    for (const pid of solvedProblemIds) {
      if (problemsById.get(pid)?.difficulty === diff) {
        diffSolved.add(pid);
      }
    }

    const diffSubs = dedupedSubmissions.filter(
      (s) => problemsById.get(s.problem_id)?.difficulty === diff,
    );
    const diffEligibleSessions = eligibleDurationSessions.filter(
      (s) => problemsById.get(s.problem_id)?.difficulty === diff,
    );

    return {
      difficulty: diff,
      uniqueAttempted: diffAttempted.size,
      uniqueSolved: diffSolved.size,
      successRate:
        diffAttempted.size > 0
          ? Number(((diffSolved.size / diffAttempted.size) * 100).toFixed(1))
          : null,
      recordedAttempts: diffSubs.length,
      averageSolveSeconds:
        diffEligibleSessions.length > 0
          ? Math.round(
              diffEligibleSessions.reduce(
                (acc, s) => acc + s.active_duration_seconds,
                0,
              ) / diffEligibleSessions.length,
            )
          : null,
    };
  });

  // Time series aggregated cleanly by UTC day from real records
  const dayMap = new Map<
    string,
    { submissions: number; accepted: number; practiceMinutes: number }
  >();
  for (const sub of dedupedSubmissions) {
    const day = sub.submitted_at.slice(0, 10);
    const cur = dayMap.get(day) ?? {
      submissions: 0,
      accepted: 0,
      practiceMinutes: 0,
    };
    cur.submissions += 1;
    if (sub.verdict === "Accepted") cur.accepted += 1;
    dayMap.set(day, cur);
  }
  for (const ses of sessions) {
    const day = ses.started_at.slice(0, 10);
    const cur = dayMap.get(day) ?? {
      submissions: 0,
      accepted: 0,
      practiceMinutes: 0,
    };
    cur.practiceMinutes += Math.round(ses.active_duration_seconds / 60);
    dayMap.set(day, cur);
  }
  const timeSeries: TimeSeriesActivityPoint[] = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-30)
    .map(([date, val]) => ({ date, ...val }));

  // Verdict mistake frequencies
  const verdictCounts = new Map<string, number>();
  for (const sub of dedupedSubmissions) {
    if (sub.verdict === "Accepted" || sub.verdict === "Not completed") continue;
    verdictCounts.set(sub.verdict, (verdictCounts.get(sub.verdict) ?? 0) + 1);
  }
  const mistakesByVerdict = Array.from(verdictCounts.entries())
    .map(([verdict, count]) => ({ verdict, count }))
    .sort((a, b) => b.count - a.count);

  const catCounts = new Map<string, number>();
  for (const m of mistakes) {
    catCounts.set(m.mistake_category, (catCounts.get(m.mistake_category) ?? 0) + 1);
  }
  const mistakesByCategory = Array.from(catCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const byTopic = computeTopicMastery({
    submissions: dedupedSubmissions,
    problemsById,
    mistakes,
  });

  const provenanceNotes: string[] = [
    "All metrics are computed deterministically from your recorded VerdictIQ practice sessions, self-reported submissions, and deduplicated public LeetCode imports.",
    "Submission acceptance rate (accepted / total submissions) and problem success rate (unique solved / unique attempted) are tracked separately.",
    "Sessions without measured active solve duration are excluded from average solve time rather than counted as zero.",
  ];

  return {
    overview: {
      uniqueProblemsAttempted,
      uniqueProblemsSolved,
      totalRecordedSubmissions,
      acceptedSubmissions,
      submissionAcceptanceRate,
      problemSuccessRate,
      averageActiveSolveSeconds,
      eligibleSolveTimeSessionsCount: eligibleDurationSessions.length,
      currentPracticeStreakDays,
      longestPracticeStreakDays,
      totalActivePracticeSeconds,
      completedAudits: completedAuditsCount,
    },
    byDifficulty,
    byTopic,
    timeSeries,
    mistakesByVerdict,
    mistakesByCategory,
    provenanceNotes,
  };
}
