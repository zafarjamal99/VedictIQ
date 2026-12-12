import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import {
  AUDIT_SYSTEM_INSTRUCTION,
  buildAuditUserPrompt,
  buildRepairPrompt,
} from "@/lib/ai/prompts";
import type { AIProviderExecutionResult, AuditAIProvider } from "@/lib/ai/provider";
import { aiAuditOutputSchema, type AIAuditOutput } from "@/lib/validation/schemas";
import type { ProblemInput, ProviderStatusCode } from "@/types/audit";

const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
const AI_TIMEOUT_MS = 24_000;

function getGeminiJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(aiAuditOutputSchema) as Record<string, unknown>;
  // Strip top-level $schema meta property for clean compatibility with Gemini responseJsonSchema
  const cleaned = { ...schema };
  delete cleaned.$schema;
  return cleaned;
}

function classifyGeminiError(error: unknown): {
  status: ProviderStatusCode;
  message: string;
} {
  const msg = error instanceof Error ? error.message : String(error);
  const lower = msg.toLowerCase();

  if (
    (error instanceof Error && error.name === "AbortError") ||
    lower.includes("abort") ||
    lower.includes("timeout") ||
    lower.includes("timed out")
  ) {
    return {
      status: "timeout",
      message: "AI analysis timed out before completion; deterministic findings were preserved.",
    };
  }
  if (lower.includes("api_key_invalid") || lower.includes("api key not valid") || lower.includes("401")) {
    return {
      status: "invalid_api_key",
      message: "Configured GEMINI_API_KEY was rejected by the AI provider.",
    };
  }
  if (lower.includes("429") || lower.includes("rate limit") || lower.includes("too many requests")) {
    return {
      status: "rate_limited",
      message: "AI provider rate limit reached; retry shortly or use Deterministic Quick Check.",
    };
  }
  if (lower.includes("quota") || lower.includes("resource_exhausted") || lower.includes("billing")) {
    return {
      status: "quota_exhausted",
      message: "AI provider quota has been exhausted; deterministic findings remain available.",
    };
  }
  if (lower.includes("not found") || lower.includes("404") || lower.includes("unsupported model")) {
    return {
      status: "unsupported_model",
      message: "Configured GEMINI_MODEL identifier is unsupported or unavailable.",
    };
  }
  if (lower.includes("fetch") || lower.includes("enotfound") || lower.includes("econn") || lower.includes("network")) {
    return {
      status: "network_error",
      message: "Unable to reach the AI provider over the network.",
    };
  }

  return {
    status: "provider_error",
    message: "AI provider could not complete analysis; deterministic findings were preserved.",
  };
}

function tryParseAIJson(rawText: string): {
  success: boolean;
  data?: AIAuditOutput;
  errorSummary?: string;
} {
  try {
    const trimmed = rawText
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    const parsedJson: unknown = JSON.parse(trimmed);
    const validated = aiAuditOutputSchema.safeParse(parsedJson);
    if (validated.success) {
      return { success: true, data: validated.data };
    }
    const errText = validated.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    return { success: false, errorSummary: errText };
  } catch (err) {
    return {
      success: false,
      errorSummary: err instanceof Error ? err.message : "Invalid JSON syntax",
    };
  }
}

export class GeminiAuditProvider implements AuditAIProvider {
  readonly name = "Google Gemini";

  async analyzeProblem(
    problem: ProblemInput,
    deterministicSummary: string,
  ): Promise<AIProviderExecutionResult> {
    const start = Date.now();
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;

    if (!apiKey) {
      return {
        ok: false,
        providerName: this.name,
        model,
        status: "missing_api_key",
        message:
          "GEMINI_API_KEY is not configured on the server. Completed deterministic-only audit.",
        retriedRepair: false,
        latencyMs: Date.now() - start,
        data: null,
      };
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: AI_TIMEOUT_MS,
      },
    });

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
    const jsonSchema = getGeminiJsonSchema();

    try {
      const prompt = buildAuditUserPrompt(problem, deterministicSummary);
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: AUDIT_SYSTEM_INSTRUCTION,
          responseMimeType: "application/json",
          responseJsonSchema: jsonSchema,
          temperature: 0.2,
          maxOutputTokens: 3072,
          abortSignal: controller.signal,
        },
      });

      const firstText = response.text ?? "";
      const firstParse = tryParseAIJson(firstText);
      if (firstParse.success && firstParse.data) {
        return {
          ok: true,
          providerName: this.name,
          model,
          status: "ok",
          message: `Structured audit completed with ${model}.`,
          retriedRepair: false,
          latencyMs: Date.now() - start,
          data: firstParse.data,
        };
      }

      // Bounded single repair attempt when response JSON fails validation
      const repairResponse = await ai.models.generateContent({
        model,
        contents: buildRepairPrompt(firstText, firstParse.errorSummary ?? "Schema mismatch"),
        config: {
          systemInstruction: AUDIT_SYSTEM_INSTRUCTION,
          responseMimeType: "application/json",
          responseJsonSchema: jsonSchema,
          temperature: 0.1,
          maxOutputTokens: 3072,
          abortSignal: controller.signal,
        },
      });

      const repairText = repairResponse.text ?? "";
      const repairParse = tryParseAIJson(repairText);
      if (repairParse.success && repairParse.data) {
        return {
          ok: true,
          providerName: this.name,
          model,
          status: "ok",
          message: `Structured audit completed with ${model} after schema repair.`,
          retriedRepair: true,
          latencyMs: Date.now() - start,
          data: repairParse.data,
        };
      }

      return {
        ok: false,
        providerName: this.name,
        model,
        status: "malformed_output",
        message:
          "AI provider returned malformed structured output after one bounded repair attempt. Deterministic findings were preserved.",
        retriedRepair: true,
        latencyMs: Date.now() - start,
        data: null,
      };
    } catch (error) {
      const classified = classifyGeminiError(error);
      return {
        ok: false,
        providerName: this.name,
        model,
        status: classified.status,
        message: classified.message,
        retriedRepair: false,
        latencyMs: Date.now() - start,
        data: null,
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }
}
