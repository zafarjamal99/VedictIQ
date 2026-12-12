import type { ComplexityEstimate, ProblemInput } from "@/types/audit";

export interface ParsedBound {
  variable: string;
  min: number | null;
  max: number | null;
  raw: string;
}

export interface ParsedConstraintsSummary {
  bounds: ParsedBound[];
  invalidRanges: ParsedBound[];
  maxN: number | null;
  testCasesT: number | null;
  hasAggregateSumBound: boolean;
  maxAbsValue: number | null;
  allowsNegative: boolean;
  allowsZero: boolean;
}

export function parseNumericToken(rawToken: string): number | null {
  const cleaned = rawToken
    .replace(/,/g, "")
    .replace(/\\cdot/g, "*")
    .replace(/×/g, "*")
    .replace(/\s+/g, "")
    .replace(/^\((.+)\)$/, "$1");

  // Match coeff * base^exp e.g. 2*10^5, 10^9, -10^9, 2^20
  const powMatch = cleaned.match(/^(-?\d+(?:\.\d+)?)\*?(-?)(\d+)\^\{?(-?\d+)\}?$/);
  if (powMatch) {
    const hasPrefixCoeff = cleaned.includes("*");
    if (hasPrefixCoeff) {
      const coeff = Number(powMatch[1]);
      const negBase = powMatch[2] === "-" ? -1 : 1;
      const base = Number(powMatch[3]);
      const exp = Number(powMatch[4]);
      const val = coeff * negBase * Math.pow(base, exp);
      return Number.isFinite(val) ? val : null;
    }
  }

  const purePow = cleaned.match(/^(-?)(\d+)\^\{?(-?\d+)\}?$/);
  if (purePow) {
    const sign = purePow[1] === "-" ? -1 : 1;
    const base = Number(purePow[2]);
    const exp = Number(purePow[3]);
    const val = sign * Math.pow(base, exp);
    return Number.isFinite(val) ? val : null;
  }

  const mulPow = cleaned.match(/^(-?\d+(?:\.\d+)?)\*(\d+)\^\{?(-?\d+)\}?$/);
  if (mulPow) {
    const coeff = Number(mulPow[1]);
    const base = Number(mulPow[2]);
    const exp = Number(mulPow[3]);
    const val = coeff * Math.pow(base, exp);
    return Number.isFinite(val) ? val : null;
  }

  // Scientific notation like 2e5 or 1e9
  if (/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(cleaned)) {
    const val = Number(cleaned);
    return Number.isFinite(val) ? val : null;
  }

  return null;
}

function normalizeOperators(text: string): string {
  return text
    .replace(/\\le(?:q)?/g, "<=")
    .replace(/≤/g, "<=")
    .replace(/\\ge(?:q)?/g, ">=")
    .replace(/≥/g, ">=")
    .replace(/\\lt/g, "<")
    .replace(/\\gt/g, ">")
    .replace(/\$/g, " ");
}

