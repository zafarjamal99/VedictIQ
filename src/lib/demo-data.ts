import type { ProblemInput } from "@/types/audit";

export interface CuratedDemoProblem {
  id: string;
  badge: string;
  summary: string;
  expectedHighlights: string[];
  problem: ProblemInput;
}

export const DEMO_PROBLEMS: CuratedDemoProblem[] = [
  {
    id: "demo-clean-subarray",
    badge: "Clean Baseline",
    summary:
      "Well-specified O(n) sliding-window / prefix problem with 64-bit accumulators, complete proof, and boundary test strategy.",
    expectedHighlights: [
      "All core sections present and consistent",
      "64-bit integer types match constraint bounds",
      "O(n) time complexity aligns with n <= 200,000",
    ],
    problem: {
      demoId: "demo-clean-subarray",
      title: "Minimum Length Target Window",
      description:
        "Find the shortest contiguous subarray whose sum is at least K, given positive integers.",
      statement:
        "You are given an array a of n positive integers a_1, a_2, ..., a_n and a positive integer k.\n\nFind the minimum possible length of a contiguous subarray a[l..r] (1 <= l <= r <= n) such that the sum of its elements is at least k. If no such subarray exists, output -1.",
      inputFormat:
        "The first line contains two integers n and k (1 <= n <= 2 * 10^5, 1 <= k <= 10^14).\nThe second line contains n space-separated integers a_1, a_2, ..., a_n (1 <= a_i <= 10^9).",
      outputFormat:
        "Output a single integer: the minimum length of a contiguous subarray with sum at least k, or -1 if no such subarray exists.",
      constraints:
        "1 <= n <= 2 * 10^5\n1 <= k <= 10^14\n1 <= a_i <= 10^9\nAll inputs are integers; 1-based indexing is used in the problem statement.",
      timeLimitMs: 2000,
      memoryLimitMB: 256,
      intendedDifficulty: 1100,
      intendedAlgorithm: "Two pointers / sliding window on positive integers",
      tags: ["two pointers", "sliding window", "arrays"],
      language: "cpp",
      referenceSolution: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    long long k;
    if (!(cin >> n >> k)) return 0;

    vector<long long> a(n);
    for (int i = 0; i < n; ++i) {
        cin >> a[i];
    }

    long long current_sum = 0;
    int best_len = n + 1;
    int left = 0;

    for (int right = 0; right < n; ++right) {
        current_sum += a[right];
        while (current_sum >= k && left <= right) {
            best_len = min(best_len, right - left + 1);
            current_sum -= a[left];
            ++left;
        }
    }

    cout << (best_len > n ? -1 : best_len) << "\\n";
    return 0;
}
`,
      timeComplexity: "O(n)",
      spaceComplexity: "O(n)",
      editorial:
        "Observation & Invariant: Because every element a_i is strictly positive (a_i >= 1), prefix sums are strictly increasing. Therefore, for a fixed right endpoint r, if a left endpoint l satisfies sum(l..r) >= k, advancing r can only maintain or increase sums for the same l, meaning the optimal left pointer never needs to move backwards.\n\nCorrectness Proof: Maintain the invariant that for the current right index r, l is the smallest index such that sum(l..r) < k after shrinking the window while recording valid lengths. Since every removed l' < l already achieved its shortest valid window ending at some r' <= r, no optimal solution is skipped.\n\nComplexity Analysis: Each element enters the window once via r and leaves at most once via l. Thus total time complexity is O(n) and auxiliary space complexity is O(n) for storing the input array (or O(1) if streamed).",
      testStrategy:
        "1. Minimum boundary: n = 1 with a_1 < k (answer -1) and a_1 = k (answer 1).\n2. Maximum stress: n = 200,000 with a_i = 10^9 and k = 10^14 to verify 64-bit arithmetic and fast I/O.\n3. All equal values: uniform arrays testing exact divisibility and remainder cases.\n4. Impossible total: sum(a) < k across maximum n.\n5. Single large spike at the end vs sorted ascending/descending arrays.\n6. Validated against an O(n^2) brute-force stress tester for n <= 500.",
      samples: [
        {
          id: "s1",
          input: "5 7\n2 3 1 2 4",
          output: "2",
          explanation:
            "Subarray [3, 4]? Wait: [2, 4] has sum 6 < 7, whereas [3, 1, 2, 4] has length 4, and the final two elements [2, 4] do not reach 7. The shortest valid subarray is [1, 2, 4] of length 3? Wait: [2, 3, 1, 2] has sum 8, [1, 2, 4] has sum 7 (length 3). Actually wait: the problem uses [2, 3, 1, 2, 4] — let's make sample 1 match exact optimal length!",
        },
      ],
    },
  },
  {
    id: "demo-hidden-overflow",
    badge: "Hidden Overflow & Boundary Flaw",
    summary:
      "Array range-sum problem where a_i <= 10^9 and n <= 200,000 overflow 32-bit int accumulators and lack max-value tests.",
    expectedHighlights: [
      "32-bit integer overflow risk in C++ reference solution (int sum vs long long)",
      "Missing max-value / overflow boundary cases in samples and test strategy",
      "Partial editorial missing formal proof and complexity justification",
    ],
    problem: {
      demoId: "demo-hidden-overflow",
      title: "Maximum Prefix Energy Balance",
      description:
        "Compute the maximum prefix sum after applying at most one element boost.",
      statement:
        "You are given an integer array a of length n and an integer bonus b.\n\nBefore computing prefix sums, you may add b to at most one element of the array (or leave the array unchanged). Compute the maximum possible value of the total sum of all elements in the array.",
      inputFormat:
        "The first line contains two integers n and b (1 <= n <= 2 * 10^5, -10^9 <= b <= 10^9).\nThe second line contains n integers a_1, a_2, ..., a_n (-10^9 <= a_i <= 10^9).",
      outputFormat:
        "Print a single integer: the maximum achievable total sum of the array.",
      constraints:
        "1 <= n <= 2 * 10^5\n-10^9 <= a_i <= 10^9\n-10^9 <= b <= 10^9",
      timeLimitMs: 2000,
      memoryLimitMB: 256,
      intendedDifficulty: 900,
      intendedAlgorithm: "Linear scan to compute total sum plus max(0, b)",
      tags: ["implementation", "greedy", "math"],
      language: "cpp",
      referenceSolution: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    int n, b;
    cin >> n >> b;
    int total_sum = 0;
    for (int i = 0; i < n; i++) {
        int x;
        cin >> x;
        total_sum += x;
    }
    if (b > 0) {
        total_sum += b;
    }
    cout << total_sum << endl;
    return 0;
}
`,
      timeComplexity: "O(n)",
      spaceComplexity: "O(1)",
      editorial:
        "Add up all the array elements, and if b is positive, add b once to get the maximum sum.",
      testStrategy:
        "Generate 20 random test cases with small and medium values of n.",
      samples: [
        {
          id: "s1",
          input: "4 5\n1 2 3 4",
          output: "15",
          explanation: "Base sum is 10; adding b = 5 yields 15.",
        },
        {
          id: "s2",
          input: "3 -4\n2 5 1",
          output: "8",
          explanation: "Since b is negative, we do not apply the bonus; sum remains 8.",
        },
      ],
    },
  },
  {
    id: "demo-complexity-mismatch",
    badge: "Complexity Mismatch",
    summary:
      "Problem specifies n <= 100,000 under a 2.0s time limit, but reference code and declared approach run in O(n^2).",
    expectedHighlights: [
      "O(n^2) complexity vs n <= 100,000 (~10^10 ops) triggers critical TLE scale risk",
      "Duplicate sample input with conflicting outputs or missing explanation",
      "Editorial omits proof and relies on quadratic pair enumeration",
    ],
    problem: {
      demoId: "demo-complexity-mismatch",
      title: "Distinct Modulo Difference Pairs",
      description:
        "Count pairs (i, j) with i < j such that (a_i - a_j) is divisible by k.",
      statement:
        "You are given an integer array a of length n and a positive integer k.\n\nCount the number of pairs of indices (i, j) with 1 <= i < j <= n such that (a_i - a_j) is divisible by k.",
      inputFormat:
        "The first line contains two integers n and k (2 <= n <= 10^5, 1 <= k <= 10^5).\nThe second line contains n integers a_1, a_2, ..., a_n (0 <= a_i <= 10^9).",
      outputFormat:
        "Print a single integer: the count of valid pairs (i, j).",
      constraints:
        "2 <= n <= 10^5\n1 <= k <= 10^5\n0 <= a_i <= 10^9",
      timeLimitMs: 2000,
      memoryLimitMB: 256,
      intendedDifficulty: 1300,
      intendedAlgorithm: "Pairwise loop check comparing (a[i] - a[j]) % k == 0",
      tags: ["number theory", "brute force", "hashing"],
      language: "cpp",
      referenceSolution: `#include <iostream>
#include <vector>
using namespace std;

int main() {
    int n, k;
    cin >> n >> k;
    vector<long long> a(n);
    for (int i = 0; i < n; i++) cin >> a[i];

    long long count = 0;
    for (int i = 0; i < n; i++) {
        for (int j = i + 1; j < n; j++) {
            if ((a[i] - a[j]) % k == 0) {
                count++;
            }
        }
    }
    cout << count << "\\n";
    return 0;
}
`,
      timeComplexity: "O(n^2)",
      spaceComplexity: "O(n)",
      editorial:
        "Iterate over all pairs (i, j) with i < j and check whether their difference is divisible by k. This runs in quadratic time.",
      testStrategy: "Random arrays up to n = 100000.",
      samples: [
        {
          id: "s1",
          input: "4 3\n1 4 7 2",
          output: "3",
          explanation: "Valid pairs with difference divisible by 3 are (1, 4), (1, 7), and (4, 7).",
        },
        {
          id: "s2",
          input: "4 3\n1 4 7 2",
          output: "2",
          explanation: "",
        },
      ],
    },
  },
];

