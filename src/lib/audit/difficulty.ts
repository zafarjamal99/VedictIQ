import type { ParsedConstraintsSummary } from "@/lib/audit/complexity";
import type {
  ConfidenceLevel,
  DifficultyAssessment,
  DifficultyFactor,
  ProblemInput,
} from "@/types/audit";

const FACTOR_WEIGHTS = {
  algorithmic_knowledge: 0.3,
  reasoning_complexity: 0.3,
  implementation_complexity: 0.2,
  edge_case_sensitivity: 0.1,
  optimization_requirements: 0.1,
} as const;

export const DIFFICULTY_DISCLAIMER =
  "Heuristic decision-support estimate based on algorithmic prerequisites, constraint tightness, and code metrics—not an official Codeforces rating.";

function mapScoreToBand(score: number): { min: number; max: number; label: string } {
  const clamped = Math.max(0, Math.min(100, score));
  // Map 0..100 heuristic complexity score to 800..2600 rating scale
  const rawCenter = Math.round((800 + (clamped / 100) * 1800) / 100) * 100;
  const min = Math.max(800, rawCenter - 100);
  const max = Math.min(2800, rawCenter + 100);

  let divisionHint = "Div. 2 A–B";
  if (rawCenter >= 2300) divisionHint = "Div. 1 C–D / Expert–GM";
  else if (rawCenter >= 1900) divisionHint = "Div. 1 A–B / Div. 2 D–E";
  else if (rawCenter >= 1600) divisionHint = "Div. 2 C–D";
  else if (rawCenter >= 1300) divisionHint = "Div. 2 B–C";
  else if (rawCenter >= 1000) divisionHint = "Div. 2 A–B";
  else divisionHint = "Div. 3 A–B / Div. 4";

  return {
    min,
    max,
    label: `${min}–${max} (${divisionHint})`,
  };
}

export function buildDifficultyComparison(
  minRating: number,
  maxRating: number,
  declared: number | null | undefined,
): DifficultyAssessment["comparisonWithDeclared"] {
  if (declared === null || declared === undefined) {
    return {
      declared: null,
      deltaMin: null,
      deltaMax: null,
      alignment: "not_declared",
      summary: "No setter-intended difficulty was provided for comparison.",
    };
  }

  const midpoint = Math.round((minRating + maxRating) / 2);
  if (declared >= minRating - 100 && declared <= maxRating + 100) {
    return {
      declared,
      deltaMin: declared - minRating,
      deltaMax: declared - maxRating,
      alignment: "aligned",
      summary: `Declared ${declared} aligns closely with the estimated ${minRating}–${maxRating} heuristic band.`,
    };
  }

  if (declared < minRating - 100) {
    return {
      declared,
      deltaMin: declared - minRating,
      deltaMax: declared - maxRating,
      alignment: "underestimated",
      summary: `Declared ${declared} may underestimate difficulty compared to the estimated ${minRating}–${maxRating} band (~${midpoint - declared} points higher).`,
    };
  }

  return {
    declared,
    deltaMin: declared - minRating,
    deltaMax: declared - maxRating,
    alignment: "overestimated",
    summary: `Declared ${declared} may overestimate difficulty compared to the estimated ${minRating}–${maxRating} band (~${declared - midpoint} points lower).`,
  };
}

