import {
  analyzeComplexity,
  classifyComplexity,
  type ParsedConstraintsSummary,
} from "@/lib/audit/complexity";
import { verifyBundledDemoSamples } from "@/lib/demo-data";
import type {
  AuditFinding,
  ComplexityEstimate,
  EdgeCaseRecommendation,
  PositiveFinding,
  ProblemInput,
} from "@/types/audit";

export interface DeterministicAuditResult {
  findings: AuditFinding[];
  positiveFindings: PositiveFinding[];
  edgeCaseRecommendations: EdgeCaseRecommendation[];
  missingAssessmentSections: string[];
  complexityEstimate: ComplexityEstimate;
  parsedConstraints: ParsedConstraintsSummary;
}

function makeFinding(
  ruleId: string,
  partial: Omit<AuditFinding, "id" | "ruleId" | "source">,
): AuditFinding {
  return {
    id: `rule-${ruleId.toLowerCase()}`,
    ruleId,
    source: "rule",
    ...partial,
  };
}

function extractMathIdentifiers(text: string): Set<string> {
  const tokens = new Set<string>();
  const matches = text.matchAll(/\b([a-zA-Z])\b(?:\s*[_^]|\s*(?:<=|>=|<|>|=))?/g);
  const stopWords = new Set(["a", "i", "A", "I", "O"]);
  for (const m of matches) {
    const ch = m[1];
    if (!stopWords.has(ch)) {
      tokens.add(ch);
    }
  }
  return tokens;
}

