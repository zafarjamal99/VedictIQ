import type {
  CatalogProblem,
  ProblemDifficulty,
  RecommendationRecord,
  TopicMasteryRecord,
  UserProfile,
} from "@/types/platform";

function targetToDifficulty(target: string | undefined): ProblemDifficulty {
  const lower = (target ?? "").toLowerCase();
  if (lower.includes("hard")) return "Hard";
  if (lower.includes("easy") || lower.includes("beginner")) return "Easy";
  return "Medium";
}

export function generateRealRecommendations(params: {
  profile: Partial<UserProfile> | null;
  mastery: TopicMasteryRecord[];
  candidateProblems: CatalogProblem[];
  solvedProblemSlugs: Set<string>;
}): RecommendationRecord[] {
  const { profile, mastery, candidateProblems, solvedProblemSlugs } = params;

  const eligible = candidateProblems.filter(
    (p) => !p.is_premium && !solvedProblemSlugs.has(p.slug),
  );
  if (eligible.length === 0) return [];

  const totalAttempted = mastery.reduce((acc, m) => acc + m.attempted_count, 0);
  const recommendations: RecommendationRecord[] = [];
  const usedSlugs = new Set<string>();

  // Case 1: New user / insufficient history -> Onboarding recommendations based on profile goals
  if (totalAttempted < 3) {
    const preferredDiff = targetToDifficulty(profile?.target_difficulty);
    const goals = new Set(
      (profile?.learning_goals ?? []).map((g) => g.toLowerCase()),
    );

    const rankedOnboarding = [...eligible].sort((a, b) => {
      const aDiffMatch = a.difficulty === preferredDiff ? 2 : 0;
      const bDiffMatch = b.difficulty === preferredDiff ? 2 : 0;
      const aTagMatch = a.topic_tags.some((t) => goals.has(t.toLowerCase())) ? 3 : 0;
      const bTagMatch = b.topic_tags.some((t) => goals.has(t.toLowerCase())) ? 3 : 0;
      return bDiffMatch + bTagMatch - (aDiffMatch + aTagMatch);
    });

    for (const prob of rankedOnboarding.slice(0, 4)) {
      usedSlugs.add(prob.slug);
      recommendations.push({
        problem_id: prob.id,
        problem: prob,
        recommendation_type: "onboarding",
        reason: `Starter ${prob.difficulty} recommendation aligned with your onboarding target (${preferredDiff}).`,
        supporting_evidence:
          "Onboarding baseline: fewer than 3 recorded problem attempts exist in your history.",
        expected_objective: `Establish baseline timing and accuracy on ${prob.topic_tags.slice(0, 2).join(", ") || "core fundamentals"}.`,
        priority: recommendations.length + 1,
        status: "active",
      });
    }
    return recommendations;
  }

  // Case 2: Weakness remediation & prerequisite gaps from real mastery records
  const weakTopics = mastery
    .filter(
      (m) =>
        m.mastery_score !== null &&
        m.mastery_score < 65 &&
        m.attempted_count >= 2,
    )
    .sort((a, b) => (a.mastery_score ?? 100) - (b.mastery_score ?? 100));

  for (const weak of weakTopics.slice(0, 3)) {
    const targetTopic = weak.prerequisite_gap
      ? weak.prerequisites?.[0] ?? weak.topic
      : weak.topic;

    const match = eligible.find(
      (p) =>
        !usedSlugs.has(p.slug) &&
        p.topic_tags.some(
          (t) => t.toLowerCase() === targetTopic.toLowerCase(),
        ),
    );

    if (match) {
      usedSlugs.add(match.slug);
      recommendations.push({
        problem_id: match.id,
        problem: match,
        recommendation_type: weak.prerequisite_gap
          ? "prerequisite_gap"
          : "weakness_remediation",
        reason: weak.prerequisite_gap
          ? weak.prerequisite_gap
          : `Strengthen ${weak.topic} fundamentals (${weak.mastery_score}/100 mastery).`,
        supporting_evidence: `${weak.solved_count} of ${weak.attempted_count} recorded ${weak.topic} problem(s) solved (${weak.confidence} confidence).`,
        expected_objective: `Improve reliability and edge-case precision on ${targetTopic}.`,
        priority: recommendations.length + 1,
        status: "active",
      });
    }
  }

  // Case 3: Difficulty progression on strong topics
  const strongTopics = mastery.filter(
    (m) => m.mastery_score !== null && m.mastery_score >= 75,
  );
  if (strongTopics.length > 0 && recommendations.length < 4) {
    const topTopic = strongTopics[0];
    const nextStep = eligible.find(
      (p) =>
        !usedSlugs.has(p.slug) &&
        (p.difficulty === "Medium" || p.difficulty === "Hard") &&
        p.topic_tags.some(
          (t) => t.toLowerCase() === topTopic.topic.toLowerCase(),
        ),
    );
    if (nextStep) {
      usedSlugs.add(nextStep.slug);
      recommendations.push({
        problem_id: nextStep.id,
        problem: nextStep,
        recommendation_type: "difficulty_progression",
        reason: `Advance to ${nextStep.difficulty} difficulty in ${topTopic.topic}.`,
        supporting_evidence: `Strong mastery (${topTopic.mastery_score}/100 across ${topTopic.attempted_count} attempts) in ${topTopic.topic}.`,
        expected_objective: `Transfer ${topTopic.topic} fluency to harder constraint combinations.`,
        priority: recommendations.length + 1,
        status: "active",
      });
    }
  }

  return recommendations;
}