export function parseConstraintsText(constraintsText: string): ParsedConstraintsSummary {
  const normalized = normalizeOperators(constraintsText);
  const bounds: ParsedBound[] = [];
  const invalidRanges: ParsedBound[] = [];

  const numTokenPattern =
    "-?(?:\\d+(?:\\.\\d+)?[ \\t]*(?:\\*|\\\\cdot|×)[ \\t]*)?(?:\\d+\\^\\{?-?\\d+\\}?|\\d+(?:,\\d{3})*(?:\\.\\d+)?(?:[eE][+-]?\\d+)?)";

  // Two-sided range: e.g. 1 <= n <= 2 * 10^5, -10^9 <= a_i <= 10^9
  const rangeRegex = new RegExp(
    `(${numTokenPattern})[ \\t]*(<=|<)[ \\t]*([a-zA-Z][a-zA-Z0-9_[\\]{}]*)[ \\t]*(<=|<)[ \\t]*(${numTokenPattern})`,
    "g",
  );

  for (const match of normalized.matchAll(rangeRegex)) {
    const rawMin = match[1];
    const opLeft = match[2];
    const variable = match[3];
    const opRight = match[4];
    const rawMax = match[5];

    const parsedMin = parseNumericToken(rawMin);
    const parsedMax = parseNumericToken(rawMax);
    if (parsedMin === null || parsedMax === null) continue;

    const minVal = opLeft === "<" ? parsedMin + 1 : parsedMin;
    const maxVal = opRight === "<" ? parsedMax - 1 : parsedMax;

    const bound: ParsedBound = {
      variable,
      min: minVal,
      max: maxVal,
      raw: match[0].trim(),
    };
    bounds.push(bound);
    if (minVal > maxVal) {
      invalidRanges.push(bound);
    }
  }

  // One-sided upper bound: e.g. n <= 200000
  const upperRegex = new RegExp(
    `(?<![<>=])([a-zA-Z][a-zA-Z0-9_[\\]{}]*)[ \\t]*(<=|<)[ \\t]*(${numTokenPattern})`,
    "g",
  );

  for (const match of normalized.matchAll(upperRegex)) {
    const variable = match[1];
    const op = match[2];
    const rawMax = match[3];
    if (bounds.some((b) => b.variable === variable && b.raw.includes(rawMax))) {
      continue;
    }
    const parsedMax = parseNumericToken(rawMax);
    if (parsedMax === null) continue;
    const maxVal = op === "<" ? parsedMax - 1 : parsedMax;
    bounds.push({
      variable,
      min: null,
      max: maxVal,
      raw: match[0].trim(),
    });
  }

  const primarySizeVarNames = new Set(["n", "m", "q", "len", "length", "v", "e"]);
  const testVarNames = new Set(["t", "tc", "tests", "cases"]);

  let maxN: number | null = null;
  let testCasesT: number | null = null;
  let maxAbsValue: number | null = null;
  let allowsNegative = false;
  let allowsZero = false;

  for (const b of bounds) {
    const cleanVar = b.variable.toLowerCase().replace(/[{}\[\]]/g, "");
    if (b.min !== null) {
      if (b.min < 0) allowsNegative = true;
      if (b.min <= 0 && (b.max === null || b.max >= 0)) allowsZero = true;
    }

    if (testVarNames.has(cleanVar) && b.max !== null) {
      testCasesT = testCasesT === null ? b.max : Math.max(testCasesT, b.max);
      continue;
    }

    if (primarySizeVarNames.has(cleanVar) && b.max !== null) {
      maxN = maxN === null ? b.max : Math.max(maxN, b.max);
    } else if (b.max !== null) {
      const absCandidate = Math.max(Math.abs(b.max), Math.abs(b.min ?? 0));
      maxAbsValue =
        maxAbsValue === null ? absCandidate : Math.max(maxAbsValue, absCandidate);
    }
  }

  const hasAggregateSumBound =
    /(?:sum\s+of\s+n|total\s+n|across\s+all\s+test\s*cases|\\sum\s*n)/i.test(normalized);

  return {
    bounds,
    invalidRanges,
    maxN,
    testCasesT,
    hasAggregateSumBound,
    maxAbsValue,
    allowsNegative,
    allowsZero,
  };
}

export type ComplexityClassKey =
  | "O(1)"
  | "O(log n)"
  | "O(sqrt(n))"
  | "O(n)"
  | "O(n log n)"
  | "O(n sqrt(n))"
  | "O(n^2)"
  | "O(n^2 log n)"
  | "O(n^3)"
  | "O(2^n)"
  | "O(n!)"
  | "unknown";

export function classifyComplexity(declared: string): ComplexityClassKey {
  const norm = declared
    .toLowerCase()
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/ⁿ/g, "^n")
    .replace(/\\log/g, "log")
    .replace(/\\sqrt/g, "sqrt")
    .replace(/·|\*/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!norm) return "unknown";
  if (/o\s*\(\s*1\s*\)/.test(norm)) return "O(1)";
  if (/o\s*\(\s*n\s*!\s*\)/.test(norm)) return "O(n!)";
  if (/o\s*\(\s*2\s*\^\s*n\s*\)/.test(norm) || /2\^n/.test(norm)) return "O(2^n)";
  if (/o\s*\(\s*n\s*\^\s*3\s*\)/.test(norm) || /n\s*n\s*n/.test(norm)) return "O(n^3)";
  if (/o\s*\(\s*n\s*\^\s*2\s*log\s*n\s*\)/.test(norm)) return "O(n^2 log n)";
  if (/o\s*\(\s*n\s*\^\s*2\s*\)/.test(norm) || /o\s*\(\s*n\s+n\s*\)/.test(norm)) {
    return "O(n^2)";
  }
  if (/o\s*\(\s*n\s*sqrt\s*\(?\s*n\s*\)?\s*\)/.test(norm)) return "O(n sqrt(n))";
  if (/o\s*\(\s*(?:n|m)\s*log\s*(?:n|m|\(n\)|\(m\))\s*\)/.test(norm)) {
    return "O(n log n)";
  }
  if (/o\s*\(\s*sqrt\s*\(?\s*n\s*\)?\s*\)/.test(norm)) return "O(sqrt(n))";
  if (/o\s*\(\s*log\s*(?:n|m|\(n\))\s*\)/.test(norm)) return "O(log n)";
  if (/o\s*\(\s*(?:n|m|n\s*\+\s*m)\s*\)/.test(norm)) return "O(n)";

  return "unknown";
}

