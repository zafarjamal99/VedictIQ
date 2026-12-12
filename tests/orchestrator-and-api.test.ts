import { describe, expect, it, afterEach } from "vitest";
import { GET as healthHandler } from "@/app/api/health/route";
import { POST as auditHandler } from "@/app/api/audit/route";
import type { AuditAIProvider } from "@/lib/ai/provider";
import { runAuditOrchestrator } from "@/lib/audit/orchestrator";
import { DEMO_PROBLEMS } from "@/lib/demo-data";

const ORIGINAL_TOKEN = process.env.AUDIT_ACCESS_TOKEN;

afterEach(() => {
  if (ORIGINAL_TOKEN === undefined) {
    delete process.env.AUDIT_ACCESS_TOKEN;
  } else {
    process.env.AUDIT_ACCESS_TOKEN = ORIGINAL_TOKEN;
  }
});

describe("Audit Orchestrator Integration", () => {
  it("runs deterministic-only audit in quick mode without touching AI provider", async () => {
    let aiCalled = false;
    const mockProvider: AuditAIProvider = {
      name: "Mock AI",
      async analyzeProblem() {
        aiCalled = true;
        throw new Error("Should not be called in quick mode");
      },
    };

    const report = await runAuditOrchestrator({
      problem: DEMO_PROBLEMS[1].problem,
      mode: "quick",
      provider: mockProvider,
    });

    expect(aiCalled).toBe(false);
    expect(report.providerStatus.status).toBe("bypassed_quick_mode");
    expect(report.providerStatus.executedMode).toBe("deterministic_only");
    expect(report.findings.some((f) => f.ruleId === "INTEGER_RANGE_RISK")).toBe(true);
  });

  it("shows measurable score improvement when Demo 2 overflow & editorial flaws are fixed", async () => {
    const beforeReport = await runAuditOrchestrator({
      problem: DEMO_PROBLEMS[1].problem,
      mode: "quick",
    });

    const fixedProblem = {
      ...DEMO_PROBLEMS[1].problem,
      referenceSolution: DEMO_PROBLEMS[1].problem.referenceSolution.replace(
        /\bint total_sum = 0;/g,
        "long long total_sum = 0;",
      ).replace(/\bint x;/g, "long long x;"),
      editorial:
        "Observation & Proof: By linearity, adding a non-negative bonus b to any single element increases the total sum by b. Therefore, if b > 0 we add b once; otherwise we leave the array unchanged. Invariant holds over all negative and zero elements. Complexity: Time O(n), Space O(1).",
      testStrategy:
        "Include minimum n = 1, maximum stress n = 200,000 with a_i = 10^9 to verify 64-bit long long overflow prevention, negative b, zero b, and brute-force validation.",
    };

    const afterReport = await runAuditOrchestrator({
      problem: fixedProblem,
      mode: "quick",
    });

    expect(afterReport.overallScore).not.toBeNull();
    expect(beforeReport.overallScore).not.toBeNull();
    expect(afterReport.overallScore!).toBeGreaterThan(beforeReport.overallScore!);
    expect(afterReport.severityCounts.critical).toBe(0);
  });

  it("normalizes valid AI provider findings alongside deterministic findings", async () => {
    const mockSuccessProvider: AuditAIProvider = {
      name: "Mock Gemini",
      async analyzeProblem() {
        return {
          ok: true,
          providerName: "Mock Gemini",
          model: "gemini-3.8-flash",
          status: "ok",
          message: "ok",
          retriedRepair: false,
          latencyMs: 120,
          data: {
            findings: [
              {
                category: "unintended_solution",
                severity: "warning",
                title: "Greedy shortcut may exist if b applies to negative elements",
                section: "statement",
                evidence: "add b to at most one element",
                explanation: "Clarify whether adding b is restricted to array indices 1..n.",
                impact: "Minor phrasing ambiguity",
                recommendation: "Specify index 1 <= i <= n explicitly.",
                confidence: "medium",
              },
            ],
            difficulty: {
              estimatedMinRating: 800,
              estimatedMaxRating: 1000,
              confidence: "high",
              reasoning: "Straightforward linear pass with basic integer overflow awareness.",
              factors: {
                algorithmicKnowledge: { score: 20, explanation: "Basic iteration" },
                reasoningComplexity: { score: 20, explanation: "Direct observation" },
                implementationComplexity: { score: 15, explanation: "Short loop" },
                edgeCaseSensitivity: { score: 45, explanation: "64-bit integer sum" },
                optimizationRequirements: { score: 15, explanation: "O(n) scan" },
              },
            },
            positiveFindings: [
              {
                category: "statement",
                title: "Clear objective statement",
                evidence: "Output format specifies a single integer.",
              },
            ],
            edgeCaseRecommendations: [
              {
                title: "All-negative elements with positive bonus",
                category: "Sign",
                rationale: "Ensure overflow and negative accumulation stay accurate.",
                suggestedInputPattern: "n = 5, b = 10^9, a = [-10^9, ...]",
                priority: "high",
              },
            ],
            unassessedAreas: ["Hidden judge files are not uploaded."],
          },
        };
      },
    };

    const report = await runAuditOrchestrator({
      problem: DEMO_PROBLEMS[0].problem,
      mode: "full",
      provider: mockSuccessProvider,
    });

    expect(report.providerStatus.executedMode).toBe("ai_plus_deterministic");
    expect(report.findings.some((f) => f.verification === "AI_INFERRED")).toBe(true);
    expect(report.difficulty.source).toBe("ai_calibrated_heuristic");
  });

  it("preserves deterministic findings when AI provider fails or hits quota exhaustion", async () => {
    const failingProvider: AuditAIProvider = {
      name: "Mock Failing Gemini",
      async analyzeProblem() {
        return {
          ok: false,
          providerName: "Mock Failing Gemini",
          model: "gemini-3.8-flash",
          status: "quota_exhausted",
          message: "Free-tier quota exhausted; deterministic findings preserved.",
          retriedRepair: false,
          latencyMs: 180,
          data: null,
        };
      },
    };

    const report = await runAuditOrchestrator({
      problem: DEMO_PROBLEMS[2].problem,
      mode: "full",
      provider: failingProvider,
    });

    expect(report.providerStatus.status).toBe("quota_exhausted");
    expect(report.providerStatus.executedMode).toBe("deterministic_only");
    expect(report.findings.some((f) => f.ruleId === "COMPLEXITY_SCALE_RISK")).toBe(true);
  });

  it("enforces AUDIT_ACCESS_TOKEN on full mode when configured", async () => {
    process.env.AUDIT_ACCESS_TOKEN = "secret-token-123";

    const deniedReport = await runAuditOrchestrator({
      problem: DEMO_PROBLEMS[0].problem,
      mode: "full",
      accessToken: "wrong-token",
    });

    expect(deniedReport.providerStatus.status).toBe("unauthorized_access_token");
    expect(deniedReport.providerStatus.executedMode).toBe("deterministic_only");
  });
});