export function runDeterministicAudit(problem: ProblemInput): DeterministicAuditResult {
  const findings: AuditFinding[] = [];
  const positiveFindings: PositiveFinding[] = [];
  const edgeCaseRecommendations: EdgeCaseRecommendation[] = [];
  const missingAssessmentSections: string[] = [];

  const { parsed, estimate } = analyzeComplexity(problem);

  // 1. Required section presence & structural checks
  if (!problem.statement.trim() || problem.statement.trim().length < 20) {
    missingAssessmentSections.push(
      "Problem statement is empty or too short for complete clarity verification.",
    );
    findings.push(
      makeFinding("MISSING_STATEMENT", {
        category: "statement",
        severity: "critical",
        title: "Problem statement is missing or incomplete",
        section: "statement",
        evidence: `Statement length: ${problem.statement.trim().length} chars`,
        explanation:
          "A publishable problem requires a complete problem statement defining the input objects, task objective, and output rules.",
        impact: "Contestants cannot determine what problem to solve.",
        recommendation:
          "Provide a complete problem statement with clear variable definitions and task conditions.",
        verification: "VERIFIED_STRUCTURAL",
        confidence: "high",
        dedupeKey: "statement:missing",
      }),
    );
  } else {
    positiveFindings.push({
      id: "pos-statement-present",
      category: "statement",
      title: "Problem statement is populated",
      evidence: `${problem.statement.trim().length} characters provided`,
      source: "rule",
      verification: "VERIFIED_STRUCTURAL",
    });
  }

  if (!problem.inputFormat.trim() || !problem.outputFormat.trim()) {
    findings.push(
      makeFinding("MISSING_IO_FORMAT", {
        category: "statement",
        severity: "critical",
        title: "Input or output specification is missing",
        section: "io_format",
        evidence: `inputFormat: ${problem.inputFormat.trim().length} chars, outputFormat: ${problem.outputFormat.trim().length} chars`,
        explanation:
          "Both input and output format sections must specify line layout, types, and formatting expectations.",
        impact: "Ambiguous input parsing or output formatting causes avoidable Presentation Errors / WA.",
        recommendation:
          "Document exact line-by-line input order and output formatting (spacing, precision, or sentinel values like -1).",
        verification: "VERIFIED_STRUCTURAL",
        confidence: "high",
        dedupeKey: "statement:io_missing",
      }),
    );
  }

  if (!problem.constraints.trim()) {
    missingAssessmentSections.push(
      "Constraints text is missing; numeric range and complexity scaling could not be verified.",
    );
    findings.push(
      makeFinding("MISSING_CONSTRAINTS", {
        category: "constraints",
        severity: "critical",
        title: "Problem constraints are missing",
        section: "constraints",
        evidence: "Constraints field is empty",
        explanation:
          "Explicit bounds for every input variable are required to establish intended time/space complexity and integer width requirements.",
        impact: "Solvers cannot distinguish intended complexity or choose safe numeric types.",
        recommendation:
          "Add explicit bounds for all variables (e.g., 1 <= n <= 2 * 10^5, -10^9 <= a_i <= 10^9) and aggregate test-case sums if applicable.",
        verification: "VERIFIED_STRUCTURAL",
        confidence: "high",
        dedupeKey: "constraints:missing",
      }),
    );
  }

  // 2. Time and memory limit validation
  if (problem.timeLimitMs < 250 || problem.timeLimitMs > 15000) {
    findings.push(
      makeFinding("TIME_LIMIT_EXTREME", {
        category: "constraints",
        severity: "warning",
        title: "Unusual time limit configured",
        section: "constraints",
        evidence: `timeLimitMs = ${problem.timeLimitMs} ms`,
        explanation:
          "Most standard competitive programming problems use 500 ms to 5,000 ms. Very low (<250 ms) or high (>15,000 ms) limits increase judge noise or slow verdict turnaround.",
        impact: "May disproportionately penalize slower languages like Python/Java or overload judge queues.",
        recommendation:
          "Verify whether a standard 1,000–3,000 ms limit fits the intended complexity and language multipliers.",
        verification: "VERIFIED_STRUCTURAL",
        confidence: "high",
        dedupeKey: "constraints:time_limit_extreme",
      }),
    );
  }

  if (problem.memoryLimitMB < 32 || problem.memoryLimitMB > 1024) {
    findings.push(
      makeFinding("MEMORY_LIMIT_EXTREME", {
        category: "constraints",
        severity: "warning",
        title: "Unusual memory limit configured",
        section: "constraints",
        evidence: `memoryLimitMB = ${problem.memoryLimitMB} MB`,
        explanation:
          "Memory limits below 32 MB can fail JVM/runtime startup overhead, while limits above 1024 MB are atypical outside specialized tracks.",
        impact: "Risk of non-algorithmic Memory Limit Exceeded in managed runtimes.",
        recommendation:
          "Use standard memory limits (typically 256 MB or 512 MB) unless strictly justified.",
        verification: "VERIFIED_STRUCTURAL",
        confidence: "high",
        dedupeKey: "constraints:memory_limit_extreme",
      }),
    );
  }

  // 3. Constraint range parsing & invalid ranges
  for (const invalid of parsed.invalidRanges) {
    findings.push(
      makeFinding("CONSTRAINT_INVALID_RANGE", {
        category: "constraints",
        severity: "critical",
        title: `Invalid numeric range for variable "${invalid.variable}"`,
        section: "constraints",
        evidence: invalid.raw,
        explanation: `Lower bound (${invalid.min}) exceeds upper bound (${invalid.max}) in "${invalid.raw}".`,
        impact: "No valid test cases can exist under contradictory bounds.",
        recommendation: `Correct the inequality bounds for "${invalid.variable}" so lower <= upper.`,
        verification: "VERIFIED_STRUCTURAL",
        confidence: "high",
        dedupeKey: `constraints:invalid_range:${invalid.variable}`,
      }),
    );
  }

  if (problem.constraints.trim() && parsed.bounds.length === 0) {
    findings.push(
      makeFinding("CONSTRAINT_UNPARSED_BOUNDS", {
        category: "constraints",
        severity: "info",
        title: "Numeric constraint bounds could not be machine-parsed",
        section: "constraints",
        evidence: problem.constraints.slice(0, 180),
        explanation:
          "Deterministic constraint parsing did not extract standard inequality expressions (such as 1 <= n <= 2 * 10^5).",
        impact: "Automated complexity scale and integer overflow calculations are limited.",
        recommendation:
          "Format constraints with explicit inequalities like `1 <= n <= 2 * 10^5` alongside prose.",
        verification: "HEURISTIC",
        confidence: "medium",
        dedupeKey: "constraints:unparsed",
      }),
    );
  }

  if (parsed.testCasesT !== null && parsed.testCasesT > 10 && parsed.maxN !== null && !parsed.hasAggregateSumBound) {
    findings.push(
      makeFinding("AGGREGATE_TESTCASE_RISK", {
        category: "constraints",
        severity: "warning",
        title: "Multiple test cases without an aggregate sum bound",
        section: "constraints",
        evidence: `t <= ${parsed.testCasesT}, max size parameter <= ${parsed.maxN}, no explicit sum-of-n cap detected`,
        explanation:
          "When multiple test cases t are allowed, failing to specify an aggregate cap (e.g., sum of n <= 2 * 10^5) implies worst-case total work scales by t * n.",
        impact: "Intended linear solutions per test case may unexpectedly Time Limit Exceed across t max-sized tests.",
        recommendation:
          "Either bound the sum of n across all test cases explicitly or verify your complexity against t * f(n).",
        verification: "HEURISTIC",
        confidence: "high",
        dedupeKey: "constraints:aggregate_testcase",
      }),
    );
  }

  // 4. Complexity vs constraint scale
  const declaredClass = classifyComplexity(problem.timeComplexity);
  if (!problem.timeComplexity.trim()) {
    missingAssessmentSections.push(
      "Declared time complexity is missing; complexity-to-constraint scaling could not be verified.",
    );
    findings.push(
      makeFinding("COMPLEXITY_MISSING_DECLARATION", {
        category: "complexity",
        severity: "warning",
        title: "Declared time complexity is missing",
        section: "approach",
        evidence: "timeComplexity field is empty",
        explanation:
          "Setting an explicit expected Big-O complexity is essential for pre-publication review and constraint calibration.",
        impact: "Reviewers cannot verify whether constraints properly separate optimal and brute-force solutions.",
        recommendation: "Specify declared time and space complexities (e.g., O(n log n) and O(n)).",
        verification: "VERIFIED_STRUCTURAL",
        confidence: "high",
        dedupeKey: "complexity:missing",
      }),
    );
  } else if (estimate.riskLevel === "high") {
    findings.push(
      makeFinding("COMPLEXITY_SCALE_RISK", {
        category: "complexity",
        severity: "critical",
        title: `Complexity scale mismatch: ${estimate.declaredTimeClass} vs constraints`,
        section: "approach",
        evidence: `Declared ${estimate.declaredTimeClass}; parsed max n = ${estimate.parsedMaxN?.toLocaleString()}${
          estimate.parsedTestCases && !parsed.hasAggregateSumBound
            ? `, t = ${estimate.parsedTestCases.toLocaleString()}`
            : ""
        }; estimated ops ~${estimate.estimatedOperations?.toExponential(2)} vs ~${estimate.operationBudgetEstimate.toExponential(1)} budget (${problem.timeLimitMs} ms)`,
        explanation: `${estimate.explanation} ${estimate.caveat}`,
        impact: "Intended reference solution is highly likely to receive Time Limit Exceeded on maximal tests.",
        recommendation:
          "Either optimize the intended algorithm to a faster complexity class (e.g., O(n) or O(n log n)) or tighten the input constraints / increase time limit appropriately.",
        verification: "HEURISTIC",
        confidence: "high",
        dedupeKey: "complexity:scale_risk",
      }),
    );
  } else if (estimate.riskLevel === "moderate") {
    findings.push(
      makeFinding("COMPLEXITY_TIGHT_HEADROOM", {
        category: "complexity",
        severity: "warning",
        title: `Tight complexity headroom for ${estimate.declaredTimeClass}`,
        section: "constraints",
        evidence: `Estimated ops ~${estimate.estimatedOperations?.toExponential(2)} vs ~${estimate.operationBudgetEstimate.toExponential(1)} budget`,
        explanation: `${estimate.explanation} ${estimate.caveat}`,
        impact: "Slower languages (e.g., Python) or high constant factors may hit Time Limit Exceeded.",
        recommendation:
          "Benchmark Python/Java solutions against maximal stress tests or allow additional time headroom.",
        verification: "HEURISTIC",
        confidence: "medium",
        dedupeKey: "complexity:tight_headroom",
      }),
    );
  } else if (estimate.riskLevel === "low") {
    positiveFindings.push({
      id: "pos-complexity-headroom",
      category: "complexity",
      title: `Declared ${estimate.declaredTimeClass} aligns comfortably with parsed size bounds`,
      evidence: `~${estimate.estimatedOperations?.toExponential(2)} theoretical ops vs ~${estimate.operationBudgetEstimate.toExponential(1)} budget`,
      source: "rule",
      verification: "HEURISTIC",
    });
  }

  // 5. Integer overflow & 32-bit risk heuristic
  const combinedProblemText = `${problem.statement} ${problem.inputFormat} ${problem.outputFormat} ${problem.intendedAlgorithm}`.toLowerCase();
  const involvesAccumulation =
    /\b(sum|total|product|multiply|prefix|cost|distance|energy|weight|score|count|pairs)\b/.test(
      combinedProblemText,
    );
  const potentialMaxSum =
    parsed.maxN !== null && parsed.maxAbsValue !== null
      ? parsed.maxN * parsed.maxAbsValue
      : parsed.maxAbsValue;

  const exceeds32Bit =
    (potentialMaxSum !== null && potentialMaxSum > 2_147_483_647) ||
    (parsed.maxAbsValue !== null && parsed.maxAbsValue > 2_147_483_647);

  if (exceeds32Bit && involvesAccumulation) {
    const code = problem.referenceSolution;
    const usesCppInt32 =
      problem.language === "cpp" &&
      code.trim().length > 0 &&
      (/\bint\s+(?:sum|total|ans|res|curr|cur|prefix|count|pairs|total_sum)\b/.test(code) ||
        !/\b(?:long\s+long|int64_t|__int128)\b/.test(code));
    const usesJavaInt32 =
      problem.language === "java" &&
      code.trim().length > 0 &&
      /\bint\s+(?:sum|total|ans|res|curr|cur|prefix|count|pairs|total_sum)\b/.test(code) &&
      !/\blong\b/.test(code);

    if (usesCppInt32 || usesJavaInt32) {
      findings.push(
        makeFinding("INTEGER_RANGE_RISK", {
          category: "constraints",
          severity: "critical",
          title: "Potential 32-bit integer overflow in reference solution",
          section: "solution",
          evidence: `Constraint bounds yield potential values/sums up to ~${potentialMaxSum?.toExponential(2)} (> 2^31 - 1), while ${problem.language.toUpperCase()} reference code uses 32-bit int accumulators without 64-bit types.`,
          explanation:
            "With the declared value ranges and array sizes, intermediate sums or counts can exceed 2,147,483,647. Using 32-bit signed integers causes undefined overflow in C++ or wraparound in Java.",
          impact: "Reference solution produces Wrong Answer or undefined behavior on large valid tests.",
          recommendation:
            problem.language === "cpp"
              ? "Switch 32-bit `int` accumulators and element variables to 64-bit `long long` (or `int64_t`), and add a maximal overflow boundary test."
              : "Switch 32-bit `int` accumulators to 64-bit `long`, and add a maximal overflow boundary test.",
          verification: "HEURISTIC",
          confidence: "high",
          dedupeKey: "constraints:int32_overflow",
        }),
      );
    } else if (!code.trim()) {
      findings.push(
        makeFinding("INTEGER_RANGE_ADVISORY", {
          category: "constraints",
          severity: "warning",
          title: "64-bit integer arithmetic required by constraints",
          section: "constraints",
          evidence: `Constraint bounds allow products/sums up to ~${potentialMaxSum?.toExponential(2)} (> 2^31 - 1)`,
          explanation:
            "Because no reference solution was provided, 64-bit usage could not be checked statically, but problem constraints exceed 32-bit integer limits.",
          impact: "Setters and testers using 32-bit `int` accumulators will fail maximal cases.",
          recommendation:
            "Explicitly remind reviewers to use 64-bit integers (`long long` / `long`) and add maximal tests.",
          verification: "HEURISTIC",
          confidence: "medium",
          dedupeKey: "constraints:int64_required",
        }),
      );
    } else {
      positiveFindings.push({
        id: "pos-int64-safe",
        category: "constraints",
        title: "64-bit integer types present for large constraint bounds",
        evidence: "Reference solution uses 64-bit integer declarations alongside > 2^31-1 bounds",
        source: "rule",
        verification: "HEURISTIC",
      });
    }
  }

  // 6. Sample consistency analysis
  if (problem.samples.length === 0) {
    missingAssessmentSections.push(
      "No sample test cases were supplied; sample consistency could not be checked.",
    );
    findings.push(
      makeFinding("SAMPLE_MISSING", {
        category: "samples",
        severity: "critical",
        title: "No sample test cases provided",
        section: "samples",
        evidence: "samples array is empty (0 samples)",
        explanation:
          "Problems require at least one concrete sample input/output pair so contestants can validate I/O format interpretation.",
        impact: "Contestants cannot sanity-check formatting or problem interpretation.",
        recommendation: "Add at least 2 diverse sample test cases with clear step-by-step explanations.",
        verification: "VERIFIED_STRUCTURAL",
        confidence: "high",
        dedupeKey: "samples:missing",
      }),
    );
  } else {
    const seenInputs = new Map<string, { index: number; output: string }>();
    let missingExplanations = 0;

    problem.samples.forEach((sample, idx) => {
      const num = idx + 1;
      const inp = sample.input.trim();
      const out = sample.output.trim();

      if (!inp || !out) {
        findings.push(
          makeFinding(`SAMPLE_EMPTY_IO_${num}`, {
            category: "samples",
            severity: "critical",
            title: `Sample #${num} is missing input or output`,
            section: "samples",
            evidence: `Sample #${num}: input=${inp.length} chars, output=${out.length} chars`,
            explanation: "Every sample test case must specify both a non-empty input and expected output.",
            impact: "Incomplete sample renders an invalid problem specification.",
            recommendation: `Populate both input and expected output for Sample #${num}.`,
            verification: "VERIFIED_STRUCTURAL",
            confidence: "high",
            dedupeKey: `samples:empty:${num}`,
          }),
        );
      }

      if (inp) {
        const normalizedIn = inp.replace(/\s+/g, " ");
        const prev = seenInputs.get(normalizedIn);
        if (prev) {
          if (prev.output !== out) {
            findings.push(
              makeFinding(`SAMPLE_CONFLICTING_OUTPUT_${num}`, {
                category: "samples",
                severity: "critical",
                title: `Conflicting outputs for duplicate sample input (Samples #${prev.index} & #${num})`,
                section: "samples",
                evidence: `Identical input "${normalizedIn.slice(0, 80)}" maps to "${prev.output}" in Sample #${prev.index} vs "${out}" in Sample #${num}`,
                explanation:
                  "Two samples share identical normalized input strings while expecting different outputs, indicating either a broken sample or an underspecified non-deterministic task.",
                impact: "Makes the problem mathematically contradictory unless multiple valid outputs are explicitly permitted.",
                recommendation:
                  "Deduplicate or fix the conflicting sample outputs so identical inputs yield consistent outputs.",
                verification: "VERIFIED_STRUCTURAL",
                confidence: "high",
                dedupeKey: "samples:conflicting_duplicate",
              }),
            );
          } else {
            findings.push(
              makeFinding(`SAMPLE_DUPLICATE_INPUT_${num}`, {
                category: "samples",
                severity: "warning",
                title: `Duplicate sample input across Samples #${prev.index} and #${num}`,
                section: "samples",
                evidence: `Normalized input matches Sample #${prev.index}`,
                explanation: "Repeating the exact same sample input wastes sample budget without illustrating new edge cases.",
                impact: "Reduces clarity for edge cases and boundary behavior.",
                recommendation: `Replace Sample #${num} with a distinct test case (e.g., minimum boundary or negative/zero case).`,
                verification: "VERIFIED_STRUCTURAL",
                confidence: "high",
                dedupeKey: "samples:duplicate_input",
              }),
            );
          }
        } else {
          seenInputs.set(normalizedIn, { index: num, output: out });
        }

        // Unambiguous first-integer constraint check against parsed bounds for 'n'
        const nBound = parsed.bounds.find(
          (b) => b.variable.toLowerCase() === "n" && b.min !== null && b.max !== null,
        );
        const tokens = inp.split(/\s+/);
        const firstVal = Number(tokens[0]);
        if (
          nBound &&
          Number.isInteger(firstVal) &&
          !parsed.testCasesT &&
          nBound.min !== null &&
          nBound.max !== null &&
          (firstVal < nBound.min || firstVal > nBound.max)
        ) {
          findings.push(
            makeFinding(`SAMPLE_CONSTRAINT_VIOLATION_${num}`, {
              category: "samples",
              severity: "critical",
              title: `Sample #${num} appears to violate constraint on n`,
              section: "samples",
              evidence: `First token n=${firstVal} falls outside parsed constraint ${nBound.raw}`,
              explanation: `If the first token in Sample #${num} corresponds to n, its value (${firstVal}) violates [${nBound.min}, ${nBound.max}].`,
              impact: "Sample test violates problem constraints, confusing solvers and failing official validators.",
              recommendation: `Ensure Sample #${num} satisfies ${nBound.raw} or clarify input format if the first token is not n.`,
              verification: "HEURISTIC",
              confidence: "medium",
              dedupeKey: `samples:constraint_violation:${num}`,
            }),
          );
        }
      }

      if (!sample.explanation.trim()) {
        missingExplanations += 1;
      }
    });

    if (missingExplanations > 0) {
      findings.push(
        makeFinding("SAMPLE_MISSING_EXPLANATION", {
          category: "samples",
          severity: "warning",
          title: `${missingExplanations} sample case(s) missing explanation`,
          section: "samples",
          evidence: `${missingExplanations} of ${problem.samples.length} sample(s) have empty explanations`,
          explanation:
            "Sample explanations clarify edge-case semantics, indexing conventions, and why alternatives are invalid.",
          impact: "Increases the risk of statement misinterpretation during contests.",
          recommendation: "Add concise step-by-step explanations for every sample case.",
          verification: "VERIFIED_STRUCTURAL",
          confidence: "high",
          dedupeKey: "samples:missing_explanation",
        }),
      );
    }

    // Trusted deterministic validators ONLY for bundled curated demo problems
    const demoVerification = verifyBundledDemoSamples(problem.demoId, problem.samples);
    if (demoVerification && demoVerification.checked > 0) {
      if (demoVerification.mismatches.length > 0) {
        demoVerification.mismatches.forEach((mm) => {
          findings.push(
            makeFinding(`BUNDLED_VALIDATOR_MISMATCH_${mm.index}`, {
              category: "samples",
              severity: "critical",
              title: `Bundled demo validator mismatch on Sample #${mm.index}`,
              section: "samples",
              evidence: `Trusted demo validator expected "${mm.expected}", found "${mm.actual}"`,
              explanation:
                "Verified using the predefined TypeScript oracle function for this curated demo problem (without executing user code).",
              impact: "Sample expected output disagrees with the problem specification.",
              recommendation: `Update Sample #${mm.index} expected output to "${mm.expected}".`,
              verification: "VERIFIED_STRUCTURAL",
              confidence: "high",
              dedupeKey: `samples:oracle_mismatch:${mm.index}`,
            }),
          );
        });
      } else {
        positiveFindings.push({
          id: "pos-bundled-oracle",
          category: "samples",
          title: `Bundled demo oracle verified ${demoVerification.checked} sample output(s)`,
          evidence: `All ${demoVerification.checked} parsed samples matched predefined demo reference outputs`,
          source: "rule",
          verification: "VERIFIED_STRUCTURAL",
        });
      }
    }
  }

  // 7. Reference solution static heuristics (never executing submitted code)
  const code = problem.referenceSolution.trim();
  if (!code) {
    missingAssessmentSections.push(
      "Reference solution source code was not provided; code-level complexity and overflow checks skipped.",
    );
    findings.push(
      makeFinding("SOLUTION_MISSING", {
        category: "cross_section",
        severity: "info",
        title: "No reference solution provided",
        section: "solution",
        evidence: "referenceSolution field is empty",
        explanation:
          "Providing a reference implementation allows cross-checking declared complexity and integer width consistency.",
        impact: "Cross-section consistency between specification and implementation cannot be verified.",
        recommendation: "Paste your intended reference solution in the Reference Solution tab.",
        verification: "VERIFIED_STRUCTURAL",
        confidence: "high",
        dedupeKey: "solution:missing",
      }),
    );
  } else {
    // Fast I/O check
    if (
      problem.language === "cpp" &&
      parsed.maxN !== null &&
      parsed.maxN >= 100_000 &&
      /\bcin\s*>>/.test(code) &&
      !/sync_with_stdio\s*\(\s*false\s*\)/.test(code)
    ) {
      findings.push(
        makeFinding("SOLUTION_FAST_IO_RISK", {
          category: "complexity",
          severity: "warning",
          title: "C++ reference solution lacks fast I/O synchronization disable",
          section: "solution",
          evidence: `n <= ${parsed.maxN.toLocaleString()} with cin >> usage and no ios::sync_with_stdio(false)`,
          explanation:
            "Reading >= 10^5 integers with synchronized C++ iostreams (cin/endl) can incur significant I/O overhead.",
          impact: "Reference solution or model code may fail tight time limits purely on I/O.",
          recommendation:
            "Add `ios::sync_with_stdio(false); cin.tie(nullptr);` and avoid `endl` inside loops.",
          verification: "HEURISTIC",
          confidence: "high",
          dedupeKey: "solution:fast_io",
        }),
      );
    }

    if (
      problem.language === "python" &&
      parsed.maxN !== null &&
      parsed.maxN >= 100_000 &&
      /\binput\s*\(/.test(code) &&
      !/stdin\.readline/.test(code)
    ) {
      findings.push(
        makeFinding("SOLUTION_PYTHON_IO_RISK", {
          category: "complexity",
          severity: "warning",
          title: "Python reference solution uses built-in input() for large n",
          section: "solution",
          evidence: `n <= ${parsed.maxN.toLocaleString()} with input() and no sys.stdin.readline`,
          explanation:
            "Calling `input()` in large loops in Python adds considerable overhead compared to `sys.stdin.buffer.read` or `sys.stdin.readline`.",
          impact: "Risk of unnecessary TLE in Python submissions.",
          recommendation: "Use `sys.stdin.buffer.read().split()` or `sys.stdin.readline()`.",
          verification: "HEURISTIC",
          confidence: "high",
          dedupeKey: "solution:python_io",
        }),
      );
    }

    // Nested loop heuristic vs sub-quadratic declared complexity
    const hasNestedLoops =
      /for\s*\([^)]*\)\s*\{[\s\S]{0,400}for\s*\([^)]*\)/.test(code) ||
      /for\s+\w+\s+in\s+range[\s\S]{0,300}for\s+\w+\s+in\s+range/.test(code);
    const hasWhileInsideFor =
      /for\s*\([^)]*\)\s*\{[\s\S]{0,250}while\s*\(/.test(code);
    const claimsSubQuadratic =
      declaredClass === "O(1)" ||
      declaredClass === "O(log n)" ||
      declaredClass === "O(n)" ||
      declaredClass === "O(n log n)";

    if (hasNestedLoops && !hasWhileInsideFor && claimsSubQuadratic) {
      findings.push(
        makeFinding("SOLUTION_NESTED_LOOP_VS_COMPLEXITY", {
          category: "cross_section",
          severity: "warning",
          title: "Nested loop structure detected alongside sub-quadratic complexity claim",
          section: "solution",
          evidence: `Declared complexity ${declaredClass}, yet reference solution contains nested for-loops`,
          explanation:
            "Static inspection detected nested for-loops in the reference code. Unless the inner loop runs a bounded constant number of times or amortizes across the outer loop, true complexity may be quadratic.",
          impact: "Declared complexity may understate actual runtime behavior.",
          recommendation:
            "Verify amortized bounds (or add a brief complexity justification in the editorial) if the inner loop is O(1) amortized.",
          verification: "HEURISTIC",
          confidence: "medium",
          dedupeKey: "cross:nested_loop_complexity",
        }),
      );
    }
  }

  // 8. Editorial verification
  const editorial = problem.editorial.trim();
  if (!editorial) {
    missingAssessmentSections.push(
      "Editorial text is missing; proof of correctness and complexity rationale could not be assessed.",
    );
    findings.push(
      makeFinding("EDITORIAL_NOT_PROVIDED", {
        category: "editorial",
        severity: "warning",
        title: "Editorial not provided",
        section: "editorial",
        evidence: "editorial field is empty",
        explanation:
          "Without an editorial, reviewers cannot verify proof completeness, invariants, or complexity reasoning before publication.",
        impact: "Editorial quality remains unassessed.",
        recommendation:
          "Author an editorial covering key observations, correctness proof/invariant, edge cases, and time/space complexity.",
        verification: "VERIFIED_STRUCTURAL",
        confidence: "high",
        dedupeKey: "editorial:missing",
      }),
    );
  } else {
    const hasProofOrInvariant =
      /\b(proof|prove|invariant|correctness|contradiction|induction|because|therefore|monotonic|optimal|greedy choice|by construction)\b/i.test(
        editorial,
      );
    const hasComplexityDiscussion =
      /o\s*\([^)]+\)|\b(time complexity|space complexity|auxiliary space|runs in|linear time|logarithmic|quadratic)\b/i.test(
        editorial,
      );

    if (!hasProofOrInvariant || editorial.length < 140) {
      findings.push(
        makeFinding("EDITORIAL_MISSING_PROOF", {
          category: "editorial",
          severity: "warning",
          title: "Editorial lacks explicit proof or correctness invariant",
          section: "editorial",
          evidence: `Editorial length ${editorial.length} chars; no formal invariant/proof rationale detected`,
          explanation:
            "High-quality editorials explain *why* the algorithm is correct (via an invariant, exchange argument, or induction) rather than only restating the implementation steps.",
          impact: "Contestants and co-testers may miss subtle edge-case justifications.",
          recommendation:
            "Add a concise correctness proof or loop/greedy invariant explaining why no valid answer is skipped.",
          verification: "HEURISTIC",
          confidence: "medium",
          dedupeKey: "editorial:missing_proof",
        }),
      );
    }

    if (!hasComplexityDiscussion) {
      findings.push(
        makeFinding("EDITORIAL_MISSING_COMPLEXITY", {
          category: "editorial",
          severity: "warning",
          title: "Editorial omits explicit time or space complexity analysis",
          section: "editorial",
          evidence: "No Big-O or complexity rationale detected in editorial text",
          explanation:
            "Every editorial should clearly state and justify the final time and memory complexity.",
          impact: "Editorial readers cannot verify why the algorithm passes within limits.",
          recommendation:
            "Include a dedicated Complexity section noting both time and auxiliary memory bounds.",
          verification: "HEURISTIC",
          confidence: "high",
          dedupeKey: "editorial:missing_complexity",
        }),
      );
    } else if (declaredClass !== "unknown") {
      // Check if editorial explicitly cites a conflicting Big-O class
      const editorialClasses = [...editorial.matchAll(/O\s*\([^)\n]{1,20}\)/gi)].map((m) =>
        classifyComplexity(m[0]),
      );
      const validEdClasses = editorialClasses.filter((c) => c !== "unknown");
      if (validEdClasses.length > 0 && !validEdClasses.includes(declaredClass)) {
        findings.push(
          makeFinding("EDITORIAL_COMPLEXITY_DISAGREEMENT", {
            category: "cross_section",
            severity: "warning",
            title: "Editorial complexity differs from declared approach complexity",
            section: "editorial",
            evidence: `Declared "${declaredClass}", while editorial mentions ${validEdClasses.join(", ")}`,
            explanation:
              "The complexity class stated in the editorial does not match the complexity class configured in Intended Approach.",
            impact: "Creates confusion during pre-contest review and constraint calibration.",
            recommendation:
              "Reconcile the Big-O complexity across the Intended Approach and Editorial sections.",
            verification: "HEURISTIC",
            confidence: "medium",
            dedupeKey: "cross:editorial_complexity",
          }),
        );
      }
    }

    if (hasProofOrInvariant && hasComplexityDiscussion && editorial.length >= 180) {
      positiveFindings.push({
        id: "pos-editorial-structure",
        category: "editorial",
        title: "Editorial includes both correctness rationale and complexity analysis",
        evidence: `${editorial.length} characters with structural proof/invariant and Big-O signals`,
        source: "rule",
        verification: "HEURISTIC",
      });
    }
  }

  // 9. Statement clarity & notation consistency checks
  if (problem.statement.trim()) {
    const usesZeroIdx = /\b0-indexed|0-based|a\[0\]|a_0\b/i.test(problem.statement);
    const usesOneIdx = /\b1-indexed|1-based|a\[1\]|a_1\b/i.test(problem.statement);
    if (usesZeroIdx && usesOneIdx) {
      findings.push(
        makeFinding("STATEMENT_INDEXING_INCONSISTENCY", {
          category: "statement",
          severity: "warning",
          title: "Mixed 0-based and 1-based indexing notation detected",
          section: "statement",
          evidence: "Both 0-based (a_0 / a[0]) and 1-based (a_1 / a[1]) markers appear in statement",
          explanation:
            "Mixing 0-based and 1-based indexing in the same problem statement often produces off-by-one bugs for contestants.",
          impact: "Increases clarification requests during contests.",
          recommendation:
            "Standardize on either 1-based or 0-based indexing across the statement, input format, and sample explanations.",
          verification: "HEURISTIC",
          confidence: "medium",
          dedupeKey: "statement:indexing_mix",
        }),
      );
    }

    // Undefined variables check: variables in constraints that do not appear in statement or I/O
    const statementAndIO = `${problem.statement} ${problem.inputFormat} ${problem.outputFormat}`;
    const constraintVars = new Set(
      parsed.bounds.map((b) => b.variable.replace(/_.*/, "").replace(/\[.*/, "")),
    );
    const bodyIds = extractMathIdentifiers(statementAndIO);
    const undefinedVars = [...constraintVars].filter(
      (v) => v.length === 1 && !bodyIds.has(v),
    );
    if (undefinedVars.length > 0) {
      findings.push(
        makeFinding("STATEMENT_UNDEFINED_VARIABLES", {
          category: "statement",
          severity: "warning",
          title: `Constraint variable(s) not clearly introduced in statement/I/O: ${undefinedVars.join(", ")}`,
          section: "statement",
          evidence: `Constraint symbol(s) [${undefinedVars.join(", ")}] were not found in statement or input format text`,
          explanation:
            "Variables constrained in the Constraints section should be explicitly defined in the Problem Statement or Input Format.",
          impact: "Contestants may not understand what the constrained symbol represents.",
          recommendation: `Explicitly define ${undefinedVars.join(", ")} in the Problem Statement and Input Format.`,
          verification: "HEURISTIC",
          confidence: "low",
          dedupeKey: "statement:undefined_vars",
        }),
      );
    }
  }

  // 10. Cross-section difficulty vs algorithm check
  if (problem.intendedDifficulty && problem.intendedAlgorithm.trim()) {
    const algLower = problem.intendedAlgorithm.toLowerCase();
    const advancedKeywords = [
      "segment tree",
      "fenwick",
      "heavy-light",
      "fft",
      "ntt",
      "max flow",
      "min-cut",
      "centroid",
      "suffix automaton",
      "aho-corasick",
      "dp on trees",
    ];
    const matchedAdv = advancedKeywords.find((kw) => algLower.includes(kw));
    if (matchedAdv && problem.intendedDifficulty < 1400) {
      findings.push(
        makeFinding("CROSS_DIFFICULTY_VS_CONCEPTS", {
          category: "cross_section",
          severity: "warning",
          title: "Intended difficulty appears low relative to algorithm prerequisites",
          section: "approach",
          evidence: `Intended difficulty ${problem.intendedDifficulty} alongside "${matchedAdv}"`,
          explanation: `Algorithms requiring ${matchedAdv} typically exceed ${problem.intendedDifficulty} rating expectations in standard contests.`,
          impact: "Problem placement in a contest round may surprise participants and skew solve distribution.",
          recommendation:
            "Re-evaluate difficulty placement or simplify the intended solution if targeting an introductory slot.",
          verification: "HEURISTIC",
          confidence: "medium",
          dedupeKey: "cross:difficulty_concepts",
        }),
      );
    }
  }

  // 11. Test strategy & edge-case coverage audit (never claim hidden dataset coverage!)
  const strategy = problem.testStrategy.trim();
  missingAssessmentSections.push(
    "Actual hidden judge test files are not uploaded; test coverage findings reflect sample tests and declared generation strategy only.",
  );

  if (!strategy) {
    findings.push(
      makeFinding("TEST_STRATEGY_MISSING", {
        category: "test_coverage",
        severity: "warning",
        title: "Test-generation strategy is missing",
        section: "test_strategy",
        evidence: "testStrategy field is empty",
        explanation:
          "Without a documented test generator plan, reviewers cannot verify whether anti-heuristic, boundary, and maximal stress tests exist.",
        impact: "Wrong or suboptimal contestant solutions may pass weak test suites.",
        recommendation:
          "Document boundary generators, corner-case tests, anti-greedy/anti-hash cases, and brute-force stress comparisons.",
        verification: "VERIFIED_STRUCTURAL",
        confidence: "high",
        dedupeKey: "test:strategy_missing",
      }),
    );
  } else {
    const lowerStrat = strategy.toLowerCase();
    const mentionsRandom = /\brandom\b/.test(lowerStrat);
    const mentionsCornerOrStress =
      /\b(boundary|max|min|corner|edge|adversarial|anti|stress|brute|sorted|equal|overflow)\b/.test(
        lowerStrat,
      );

    if (mentionsRandom && !mentionsCornerOrStress) {
      findings.push(
        makeFinding("TEST_RANDOM_ONLY_RELIANCE", {
          category: "test_coverage",
          severity: "warning",
          title: "Test strategy appears to rely primarily on random generation",
          section: "test_strategy",
          evidence: strategy.slice(0, 180),
          explanation:
            "Uniformly random tests rarely trigger boundary conditions (n=1, max n, all equal elements, sorted/reverse-sorted inputs, or worst-case hash/graph topologies).",
          impact: "Incorrect edge-case handling and suboptimal quadratic heuristics often pass purely random suites.",
          recommendation:
            "Supplement random tests with deterministic extreme boundaries, structural worst-cases, and stress testing against a naive oracle.",
          verification: "HEURISTIC",
          confidence: "high",
          dedupeKey: "test:random_only",
        }),
      );
    }
  }

  // Generate constraint-relevant Edge-Case Recommendations (never violate constraints!)
  const strategyAndSamplesLower = `${strategy} ${problem.samples
    .map((s) => `${s.input} ${s.explanation}`)
    .join(" ")}`.toLowerCase();

  const minNBound = parsed.bounds.find((b) => b.variable.toLowerCase() === "n")?.min;
  if (minNBound !== null && minNBound !== undefined) {
    edgeCaseRecommendations.push({
      id: "edge-min-n",
      title: `Minimum size boundary (n = ${minNBound})`,
      category: "Boundary",
      rationale: `Verify edge behavior at the smallest legal input size n = ${minNBound} permitted by constraints.`,
      suggestedInputPattern: `n = ${minNBound} with minimal valid values`,
      priority: strategyAndSamplesLower.includes("n = 1") || strategyAndSamplesLower.includes("minimum")
        ? "low"
        : "high",
      source: "rule",
    });
  }

  if (parsed.maxN !== null) {
    edgeCaseRecommendations.push({
      id: "edge-max-n",
      title: `Maximum constraint stress test (n = ${parsed.maxN.toLocaleString()})`,
      category: "Scale & Overflow",
      rationale:
        "Exercises worst-case time complexity, fast I/O throughput, and 64-bit integer accumulation at maximal bounds.",
      suggestedInputPattern: `n = ${parsed.maxN.toLocaleString()} with values near ${
        parsed.maxAbsValue ? parsed.maxAbsValue.toLocaleString() : "upper bound"
      }`,
      priority: strategyAndSamplesLower.includes("max") || strategyAndSamplesLower.includes("stress")
        ? "medium"
        : "high",
      source: "rule",
    });
  }

  if (parsed.allowsNegative) {
    edgeCaseRecommendations.push({
      id: "edge-negative-values",
      title: "All-negative and mixed-sign inputs",
      category: "Sign & Arithmetic",
      rationale:
        "Constraints permit negative values; ensures initialization sentinels (e.g., max sum = 0 vs -INF) and modulo operators behave properly.",
      suggestedInputPattern: "All elements negative at lower bound; mixed alternating signs",
      priority: "high",
      source: "rule",
    });
  }

  if (parsed.allowsZero) {
    edgeCaseRecommendations.push({
      id: "edge-zero-values",
      title: "Zero-valued elements / degenerate parameters",
      category: "Degenerate",
      rationale:
        "Constraints allow 0; catches division-by-zero, empty-contribution, or strict-positivity assumptions.",
      suggestedInputPattern: "Array filled with 0s within legal constraints",
      priority: "medium",
      source: "rule",
    });
  }

  edgeCaseRecommendations.push({
    id: "edge-uniform-and-sorted",
    title: "All-equal, strictly increasing, and strictly decreasing inputs",
    category: "Ordering & Duplicates",
    rationale:
      "Targets quicksort pivot pitfalls, tie-breaking bugs, and duplicate-handling errors.",
    suggestedInputPattern: "Uniform [v, v, ..., v], sorted ascending, and reverse-sorted arrays",
    priority: "medium",
    source: "rule",
  });

  if (
    !strategyAndSamplesLower.includes("max") &&
    !strategyAndSamplesLower.includes("boundary") &&
    (parsed.maxN !== null || problem.samples.length > 0)
  ) {
    findings.push(
      makeFinding("TEST_BOUNDARY_COVERAGE", {
        category: "edge_cases",
        severity: "warning",
        title: "No explicit maximum or boundary test coverage documented",
        section: "test_strategy",
        evidence: "Neither samples nor test strategy mention minimum/maximum boundary cases",
        explanation:
          "Documented materials do not mention testing extreme input sizes, extreme element magnitudes, or degenerate cases.",
        impact: "Integer overflows and off-by-one loop bounds frequently escape small random tests.",
        recommendation:
          "Add explicit boundary cases (min n, max n, max values, uniform/sorted inputs) to the Test Strategy and samples.",
        verification: "HEURISTIC",
        confidence: "high",
        dedupeKey: "test:boundary_coverage",
      }),
    );
  }

  return {
    findings,
    positiveFindings,
    edgeCaseRecommendations,
    missingAssessmentSections: Array.from(new Set(missingAssessmentSections)),
    complexityEstimate: estimate,
    parsedConstraints: parsed,
  };
}