export function computeDeterministicDifficulty(
  problem: ProblemInput,
  parsed: ParsedConstraintsSummary,
): DifficultyAssessment {
  const hasEnoughInput =
    problem.statement.trim().length >= 20 ||
    problem.intendedAlgorithm.trim().length >= 5 ||
    problem.referenceSolution.trim().length >= 20;

  if (!hasEnoughInput) {
    return {
      available: false,
      minRating: null,
      maxRating: null,
      midpointRating: null,
      bandLabel: "Unavailable",
      confidence: "unavailable",
      source: "unavailable",
      reasoning:
        "Insufficient problem statement, intended algorithm, or reference solution details to compute a heuristic difficulty estimate.",
      disclaimer: DIFFICULTY_DISCLAIMER,
      comparisonWithDeclared: {
        declared: problem.intendedDifficulty ?? null,
        deltaMin: null,
        deltaMax: null,
        alignment: problem.intendedDifficulty ? "aligned" : "not_declared",
        summary: "Cannot compare against an unavailable estimate.",
      },
      factors: [],
    };
  }

  const corpus = `${problem.statement} ${problem.intendedAlgorithm} ${problem.tags?.join(" ") ?? ""} ${problem.editorial}`.toLowerCase();
  const code = problem.referenceSolution;

  // 1. Algorithmic knowledge (30%)
  let algScore = 15;
  const advancedTopics: [RegExp, number][] = [
    [/\b(fft|ntt|suffix automaton|link-cut|heavy-light|centroid|flow|min-cut)\b/, 85],
    [/\b(segment tree|lazy propagation|fenwick|bit\b|dijkstra|bellman|kmp|z-function|trie|dp on trees)\b/, 62],
    [/\b(dynamic programming|\bdp\b|dfs|bfs|binary search|dsu|union-find|topological|shortest path)\b/, 42],
    [/\b(two pointers|sliding window|prefix sum|sorting|hashing|greedy|frequency)\b/, 24],
  ];
  for (const [regex, score] of advancedTopics) {
    if (regex.test(corpus)) {
      algScore = Math.max(algScore, score);
    }
  }

  // 2. Reasoning complexity (30%)
  let reasoningScore = 20;
  if (/\b(invariant|induction|game theory|grundy|probability|expected value|combinatorics|modulo)\b/.test(corpus)) {
    reasoningScore += 28;
  }
  if (/\b(observation|insight|transform|bipartite|reduce|monotonic)\b/.test(corpus)) {
    reasoningScore += 18;
  }
  if (problem.statement.length > 900) reasoningScore += 8;
  reasoningScore = Math.min(95, reasoningScore);

  // 3. Implementation complexity (20%)
  const lines = code ? code.split(/\r?\n/).filter((l) => l.trim().length > 0).length : 0;
  let implScore = 18;
  if (lines > 110) implScore = 75;
  else if (lines > 65) implScore = 52;
  else if (lines > 35) implScore = 34;
  else if (lines > 0) implScore = 20;

  // 4. Edge-case sensitivity (10%)
  let edgeScore = 20;
  if (parsed.allowsNegative) edgeScore += 18;
  if (parsed.allowsZero) edgeScore += 12;
  if (/\b(overflow|64-bit|modulo|impossible|-1|tie|precision|floating)\b/.test(corpus)) {
    edgeScore += 22;
  }
  edgeScore = Math.min(95, edgeScore);

  // 5. Optimization requirements (10%)
  let optScore = 15;
  if (parsed.maxN !== null) {
    if (parsed.maxN >= 1_000_000) optScore = 65;
    else if (parsed.maxN >= 100_000) optScore = 40;
    else optScore = 22;
  }
  if (/o\s*\(\s*n\s*\)/.test(problem.timeComplexity.toLowerCase()) && parsed.maxN && parsed.maxN >= 200_000) {
    optScore = Math.max(optScore, 45);
  }

  const factors: DifficultyFactor[] = [
    {
      id: "algorithmic_knowledge",
      label: "Algorithmic knowledge",
      weight: FACTOR_WEIGHTS.algorithmic_knowledge,
      score: algScore,
      explanation: "Estimated from required algorithm classes, tags, and data structures referenced in the approach and editorial.",
    },
    {
      id: "reasoning_complexity",
      label: "Reasoning complexity",
      weight: FACTOR_WEIGHTS.reasoning_complexity,
      score: reasoningScore,
      explanation: "Estimated from mathematical observation signals, invariants, and problem length.",
    },
    {
      id: "implementation_complexity",
      label: "Implementation complexity",
      weight: FACTOR_WEIGHTS.implementation_complexity,
      score: implScore,
      explanation:
        lines > 0
          ? `Estimated from ${lines} non-empty lines in the reference solution.`
          : "No reference solution supplied; defaulted to baseline implementation complexity.",
    },
    {
      id: "edge_case_sensitivity",
      label: "Edge-case sensitivity",
      weight: FACTOR_WEIGHTS.edge_case_sensitivity,
      score: edgeScore,
      explanation: "Estimated from signed/zero bounds, sentinel handling, and overflow/modulo requirements.",
    },
    {
      id: "optimization_requirements",
      label: "Optimization requirements",
      weight: FACTOR_WEIGHTS.optimization_requirements,
      score: optScore,
      explanation: "Estimated from constraint scale and tightness relative to time limits.",
    },
  ];

  const weightedScore = factors.reduce((acc, f) => acc + f.score * f.weight, 0);
  const band = mapScoreToBand(weightedScore);
  const midpoint = Math.round((band.min + band.max) / 2);

  const confidence: ConfidenceLevel =
    problem.intendedAlgorithm.trim() && problem.referenceSolution.trim() ? "medium" : "low";

  return {
    available: true,
    minRating: band.min,
    maxRating: band.max,
    midpointRating: midpoint,
    bandLabel: band.label,
    confidence,
    source: "deterministic_heuristic",
    reasoning: `Deterministic weighted heuristic (${Math.round(weightedScore)}/100 composite index) places the task around ${band.label} based on declared techniques, reasoning signals, and ${parsed.maxN ? `n <= ${parsed.maxN.toLocaleString()}` : "constraint bounds"}.`,
    disclaimer: DIFFICULTY_DISCLAIMER,
    comparisonWithDeclared: buildDifficultyComparison(
      band.min,
      band.max,
      problem.intendedDifficulty,
    ),
    factors,
  };
}
