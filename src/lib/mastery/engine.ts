import type {
  CatalogProblem,
  MistakeRecord,
  SubmissionRecord,
  TopicMasteryRecord,
} from "@/types/platform";

// Static domain configuration: concept prerequisite relationships (not fabricated user data)
export const CONCEPT_PREREQUISITE_GRAPH: Record<string, string[]> = {
  "Prefix Sum": ["Array"],
  "Sliding Window": ["Array", "Prefix Sum", "Two Pointers"],
  "Two Pointers": ["Array", "Sorting"],
  "Binary Search": ["Sorting", "Array"],
  Backtracking: ["Recursion"],
  "Dynamic Programming": ["Recursion", "Array"],
  "Depth-First Search": ["Graph", "Tree", "Recursion"],
  "Breadth-First Search": ["Graph", "Tree", "Queue"],
  "Shortest Path": ["Breadth-First Search", "Graph", "Heap (Priority Queue)"],
  "Topological Sort": ["Depth-First Search", "Breadth-First Search", "Graph"],
  "Union Find": ["Graph", "Tree"],
  "Segment Tree": ["Tree", "Binary Search", "Recursion"],
  "Binary Indexed Tree": ["Tree", "Prefix Sum"],
};

const DIFFICULTY_WEIGHT = {
  Easy: 1.0,
  Medium: 1.5,
  Hard: 2.2,
} as const;

export function computeTopicMastery(params: {
  submissions: SubmissionRecord[];
  problemsById: Map<string, CatalogProblem>;
  mistakes: MistakeRecord[];
}): TopicMasteryRecord[] {
  const { submissions, problemsById, mistakes } = params;

  const topicStats = new Map<
    string,
    {
      attemptedProblems: Set<string>;
      solvedProblems: Set<string>;
      weightedSolvedScore: number;
      weightedMaxScore: number;
      mostRecentMs: number;
      mistakeCount: number;
    }
  >();

  const mistakeSubIds = new Map<string, number>();
  for (const m of mistakes) {
    if (m.submission_id) {
      mistakeSubIds.set(
        m.submission_id,
        (mistakeSubIds.get(m.submission_id) ?? 0) + 1,
      );
    }
  }

  for (const sub of submissions) {
    const prob = problemsById.get(sub.problem_id);
    if (!prob) continue;
    const diffW = DIFFICULTY_WEIGHT[prob.difficulty] ?? 1.2;
    const subMs = Date.parse(sub.submitted_at) || Date.now();
    const subMistakes = mistakeSubIds.get(sub.id) ?? 0;

    for (const topic of prob.topic_tags) {
      const entry = topicStats.get(topic) ?? {
        attemptedProblems: new Set<string>(),
        solvedProblems: new Set<string>(),
        weightedSolvedScore: 0,
        weightedMaxScore: 0,
        mostRecentMs: 0,
        mistakeCount: 0,
      };

      if (!entry.attemptedProblems.has(sub.problem_id)) {
        entry.attemptedProblems.add(sub.problem_id);
        entry.weightedMaxScore += diffW;
      }
      if (sub.verdict === "Accepted" && !entry.solvedProblems.has(sub.problem_id)) {
        entry.solvedProblems.add(sub.problem_id);
        entry.weightedSolvedScore += diffW;
      }

      entry.mostRecentMs = Math.max(entry.mostRecentMs, subMs);
      entry.mistakeCount += subMistakes;
      topicStats.set(topic, entry);
    }
  }

  const nowMs = Date.now();
  const records: TopicMasteryRecord[] = [];

  for (const [topic, stat] of topicStats.entries()) {
    const attemptedCount = stat.attemptedProblems.size;
    const solvedCount = stat.solvedProblems.size;

    let confidence: TopicMasteryRecord["confidence"] = "insufficient_data";
    if (attemptedCount >= 8) confidence = "high";
    else if (attemptedCount >= 4) confidence = "medium";
    else if (attemptedCount >= 2 || solvedCount >= 1) confidence = "low";

    // New/sparse topics never receive arbitrary inflated mastery percentages
    let masteryScore: number | null = null;
    if (confidence !== "insufficient_data") {
      const solveRatio = solvedCount / Math.max(1, attemptedCount);
      const diffRatio =
        stat.weightedSolvedScore / Math.max(1, stat.weightedMaxScore);
      const daysSince = Math.max(
        0,
        (nowMs - stat.mostRecentMs) / 86_400_000,
      );
      const recencyFactor = Math.max(0.45, 1 - daysSince / 90);
      const mistakePenalty = Math.min(18, stat.mistakeCount * 4);

      const raw =
        solveRatio * 55 +
        diffRatio * 30 +
        recencyFactor * 15 -
        mistakePenalty;
      masteryScore = Math.max(0, Math.min(100, Number(raw.toFixed(1))));
    }

    records.push({
      topic,
      attempted_count: attemptedCount,
      solved_count: solvedCount,
      mastery_score: masteryScore,
      confidence,
      prerequisites: CONCEPT_PREREQUISITE_GRAPH[topic] ?? [],
      prerequisite_gap: null,
      status_label:
        masteryScore === null
          ? "Insufficient evidence"
          : masteryScore >= 78
            ? "Strong"
            : masteryScore >= 52
              ? "Developing"
              : "Needs reinforcement",
    });
  }

  // Prerequisite gap diagnosis: ONLY when >= 3 attempts show low mastery (< 55)
  // AND a prerequisite topic has weak/unproven mastery
  const byName = new Map(records.map((r) => [r.topic, r]));
  for (const rec of records) {
    if (
      rec.attempted_count >= 3 &&
      rec.mastery_score !== null &&
      rec.mastery_score < 55 &&
      rec.prerequisites?.length
    ) {
      const weakPrereq = rec.prerequisites.find((pr) => {
        const prereqRec = byName.get(pr);
        return (
          !prereqRec ||
          prereqRec.mastery_score === null ||
          prereqRec.mastery_score < 60
        );
      });
      if (weakPrereq) {
        rec.prerequisite_gap = `Sustained struggle in ${rec.topic} (${rec.solved_count}/${rec.attempted_count} solved) may stem from foundational gaps in ${weakPrereq}.`;
      }
    }
  }

  return records.sort((a, b) => {
    const scoreA = a.mastery_score ?? -1;
    const scoreB = b.mastery_score ?? -1;
    return scoreB - scoreA;
  });
}
