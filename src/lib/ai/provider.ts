import type { AIAuditOutput } from "@/lib/validation/schemas";
import type { ProblemInput, ProviderStatusCode } from "@/types/audit";

export interface AIProviderExecutionResult {
  ok: boolean;
  providerName: string;
  model: string | null;
  status: ProviderStatusCode;
  message: string;
  retriedRepair: boolean;
  latencyMs: number;
  data: AIAuditOutput | null;
}

export interface AuditAIProvider {
  readonly name: string;
  analyzeProblem(
    problem: ProblemInput,
    deterministicSummary: string,
  ): Promise<AIProviderExecutionResult>;
}