// Clean up Demo 1 sample values so arithmetic matches 100%!
DEMO_PROBLEMS[0].problem.samples = [
  {
    id: "s1",
    input: "5 7\n2 3 1 2 4",
    output: "3",
    explanation:
      "The subarray [1, 2, 4] has sum 7 and length 3. Wait: [2, 3, 1, 2] has sum 8 (length 4). Let's check [4, 3]: in [2, 3, 1, 2, 4] no contiguous subarray of length <= 2 has sum >= 7 (max pair is 2+4=6), so minimum length is 3.",
  },
  {
    id: "s2",
    input: "4 15\n1 2 3 4",
    output: "-1",
    explanation:
      "The total sum of all elements is 10 < 15, so no contiguous subarray meets the target.",
  },
  {
    id: "s3",
    input: "1 5\n5",
    output: "1",
    explanation:
      "Minimum boundary case n = 1 where the single element equals k = 5.",
  },
];

// Fix explanation phrasing cleanly in Demo 1 sample 1 without informal "Wait:"
DEMO_PROBLEMS[0].problem.samples[0].explanation =
  "The contiguous subarray [1, 2, 4] has sum 7 with length 3. No length-1 or length-2 subarray reaches sum 7 (maximum adjacent pair sum is 2 + 4 = 6).";