describe("API Route Handlers", () => {
  it("GET /api/health returns service status without leaking secrets", async () => {
    const res = await healthHandler();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.capabilities.deterministicEngine).toBe(true);
    expect(JSON.stringify(body)).not.toContain("GEMINI_API_KEY");
  });

  it("POST /api/audit rejects invalid JSON, invalid schemas, and oversized payloads", async () => {
    const badJsonRes = await auditHandler(
      new Request("http://localhost/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not-json",
      }),
    );
    expect(badJsonRes.status).toBe(400);

    const badSchemaRes = await auditHandler(
      new Request("http://localhost/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ problem: { title: "" }, mode: "quick" }),
      }),
    );
    expect(badSchemaRes.status).toBe(400);

    const hugePayloadRes = await auditHandler(
      new Request("http://localhost/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "x".repeat(260_000),
      }),
    );
    expect(hugePayloadRes.status).toBe(413);
  });

  it("POST /api/audit completes deterministic quick mode successfully", async () => {
    const res = await auditHandler(
      new Request("http://localhost/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          problem: DEMO_PROBLEMS[1].problem,
          mode: "quick",
        }),
      }),
    );
    expect(res.status).toBe(200);
    const report = await res.json();
    expect(report.problemTitle).toBe(DEMO_PROBLEMS[1].problem.title);
    expect(report.findings.length).toBeGreaterThan(0);
  });
});