export function estimateOperationsForClass(
  cls: ComplexityClassKey,
  n: number,
  tMultiplier = 1,
): number | null {
  if (n <= 0 || !Number.isFinite(n)) return null;
  const log2n = Math.max(1, Math.log2(n));
  let perCase: number;

  switch (cls) {
    case "O(1)":
      perCase = 1;
      break;
    case "O(log n)":
      perCase = log2n;
      break;
    case "O(sqrt(n))":
      perCase = Math.sqrt(n);
      break;
    case "O(n)":
      perCase = n;
      break;
    case "O(n log n)":
      perCase = n * log2n;
      break;
    case "O(n sqrt(n))":
      perCase = n * Math.sqrt(n);
      break;
    case "O(n^2)":
      perCase = n * n;
      break;
    case "O(n^2 log n)":
      perCase = n * n * log2n;
      break;
    case "O(n^3)":
      perCase = n * n * n;
      break;
    case "O(2^n)":
      if (n > 50) return Number.MAX_SAFE_INTEGER;
      perCase = Math.pow(2, n);
      break;
    case "O(n!)":
      if (n > 18) return Number.MAX_SAFE_INTEGER;
      perCase = Array.from({ length: Math.max(1, Math.floor(n)) }, (_, i) => i + 1).reduce(
        (acc, v) => acc * v,
        1,
      );
      break;
    default:
      return null;
  }

  const total = perCase * Math.max(1, tMultiplier);
  return Number.isFinite(total) ? Math.round(total) : Number.MAX_SAFE_INTEGER;
}

export function analyzeComplexity(problem: ProblemInput): {
  parsed: ParsedConstraintsSummary;
  estimate: ComplexityEstimate;
} {
  const parsed = parseConstraintsText(problem.constraints);
  const cls = classifyComplexity(problem.timeComplexity);

  // Conservative competitive programming rule-of-thumb budget (~1e8 simple ops/sec)
  const operationBudgetEstimate = Math.round((problem.timeLimitMs / 1000) * 1e8);
  const tMultiplier =
    parsed.testCasesT && parsed.testCasesT > 1 && !parsed.hasAggregateSumBound
      ? parsed.testCasesT
      : 1;
  const effectiveN =
    parsed.maxN !== null
      ? parsed.hasAggregateSumBound
        ? parsed.maxN
        : parsed.maxN * tMultiplier
      : null;

  const estimatedOperations =
    parsed.maxN !== null ? estimateOperationsForClass(cls, parsed.maxN, tMultiplier) : null;

  let riskLevel: ComplexityEstimate["riskLevel"] = "unknown";
  let explanation =
    "Unable to compute an operation-growth estimate because either the size constraint or time complexity class could not be reliably parsed.";

  if (estimatedOperations !== null && parsed.maxN !== null) {
    const ratio = estimatedOperations / Math.max(1, operationBudgetEstimate);
    if (ratio >= 2.0) {
      riskLevel = "high";
      explanation = `Declared ${cls} with n <= ${parsed.maxN.toLocaleString()}${
        tMultiplier > 1 ? ` and t <= ${tMultiplier.toLocaleString()} (unaggregated)` : ""
      } yields ~${estimatedOperations.toExponential(2)} theoretical operations, significantly exceeding a typical ~${operationBudgetEstimate.toExponential(1)} operation budget for ${problem.timeLimitMs} ms.`;
    } else if (ratio >= 0.4) {
      riskLevel = "moderate";
      explanation = `Declared ${cls} with n <= ${parsed.maxN.toLocaleString()} yields ~${estimatedOperations.toExponential(2)} theoretical operations against a ~${operationBudgetEstimate.toExponential(1)} operation budget (${problem.timeLimitMs} ms), leaving tight constant-factor headroom.`;
    } else {
      riskLevel = "low";
      explanation = `Declared ${cls} with n <= ${parsed.maxN.toLocaleString()} yields ~${estimatedOperations.toExponential(2)} theoretical operations, comfortably below a ~${operationBudgetEstimate.toExponential(1)} operation budget for ${problem.timeLimitMs} ms.`;
    }
  }

  return {
    parsed,
    estimate: {
      declaredTimeClass: cls === "unknown" ? problem.timeComplexity || "Not specified" : cls,
      parsedMaxN: parsed.maxN,
      parsedTestCases: parsed.testCasesT,
      effectiveN,
      estimatedOperations,
      operationBudgetEstimate,
      riskLevel,
      explanation,
      caveat:
        "Mathematical growth estimate only (assuming ~10^8 simple operations/sec); actual runtime depends on constant factors, language, memory cache, and judge hardware.",
    },
  };
}