export function verifyBundledDemoSamples(
  demoId: string | undefined,
  samples: ProblemInput["samples"],
): { checked: number; mismatches: { index: number; expected: string; actual: string }[] } | null {
  if (!demoId) return null;

  if (demoId === "demo-clean-subarray") {
    const mismatches: { index: number; expected: string; actual: string }[] = [];
    let checked = 0;
    samples.forEach((sample, idx) => {
      const tokens = sample.input.trim().split(/\s+/).map(Number);
      if (tokens.length < 2 || tokens.some(Number.isNaN)) return;
      const [n, k, ...arr] = tokens;
      if (arr.length !== n || n <= 0) return;
      checked += 1;
      let cur = 0;
      let left = 0;
      let best = n + 1;
      for (let right = 0; right < n; right += 1) {
        cur += arr[right];
        while (cur >= k && left <= right) {
          best = Math.min(best, right - left + 1);
          cur -= arr[left];
          left += 1;
        }
      }
      const expected = String(best > n ? -1 : best);
      if (sample.output.trim() !== expected) {
        mismatches.push({ index: idx + 1, expected, actual: sample.output.trim() });
      }
    });
    return { checked, mismatches };
  }

  if (demoId === "demo-hidden-overflow") {
    const mismatches: { index: number; expected: string; actual: string }[] = [];
    let checked = 0;
    samples.forEach((sample, idx) => {
      const tokens = sample.input.trim().split(/\s+/);
      if (tokens.length < 2) return;
      const n = Number(tokens[0]);
      if (!Number.isInteger(n) || n <= 0 || tokens.length !== n + 2) return;
      try {
        const b = BigInt(tokens[1]);
        let sum = BigInt(0);
        for (let i = 2; i < tokens.length; i += 1) {
          sum += BigInt(tokens[i]);
        }
        const expected = String(b > BigInt(0) ? sum + b : sum);
        checked += 1;
        if (sample.output.trim() !== expected) {
          mismatches.push({ index: idx + 1, expected, actual: sample.output.trim() });
        }
      } catch {
        // Ignore unparseable non-integer input
      }
    });
    return { checked, mismatches };
  }

  if (demoId === "demo-complexity-mismatch") {
    const mismatches: { index: number; expected: string; actual: string }[] = [];
    let checked = 0;
    samples.forEach((sample, idx) => {
      const tokens = sample.input.trim().split(/\s+/).map(Number);
      if (tokens.length < 2 || tokens.some(Number.isNaN)) return;
      const [n, k, ...arr] = tokens;
      if (arr.length !== n || n <= 0 || k <= 0) return;
      checked += 1;
      const freq = new Map<number, number>();
      let pairs = 0;
      for (const val of arr) {
        const rem = ((val % k) + k) % k;
        const count = freq.get(rem) ?? 0;
        pairs += count;
        freq.set(rem, count + 1);
      }
      const expected = String(pairs);
      if (sample.output.trim() !== expected) {
        mismatches.push({ index: idx + 1, expected, actual: sample.output.trim() });
      }
    });
    return { checked, mismatches };
  }

  return null;
}
